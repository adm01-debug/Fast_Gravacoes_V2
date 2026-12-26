// AT.26: quem pode disparar o resumo diário. A sessão é injetada (offline).
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import type { UserClient } from './auth.ts';
import { autorizarResumo } from '../daily-maintenance-summary/acesso.ts';

const OPTS = { supabaseUrl: 'http://supabase.test', supabaseAnonKey: 'anon', corsHeaders: {} };
const CRON = 'segredo-do-cron';

function sessao(papeis: string[] | null): { createUserClient: () => UserClient } {
  return {
    createUserClient: () => ({
      auth: {
        getUser: () => Promise.resolve({ data: { user: papeis === null ? null : { id: 'u-1' } } }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => Promise.resolve({ data: (papeis ?? []).map((role) => ({ role })), error: null }),
          }),
        }),
      }),
    }),
  };
}

async function chamar(headers: Record<string, string>, papeis: string[] | null) {
  const anterior = Deno.env.get('CRON_SECRET');
  Deno.env.set('CRON_SECRET', CRON);
  try {
    const req = new Request('http://fn.test/daily-maintenance-summary', { method: 'POST', headers });
    const res = await autorizarResumo(req, OPTS, sessao(papeis));
    const code = res ? (await res.json()) : null;
    return { status: res?.status ?? 200, code: code?.error?.code ?? code?.error ?? null };
  } finally {
    if (anterior === undefined) Deno.env.delete('CRON_SECRET');
    else Deno.env.set('CRON_SECRET', anterior);
  }
}

Deno.test('resumo diário: cron passa pelo header x-cron-secret ou pelo Bearer', async () => {
  assertEquals((await chamar({ 'x-cron-secret': CRON }, null)).status, 200);
  assertEquals((await chamar({ Authorization: `Bearer ${CRON}` }, null)).status, 200);
  // Padrão dos jobs: Bearer que não é de usuário + x-cron-secret.
  assertEquals(
    (await chamar({ Authorization: 'Bearer service-role', 'x-cron-secret': CRON }, null)).status,
    200,
  );
});

Deno.test('resumo diário: todo papel que abre a tela continua passando', async () => {
  for (const papel of ['admin', 'manager', 'coordinator', 'operator']) {
    assertEquals((await chamar({ Authorization: 'Bearer jwt' }, [papel])).status, 200, papel);
  }
});

Deno.test('resumo diário: usuário sem papel ativo recebe 403', async () => {
  assertEquals(await chamar({ Authorization: 'Bearer jwt' }, []), { status: 403, code: 'FORBIDDEN' });
});

Deno.test('resumo diário: sem credencial, sessão inválida ou segredo errado recebe 401', async () => {
  assertEquals((await chamar({}, ['admin'])).status, 401);
  assertEquals((await chamar({ Authorization: 'Bearer jwt' }, null)).status, 401);
  assertEquals((await chamar({ 'x-cron-secret': 'errado' }, ['admin'])).status, 401);
});
