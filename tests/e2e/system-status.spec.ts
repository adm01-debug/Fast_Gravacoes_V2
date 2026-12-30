import { test, expect } from '@playwright/test';
import { login } from './helpers/e2e-setup';

/**
 * Cobre a página consolidada de status interno (`/status`) e o painel
 * de monitoramento (`/admin/monitoring`). Os testes validam estrutura e
 * ausência de estados de erro fatais — não dependem de dados reais de cron.
 */
test.describe('Status do sistema', () => {
  test.beforeEach(async ({ page }) => {
    // Login para /admin/monitoring (rota protegida)
    await login(page);
  });

  test('renderiza o painel consolidado com os agregados', async ({ page }) => {
    await page.goto('/status');

    // Etapa 211: /status não restringe papel (AppRoutes.tsx), então negação
    // aqui é falha — antes o teste aceitava as duas coisas.
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/acesso negado|sem permiss/i).first()).toBeHidden();

    // Estado geral OU mensagem de indisponibilidade (dados podem estar vazios)
    const estadoGeral = page.getByText(/Estado geral|Sa[úu]de/i).first();
    const indisponivel = page.getByText(/N[ãa]o foi poss[íi]vel|indispon[íi]vel/i).first();
    await expect(estadoGeral.or(indisponivel).first()).toBeVisible({ timeout: 15000 });
  });

  test('não expõe detalhes de erro interno', async ({ page }) => {
    await page.goto('/status');
    await expect(page.locator('body')).not.toContainText('return_message');
    await expect(page.locator('body')).not.toContainText('ERRCODE');
  });

  test('painel de monitoramento exibe tendência das rotinas', async ({ page }) => {
    await page.goto('/admin/monitoring');

    // Etapa 211: /admin/monitoring é coordinator/manager (AppRoutes.tsx) e a
    // conta da suíte tem coordinator — negação é falha. O comentário antigo
    // dizia "dependendo do papel do usuário E2E", mas o papel é conhecido.
    await expect(page.locator('h1, h2, h3').first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/acesso negado|sem permiss/i).first()).toBeHidden();

    const periodButtons = page.getByRole('button').filter({ hasText: /\d+d/ });
    if (await periodButtons.first().isVisible({ timeout: 3000 }).catch(() => false)) {
      // /admin/monitoring tem 2 seletores de período independentes
      // (CronHealthHistoryCard e CronP95TrendCard), cada um com seu botão
      // "30d" — sem .first() o locator resolve a 2 elementos e
      // isVisible()/click() estouram "strict mode violation".
      const btn30 = periodButtons.filter({ hasText: '30d' }).first();
      if (await btn30.isVisible()) await btn30.click();
      await expect(periodButtons.first()).toBeVisible();
    }
  });
});
