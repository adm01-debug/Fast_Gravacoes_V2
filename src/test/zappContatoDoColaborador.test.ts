/**
 * O aviso individual por WhatsApp precisa do contato do colaborador.
 * `public.profiles` não tem coluna `email` (o endereço vive em `auth.users`),
 * então o cliente abaixo responde como a produção: ler `profiles.email` dá erro
 * 42703 e só `auth.admin.getUserById` devolve o endereço.
 */
import { describe, expect, it, vi } from 'vitest';

// Caminho em variável: o módulo é código Deno e um import literal o levaria para
// o `tsc` do app, que não conhece o global `Deno`.
const MODULO = '../../supabase/functions/_shared/zapp-send';

type Enviar = (
  cliente: unknown,
  aviso: { userIds: string[]; titulo: string; corpo: string; requestId: string },
  opcoes: { env: (nome: string) => string | undefined; fetcher: typeof fetch },
) => Promise<unknown>;

function clienteComoEmProducao(emails: Record<string, string>) {
  return {
    from: () => ({
      select: () => ({
        in: () =>
          Promise.resolve({
            data: null,
            error: { code: '42703', message: 'column profiles.email does not exist' },
          }),
      }),
    }),
    auth: {
      admin: {
        getUserById: (id: string) =>
          Promise.resolve(
            emails[id]
              ? { data: { user: { email: emails[id] } }, error: null }
              : { data: { user: null }, error: new Error('User not found') },
          ),
      },
    },
  };
}

const AMBIENTE: Record<string, string> = {
  ZAPP_API_URL: 'https://zapp.test',
  ZAPP_API_KEY: 'chave',
};
const env = (nome: string) => AMBIENTE[nome];

describe('aviso por WhatsApp a colaborador', () => {
  it('envia ao e-mail de auth.users e um usuário ilegível não derruba os outros', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const destinatarios: unknown[] = [];
    const fetcher = ((_url: string, init: RequestInit) => {
      destinatarios.push(...JSON.parse(String(init.body)).recipients);
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    }) as unknown as typeof fetch;

    const { enviarAvisoAColaboradores } = (await import(/* @vite-ignore */ MODULO)) as {
      enviarAvisoAColaboradores: Enviar;
    };
    const resultado = await enviarAvisoAColaboradores(
      clienteComoEmProducao({ u1: ' Ana@Exemplo.com.br ', u3: 'bia@exemplo.com.br' }),
      { userIds: ['u1', 'u2', 'u3'], titulo: 't', corpo: 'c', requestId: 'alerta-1' },
      { env, fetcher },
    );

    expect(destinatarios).toEqual([
      { email: 'ana@exemplo.com.br' },
      { email: 'bia@exemplo.com.br' },
    ]);
    expect(resultado).toEqual({ ligado: true, enviados: 2, falhas: 0, semTelefone: 1 });
  });
});
