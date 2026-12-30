import { test, expect } from '@playwright/test';
import { login } from './helpers/e2e-setup';

/**
 * Suíte de navegação — botão Voltar, dirty-guard, breadcrumbs, modais no
 * histórico e deep-links. Cobre as melhorias do pacote UX de navegação.
 */

test.describe('Botão Voltar', () => {
  test('volta uma entrada do histórico interno', async ({ page }) => {
    await login(page);
    // Navega internamente (botão do sidebar) — goto seria um reload e
    // só exercitaria o fallback, não a pilha de histórico do app.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    await page.getByRole('button', { name: 'Alertas' }).first().click();
    await expect(page).toHaveURL(/\/alerts/);
    await page.waitForTimeout(500);

    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('deep-link sem histórico interno cai no fallback (home, não sai do app)', async ({ page }) => {
    await login(page);
    // Entrada direta na rota — primeira entrada do histórico é 'default'
    await page.goto('/alerts', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('Alt+B navega para trás', async ({ page }) => {
    await login(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    await page.goto('/alerts', { waitUntil: 'domcontentloaded' });
    // O hotkey é registrado pelo MainLayout, que só monta depois do chunk
    // lazy da página resolver — espera o botão Voltar aparecer (prova de
    // que o layout montou) antes de despachar a tecla.
    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().waitFor();

    // Alt+ArrowLeft/Alt+B físicos são capturados pelo próprio Chromium
    // antes de chegar à página — despacha o evento no window para
    // exercitar o mesmo caminho (hotkey → confirmIfDirty → goBack).
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', altKey: true, bubbles: true }));
    });
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('Breadcrumbs', () => {
  test('renderiza trilha com rótulos em pt-BR e aria-current no último item', async ({ page }) => {
    await login(page);
    await page.goto('/alerts', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    const nav = page.locator('nav[aria-label="Trilha de navegação"]').first();
    // O primeiro item é um link ícone "Ir para o início" (rótulo no aria-label)
    await expect(nav.getByRole('link', { name: 'Ir para o início' })).toBeVisible();
    await expect(nav).toContainText('Alertas');
    await expect(nav.locator('[aria-current="page"]')).toHaveText(/Alertas/);
  });

  test('rotas novas têm rótulo (não mostra slug cru)', async ({ page }) => {
    await login(page);
    await page.goto('/admin/monitoring', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    const nav = page.locator('nav[aria-label="Trilha de navegação"]').first();
    await expect(nav).toContainText('Administração');
    await expect(nav).toContainText('Monitoramento');
  });
});

test.describe('Guarda de formulário sujo', () => {
  test('sair de /new-job com campos preenchidos pede confirmação', async ({ page }) => {
    await login(page);
    await page.goto('/new-job', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    await page.fill('#order_number', 'OS-E2E-DIRTY');

    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().click();

    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible({ timeout: 3000 });
    await expect(dialog).toContainText('Descartar alterações não salvas?');

    // "Continuar editando" fica na página
    await dialog.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(page).toHaveURL(/\/new-job/);
    await expect(page.locator('#order_number')).toHaveValue('OS-E2E-DIRTY');
  });

  test('confirmar saída descarta e navega', async ({ page }) => {
    await login(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    await page.goto('/new-job', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    await page.fill('#order_number', 'OS-E2E-DIRTY');
    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().click();

    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible({ timeout: 3000 });
    await dialog.getByRole('button', { name: 'Sair sem salvar' }).click();
    // Sem histórico interno, o Voltar usa o pai lógico da rota: /new-job →
    // /kanban (src/lib/navHierarchy.ts:42). O que este teste garante é que a
    // saída confirmada realmente descarta e navega para fora do formulário.
    await expect(page).not.toHaveURL(/\/new-job/);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  });

  test('wizard avança só com campos obrigatórios válidos', async ({ page }) => {
    await login(page);
    await page.goto('/new-job', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    await page.getByRole('button', { name: 'Próximo' }).click();
    // Continua na etapa 1 — validação bloqueou
    // A etapa 055 unificou as regras em job.schema.ts, onde a mensagem de
    // order_number é "Número do pedido é obrigatório"; o teste ainda esperava
    // o texto anterior à unificação e falhava na main.
    await expect(page.locator('text=Número do pedido é obrigatório').first()).toBeVisible();
  });
});

test.describe('Ajuda de atalhos', () => {
  test('tecla ? abre o diálogo de atalhos', async ({ page }) => {
    await login(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    await page.keyboard.press('?');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 3000 });
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(dialog).toContainText(/Atalhos de teclado/i);
    await expect(dialog).toContainText('Alt + ←');
  });
});

test.describe('Deep-link com foco', () => {
  test('?modal=batch-qr abre o modal de etiquetas via URL', async ({ page }) => {
    await login(page);
    await page.goto('/inventory?modal=batch-qr', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    await expect(page.getByRole('dialog').first()).toBeVisible({ timeout: 5000 });
  });
});
