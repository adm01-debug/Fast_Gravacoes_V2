import { test, expect } from '@playwright/test';
import { expectContent, login } from './helpers/e2e-setup';

test.describe('Logistics Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Login — /logistics é rota protegida
    await login(page);
  });

  test('should verify Logistics page structure', async ({ page }) => {
    await page.goto('/logistics');
    await expectContent(page, /Log[íi]stica|Expedi[çc][ãa]o/i);
  });

  test('should open every logistics tab', async ({ page }) => {
    // A.22b.22: este teste procurava uma aba "Frota" que a /logistics nao tem
    // (as abas sao Gestao de Envios, Analise de Custos, Auditoria e
    // Transportadoras) e o `if (isVisible)` fazia o teste passar sem clicar em
    // nada. Agora cada aba real e' exigida e aberta.
    await page.goto('/logistics');
    for (const aba of [/Gest[ãa]o de Envios/i, /An[áa]lise de Custos/i, /Auditoria/i, /Transportadoras/i]) {
      const tab = page.getByRole('tab', { name: aba }).first();
      await expect(tab).toBeVisible({ timeout: 10_000 });
      await tab.click();
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tabpanel').first()).toBeVisible({ timeout: 10_000 });
    }
  });

  test('should verify public tracking page', async ({ page }) => {
    // /public-tracking é público — não precisa de login
    await page.goto('/public-tracking');
    // .or() une os dois conjuntos de elementos — como a página normalmente
    // tem heading E input ao mesmo tempo, isso violava o strict mode.
    // Checagem OU real, cada lado avaliado isoladamente — mas isVisible()
    // não espera de verdade (o parâmetro timeout não faz polling), então a
    // rota lazy (PublicPage/Suspense) podia não ter montado ainda no
    // instante da checagem. expect.poll refaz a checagem até o timeout.
    await expect.poll(async () => {
      const hasHeading = await page.getByText(/Rastreamento|Tracking/i).first().isVisible();
      const hasInput = await page.locator('input').first().isVisible();
      return hasHeading || hasInput;
    }, { timeout: 10_000 }).toBe(true);
  });
});
