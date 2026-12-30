import { test, expect } from '@playwright/test';
import { expectContent, login } from './helpers/e2e-setup';

test.describe('Simulation and Stress Testing', () => {
  test.beforeEach(async ({ page }) => {
    // /simulation é rota protegida (allowedRoles coordinator/manager) — a
    // conta E2E tem coordinator ativo, com MFA verificado (ver
    // helpers/e2e-setup.ts login()).
    await login(page);
  });

  test('should run mass simulation and display results', async ({ page }) => {
    await page.goto('/simulation');

    // Etapa 211: /simulation é coordinator/manager (AppRoutes.tsx) e a conta da
    // suíte tem coordinator — o simulador TEM de aparecer, e negação aqui é
    // regressão de permissão. `expectContent` é o helper estrito do repo
    // (tests/e2e/helpers/e2e-setup.ts): espera o conteúdo DENTRO de <main> e
    // exige que a negação esteja ausente, nas duas pontas.
    //
    // O `expect.poll` que estava aqui aceitava "simulador OU negação" — era a
    // variante tolerante que src/test/e2eSemTolerancia.test.ts proíbe — e
    // reprovava por outro motivo: `getByText('Simulador de Stress e Webhooks')`
    // sem escopo resolvia para 3 elementos (migalha de PageHeader, item do menu
    // lateral e o <h1> da tela), e o modo estrito do Playwright derruba o
    // locator antes de checar qualquer coisa:
    //   strict mode violation: ... resolved to 3 elements
    // `expectContent` escopa em <main> (fora o menu lateral) e usa .first().
    await expectContent(page, /Simulador de Stress e Webhooks/);

    // Set quantity to a small number for the test
    const quantityInput = page.locator('input[type="number"]');
    await quantityInput.fill('10');
    
    // Start simulation
    await page.click('text=Iniciar Simulação');
    
    // Wait for simulation to finish (check for progress bar reaching 100% or "Simulando..." text disappearing)
    await expect(page.locator('text=Simulando...')).toBeVisible();
    await expect(page.locator('text=Simulando...')).not.toBeVisible({ timeout: 30000 });
    
    // Verify results cards are visible
    await expect(page.locator('text=Taxa de Sucesso')).toBeVisible();
    await expect(page.locator('text=Latência P95')).toBeVisible();
    
    // Verify chart is rendered — 2 gráficos recharts na página, .first() evita
    // strict-mode violation (locator resolvendo a 2 elementos).
    await expect(page.locator('.recharts-responsive-container').first()).toBeVisible();
    
    // Verify log is populated
    await expect(page.locator('text=Log Detalhado')).toBeVisible();
    const logs = page.locator('.space-y-2 >> div');
    const count = await logs.count();
    expect(count).toBeGreaterThan(0);
  });
});
