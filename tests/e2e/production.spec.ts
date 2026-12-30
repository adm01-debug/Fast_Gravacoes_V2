import { test, expect } from '@playwright/test';
import { expectContent, login } from './helpers/e2e-setup';

test.describe('Production and Jobs Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Login — todas as rotas deste spec (/kanban, /new-job, /oee,
    // /operator-productivity) são protegidas; sem isso, toda navegação
    // cai em /auth antes de qualquer asserção rodar.
    await login(page);
  });

  test('should navigate to Kanban and verify jobs', async ({ page }) => {
    await page.goto('/kanban');
    await expect(page).toHaveURL(/.*kanban/);
    await expectContent(page, /Pendente|Em Produ[çc][ãa]o|Kanban/i);
  });

  test('should create a new job', async ({ page }) => {
    await page.goto('/new-job');

    // isVisible({timeout}) não faz polling de verdade — /new-job é lazy
    // (Suspense), então checar hasForm no instante errado dava falso negativo
    // mesmo para papel autorizado. expect.poll refaz os dois lados até um
    // aparecer (form pronto OU negação de acesso).
    let hasForm = false;
    let isDenied = false;
    await expect.poll(async () => {
      hasForm = await page.locator('input[name="order_number"]').isVisible();
      isDenied = await page.getByText(/acesso negado|sem permiss[ãa]o|acesso restrito/i).first().isVisible();
      return hasForm || isDenied;
    }, { timeout: 10_000 }).toBe(true);

    // Etapa 211: /new-job é coordinator/manager (AppRoutes.tsx:207) e a conta
    // da suíte tem coordinator ativo, então o formulário TEM de aparecer.
    // Antes, negação encerrava o teste como sucesso: se a permissão quebrasse,
    // a suíte ficava verde e ninguém descobria que não dá mais para criar OS.
    expect(hasForm, 'coordinator deveria alcançar /new-job; negação aqui é regressão de permissão').toBe(true);
    expect(isDenied).toBe(false);

    await page.fill('input[name="order_number"]', `ORD-${Date.now()}`);
    await page.fill('input[name="client"]', 'Test Client');
    await page.fill('input[name="product"]', 'Test Product');
    await page.fill('input[name="quantity"]', '1000');

    await page.click('button[role="combobox"]:has-text("Selecione a técnica")');
    await page.click('role=option >> nth=0');

    // Avança para a etapa 2 (agendamento) — o submit só existe lá desde que o
    // form virou wizard.
    // Avança até a última etapa do wizard (o form ganhou a etapa de revisão;
    // o submit com type="submit" só existe na última). Loop limitado para não
    // mascarar um wizard quebrado.
    for (let i = 0; i < 4; i += 1) {
      if (await page.locator('button[type="submit"]').isVisible().catch(() => false)) break;
      const next = page.getByRole('button', { name: /^Próximo$/ });
      await next.click();
      await page.waitForTimeout(300);
    }

    // Não submete de verdade: o CI roda contra a mesma instância Supabase usada
    // em produção (VITE_SUPABASE_URL), e um submit real insere um job de teste
    // sem teardown a cada run/retry. Confirma que o form aceitou os dados e
    // liberou o envio, sem executar o insert.
    await expect(page.locator('button[type="submit"]')).toBeEnabled();
  });

  test('should verify OEE Dashboard', async ({ page }) => {
    await page.goto('/oee');
    await expect(page).toHaveURL(/.*oee/);
    await expectContent(page, /Disponibilidade|Performance|Qualidade|OEE/i);
  });

  test('should verify Operators Productivity', async ({ page }) => {
    await page.goto('/operator-productivity');
    await expectContent(page, /Produtividade dos Operadores|Operadores/i);
  });
});
