/**
 * Etapa 39/e2e — utilitários compartilhados para specs E2E.
 *
 * O usuário E2E (e2e-ci@fastgravacoes.local) possui os papéis operator E
 * coordinator. Specs que testam páginas restritas a coordinator/manager
 * devem funcionar com este usuário.
 */

import { expect, type Locator, type Page } from '@playwright/test';
import { E2E_EMAIL, E2E_PASSWORD, E2E_TOTP_SECRET } from './credentials';
import { generateTotpCode } from './totp';

/**
 * Login padrão da suíte E2E — preenche e-mail/senha e, se a conta tiver MFA
 * ativo (coordinator exige — ver MFALoginVerification.tsx), responde o
 * desafio TOTP automaticamente a partir de E2E_TOTP_SECRET antes de
 * considerar o login concluído.
 */
export async function login(page: Page): Promise<void> {
  await page.goto('/auth');
  await page.fill('#login-email', E2E_EMAIL);
  await page.fill('#login-password', E2E_PASSWORD);
  await page.click('button[type="submit"]');

  // AuthPage.tsx só decide entre navegar direto ou mostrar a tela de MFA
  // depois de um efeito assíncrono (getAuthenticatorAssuranceLevel +
  // listFactors) que roda após o signInWithPassword resolver — e só sai da
  // tela de login quando o AuthProvider termina de carregar perfil e papel
  // (USER_DATA_TIMEOUT_MS, 6 s). Durante toda essa espera o formulário segue
  // na tela com o botão de submit DESABILITADO (isLoading de
  // AuthLoginForm.tsx). Por isso o sinal de "login em andamento" é o botão
  // desabilitado: esperar pela URL ou pela tela de MFA era esperar por algo
  // que só aparece no fim, e abortava no meio do carregamento
  // (run 49223367365, navigation.spec.ts "Botão Voltar") reportando
  // "MFA não apareceu e a URL continuou em /auth" com a tela de login normal
  // na frente.
  const mfaInput = page.locator('#mfa-code');
  let isMfaChallenge = false;
  let navigated = false;

  const submit = page.locator('form button[type="submit"]');
  const loginEmAndamento = async (timeout: number): Promise<boolean> => {
    try {
      // Habilitar o botão = a tentativa terminou (sucesso, MFA ou erro).
      await expect(submit).toBeEnabled({ timeout });
      return true;
    } catch {
      return false;
    }
  };

  const waitForAuthSignal = async (timeout: number): Promise<boolean> => {
    try {
      await expect.poll(async () => {
        isMfaChallenge = await mfaInput.isVisible();
        navigated = !page.url().includes('/auth');
        return isMfaChallenge || navigated;
      }, { timeout }).toBe(true);
      return true;
    } catch {
      return false;
    }
  };

  if (!(await loginEmAndamento(30_000)) || !(await waitForAuthSignal(10_000))) {
    // Latência do Auth (ou limite de tentativas do endpoint de token) pode
    // engolir o primeiro envio: nenhum dos dois sinais aparece. Reenviar as
    // credenciais com o formulário ainda na tela resolve a lentidão transitória;
    // se falhar de novo, o erro mostra o que a UI exibiu em vez de um timeout
    // opaco.
    if (page.url().includes('/auth')) {
      await page.fill('#login-email', E2E_EMAIL).catch(() => undefined);
      await page.fill('#login-password', E2E_PASSWORD).catch(() => undefined);
      await page.click('button[type="submit"]').catch(() => undefined);
    }
    if (!(await loginEmAndamento(30_000)) || !(await waitForAuthSignal(10_000))) {
      const uiError = await page
        .locator('[role="alert"], .text-destructive')
        .first()
        .textContent({ timeout: 1_000 })
        .catch(() => null);
      throw new Error(
        `Login E2E não concluiu: MFA não apareceu e a URL continuou em /auth. UI mostrou: ${uiError?.trim() || 'nada'}`,
      );
    }
  }

  if (isMfaChallenge) {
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
      await page.click('button[type="submit"]');
      mfaOk = await page
        .waitForURL(url => !url.pathname.startsWith('/auth'), { timeout: 10_000 })
        .then(() => true)
        .catch(() => false);
    }
    if (!mfaOk) {
      throw new Error('Falha ao completar desafio MFA após 3 tentativas de código TOTP.');
    }
  } else if (!navigated) {
    await page.waitForURL(url => !url.pathname.startsWith('/auth'), { timeout: 15_000 });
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
