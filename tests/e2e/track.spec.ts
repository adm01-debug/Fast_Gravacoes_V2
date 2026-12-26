import { test, expect, type Page } from '@playwright/test';

// Portal público /track (A.5.45): abre sem login. A RPC é interceptada para o
// resultado não depender de dados do banco nem gastar a cota de consultas.
// Sem SW: um service worker ativo poderia responder antes da interceptação.
test.use({ serviceWorkers: 'block' });

async function responderRastreio(page: Page, linhas: unknown[]): Promise<void> {
  await page.route('**/rest/v1/rpc/get_public_tracking', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(linhas),
    }),
  );
}

async function buscar(page: Page, pedido: string, codigo: string): Promise<void> {
  await page.getByPlaceholder(/^Ex: ORD-/).fill(pedido);
  if (codigo) await page.getByLabel('Código de verificação (4 caracteres)').fill(codigo);
  await page.getByRole('button', { name: 'Rastrear' }).click();
}

test.describe('Portal público de rastreio', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/track');
    await expect(page.getByRole('heading', { level: 1, name: 'Rastreie seu Pedido' })).toBeVisible();
  });

  test('abre sem login e não redireciona para /auth', async ({ page }) => {
    await expect(page).toHaveURL(/\/track$/);
  });

  test('exige o código de verificação antes de consultar', async ({ page }) => {
    let consultas = 0;
    await page.route('**/rest/v1/rpc/get_public_tracking', (route) => {
      consultas += 1;
      return route.abort();
    });

    await buscar(page, 'ORD-0000000000000', '');

    await expect(page.getByText('Informe também o código de verificação impresso na OS.')).toBeVisible();
    expect(consultas).toBe(0);
  });

  test('avisa quando o pedido não existe', async ({ page }) => {
    await responderRastreio(page, []);

    await buscar(page, 'ORD-0000000000000', '0000');

    await expect(page.getByText('Nenhum pedido encontrado com este código.')).toBeVisible();
  });

  test('mostra o pedido encontrado', async ({ page }) => {
    await responderRastreio(page, [
      { id: 'e2e', order_number: 'ORD-1700000000000', status: 'production', product: 'Caneca E2E', scheduled_date: null },
    ]);

    await buscar(page, 'ORD-1700000000000', 'ab12');

    await expect(page.getByRole('heading', { level: 2, name: 'ORD-1700000000000' })).toBeVisible();
    await expect(page.getByText('Caneca E2E')).toBeVisible();
  });
});
