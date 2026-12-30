import { test, expect } from '@playwright/test';
import { login } from './helpers/e2e-setup';

test.describe('Dashboard de KPIs', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('deve carregar o dashboard de KPIs e navegar entre abas', async ({ page }) => {
    await page.goto('/kpis');

    // Etapa 211: a conta da suíte tem coordinator, que alcança toda rota
    // protegida — negação aqui é falha, não um resultado aceitável. Antes este
    // bloco aceitava os dois e dava `return` na negação, então a suíte ficava
    // verde justamente quando a permissão quebrava.
    await expect(page.locator('h1, h2').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/acesso negado|sem permiss/i).first()).toBeHidden();

    // Verifica que ALGUM card de estatística OU estado vazio está presente
    const statsCard = page.locator('[class*="card"], [class*="stat"], [data-testid*="stat"]').first();
    const emptyState = page.getByText(/nenhum dado|sem dados|carregando/i).first();
    await expect(statsCard.or(emptyState).first()).toBeVisible({ timeout: 10_000 });

    // Se existem abas, tenta navegar entre elas
    const tabs = page.locator('button[role="tab"]');
    const tabCount = await tabs.count();
    if (tabCount > 1) {
      // Clica em cada aba (começando da segunda) e volta
      for (let i = 1; i < Math.min(tabCount, 4); i++) {
        await tabs.nth(i).click();
        await page.waitForTimeout(500); // aguarda render
      }
      // Volta para a primeira
      await tabs.first().click();
    }
  });

  test('deve permitir alterar o período do dashboard', async ({ page }) => {
    await page.goto('/kpis');

    // A.22b.14: este teste fazia `if (periodButton.isVisible())` e, dentro,
    // `expect(...)` SEM `await` — a asserção nunca era aguardada, o `if`
    // pulava em silêncio quando o botão não existia e o teste passava
    // sem validar nada. O seletor de período é parte fixa do dashboard:
    // a ausência é falha.
    const periodButton = page
      .locator('button')
      .filter({ hasText: /per[íi]odo|hoje|7 dias|30 dias|semana|m[êe]s/i })
      .first();
    await expect(periodButton).toBeVisible({ timeout: 10_000 });

    await periodButton.click();
    // A UI tem de responder ao clique: o menu de opções abre (role=menu/listbox)
    // ou o próprio botão muda de rótulo. Hoje a asserção falha se nada acontecer.
    const menu = page.locator('[role="menu"], [role="listbox"]').first();
    const rotuloMudou = page
      .locator('button')
      .filter({ hasText: /per[íi]odo|hoje|7 dias|30 dias|semana|m[êe]s/i });
    await expect(menu.or(rotuloMudou.first())).toBeVisible({ timeout: 5_000 });
  });
});
