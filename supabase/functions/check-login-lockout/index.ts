import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";
import { parseOrError } from "../_shared/validation.ts";
import { getOrCreateRequestId } from "../_shared/logger.ts";
import { authenticate } from "../_shared/auth.ts";
import { lockoutRequestSchema } from "../_shared/validation.ts";

const MAX_FAILED_ATTEMPTS = 5;

function getClientIp(req: Request): string | null {
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) return forwardedFor.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  return realIp ? realIp.trim() : null;
}

interface LockoutRecord {
  id: string;
  identifier: string;
  identifier_type: string;
  failed_attempts: number;
  last_failed_at: string | null;
  locked_until: string | null;
  lockout_count: number;
}

// Calculate lockout duration with exponential backoff

// IPv4-only general-prefix CIDR match (any /0-/32) — mesma semântica da
// allowlist original em validate-login-ip, agora enforçada no gate real.
/**
 * A.16.7: a trilha de auditoria de login (`login_audit`) tinha leitor e nenhum
 * escritor — o painel mostrava tabela sempre vazia. Este gate roda em todo
 * login (check, record_success e record_server_failure), então é o lugar certo
 * para registrar o desfecho.
 */
async function registrarAuditoriaLogin(
  supabase: SupabaseClient,
  dados: {
    email: string;
    status: 'success' | 'failed' | 'blocked_ip';
    motivo?: string | null;
    ip?: string | null;
    userAgent?: string | null;
  },
) {
  const { error } = await supabase.from('login_audit').insert({
    user_email: dados.email,
    login_status: dados.status,
    failure_reason: dados.motivo ?? null,
    ip_address: dados.ip ?? null,
    user_agent: dados.userAgent ?? null,
  });
  if (error) {
    console.error('[check-login-lockout] falha ao gravar login_audit:', error);
  }
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(p => Number.isNaN(p) || p < 0 || p > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function ipMatchesCidr(ip: string, cidr: string): boolean {
  if (!cidr.includes('/')) return ip === cidr;
  const [network, bitsStr] = cidr.split('/');
  const bits = parseInt(bitsStr, 10);
  const ipInt = ipv4ToInt(ip);
  const networkInt = ipv4ToInt(network);
  if (ipInt === null || networkInt === null || Number.isNaN(bits) || bits < 0 || bits > 32) return false;
  if (bits === 0) return true;
  const mask = (0xffffffff << (32 - bits)) >>> 0;
  return (ipInt & mask) === (networkInt & mask);
}

/** Resposta dos provedores de geo (ipwho.is e ipapi.co). Ausente = null. */
interface GeoIpResponse {
  success?: boolean;
  country_code?: string | null;
  country_name?: string | null;
}

// F-006: resolve o país do IP em runtime. ipwho.is como primário (sem chave);
// ipapi.co como fallback. Fail-open: qualquer erro de infra retorna null e o
// gate decide pelo block_unknown_countries (ou libera por padrão).
/** Regra de geobloqueio do painel. Ver decidirGeobloqueio.test.ts. */
export interface GeoRule {
  is_blocked: boolean;
  block_type: string | null;
  reason: string | null;
}

export interface EntradaGeobloqueio {
  /** `mode` do painel: 'allowlist' abre so o que esta cadastrado; 'blocklist' fecha so o marcado. */
  modoListaBranca: boolean;
  bloquearPaisDesconhecido: boolean;
  pais: { country_code: string } | null;
  regra: GeoRule | null;
  falhouLeituraDaRegra: boolean;
}

export interface DecisaoGeobloqueio {
  bloqueado: boolean;
  motivo: string | null;
}

/**
 * Decide se o login cai por geobloqueio.
 *
 * Antes o `mode` era lido e ignorado: pais sem regra caia em qualquer modo,
 * entao a lista negra se comportava como lista branca e derrubava o login de
 * todo pais nao cadastrado.
 */
export function decidirGeobloqueio(entrada: EntradaGeobloqueio): DecisaoGeobloqueio {
  const { modoListaBranca, bloquearPaisDesconhecido, pais, regra, falhouLeituraDaRegra } = entrada;

  // Sem resolucao de pais, sem IP ou falha ao ler a regra: vale a politica de
  // pais desconhecido do painel, nos dois modos.
  if (!pais || falhouLeituraDaRegra) {
    return bloquearPaisDesconhecido
      ? { bloqueado: true, motivo: 'Pais desconhecido nao permitido' }
      : { bloqueado: false, motivo: null };
  }

  if (!regra) {
    return modoListaBranca
      ? { bloqueado: true, motivo: 'Pais nao esta na lista de paises permitidos' }
      : { bloqueado: false, motivo: null };
  }

  if (regra.is_blocked) {
    return { bloqueado: true, motivo: regra.reason || `Acesso bloqueado para ${pais.country_code}` };
  }

  return { bloqueado: false, motivo: null };
}

async function resolveCountry(ip: string): Promise<{ country_code: string; country_name: string } | null> {
  // Teto total entre os dois providers: um provedor fora do ar não pode
  // estender a espera além do teto (antes, 15s x 2 = até 30s de latência por
  // login antes do fail-open). Cada provider ainda tem o próprio timeout para
  // o reserva não ficar refém da lentidão do primário (thread SEC do review).
  const totalTimeoutMs = 8_000;
  const perProviderTimeoutMs = 5_000;
  const providers: Array<{ url: string; parse: (json: GeoIpResponse) => { country_code: string; country_name: string } | null }> = [
    {
      url: `https://ipwho.is/${ip}`,
      parse: (json) =>
        json && json.success === true && typeof json.country_code === 'string' && json.country_code
          ? { country_code: json.country_code, country_name: json.country_name || json.country_code }
          : null,
    },
    {
      url: `https://ipapi.co/${ip}/json/`,
      parse: (json) =>
        json && typeof json.country_code === 'string' && json.country_code && json.country_code !== 'undefined'
          ? { country_code: json.country_code, country_name: json.country_name || json.country_code }
          : null,
    },
  ];

  const deadlineAt = Date.now() + totalTimeoutMs;
  for (const provider of providers) {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) break;
    const providerController = new AbortController();
    const providerTimer = setTimeout(() => providerController.abort(), Math.min(perProviderTimeoutMs, remainingMs));
    try {
      const resp = await fetch(provider.url, { signal: providerController.signal });
      if (!resp.ok) continue;
      const json = await resp.json();
      const parsed = provider.parse(json);
      if (parsed) return parsed;
    } catch (err) {
      console.error(`Geo lookup failed for ${provider.url}:`, err);
    } finally {
      clearTimeout(providerTimer);
    }
  }
  return null;
}

// `import.meta.main` evita abrir o listener quando o modulo e importado por
// teste: decidirGeobloqueio.test.ts importa este arquivo e, sem a guarda, o
// `serve` do topo abria a porta 8000 e o teste morria em NotCapable.
if (import.meta.main) {
  serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const parsed = await parseOrError(lockoutRequestSchema, req, { corsHeaders: getCorsHeaders(req), requestId: getOrCreateRequestId(req) });
    if (parsed.response) return parsed.response;
    const { email, action, password } = parsed.data;
    // Server-derived — a client-supplied IP would let an attacker spoof/rotate
    // to evade IP-based lockout, or frame another IP as the failing source.
    const ip_address = getClientIp(req);
    const normalizedEmail = email.toLowerCase().trim();

    // Hard block FIRST: IP em blocked_ips (painel admin / rate-limit) nunca
    // chega a tentar login nem consome o bucket de rate limit. Checa antes do
    // checkRateLimit para um bloqueio permanente nao ser mascarado por um 429.
    if (ip_address) {
      const { data: blockedIP, error: blockedError } = await supabase
        .from('blocked_ips')
        .select('id, expires_at, is_permanent, reason')
        .eq('ip_address', ip_address)
        .is('unblocked_at', null)
        .order('is_permanent', { ascending: false })
        .order('expires_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle();

      if (blockedError) {
        console.error('Error fetching blocked IP:', blockedError);
      } else if (blockedIP) {
        const ipIsBlocked = blockedIP.is_permanent
          || (blockedIP.expires_at && new Date(blockedIP.expires_at) > new Date());
        if (ipIsBlocked) {
          console.log(`IP ${ip_address} blocked (${blockedIP.reason || 'sem motivo'})`);
          await registrarAuditoriaLogin(supabase, {
            email: normalizedEmail,
            status: 'blocked_ip',
            motivo: blockedIP.reason || 'IP bloqueado',
            ip: ip_address,
            userAgent: req.headers.get('user-agent'),
          });
          // Resposta dedicada: AuthService/AuthProvider distinguem este estado
          // do lockout por tentativas (mensagem propria na UI).
          return new Response(
            JSON.stringify({
              blocked_by_ip: true,
              block_reason: blockedIP.reason || null,
            }),
            { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    // Rate limit ANTES da allowlist: a resolução de usuário (listUsers) paga
    // custo no Auth e não pode ser varrida sem consumir o bucket — chamador
    // pré-login repetindo pedidos de fora da lista esgotaria a cota sem
    // penalidade. O hard block de blocked_ips continua acima (checagem de 1
    // linha que não deve ser mascarada por um 429).
    const limited = await checkRateLimit(supabase, {
      endpoint: 'check-login-lockout',
      identity: { ip: ip_address },
      max: 30,
      windowSeconds: 60,
      corsHeaders: getCorsHeaders(req),
    });
    if (limited) return limited;

    // F-005: allowlist de IP (painel admin). A restrição só vale para quem tem
    // entrada aplicável — global (todos) ou do próprio usuário do e-mail.
    // Usuários sem entrada aplicável não são restringidos (a UI trata a lista
    // como "usuário específico" por entrada). Entradas vencidas não ativam a
    // lista nem autorizam IP. Sem entradas aplicáveis a allowlist está
    // desligada (fail-open).
    if (ip_address) {
      const { data: ipAllowlist, error: allowlistError } = await supabase
        .from('ip_allowlist')
        .select('id, ip_address, is_global, user_id, expires_at')
        .eq('is_active', true);

      if (allowlistError) {
        console.error('Error fetching IP allowlist:', allowlistError);
      } else if (ipAllowlist && ipAllowlist.length > 0) {
        const now = new Date();
        const activeEntries = ipAllowlist.filter(entry =>
          !entry.expires_at || new Date(entry.expires_at) > now
        );

        if (activeEntries.length > 0) {
          const allowedIPs = activeEntries.filter(entry => entry.is_global);

          const userSpecific = activeEntries.filter(entry => !entry.is_global && entry.user_id);
          if (userSpecific.length > 0) {
            // Resolve o userId do e-mail via auth.admin.listUsers (paginação
            // local; a tipagem do auth-js não expõe getUserByEmail). Mesma
            // estratégia de paginação de send-loss-risk-alert.
            try {
              const perPage = 1000;
              for (let page = 1; ; page++) {
                const { data: usersData, error: usersError } = await supabase.auth.admin.listUsers({ page, perPage });
                if (usersError) throw usersError;
                const users = usersData?.users ?? [];
                const match = users.find(u => (u.email ?? '').toLowerCase() === normalizedEmail);
                if (match) {
                  allowedIPs.push(...userSpecific.filter(entry => entry.user_id === match.id));
                  break;
                }
                if (users.length < perPage) break;
              }
            } catch (err) {
              console.error('Error resolving user for allowlist:', err);
            }
          }

          // Sem entradas aplicáveis a este usuário → não restringido.
          if (allowedIPs.length > 0) {
            const isAllowed = allowedIPs.some(entry => ipMatchesCidr(ip_address!, entry.ip_address));

            if (!isAllowed) {
              console.log(`IP ${ip_address} not in active allowlist`);
              await registrarAuditoriaLogin(supabase, {
                email: normalizedEmail,
                status: 'blocked_ip',
                motivo: 'IP fora da lista de permitidos',
                ip: ip_address,
                userAgent: req.headers.get('user-agent'),
              });
              return new Response(
                JSON.stringify({
                  blocked_by_ip: true,
                  block_reason: 'IP não está na lista de IPs permitidos',
                }),
                { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
              );
            }
          }
        }
      }
    }

    // F-006: geo-blocking (painel admin). Modo whitelist: só países com regra
    // ativa is_blocked=false passam; países sem regra são bloqueados. País
    // desconhecido respeita block_unknown_countries. Fail-open em erro de
    // infra (resolução de país) — consistente com rateLimit.ts.
    // Só avalia no action=check: record_failure/record_success são pós-login e
    // o gate já foi aplicado no check — evita lookup duplicado por login.
    // IP ausente (proxy/env sem x-forwarded-for/x-real-ip) também passa pelo
    // gate: com block_unknown_countries=true o request é tratado como
    // localização desconhecida e bloqueado (thread P2 do review).
    if (action === 'check') {
      const { data: geoSettings, error: geoSettingsError } = await supabase
        .from('geo_blocking_settings')
        .select('is_enabled, mode, block_unknown_countries, log_blocked_attempts')
        .limit(1)
        .maybeSingle();

      if (geoSettingsError) {
        console.error('Error fetching geo settings:', geoSettingsError);
      } else if (geoSettings?.is_enabled) {
        const geo = ip_address ? await resolveCountry(ip_address) : null;

        let rule: GeoRule | null = null;
        let ruleError: unknown = null;
        if (geo) {
          const resposta = await supabase
            .from('geo_blocking_rules')
            .select('is_blocked, block_type, reason')
            .eq('country_code', geo.country_code)
            .maybeSingle();
          rule = resposta.data;
          ruleError = resposta.error;
          if (ruleError) {
            console.error('Error fetching geo rule:', ruleError);
          }
        }

        const decisao = decidirGeobloqueio({
          modoListaBranca: geoSettings.mode === 'allowlist',
          bloquearPaisDesconhecido: geoSettings.block_unknown_countries === true,
          pais: geo,
          regra: rule,
          falhouLeituraDaRegra: ruleError !== null,
        });
        const geoBlocked = decisao.bloqueado;
        const geoReason = decisao.motivo;

        if (geoBlocked) {
          console.log(`IP ${ip_address ?? '(none)'} geo-blocked (${geo?.country_code || 'unknown'})`);
          await registrarAuditoriaLogin(supabase, {
            email: normalizedEmail,
            status: 'blocked_ip',
            motivo: geoReason,
            ip: ip_address,
            userAgent: req.headers.get('user-agent'),
          });
          if (geoSettings.log_blocked_attempts) {
            // geo_blocking_logs.ip_address é inet NOT NULL — sem IP (proxy sem
            // x-forwarded-for/x-real-ip) usamos o endereço de loopback como
            // placeholder, preservando o registro de auditoria (thread do review).
            // Etapa 220: geo_blocking_logs só aceita escrita do servidor. A trilha
            // recebe a mesma informação (país, ação, caminho e IP) por
            // security-alert, que grava com chave de serviço. Aqui o fetch é direto
            // porque o cliente Supabase desta função não tem a url do projeto.
<<<<<<< HEAD
            // A.21.44 - o fetch nao pode segurar a resposta do login: sem prazo,
            // security-alert travado (cold start, deploy) prende a checagem por
            // completo e o usuario nao recebe nem o bloqueio.
            try {
              const geoEventRes = await fetch(`${supabaseUrl}/functions/v1/security-alert`, {
                signal: AbortSignal.timeout(5_000),
=======
            // A.21.44: sem timeout, um security-alert pendurado segurava o
            // bloqueio geográfico e o erro caía no catch externo (fail open).
            try {
              const geoEventRes = await fetch(`${supabaseUrl}/functions/v1/security-alert`, {
>>>>>>> origin/main
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${supabaseServiceKey}`,
                  'x-cron-secret': Deno.env.get('CRON_SECRET') ?? '',
                },
                body: JSON.stringify({
                  event_type: 'geo_blocked',
                  severity: 'medium',
                  ip_address: ip_address ?? '0.0.0.0',
                  country_code: geo?.country_code ?? 'UN',
                  country_name: geo?.country_name ?? null,
                  action: 'blocked',
                  user_agent: req.headers.get('user-agent'),
                  request_path: '/auth/v1/check-login-lockout',
                }),
<<<<<<< HEAD
=======
                signal: AbortSignal.timeout(5_000),
>>>>>>> origin/main
              });
              if (!geoEventRes.ok) {
                console.error('[check-login-lockout] falha ao registrar geo_bloqueado:', geoEventRes.status, await geoEventRes.text());
              }
<<<<<<< HEAD
            } catch (erroAlerta) {
              console.error('[check-login-lockout] security-alert nao respondeu a tempo:', erroAlerta);
=======
            } catch (err) {
              console.error('[check-login-lockout] falha ao registrar geo_bloqueado:', String(err));
>>>>>>> origin/main
            }
          }
          return new Response(
            JSON.stringify({
              geo_blocked: true,
              country_code: geo?.country_code ?? null,
              country_name: geo?.country_name ?? null,
              block_reason: geoReason,
            }),
            { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    // A.15.41: action=check sem e-mail e o gate pre-OAuth (Google) — IP,
    // allowlist global e geo ja foram avaliados acima; a trava por e-mail/IP
    // de login_lockouts segue abaixo sem identidade de e-mail. As demais acoes
    // continuam exigindo um e-mail valido.
    const gatePreOAuth = action === 'check' && normalizedEmail === '';

    // Reject malformed email addresses to prevent abuse
    if (!gatePreOAuth && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254)) {
      return new Response(JSON.stringify({ error: 'Invalid email' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // record_success must prove the caller actually holds a session for this
    // email — otherwise anyone could call action=record_success for any
    // email to reset their own (or a stranger's) failed-attempt counter and
    // brute-force indefinitely without ever having valid credentials.
    if (action === 'record_success') {
      // A0164: identidade lida pelo authenticate() comum (envelope padrao).
      const auth = await authenticate(req, {
        supabaseUrl,
        supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
        requestId: getOrCreateRequestId(req),
        corsHeaders: getCorsHeaders(req),
      });
      const emailDaSessao = auth.ok ? (auth.ctx.email ?? '').toLowerCase().trim() : '';
      if (!auth.ok || emailDaSessao !== normalizedEmail) {
        return new Response(
          JSON.stringify({ error: 'Não autorizado' }),
          { status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
      }
    }

    // Get current lockout status for email
    const { data: emailLockout, error: emailError } = await supabase
      .from('login_lockouts')
      .select('*')
      .eq('identifier', normalizedEmail)
      .eq('identifier_type', 'email')
      .maybeSingle();

    if (emailError) {
      console.error('Error fetching email lockout:', emailError);
      throw emailError;
    }

    // Get current lockout status for IP (if provided)
    let ipLockout: LockoutRecord | null = null;
    if (ip_address) {
      const { data, error: ipError } = await supabase
        .from('login_lockouts')
        .select('*')
        .eq('identifier', ip_address)
        .eq('identifier_type', 'ip')
        .maybeSingle();
      
      if (ipError) {
        console.error('Error fetching IP lockout:', ipError);
      } else {
        ipLockout = data;
      }
    }

    const now = new Date();

    // CHECK action - verify if account is locked.
    // IMPORTANT: Do NOT return failed_attempts, locked_until, or lockout_count
    // to unauthenticated callers — that would allow user enumeration (attacker
    // can probe any email and learn its failed-attempt count).
    if (action === 'check') {

      // Check email lockout
      if (emailLockout?.locked_until) {
        const lockedUntil = new Date(emailLockout.locked_until);
        if (lockedUntil > now) {
          const remainingSeconds = Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000);
          const remainingMinutes = Math.ceil(remainingSeconds / 60);

          console.log(`Account locked until ${lockedUntil.toISOString()}`);
          await registrarAuditoriaLogin(supabase, {
            email: normalizedEmail,
            status: 'failed',
            motivo: 'Conta bloqueada por tentativas falhas',
            ip: ip_address,
            userAgent: req.headers.get('user-agent'),
          });

          return new Response(
            JSON.stringify({
              locked: true,
              remaining_seconds: remainingSeconds,
              remaining_minutes: remainingMinutes,
              // Omit locked_until (exact timestamp), failed_attempts, lockout_count
              // to prevent account enumeration by unauthenticated callers.
              message: `Conta bloqueada por ${remainingMinutes} minuto(s) devido a múltiplas tentativas falhas.`
            }),
            { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
          );
        }
      }

      // Check IP lockout
      if (ipLockout?.locked_until) {
        const lockedUntil = new Date(ipLockout.locked_until);
        if (lockedUntil > now) {
          const remainingSeconds = Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000);
          const remainingMinutes = Math.ceil(remainingSeconds / 60);

          console.log(`IP ${ip_address} is locked until ${lockedUntil.toISOString()}`);
          await registrarAuditoriaLogin(supabase, {
            email: normalizedEmail,
            status: 'failed',
            motivo: 'IP bloqueado por tentativas falhas',
            ip: ip_address,
            userAgent: req.headers.get('user-agent'),
          });

          return new Response(
            JSON.stringify({
              locked: true,
              remaining_seconds: remainingSeconds,
              remaining_minutes: remainingMinutes,
              message: `IP bloqueado por ${remainingMinutes} minuto(s) devido a múltiplas tentativas falhas.`
            }),
            { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
          );
        }
      }

      // Not locked — return minimal response without attempt details
      return new Response(
        JSON.stringify({ locked: false }),
        { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    // REGISTRO DE FALHA (etapa 058) — o contador nao pode ser movido por quem
    // so digita um e-mail. Antes, `record_failure` aceitava o e-mail sem prova
    // nenhuma: medido em producao (03/12/2026), tres chamadas HTTP sem sessao
    // com o e-mail de outra pessoa gravaram failed_attempts=3; em cinco a
    // conta ficava travada.
    //
    // O gancho "password verification attempt" do Supabase seria o lugar
    // natural, mas a API respondeu 402 `entitlement_required` (auth.hooks) no
    // plano desta organizacao. A mitigacao prevista no plano e exigir algo que
    // so quem tentou de verdade possui: aqui, a propria tentativa. A funcao
    // repete o `signInWithPassword` no servidor e so conta a falha quando o
    // Supabase Auth confirma que aquela senha e invalida. Quem nao sabe a
    // senha nao consegue incrementar nada — e quem sabe a senha ja entrou,
    // nao precisa travar a conta.
    if (action === 'record_server_failure') {
      if (!password) {
        return new Response(
          JSON.stringify({ error: 'Senha obrigatória para registrar a falha' }),
          { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
      }

      const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
      const verificador = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const tentativa = await verificador.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      const senhaInvalida =
        tentativa.error?.message === 'Invalid login credentials' ||
        tentativa.error?.status === 400;

      if (tentativa.error && !senhaInvalida) {
        // Limite de e-mail do Supabase ou indisponibilidade: nao e prova de
        // senha errada, entao nao incrementa (senao vira trava forcada).
        console.warn('Verificacao de senha indisponivel para o registro de falha:', tentativa.error.message);
        return new Response(
          JSON.stringify({ error: 'Verificação de senha indisponível' }),
          { status: 503, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
      }

      if (tentativa.data?.session) {
        // A senha estava certa: nao e falha. Encerra a sessao criada pela
        // sonda para nao deixar rastro de login.
        await verificador.auth.signOut({ scope: 'local' }).catch(() => {});
        return new Response(
          JSON.stringify({ error: 'Senha correta — não conta como falha' }),
          { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
      }

      // O Supabase devolve o mesmo erro para "senha errada" e "e-mail sem
      // conta", entao a tentativa sozinha nao distingue os dois. Para nao
      // pre-travar um e-mail que ainda vai virar conta — nao existe nenhuma
      // rotina que limpe login_lockouts quando o usuario e criado — a falha
      // so e contada quando o e-mail tem conta de verdade. E-mail sem conta
      // nao tem o que travar.
      const { data: emailTemConta, error: alvoError } = await supabase
        .rpc('email_has_account', { p_email: normalizedEmail });

      if (alvoError) {
        console.error('Nao foi possivel confirmar a conta do e-mail:', alvoError);
        throw alvoError;
      }

      if (!emailTemConta) {
        return new Response(
          JSON.stringify({ recorded: false, locked: false, attempts_remaining: MAX_FAILED_ATTEMPTS }),
          { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
      }

      const { data: falha, error: falhaError } = await supabase.rpc('record_server_failure', {
        p_email: normalizedEmail,
        p_ip: ip_address,
      });

      if (falhaError) {
        console.error('Erro ao registrar falha:', falhaError);
        throw falhaError;
      }

      const travada = Boolean(falha?.locked);
      const minutos = Number(falha?.lockout_minutes ?? 0);
      const restantes = Number(falha?.attempts_remaining ?? 0);

      if (travada) {
        await supabase.from('security_events').insert({
          event_type: 'account_locked',
          user_email: normalizedEmail,
          ip_address: ip_address || '0.0.0.0',
          severity: 'high',
          details: { lockout_minutes: minutos, origin: 'password_verification' },
        });
      }

      await registrarAuditoriaLogin(supabase, {
        email: normalizedEmail,
        status: 'failed',
        motivo: travada ? 'Conta bloqueada após tentativas falhas' : 'Senha inválida',
        ip: ip_address,
        userAgent: req.headers.get('user-agent'),
      });

      return new Response(
        JSON.stringify({
          recorded: true,
          failed_attempts: Number(falha?.failed_attempts ?? 0),
          locked: travada,
          lockout_minutes: minutos,
          attempts_remaining: restantes,
          message: travada
            ? `Conta bloqueada por ${minutos} minuto(s) devido a ${MAX_FAILED_ATTEMPTS} tentativas falhas.`
            : `Tentativa falha. ${restantes} tentativa(s) restante(s).`,
        }),
        { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'record_success') {
      if (emailLockout) {
        const { error: updateError } = await supabase
          .from('login_lockouts')
          .update({
            failed_attempts: 0,
            locked_until: null,
            // Keep lockout_count for exponential backoff history
          })
          .eq('identifier', normalizedEmail)
          .eq('identifier_type', 'email');

        if (updateError) {
          console.error('Error resetting lockout:', updateError);
        }
      }

      // Also reset IP on successful login
      if (ip_address && ipLockout) {
        await supabase
          .from('login_lockouts')
          .update({
            failed_attempts: 0,
            locked_until: null,
          })
          .eq('identifier', ip_address)
          .eq('identifier_type', 'ip');
      }

      console.log('Reset lockout after successful login');
      await registrarAuditoriaLogin(supabase, {
        email: normalizedEmail,
        status: 'success',
        ip: ip_address,
        userAgent: req.headers.get('user-agent'),
      });

      return new Response(
        JSON.stringify({ reset: true }),
        { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Invalid action' }),
      { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Lockout check error:', error);
    
    // Fail open - don't block login if there's an error
    return new Response(
      JSON.stringify({ locked: false, error: 'Internal error' }),
      { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
    );
  }
  });
}

