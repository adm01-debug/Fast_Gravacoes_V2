// Supabase Auth Hook: password_verification_attempt (etapa 231).
//
// Sem este hook, `check-login-lockout` só protege quem passa pelo aplicativo:
// um cliente que chame `POST /auth/v1/token` direto recebe a sessão mesmo de
// um IP bloqueado, fora da allowlist ou de um país barrado (F-004, F-005 e
// F-006 — as três pendências com o mesmo bloqueio de origem).
//
// O hook roda DENTRO do servidor de autenticação, antes de emitir o token, e
// delega a decisão ao mesmo gate `check-login-lockout` para não existirem duas
// cópias da regra de negócio.
//
// Contrato do hook: 200 + {} libera; 4xx com `{"error": {"http_code": 403, ...}}`
// rejeita o login e a mensagem volta ao cliente.
// Docs: https://supabase.com/docs/guides/auth/auth-hooks/password-verification-hook

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

import { getOrCreateRequestId } from '../_shared/logger.ts';
import { lerHeadersAssinatura, verificarAssinaturaAuthHook } from '../_shared/authHookSignature.ts';
import {
  type AuthHookPasswordVerificationPayload,
  authHookPasswordVerificationSchema,
} from '../_shared/validation.ts';

function ipDoHook(req: Request, payloadIp?: string | null): string | null {
  // O Supabase envia o IP real do usuário dentro do payload do hook; o
  // x-forwarded-for da requisição é o IP da infraestrutura do Auth, não do
  // cliente. Preferimos sempre o payload.
  if (payloadIp) return payloadIp;
  const forwardedFor = req.headers.get('x-forwarded-for');
  return forwardedFor ? forwardedFor.split(',')[0].trim() : null;
}

function negar(motivo: string, requestId: string) {
  return new Response(
    JSON.stringify({ error: { http_code: 403, message: motivo } }),
    { status: 403, headers: { 'Content-Type': 'application/json', 'x-request-id': requestId } },
  );
}

serve(async (req) => {
  const requestId = getOrCreateRequestId(req);

  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const corpo = await req.text();

  const assinatura = await verificarAssinaturaAuthHook({
    segredo: Deno.env.get('AUTH_HOOK_SECRET'),
    ...lerHeadersAssinatura(req),
    corpo,
  });

  if (!assinatura.ok) {
    // Assinatura inválida = chamada não veio do Supabase. Fail-closed: recusa.
    console.error(`[${requestId}] auth-hook: assinatura rejeitada (${assinatura.motivo})`);
    return new Response('Unauthorized', { status: 401 });
  }

  // O contrato de resposta deste endpoint e do Supabase (200 `{}` libera, 4xx
  // texto puro recusa), por isso ele nao usa `parseOrError` — so o schema. Antes
  // nao havia schema nenhum: `bruto.user ?? bruto` aceitava ate escalar
  // (`"x"`, `42`), `payload.email` saia undefined e o login era LIBERADO com
  // 200 sem nenhum gate consultado. Agora corpo fora do formato e recusado.
  let payload: AuthHookPasswordVerificationPayload;
  try {
    const bruto = JSON.parse(corpo);
    const alvo = (bruto as { user?: unknown })?.user ?? bruto;
    const validado = authHookPasswordVerificationSchema.safeParse(alvo);
    if (!validado.success) {
      console.error(`[${requestId}] auth-hook: payload fora do contrato`);
      return new Response('Bad Request', { status: 400 });
    }
    payload = validado.data;
  } catch {
    console.error(`[${requestId}] auth-hook: corpo inválido`);
    return new Response('Bad Request', { status: 400 });
  }

  const email = payload.email;
  if (!email) {
    // Login por telefone não passa pela allowlist de e-mail; o projeto não usa
    // OTP por SMS, então isso indica payload inesperado e liberamos (o gate de
    // IP por conta própria não depende do e-mail).
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const ip = ipDoHook(req, (payload as { ip_address?: string }).ip_address ?? null);

  try {
    const resposta = await fetch(`${supabaseUrl}/functions/v1/check-login-lockout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        'x-request-id': requestId,
      },
      body: JSON.stringify({ email, action: 'check', ip_address: ip }),
      // Sem teto, um check travado prende o hook de login do Supabase.
      signal: AbortSignal.timeout(5_000),
    });

    if (!resposta.ok) {
      // 429 do rate limit = excesso de tentativas → rejeita (fail-closed).
      if (resposta.status === 429) {
        return negar('Muitas tentativas de login. Tente novamente em instantes.', requestId);
      }
      console.error(`[${requestId}] auth-hook: gate respondeu ${resposta.status}; liberando`);
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }

    const decisao = await resposta.json() as {
      blocked_by_ip?: boolean;
      block_reason?: string | null;
      geo_blocked?: boolean;
      locked?: boolean;
      locked_until?: string | null;
    };

    if (decisao.blocked_by_ip) {
      return negar(decisao.block_reason || 'Acesso bloqueado para esta rede.', requestId);
    }
    if (decisao.geo_blocked) {
      return negar(decisao.block_reason || 'Acesso não permitido a partir desta localização.', requestId);
    }
    if (decisao.locked) {
      return negar('Conta temporariamente bloqueada por excesso de tentativas.', requestId);
    }

    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (err) {
    console.error(`[${requestId}] auth-hook: falha ao consultar o gate`, err);
    // Falha de infra no próprio gate não pode virar bloqueio total de login
    // (o rate limit e o lockout por tentativas continuam ativos na aplicação).
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
});
