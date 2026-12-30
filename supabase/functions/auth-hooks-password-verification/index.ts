// Supabase Auth Hook: password_verification_attempt (etapa 231).
//
// Sem este hook, o bloqueio de conta só vale para quem passa pelo aplicativo:
// um cliente que chame `POST /auth/v1/token` direto entra numa conta travada.
// O hook roda dentro do servidor de autenticação, antes de emitir o token.
// A regra (e o que ela não cobre) está em `_shared/authHookSenha.ts`.
//
// Contrato: 200 + `{"decision":"continue"|"reject"}`.
// Docs: https://supabase.com/docs/guides/auth/auth-hooks/password-verification-hook

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { getOrCreateRequestId } from '../_shared/logger.ts';
import { lerHeadersAssinatura, verificarAssinaturaAuthHook } from '../_shared/authHookSignature.ts';
import { decidirTentativaDeSenha } from '../_shared/authHookSenha.ts';

function responder(corpo: unknown, requestId: string) {
  return new Response(JSON.stringify(corpo), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'x-request-id': requestId },
  });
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

  let payload: unknown;
  try {
    payload = JSON.parse(corpo);
  } catch {
    console.error(`[${requestId}] auth-hook: corpo inválido`);
    return new Response('Bad Request', { status: 400 });
  }

  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const decisao = await decidirTentativaDeSenha(payload, {
      emailDoUsuario: async (userId) => {
        const { data, error } = await supabase.auth.admin.getUserById(userId);
        if (error) throw error;
        return data.user?.email ?? null;
      },
      travadaAte: async (email) => {
        const { data, error } = await supabase
          .from('login_lockouts')
          .select('locked_until')
          .eq('identifier', email)
          .eq('identifier_type', 'email')
          .maybeSingle();
        if (error) throw error;
        return data?.locked_until ?? null;
      },
    });
    return responder(decisao, requestId);
  } catch (err) {
    console.error(`[${requestId}] auth-hook: falha ao consultar o bloqueio`, err);
    // Falha de infra não pode virar bloqueio total de login; o bloqueio
    // continua ativo no aplicativo.
    return responder({ decision: 'continue' }, requestId);
  }
});
