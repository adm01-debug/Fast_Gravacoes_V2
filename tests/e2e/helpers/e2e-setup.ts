/**
 * Etapa 39/e2e — utilitários compartilhados para specs E2E.
 *
 * O usuário E2E (e2e-ci@fastgravacoes.local) possui os papéis operator E
 * coordinator. Specs que testam páginas restritas a coordinator/manager
 * devem funcionar com este usuário.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { E2E_EMAIL, E2E_PASSWORD, E2E_TOTP_SECRET } from './credentials';
import { generateTotpCode } from './totp';

/** Sessão do login único da execução (tokens: fica em test-results/, ignorado). */
export const ARQUIVO_SESSAO = 'test-results/.auth/sessao.json';

/**
 * Deixa a página logada em "/". O login pela tela acontece UMA vez por execução
 * (auth.setup.ts); aqui a sessão é só reposta. É `sessionStorage`
 * (integrations/supabase/client.ts), que o `storageState` do Playwright não
 * guarda. Sem sessão salva, ou perto de vencer, faz o login pela tela.
 */
export async function login(page: Page, arquivo = ARQUIVO_SESSAO): Promise<void> {
  const sessao = lerSessao(arquivo);
  if (!sessao) {
    await loginNaTela(page);
    await salvarSessao(page, arquivo);
    return;
  }
  // Uma vez por aba: depois de um logout, recarregar não pode logar de novo.
  await page.addInitScript((itens: Record<string, string>) => {
    if (sessionStorage.getItem('e2e-sessao-reposta')) return;
    for (const [chave, valor] of Object.entries(itens)) sessionStorage.setItem(chave, valor);
    sessionStorage.setItem('e2e-sessao-reposta', '1');
  }, sessao);
  await page.goto('/');
  await expect(
    page.locator('#main-content-scroll'),
    'A sessão do login único não abriu o sistema (expirada ou encerrada no servidor).',
  ).toBeAttached({ timeout: 20_000 });
}

function lerSessao(arquivo: string): Record<string, string> | null {
  if (!existsSync(arquivo)) return null;
  const itens = JSON.parse(readFileSync(arquivo, 'utf8')) as Record<string, string>;
  const vence = Object.entries(itens).find(([chave]) => chave.endsWith('-auth-token'));
  const expiraEm = vence ? (JSON.parse(vence[1]) as { expires_at?: number }).expires_at ?? 0 : 0;
  return expiraEm - Date.now() / 1000 > 300 ? itens : null;
}

export async function salvarSessao(page: Page, arquivo = ARQUIVO_SESSAO): Promise<void> {
  const itens = await page.evaluate(() => Object.fromEntries(
    Object.entries(sessionStorage).filter(([chave]) => chave.startsWith('sb-')),
  ));
  if (Object.keys(itens).length === 0) {
    throw new Error('Login E2E concluiu sem sessão em sessionStorage.');
  }
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, JSON.stringify(itens));
}

/**
 * Login pela tela — preenche e-mail/senha e, se a conta tiver MFA ativo
 * (coordinator exige — ver MFALoginVerification.tsx), responde o desafio TOTP
 * a partir de E2E_TOTP_SECRET antes de considerar o login concluído.
 */
export async function loginNaTela(page: Page): Promise<void> {
  await page.goto('/auth');

  // O sinal de fim da tentativa é o que a tela mostra: o desafio, a saída de
  // /auth ou o aviso de bloqueio. NÃO é o botão de submit: na tela do desafio
  // ele nasce desabilitado (código vazio), e esperar por ele derrubou a suíte
  // inteira (E129).
  const mfaInput = page.locator('#mfa-code');
  const bloqueio = page.getByText(/nenhum aplicativo autenticador está ativo|consultar os fatores de segurança/);
  type Sinal = 'mfa' | 'dentro' | 'bloqueado' | 'nada';
  let sinal: Sinal = 'nada';

  const esperarSinal = async (timeout: number): Promise<void> => {
    await expect.poll(async () => {
      if (await mfaInput.isVisible()) sinal = 'mfa';
      else if (await bloqueio.isVisible()) sinal = 'bloqueado';
      else if (!new URL(page.url()).pathname.startsWith('/auth')) sinal = 'dentro';
      return sinal;
    }, { timeout }).not.toBe('nada').catch(() => undefined);
  };

  const enviar = async (): Promise<void> => {
    await page.fill('#login-email', E2E_EMAIL, { timeout: 10_000 });
    await page.fill('#login-password', E2E_PASSWORD, { timeout: 10_000 });
    await page.click('form button[type="submit"]', { timeout: 10_000 });
  };

  await enviar();
  await esperarSinal(20_000);
  // Latência do Auth pode engolir o primeiro envio: só reenvia se o formulário
  // voltou a aceitar envio (a tentativa terminou sem nenhum dos sinais).
  if (sinal === 'nada' && await page.locator('#login-email').isVisible()
    && await page.locator('form button[type="submit"]').isEnabled()) {
    await enviar();
    await esperarSinal(20_000);
  }

  const resultado = sinal as Sinal;
  if (resultado === 'bloqueado' || resultado === 'nada') {
    const aviso = resultado === 'bloqueado'
      ? await bloqueio.textContent()
      : await page.locator('[data-sonner-toast], [role="alert"], .text-destructive').first()
        .textContent({ timeout: 1_000 }).catch(() => null);
    throw new Error(
      `Login E2E não concluiu: nem segundo fator nem saída de /auth. A tela mostrou: ${aviso?.trim() || 'nada'}`,
    );
  }

  if (resultado === 'mfa') {
    if (!E2E_TOTP_SECRET) {
      throw new Error('Conta E2E exige MFA mas E2E_TOTP_SECRET não está definido.');
    }
    // MFALoginVerification.tsx engole erro de verify() num toast e não navega —
    // se challenge()+verify() (2 round-trips sequenciais) atravessar a virada da
    // janela de 30s do TOTP (mais provável sob --workers=2 com latência de CI), o
    // código gerado fica inválido e a navegação nunca ocorre. Retry com código
    // recém-gerado em vez de só esperar mais é a correção da causa raiz.
    let mfaOk = false;
    for (let attempt = 1; attempt <= 3 && !mfaOk; attempt++) {
      await mfaInput.fill(generateTotpCode(E2E_TOTP_SECRET));
      await page.click('form button[type="submit"]', { timeout: 10_000 });
      mfaOk = await page
        .waitForURL(url => !url.pathname.startsWith('/auth'), { timeout: 10_000 })
        .then(() => true)
        .catch(() => false);
    }
    if (!mfaOk) {
      throw new Error('Falha ao completar desafio MFA após 3 tentativas de código TOTP.');
    }
  }
}

/**
 * Fecha qualquer overlay/modal que possa interceptar cliques.
 */
export async function dismissOverlays(page: Page): Promise<void> {
  const overlay = page.locator('[aria-label="Fechar tour"]');
  if (await overlay.isVisible({ timeout: 1000 }).catch(() => false)) {
    await overlay.click().catch(() => {});
  }
}

/** Sinais de negação de acesso que a aplicação mostra. */
const PADRAO_NEGACAO = /acesso negado|sem permiss[ãa]o|sem acesso a esta [áa]rea|forbidden|acesso restrito/i;

/**
 * Etapa 211 — o conteúdo TEM de aparecer, e a negação NÃO.
 *
 * Antes existia `expectContentOrDenied`, que aceitava os dois resultados e
 * devolvia `true/false` para o spec decidir se seguia. Com isso, se a conta de
 * teste perdesse a permissão — ou se uma regra de acesso quebrasse — a suíte
 * continuava verde, exatamente o cenário que ela deveria denunciar.
 *
 * Aqui a negação é falha. A conta padrão da suíte tem os papéis operator E
 * coordinator (ver cabeçalho deste arquivo e `credentials.ts`), e coordinator
 * alcança toda rota protegida da aplicação: sob este login, "acesso negado" não
 * é um resultado legítimo em nenhuma das telas exercitadas.
 *
 * Escopado a <main> (id="main-content-scroll" em MainLayout.tsx) porque a
 * sidebar sempre visível traz os mesmos rótulos das rotas (ex.: "Kanban",
 * "Operadores") e faria o match passar com a página real quebrada.
 */
export async function expectContent(page: Page, contentPattern: RegExp): Promise<void> {
  const content = page.locator('main').getByText(contentPattern).first();
  await expect(content).toBeVisible({ timeout: 15000 });
  // "Acesso restrito" é o toast de ProtectedRoute quando o papel não tem
  // allowedRoles; ele redireciona em vez de renderizar a rota, então o toast é
  // o único sinal nesse caso — e sua presença aqui significa teste inválido.
  await expect(page.getByText(PADRAO_NEGACAO).first()).toBeHidden();
}

/**
 * O oposto: a negação TEM de aparecer. Para o caso em que a conta usada não
 * deve alcançar a tela (etapa 211). Não existe variante que aceite os dois.
 */
export async function expectDenied(page: Page): Promise<void> {
  await expect(page.getByText(PADRAO_NEGACAO).first()).toBeVisible({ timeout: 15000 });
}

/**
 * A.22.37: com um formulário sujo aberto, tentar sair (Alt+H, o mesmo caminho
 * dos atalhos) abre a confirmação, e "Continuar editando" mantém tela e dados.
 */
export async function expectDirtyGuard(page: Page, campo: Locator): Promise<void> {
  const valor = await campo.inputValue();
  const url = page.url();
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', altKey: true, bubbles: true }));
  });
  const confirmacao = page.getByRole('alertdialog');
  await expect(confirmacao).toContainText('Descartar alterações não salvas?');
  await confirmacao.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(confirmacao).toHaveCount(0);
  expect(page.url()).toBe(url);
  await expect(campo).toHaveValue(valor);
}

/**
 * Para os testes que clicam em "Sair": sessão própria (login pela tela) e o
 * pedido de logout reduzido a `scope=local`. O padrão do app é global e
 * encerraria no servidor a sessão que o restante da execução reaproveita.
 */
export async function loginParaSair(page: Page): Promise<void> {
  await page.route('**/auth/v1/logout*', (route) => {
    const url = new URL(route.request().url());
    url.searchParams.set('scope', 'local');
    return route.fallback({ url: url.toString() });
  });
  await loginNaTela(page);
}
