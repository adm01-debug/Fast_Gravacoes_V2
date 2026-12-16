import { test, expect } from '@playwright/test';
import { expectContent, login } from './helpers/e2e-setup';

/**
 * A.14.8 — imprimir um painel levava junto o menu lateral e a barra de
 * atalhos. A classe `print-hidden` (src/index.css, @media print) esconde os
 * dois; aqui a midia e trocada para `print` e o teste exige que sumam, para
 * que uma regressao de classe/estilo nao volte a sujar o papel.
 */
test.describe('Impressao sem chrome de navegacao', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('menu lateral e barra de atalhos nao saem na impressao', async ({
    page,
  }) => {
    await page.goto('/kanban');
    await expectContent(page, /Pendente|Em Produ[çc][ãa]o|Kanban/i);

    const menu = page.locator('#main-navigation');
    const atalhos = page.getByRole('toolbar', { name: 'Ações rápidas' });

    await expect(menu).toBeVisible({ timeout: 15_000 });
    await expect(atalhos).toBeVisible();

    await page.emulateMedia({ media: 'print' });

    await expect(menu).toBeHidden();
    await expect(atalhos).toBeHidden();
  });
});
