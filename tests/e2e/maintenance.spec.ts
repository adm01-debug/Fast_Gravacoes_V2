import { test, expect } from '@playwright/test';
import { login } from './helpers/e2e-setup';

test.describe('Dashboard de Manutenção (TPM)', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('deve carregar o dashboard de TPM', async ({ page }) => {
    await page.goto('/tpm');

    // Etapa 211: negação é falha (ver dashboard.spec.ts) — a conta da suíte
    // tem coordinator e deve ver /tpm.
    await expect(page.locator('h1, h2').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/acesso negado|sem permiss/i).first()).toBeHidden();

    // Verifica que ALGUM conte[úu]do est[áa] presente (cards, m[ée]tricas ou estado vazio)
    const content = page.locator('[class*="card"], [class*="metric"], table, [role="tabpanel"]').first();
    const emptyState = page.getByText(/nenhum|sem dados|vazio|carregando/i).first();
    await expect(content.or(emptyState).first()).toBeVisible({ timeout: 10_000 });
  });

  test('deve navegar para a aba de alertas', async ({ page }) => {
    await page.goto('/tpm');

    // Procura QUALQUER aba com texto de alerta
    // A.22b.22: `if (await alertTab.isVisible(...))` fazia o teste passar sem
    // validar nada quando a aba nao aparecia. O dashboard de TPM tem a aba de
    // alertas para o papel da conta E2E — ausencia agora e' falha.
    const alertTab = page.locator('button[role="tab"]').filter({ hasText: /alerta/i }).first();
    await expect(alertTab).toBeVisible({ timeout: 10_000 });
    await alertTab.click();
    await expect(alertTab).toHaveAttribute('aria-selected', 'true');
    // Container de alertas deve renderizar (com dados OU estado vazio)
    await expect(page.locator('[role="tabpanel"]').first()).toBeVisible({ timeout: 10_000 });
  });
});
