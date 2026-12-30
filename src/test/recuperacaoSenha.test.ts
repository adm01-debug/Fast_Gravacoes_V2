import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';

/**
 * Etapa 297 (AUT-01) — travar o fluxo de recuperação de senha.
 *
 * Quatro defeitos somados já deixaram esse fluxo quebrado e nada avisou: o
 * link do e-mail apontava para endereço fora da allowlist, a rota não existia,
 * o pedido de reset era aceito de qualquer origem e o retorno caía numa tela
 * que não existe. Corrigir uma vez não impede a próxima mudança de endereço no
 * painel de Auth de quebrar tudo de novo.
 *
 * O teste tem dois lados:
 *   1. código — a rota de retorno (`/reset-password`) está registrada, o pedido
 *      sai com `redirectTo` explícito para ela e existe tela que trata o token;
 *   2. configuração viva — quando a CI tem `SUPABASE_ACCESS_TOKEN` e
 *      `SUPABASE_PROJECT_REF`, lê o `site_url` e a `uri_allow_list` do projeto
 *      e exige que o endereço do próprio sistema esteja na allowlist. Sem as
 *      credenciais esse lado é **pulado com registro no log**, nunca verde
 *      silencioso (mesma regra do gate `RLS Regression`).
 */
const root = path.resolve(__dirname, '../..');
const srcDir = path.join(root, 'src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry)) return [];
    return [full];
  });
}

function ler(rel: string): string {
  return readFileSync(path.join(srcDir, rel), 'utf8');
}

describe('fluxo de recuperação de senha (etapa 297)', () => {
  it('a rota /reset-password está registrada', () => {
    const rotas = ler('routes/AppRoutes.tsx');
    expect(rotas).toMatch(/path="\/reset-password"/);
  });

  it('o pedido de recuperação entra pela solicitação aprovada pelo gestor', () => {
    // A.2.59 (937228844): `AuthService.resetPassword` foi removido DE PROPÓSITO.
    // Trocar a senha passa por `request_password_reset` (RPC) e só a edge
    // `approve-password-reset` manda o e-mail, depois da aprovação. Um envio
    // direto por `resetPasswordForEmail` furava essa aprovação — este teste
    // agora guarda a regra, em vez de exigir o atalho.
    const pagina = ler('pages/AuthPage.tsx');
    expect(pagina).toMatch(/rpc\('request_password_reset'/);

    const auth = ler('features/auth/services/authService.ts');
    expect(auth).not.toMatch(/resetPasswordForEmail\(/);

    // O link de retorno continua saindo com destino explícito, agora na
    // aprovação — é ela quem dispara o e-mail.
    const solicitacoes = ler('components/settings/PasswordResetRequests.tsx');
    const chamada = solicitacoes.match(/redirectUrl:\s*`[^`]*`/);
    expect(chamada).not.toBeNull();
    expect(chamada?.[0]).toMatch(/reset-password/);
  });

  it('existe tela que consome o token da recuperação', () => {
    const pagina = ler('pages/ResetPasswordPage.tsx');
    // O token do Supabase chega no hash; a tela precisa tratar os dois eventos.
    expect(pagina).toMatch(/PASSWORD_RECOVERY|getSession|updateUser/);
  });

  it('aceita também o token de convite, que cai na mesma tela', () => {
    // O convite de usuário feito pelo painel de Auth chega com `type=invite`.
    // Tratar só `recovery` deixava o convidado sem conseguir definir a senha.
    const pagina = ler('pages/ResetPasswordPage.tsx');
    expect(pagina).toMatch(/type === 'invite'/);
  });

  it('nenhum lugar monta o link de recuperação com endereço fixo no código', () => {
    const fixos = sourceFiles(srcDir)
      .flatMap((file) =>
        [...readFileSync(file, 'utf8').matchAll(/https?:\/\/[a-z0-9.-]*vercel\.app[^\s'"`)]*/gi)].map(
          (m) => `${path.relative(root, file)}: ${m[0]}`,
        ),
      )
      .filter((achado) => !achado.includes('// exemplo') && !/test|mock/i.test(achado));

    expect(fixos).toEqual([]);
  });
});

/**
 * Lado da configuração viva: o endereço em que o sistema roda hoje precisa
 * estar na allowlist do Auth, senão o link do e-mail cai em "URL não
 * permitida" e o usuário não consegue trocar a senha.
 *
 * Pulado (não verde) sem `SUPABASE_ACCESS_TOKEN` + `SUPABASE_PROJECT_REF`.
 */
describe.skipIf(!process.env.SUPABASE_ACCESS_TOKEN || !process.env.SUPABASE_PROJECT_REF)(
  'configuração de Auth (etapa 297)',
  () => {
    const ref = process.env.SUPABASE_PROJECT_REF as string;

    async function config(): Promise<{ site_url: string; uri_allow_list: string }> {
      const resposta = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
        headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}` },
      });
      if (!resposta.ok) throw new Error(`management API respondeu ${resposta.status}`);
      return (await resposta.json()) as { site_url: string; uri_allow_list: string };
    }

    it('o site_url do Auth é um endereço HTTPS permitido na lista', async () => {
      const { site_url, uri_allow_list } = await config();
      expect(site_url).toMatch(/^https:\/\//);
      const permite = uri_allow_list
        .split(',')
        .map((u) => u.trim())
        .some((permitido) => {
          if (permitido === site_url) return true;
          // curinga do Supabase: `https://fast-*-gravacoes-v2.vercel.app/**`
          const regex = new RegExp(`^${permitido.replace(/\*/g, '[^/]*').replace(/\/\*\*$/, '(/.*)?$')}$`);
          return regex.test(site_url);
        });
      expect(permite, `site_url ${site_url} fora da allowlist:\n${uri_allow_list}`).toBe(true);
    });

    it('a rota de retorno entra na allowlist do site_url', async () => {
      const { site_url, uri_allow_list } = await config();
      const alvo = new URL('/reset-password', site_url).toString();
      const permite = uri_allow_list
        .split(',')
        .map((u) => u.trim())
        .some((permitido) => {
          const regex = new RegExp(`^${permitido.replace(/\*/g, '[^/]*').replace(/\/\*\*$/, '(/.*)?$')}$`);
          return regex.test(alvo) || regex.test(`${alvo}**`) || permitido.replace(/\/\*\*$/, '') === site_url.replace(/\/$/, '');
        });
      expect(permite, `${alvo} fora da allowlist:\n${uri_allow_list}`).toBe(true);
    });
  },
);