import { test, expect } from '@playwright/test';
import { expectContent, login } from './helpers/e2e-setup';

/**
 * A.6.6/A.6.7 — o QR de uma OS precisa abrir o detalhe dela, nao apenas
 * filtrar a busca do quadro, e o Voltar do scanner precisa devolver o
 * operador para onde ele estava. O endereco canonico do detalhe e
 * `/kanban?modal=job&id=<uuid>` (useJobDeepLink), que e o que
 * `scannerJobLink` monta.
 */
test.describe('Scanner QR — deep link da OS', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('o endereco canonico do detalhe abre o quadro sem quebrar a tela', async ({
    page,
  }) => {
    await page.goto(
      '/kanban?modal=job&id=00000000-0000-4000-8000-000000000000&os=OS-INEXISTENTE'
    );

    await expect(page).toHaveURL(/modal=job/);
    await expectContent(page, /Pendente|Em Produ[çc][ãa]o|Kanban/i);
  });

  test('abrir uma OS no quadro gera o endereco que o scanner usa e ele reabre o detalhe', async ({
    page,
  }) => {
    await page.goto('/kanban');
    await expectContent(page, /Pendente|Em Produ[çc][ãa]o|Kanban/i);

    const card = page.locator('[data-focus-id]').first();
    await expect(card).toBeVisible({ timeout: 20_000 });
    const jobId = await card.getAttribute('data-focus-id');
    expect(
      jobId,
      'o cartao precisa expor o id da OS no data-focus-id'
    ).toBeTruthy();

    await card.getByRole('button', { name: 'Abrir detalhes' }).click();

    const dialog = page.locator('[role="dialog"]').first();
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(page).toHaveURL(new RegExp(`modal=job&id=${jobId}`));

    // Mesmo endereco que o QR entrega ao operador.
    await page.goto(`/kanban?modal=job&id=${jobId}`);

    await expect(page.locator('[role="dialog"]').first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('o Voltar do scanner devolve para onde o operador estava', async ({
    page,
  }) => {
    await page.goto('/kanban');
    await expectContent(page, /Pendente|Em Produ[çc][ãa]o|Kanban/i);

    await page.goto('/scanner');
    await expect(page).toHaveURL(/\/scanner/);

    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(/\/kanban/, { timeout: 10_000 });
  });
});
