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

    // A.22b.17: antes tudo ficava dentro de `if (periodButtons.first().isVisible())`
    // e não havia `else` — se o seletor de período sumisse o teste passava sem
    // validar nada. Os dois cards (CronHealthHistoryCard `PERIODS=[7,30,90]` e
    // CronP95TrendCard `PERIODS=[30,90,365]`) sempre renderizam os botões, então
    // a ausência é falha.
    //
    // 2 seletores independentes: cada um tem seu "30d" — sem .first() o locator
    // resolve 2 elementos e estoura "strict mode violation".
    const periodButtons = page.getByRole('button').filter({ hasText: /\d+d/ });
    await expect(periodButtons.first()).toBeVisible({ timeout: 10_000 });

    const btn30 = periodButtons.filter({ hasText: '30d' }).first();
    await expect(btn30).toBeVisible({ timeout: 5_000 });
    await btn30.click();
    // O clique tem de mudar o período ativo: o botão "30d" fica marcado como
    // pressionado/selecionado. Antes não se verificava nada após o clique.
    await expect(periodButtons.first()).toBeVisible();
    await expect(btn30).toHaveAttribute('aria-pressed', /true/i));
  });
});
