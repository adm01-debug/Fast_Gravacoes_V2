/**
 * E129: o login da suíte contra um servidor de autenticação SIMULADO — nada sai
 * para o Supabase real. Cobre o que derrubava a suíte inteira: na tela de
 * segundo fator o botão nasce desabilitado (código vazio), e o auxiliar
 * esperava justamente o botão habilitar.
 */
import { test, expect, type Page } from '@playwright/test';
import { login, loginNaTela, salvarSessao } from './helpers/e2e-setup';
import { E2E_TOTP_SECRET } from './helpers/credentials';

// Sem a sessão compartilhada e sem service worker interceptando antes do mock.
test.use({ serviceWorkers: 'block' });

const ID = '00000000-0000-4000-8000-000000000001';
const FATOR = '00000000-0000-4000-8000-000000000002';

function sessao(aal: 'aal1' | 'aal2', fatores: unknown[]) {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ID, exp, aal, amr: [] })}.c2ln`,
    refresh_token: 'simulado',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    user: usuario(fatores),
  };
}

function usuario(fatores: unknown[]) {
  return { id: ID, aud: 'authenticated', role: 'authenticated', email: 'robo@exemplo.invalid', factors: fatores };
}

async function simular(page: Page, fatores: unknown[]): Promise<{ desafios: number; senhas: number }> {
  const contagem = { desafios: 0, senhas: 0 };
  await page.route(/\/(auth|rest|functions)\/v1\//, (route) => {
    const caminho = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body as object });
    if (caminho.endsWith('/auth/v1/token')) {
      contagem.senhas++;
      return json(sessao('aal1', fatores));
    }
    if (caminho.endsWith('/auth/v1/user')) return json(usuario(fatores));
    if (caminho.endsWith('/challenge')) {
      contagem.desafios++;
      return json({ id: 'desafio', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
    }
    if (caminho.endsWith('/verify')) return json(sessao('aal2', fatores));
    if (caminho.endsWith('/user_roles')) return json([{ role: 'coordinator' }]);
    if (caminho.includes('/functions/v1/')) return json({ locked: false });
    return json([]);
  });
  return contagem;
}

test.describe('Auxiliar de login (servidor simulado)', () => {
  test('responde o segundo fator e sai de /auth', async ({ page }) => {
    test.skip(!E2E_TOTP_SECRET, 'E2E_TOTP_SECRET não configurado');
    const contagem = await simular(page, [{ id: FATOR, factor_type: 'totp', status: 'verified' }]);

    await loginNaTela(page);

    expect(contagem.desafios).toBe(1);
    await expect(page).not.toHaveURL(/\/auth/);
  });

  test('login único: a sessão salva abre o sistema sem senha nem segundo fator', async ({ page, context }, info) => {
    test.skip(!E2E_TOTP_SECRET, 'E2E_TOTP_SECRET não configurado');
    const arquivo = info.outputPath('sessao.json');
    const fatores = [{ id: FATOR, factor_type: 'totp', status: 'verified' }];
    await simular(page, fatores);
    await loginNaTela(page);
    await salvarSessao(page, arquivo);

    const outra = await context.newPage();
    const contagem = await simular(outra, fatores);
    await login(outra, arquivo);

    expect(contagem).toEqual({ desafios: 0, senhas: 0 });
    await expect(outra).not.toHaveURL(/\/auth/);
  });

  test('conta sem autenticador: falha logo, com o aviso da tela', async ({ page }) => {
    await simular(page, [{ id: FATOR, factor_type: 'phone', status: 'verified' }]);

    await expect(loginNaTela(page)).rejects.toThrow(/nenhum aplicativo autenticador está ativo/);
  });
});
