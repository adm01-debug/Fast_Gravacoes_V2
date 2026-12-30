/* eslint-disable react-hooks/immutability, react-hooks/exhaustive-deps -- Padrões intencionais: sync com sistemas externos, memoização manual por performance, integração com libs (dnd-kit, framer-motion, supabase realtime). */
import { useEffect, useState, ReactNode, useCallback, useRef, useMemo } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useDeviceDetection } from '@/hooks/useDeviceDetection';
import { toast } from 'sonner';
import { AuthService } from '../services/authService';
import { logger } from '@/lib/logger';
import { authLimiter } from '@/lib/rateLimiter';
import { logSecurityEvent } from '@/features/admin/hooks/useSecurityEvents';
import { offlineStorage } from '@/lib/offlineStorage';
import { assinarSaidaDeSessao, publicarSaidaDeSessao } from '@/lib/crossTabSync';
import {
  AuthContext,
  type AuthContextType,
  type AppRole,
  type Profile,
} from '../types/auth.types';

const AUTH_BOOT_TIMEOUT_MS = 8000;
const USER_DATA_TIMEOUT_MS = 6000;

function isAppRole(value: unknown): value is AppRole {
  return value === 'coordinator' || value === 'operator' || value === 'manager' || value === 'admin';
}

// Prioridade do papel efetivo quando a conta tem mais de uma linha ativa em
// user_roles (ex.: usuário de teste com operator + coordinator). Sem isso, a
// query sem ORDER BY + .limit(1) devolve uma linha em ordem não garantida
// pelo Postgres — o papel "atual" do usuário podia mudar de forma
// não-determinística entre logins.
const ROLE_PRIORITY: Record<AppRole, number> = { admin: 4, manager: 3, coordinator: 2, operator: 1 };

class LockoutError extends Error {
  isLockout = true as const;
  remainingMinutes?: number;
  lockoutMinutes?: number;
  blockedByIp?: boolean;
  geoBlocked?: boolean;
  constructor(message: string, opts?: { remainingMinutes?: number; lockoutMinutes?: number; blockedByIp?: boolean; geoBlocked?: boolean }) {
    super(message);
    this.name = 'LockoutError';
    this.remainingMinutes = opts?.remainingMinutes;
    this.lockoutMinutes = opts?.lockoutMinutes;
    this.blockedByIp = opts?.blockedByIp;
    this.geoBlocked = opts?.geoBlocked;
  }
}

// Rascunhos de formulário (ex.: Novo Job) guardam dados de cliente/OS
// em localStorage por usuário — limpa em qualquer saída (logout manual,
// inatividade, token expirado) para não ficarem legíveis após o logout.
// Só o rascunho do USUÁRIO QUE SAI: contas diferentes em abas distintas
// compartilham o localStorage — apagar tudo destruiria o rascunho da
// outra conta ainda logada.
const clearFormDrafts = (userId?: string) => {
  try {
    if (userId) {
      localStorage.removeItem(`fg-new-job-draft:${userId}`);
      return;
    }
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith('fg-new-job-draft:')) localStorage.removeItem(key);
    }
  } catch { /* storage indisponível — best-effort */ }
};

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      reject(new Error(`${label} excedeu o tempo limite`));
    }, timeoutMs);

    promise
      .then(resolve)
      .catch(reject)
      .finally(() => window.clearTimeout(timeoutId));
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [roleLoadFailed, setRoleLoadFailed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();
  const { checkDevice } = useDeviceDetection();
  
  const lastActivityRef = useRef<Date>(new Date());
  const refreshIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const authRequestSeqRef = useRef(0);
  const currentUserIdRef = useRef<string | null>(null);
  // Último usuário autenticado — o evento SIGNED_OUT chega sem session,
  // então o id precisa vir daqui para limpar só o rascunho dele.
  const lastUserIdRef = useRef<string | null>(null);
  // T4: marca sessão criada pelo fluxo password (já passou pelo gate no signIn).
  // Sessões sem essa marca (OAuth, restauração) são re-gateadas no onAuthStateChange.
  const passwordSignInRef = useRef(false);
  // A.15.9: saida de sessao iniciada em OUTRA aba. O BroadcastChannel e o
  // localStorage do Supabase nao tem ordem garantida entre si, entao cada
  // caminho precisa poder avisar sozinho (os dois refs evitam aviso duplo).
  const saidaDeOutraAbaRef = useRef(false);
  const saidaSemAvisoRef = useRef(false);
  const avisoDeSaidaRef = useRef(false);
  // XyDD/YE4M/YE5U: user.id das sessões que JÁ passaram pelo gate (password ou
  // re-gate aprovado). O SDK re-emite SIGNED_IN no tab refocus
  // (_recoverAndRefresh) e o refresh de token troca o access_token — chavear
  // por token re-gatearia a cada renovação (YE4M). Sessão restaurada com 429
  // NÃO entra aqui: a rede não foi avaliada e precisa ser re-checada quando a
  // cota voltar (YE5U).
  const admittedUsersRef = useRef<Set<string>>(new Set());
    // YQbV: sessões RESTAURADAS que receberam 429 ficam pendentes — a rede ainda
    // não foi avaliada. O SDK re-emite SIGNED_IN no tab refocus para a MESMA
    // sessão; sem esta marca, o 429 seria tratado como login novo e deslogaria
    // a operadora (perdendo o rascunho). Pendente continua pendente em novo 429,
    // mas re-checa quando a cota voltar.
    const pendingUsersRef = useRef<Set<string>>(new Set());
  const ACTIVITY_TIMEOUT_MINUTES = 60;
  const REFRESH_INTERVAL_MINUTES = 30;

  const fetchUserData = async (userId: string, requestSeq: number) => {
    try {
      const [profileResult, roleResult] = await withTimeout(
        Promise.allSettled([
          supabase
            .from('profiles')
            // E152: `phone` saiu do SELECT de tabela (sem GRANT para
            // authenticated). Quem precisa do telefone le profiles_com_telefone.
            .select('id, full_name, avatar_url, created_at, updated_at')
            .eq('id', userId)
            .maybeSingle(),
          supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', userId)
            .eq('is_active', true),
        ]),
        USER_DATA_TIMEOUT_MS,
        'Carregamento dos dados do usuário'
      );

      const profileData = profileResult.status === 'fulfilled' ? profileResult.value?.data : null;
      const roleRows = roleResult.status === 'fulfilled' ? roleResult.value?.data : null;
      const roleData = Array.isArray(roleRows)
        ? roleRows
            .map((r) => r.role)
            .filter(isAppRole)
            .sort((a, b) => ROLE_PRIORITY[b] - ROLE_PRIORITY[a])[0] ?? null
        : null;

      if (authRequestSeqRef.current !== requestSeq) return;

      // Falha de rede/permite ler o papel não é "sem papel": mantém o papel
      // anterior e sinaliza carregamento falho para a rota oferecer nova
      // tentativa (etapa 095).
      const roleFailed =
        roleResult.status !== 'fulfilled' ||
        Boolean((roleResult as PromiseFulfilledResult<{ error?: unknown }>).value?.error);
      setRoleLoadFailed(roleFailed);

      if (profileData) {
        setProfile(profileData as unknown as Profile);
      } else {
        setProfile(null);
      }

      if (isAppRole(roleData)) {
        setRole(roleData);
      } else {
        // Explicitly set to null if no role is returned to avoid "stuck" states
        setRole(null);
      }
    } catch (error) {
      if (authRequestSeqRef.current !== requestSeq) return;
      // Não zera o papel: sem papel o ProtectedRoute manda para a home e o
      // usuário perde acesso por lentidão de rede. Só sinaliza a falha.
      setRoleLoadFailed(true);
      logger.warn('Não foi possível carregar todos os dados do usuário', error, 'AuthProvider');
    }
  };

  const updateActivity = useCallback(() => {
    lastActivityRef.current = new Date();
  }, []);

  const isSessionActive = useCallback(() => {
    const now = new Date();
    const diffMs = now.getTime() - lastActivityRef.current.getTime();
    const diffMinutes = diffMs / (1000 * 60);
    return diffMinutes < ACTIVITY_TIMEOUT_MINUTES;
  }, []);

  const refreshSession = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error) {
        const isAuthError = error.message.includes('refresh_token_not_found') || 
                           error.message.includes('Invalid Refresh Token');
        if (isAuthError || !isSessionActive()) {
          await signOut();
        }
        return;
      }
      if (!data.session) await signOut();
    } catch (error) {
      logger.warn('Não foi possível renovar a sessão', error, 'AuthProvider');
    }
  }, [user, isSessionActive]);

  useEffect(() => {
    if (!user) return;
    
    const activityEvents = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    const handleUserActivity = () => updateActivity();
    
    activityEvents.forEach(event => 
      window.addEventListener(event, handleUserActivity, { passive: true })
    );
    
    refreshIntervalRef.current = setInterval(() => {
      if (isSessionActive()) refreshSession();
    }, REFRESH_INTERVAL_MINUTES * 60 * 1000);

    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible') {
        const session = await AuthService.getSession();
        if (!session) {
          await signOut();
          return;
        }
        const expiresAt = session.expires_at;
        if (expiresAt) {
          const diffHours = (new Date(expiresAt * 1000).getTime() - new Date().getTime()) / (1000 * 60 * 60);
          if (diffHours < 1) await refreshSession();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      activityEvents.forEach(event => window.removeEventListener(event, handleUserActivity));
      if (refreshIntervalRef.current) clearInterval(refreshIntervalRef.current);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user, updateActivity, isSessionActive, refreshSession]);

  // A.15.9: outra aba encerrou a sessao. Se o SIGNED_OUT daqui ainda nao
  // chegou, a marca resolve; se ja chegou, o aviso sai agora.
  useEffect(() => {
    return assinarSaidaDeSessao(() => {
      saidaDeOutraAbaRef.current = true;
      if (saidaSemAvisoRef.current) avisarSaidaEmOutraAba();
    });
  }, []);

  // Auth boot: onAuthStateChange é a ÚNICA fonte de verdade (dispara INITIAL_SESSION no mount).
  // Não usar async/await dentro do callback — bloqueia a fila interna de eventos do Supabase.
  useEffect(() => {
    let cancelled = false;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (cancelled) return;

      logger.debug('Auth state change event:', { event, hasSession: !!nextSession }, 'AuthProvider');

      // Toda saída de sessão — logout manual, inatividade, expiração do token e
      // o gate de geo/IP, que chamam `supabase.auth.signOut()` direto — limpa
      // cache e dados locais: sem isso o próximo login no mesmo navegador via
      // dados do usuário anterior.
      if (event === 'SIGNED_OUT') {
        // A.15.9: so avisa quando a saida veio de outra aba — logout feito
        // aqui ja tem a propria confirmacao na tela.
        if (saidaDeOutraAbaRef.current) {
          avisarSaidaEmOutraAba();
        } else {
          saidaSemAvisoRef.current = true;
        }
        clearFormDrafts(lastUserIdRef.current ?? undefined);
        lastUserIdRef.current = null;
        admittedUsersRef.current.clear();
              pendingUsersRef.current.clear();
        queryClient.clear();
        // Best-effort: jobs e ações pendentes ficam no IndexedDB.
        offlineStorage.clearAll().catch((err) => {
          logger.warn('Failed to clear offline storage on sign out', err, 'AuthProvider');
        });
      }
      if (nextSession?.user) {
        lastUserIdRef.current = nextSession.user.id;
        saidaDeOutraAbaRef.current = false;
        saidaSemAvisoRef.current = false;
        avisoDeSaidaRef.current = false;
      }

      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      const requestSeq = ++authRequestSeqRef.current;

      // O ref é limpo em QUALQUER evento de sessão — se um signIn password
      // falhar (sem SIGNED_IN), a marca não pode sobreviver: um OAuth posterior
      // seria tratado como "já gateado" e pularia o re-gate (thread P1 do review).
      // XyDD: sessão que JÁ passou pelo gate (password ou re-gate anterior) não
      // é re-gateada de novo. O SDK re-emite SIGNED_IN no tab refocus
      // (_recoverAndRefresh) para a MESMA sessão — sem esta marca, um 429 na
      // volta da aba deslogaria sessão válida e apagaria o rascunho.
      // Sem user id a sessão é tratada como nova e o gate roda.
      const userId = nextSession?.user?.id ?? null;
      const bypassedGate = !passwordSignInRef.current && !(userId && admittedUsersRef.current.has(userId));
      passwordSignInRef.current = false;

      if (nextSession?.user) {
        setIsLoading(true);
        // Sessão password: já passou pelo gate no signIn — o SIGNED_IN seguinte
        // não pode re-gatear. Marca o user como admitido aqui mesmo (fora do
        // promise do re-gate) para cobrir também o caso em que não há re-gate.
        if (!bypassedGate && userId) admittedUsersRef.current.add(userId);
        // T4: sessões que não vieram do fluxo password (OAuth, restauração de
        // sessão no boot) não passaram pelo gate pré-login. Re-checa o lockout
        // em background e desloga se geo/ip bloquear — sem await aqui (não
        // bloqueia a fila do Supabase).

        // Re-gate de sessão não-password. Para sessões OAuth/restauradas o
        // loading só é liberado quando a checagem termina — evita renderizar
        // rotas protegidas antes da decisão de bloqueio (janela P1 do review).
        let gatePromise: Promise<unknown> = Promise.resolve();
        if (bypassedGate) {
          const email = nextSession.user.email;
          gatePromise = email
            ? AuthService.checkLockout(email).then((lockoutStatus) => {
                if (cancelled) return;
                // rate_limited (429) é cota esgotada, não decisão de bloqueio
                // para sessão RESTAURADA — derruba novos logins mas não revoga
                // sessão já emitida (evita deslogar operadora válida).
                // Já para um OAuth NOVO (event SIGNED_IN), o gate não avaliou
                // geo/allowlist antes da sessão existir: 429 = rede não
                // verificada, e a sessão recém-emitida não deve entrar.
                const isRestored = event !== 'SIGNED_IN';
                                // YQbV: sessão pendente (restaurada com 429) continua pendente em
                                // nova re-emissão do refocus — o SDK re-emite SIGNED_IN para a
                                // MESMA sessão, mas o 429 ainda não é decisão de bloqueio.
                                const wasPending = !!userId && pendingUsersRef.current.has(userId);
                                const sessionLikeRestored = isRestored || wasPending;
                const shouldSignOut =
                  (lockoutStatus.geo_blocked || lockoutStatus.blocked_by_ip) &&
                                  (!lockoutStatus.rate_limited || !sessionLikeRestored);
                                const admitId = userId && !lockoutStatus.rate_limited;
                                if (admitId) pendingUsersRef.current.delete(userId);
                if (shouldSignOut) {
                  logger.warn('Session blocked by geo/IP gate — signing out', {
                    geoBlocked: lockoutStatus.geo_blocked,
                    blockedByIp: lockoutStatus.blocked_by_ip,
                    rateLimited: lockoutStatus.rate_limited,
                  }, 'AuthProvider');
                  // scope 'local': revoga só neste dispositivo. A mesma conta pode
                  // estar logada em outro device numa rede permitida — logout
                  // global derrubaria todos os outros.
                  supabase.auth.signOut({ scope: 'local' });
                } else if (userId && !lockoutStatus.rate_limited) {
                  // XyDD: sessão aprovada no re-gate fica marcada como admitida —
                  // um SIGNED_IN re-emitido no tab refocus não é re-gateado.
                  // YE5U: 429 NÃO admite — a rede não foi avaliada; quando a cota
                  // voltar, o próximo SIGNED_IN/INITIAL_SESSION re-checa.
                  admittedUsersRef.current.add(userId);
                                  pendingUsersRef.current.delete(userId);
                                } else if (userId && sessionLikeRestored) {
                                  // YQbV: restaurada com 429 fica PENDENTE — re-emissões do
                                  // refocus continuam pendentes (não deslogam), re-checando
                                  // quando a cota voltar.
                                  pendingUsersRef.current.add(userId);
                }
              }).catch(() => { /* fail-open: gate é advisory no cliente */ })
            : Promise.resolve();
        }

        // Fire-and-forget: nunca await dentro de onAuthStateChange. O loading
        // só cai quando perfil + re-gate (se houver) terminaram.
        currentUserIdRef.current = nextSession.user.id;
        const dataPromise = fetchUserData(nextSession.user.id, requestSeq);
        Promise.allSettled([dataPromise, gatePromise]).then(() => {
          if (!cancelled && authRequestSeqRef.current === requestSeq) setIsLoading(false);
        });
      } else {
        currentUserIdRef.current = null;
        setProfile(null);
        setRole(null);
        setRoleLoadFailed(false);
        setIsLoading(false);
      }
    });

    // Safety net: se onAuthStateChange demorar mais que o timeout, libera o loading.
    const bootTimeoutId = window.setTimeout(() => {
      if (!cancelled) setIsLoading(false);
    }, AUTH_BOOT_TIMEOUT_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(bootTimeoutId);
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    // A.16.20: o `AuthService.signIn` so consulta o balde DEPOIS do
    // `checkLockout` — a rajada ja saiu do navegador antes do balde ver nada.
    // Aqui o balde segura a sexta tentativa seguida sem gerar requisicao.
    // A borda real continua sendo o lockout do servidor logo abaixo.
    if (!authLimiter.tryAcquire()) {
      const esperaSegundos = Math.max(1, Math.ceil(authLimiter.getWaitTime() / 1000));
      return {
        error: new LockoutError(
          `Muitas tentativas de acesso em sequencia. Aguarde ${esperaSegundos} segundo(s) e tente de novo.`,
          { remainingMinutes: Math.ceil(esperaSegundos / 60) },
        ),
      };
    }

    const lockoutStatus = await AuthService.checkLockout(email);

        if (lockoutStatus.geo_blocked) {
          const geoError = new LockoutError(
            lockoutStatus.message || lockoutStatus.block_reason || 'Acesso bloqueado para a sua região/país',
            { geoBlocked: true }
          );
          return { error: geoError };
        }

        if (lockoutStatus.blocked_by_ip) {
          const ipError = new LockoutError(
            lockoutStatus.message || lockoutStatus.block_reason || 'Acesso bloqueado a partir desta rede/IP',
            { remainingMinutes: lockoutStatus.remaining_minutes || 0, blockedByIp: true }
          );
          return { error: ipError };
        }

    if (lockoutStatus.locked) {
      const lockoutError = new LockoutError(
        lockoutStatus.message || 'Conta temporariamente bloqueada',
        { remainingMinutes: lockoutStatus.remaining_minutes || 0 }
      );
      return { error: lockoutError };
    }

    try {
      passwordSignInRef.current = true; // T4: sessão deste fluxo já passou pelo gate
      const data = await AuthService.signIn(email, password);
      await AuthService.recordLoginAttempt(email, true);

      // A.16.75: o helper logSecurityEvent existia sem nenhum chamador, entao
      // login bem-sucedido nunca aparecia no painel de seguranca. Nao bloqueia
      // o entrar: a trilha e' best-effort.
      void logSecurityEvent('login_success', 'info', { origem: 'senha' }).catch(() => {});

      if (data.user) {
        // NÃO chamamos setSession/setUser/fetchUserData aqui — onAuthStateChange
        // dispara SIGNED_IN logo após signIn e é a única fonte de verdade.
        // Isso evita double-fetch de profile/role.

        // Verificação de dispositivo em background (não bloqueia o login)
        (async () => {
          try {
            const { data: profileData } = await supabase
              .from('profiles')
              .select('full_name')
              .eq('id', data.user.id)
              .maybeSingle();

            const result = await checkDevice(
              data.user.id,
              data.user.email || email,
              profileData?.full_name || undefined
            );

            if (result.isNewDevice) {
              toast.info('Novo dispositivo detectado', {
                description: 'Um email de alerta foi enviado para sua caixa de entrada.',
                duration: 5000,
              });
            }
          } catch (e) {
            logger.warn('Erro ao verificar dispositivo (em background)', e, 'AuthProvider');
          }
        })();
      }

      return { error: null };
    } catch (error: unknown) {
          // XP_W: falha no login com senha deixa o marker 'true' e um OAuth
          // posterior pularia o gate. Limpa para o gate valer na proxima sessao.
          passwordSignInRef.current = false;
      // Etapa 058: manda a senha que falhou para a funcao conferir no Supabase
      // Auth que ela e mesmo invalida antes de contar a tentativa.
      const result = await AuthService.recordLoginAttempt(email, false, password);

      // A.16.75: falha de login vira evento de seguranca com a contagem de
      // tentativas restantes — e' o sinal de forca bruta no painel.
      void logSecurityEvent(
        'login_failed',
        result.locked ? 'error' : 'warning',
        { origem: 'senha', bloqueada: !!result.locked, tentativas_restantes: result.attempts_remaining ?? null },
      ).catch(() => {});

      if (result.locked) {
        const lockoutError = new LockoutError(
          result.message || `Conta bloqueada por ${result.lockout_minutes} minuto(s)`,
          { lockoutMinutes: result.lockout_minutes || 0 }
        );
        return { error: lockoutError };
      }

      if (result.attempts_remaining !== undefined && result.attempts_remaining <= 2) {
        toast.warning(`Atenção: ${result.attempts_remaining} tentativa(s) restante(s)`, {
          description: 'Após 5 tentativas falhas, sua conta será bloqueada temporariamente.',
          duration: 5000,
        });
      }

      return { error: error instanceof Error ? error : new Error('Falha inesperada ao autenticar') };
    }
  };

  const avisarSaidaEmOutraAba = () => {
    if (avisoDeSaidaRef.current) return;
    avisoDeSaidaRef.current = true;
    toast.info('Sessão encerrada em outra aba', {
      description: 'Esta janela foi desconectada porque a sessão foi encerrada em outra aba do navegador.',
      duration: 8000,
    });
  };

  const signOut = async () => {
    authRequestSeqRef.current += 1;
    // A.15.9: as outras abas perdem a sessao de qualquer forma (localStorage
    // compartilhado); o aviso permite explicar o motivo em vez de a tela
    // simplesmente voltar para o login.
    publicarSaidaDeSessao();
    // A limpeza do cache (React Query), do IndexedDB e dos rascunhos acontece
    // no evento SIGNED_OUT, por onde TODAS as saídas passam — mantê-la aqui
    // deixava as outras saídas sem limpeza.
    await AuthService.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setRole(null);
  };

  // Memoizado: evita re-render em cascata de todos os consumidores quando
  // o AuthProvider re-renderiza sem mudança real de estado relevante.
  // Releitura sob demanda: a rota chama isto quando a falha de papel é
  // exibida, em vez de derrubar a pessoa para a home (etapa 095).
  const refetchUserData = useCallback(async () => {
    if (!currentUserIdRef.current) return;
    setRoleLoadFailed(false);
    await fetchUserData(currentUserIdRef.current, ++authRequestSeqRef.current);
  }, []);

  const value = useMemo<AuthContextType>(() => ({
    user,
    session,
    profile,
    role,
    roleLoadFailed,
    refetchUserData,
    isLoading,
    signIn,
    signOut,
    isCoordinator: role === 'coordinator' || role === 'admin',
    isOperator: role === 'operator',
    isManager: role === 'manager',
    isAdmin: role === 'admin',
  }), [user, session, profile, role, roleLoadFailed, refetchUserData, isLoading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
