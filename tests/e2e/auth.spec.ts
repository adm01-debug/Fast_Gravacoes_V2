import { test, expect } from '@playwright/test';
import { login, loginParaSair } from './helpers/e2e-setup';
import { E2E_OPERATOR_EMAIL, E2E_OPERATOR_PASSWORD } from './helpers/credentials';
import { expectDenied } from './helpers/e2e-setup';

test.describe('Auth Flow - Login/Logout', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/auth');
  });

  test('should login successfully with valid credentials', async ({ page }) => {
    await login(page);

    // Wait for navigation to dashboard
    await expect(page).toHaveURL('/', { timeout: 10000 });

    // Check for dashboard content
    await expect(page.locator('h1').first()).toContainText('FAST GRAVAÇÕES');
    await expect(page.locator('aside')).toBeVisible();
  });

  test('should show error with invalid credentials', async ({ page }) => {
    await page.fill('#login-email', 'wrong@example.com');
    await page.fill('#login-password', 'wrongpassword');
    await page.click('button[type="submit"]');

    // Check for toast error message
    // Note: toast is usually in a portal, locator might vary
    // Toast de erro e do sonner (seletor varia entre versoes: data-sonner-toast / li[role=status])
    await expect(page.locator('[data-sonner-toast], li[role="status"]').first()).toBeVisible({ timeout: 8000 });
  });

  test('should logout successfully', async ({ page }) => {
    // Login first
    await loginParaSair(page);
    await expect(page).toHaveURL('/');

    // Perform logout
    const logoutBtn = page.getByRole('button', { name: /Sair|Logout/i });
    await expect(logoutBtn).toBeVisible();
    await logoutBtn.click();

    // Should redirect back to auth
    await expect(page).toHaveURL(/\/auth/, { timeout: 10000 });
  });
});

test.describe('Protected Routes', () => {
  test('should redirect unauthenticated users to auth page', async ({ page }) => {
    await page.goto('/settings');
    await expect(page).toHaveURL(/\/auth/);
  });

  test('should allow authenticated coordinator into coordinator-only routes', async ({ page }) => {
    // A conta E2E tem coordinator ativo (maior prioridade em
    // AuthProvider.tsx — resolução determinística por role) e MFA
    // verificado. Não existe rota nesta app restrita a manager/admin sem
    // também permitir coordinator, então o teste de negação de acesso vira,
    // na prática, um teste positivo: coordinator deve conseguir entrar em
    // /settings (allowedRoles: ['coordinator', 'manager']).
    await login(page);
    await expect(page.locator('aside')).toBeVisible({ timeout: 10000 });

    await page.goto('/settings');
    await expect(page).toHaveURL('/settings', { timeout: 10000 });
  });

  test('should deny an authenticated operator-only account from coordinator-only routes', async ({ page }) => {
    // Conta dedicada só com operator ativo, sem MFA — a conta principal
    // (E2E_EMAIL) tem coordinator ativo e não serve para testar negação de
    // acesso por papel insuficiente. Ver helpers/credentials.ts.
    test.skip(!E2E_OPERATOR_EMAIL || !E2E_OPERATOR_PASSWORD, 'E2E_OPERATOR_EMAIL/E2E_OPERATOR_PASSWORD não configurados');
    test.slow(); // um carregamento completo por rota negada

    await page.goto('/auth');
    await page.fill('#login-email', E2E_OPERATOR_EMAIL!);
    await page.fill('#login-password', E2E_OPERATOR_PASSWORD!);
    await page.click('button[type="submit"]');
    // O login do operador é um único round-trip (conta sem MFA), mas no gate E2E
    // da main (run 49214738086, attempt 1) a navegação passou dos 15s de janela
    // fixa do `waitForURL` e o teste ficou flaky. Poll reavalia o sinal e falha
    // dizendo em que ponto travou.
    await expect
      .poll(async () => !page.url().includes('/auth'), {
        timeout: 30_000,
        message: 'login do operador não saiu de /auth',
      })
      .toBe(true);

    await page.goto('/settings');

    // ProtectedRoute renderiza a tela "Sem acesso a esta área" (etapa 161)
    // quando o papel não está em allowedRoles (['coordinator', 'manager']).
    // A negação é renderizada NA PRÓPRIA rota (AccessDeniedScreen) — desde a
    // etapa 161 não há redirecionamento, então `not.toHaveURL` nunca poderia
    // passar. A prova de negação é a tela de acesso negado aparecer.
    await expectDenied(page);
    // A tela de negação ocupa a área de conteúdo: nada de /settings vaza.
    await expect(page.getByRole('heading', { name: /Configurações Avançadas/ })).toHaveCount(0);

    // Etapa 211: as demais telas restritas a coordinator/manager. Um `goto`
    // recarrega a página, então a tela de negação anterior não conta duas vezes.
    for (const rota of ['/kpis', '/tpm', '/admin/monitoring', '/simulation', '/new-job', '/oee', '/operator-productivity', '/inventory']) {
      await test.step(`operador não acessa ${rota}`, async () => {
        await page.goto(rota);
        await expect(page).toHaveURL(rota);
        await expectDenied(page);
      });
    }
  });
});

test.describe('Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await expect(page).toHaveURL('/');
  });

  test('should navigate between main sections', async ({ page }) => {
    // A conta E2E tem coordinator ativo — Kanban é visível para
    // coordinator/manager/operator.
    // O mesmo rótulo aparece na barra de favoritos: escopar no menu lateral
    // evita a violação de strict mode (dois links "Kanban" no DOM).
    await page.locator('#main-navigation').getByRole('link', { name: 'Kanban' }).click();
    await expect(page).toHaveURL(/kanban/, { timeout: 10000 });

    // Navigate back to Dashboard using Brand Logo
    await page.click('a[href="/"]');
    await expect(page).toHaveURL('/');
  });

  test('should handle responsive mobile navigation', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    
    // On mobile, the sidebar might be hidden behind a menu button
    const menuBtn = page.getByRole('button', { name: 'Abrir menu de navegação' });
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    
    // Sidebar should now be visible
    await expect(page.locator('aside')).toBeVisible();
    
    // Navegacao final via URL (os itens visiveis da sidebar variam por papel;
    // o cerne do teste e o menu mobile abrir com o aside visivel).
    await page.goto('/scanner');
    await expect(page).toHaveURL('/scanner');
  });
});


// Etapa 211 — a negação por papel tem caso dedicado (acima, com a conta
// somente-operator) em vez de ser tolerada nos specs de conteúdo. Aqui a
// asserção é estrita: rotas coordinator/manager NÃO podem exibir negativa
// para a conta principal (que tem coordinator) nem podem ser servidas
// parcialmente. Um regressão em ProtectedRoute/permissões quebra este caso.
test.describe('Acesso por papel — estrito', () => {
  const rotasCoordinator = ['/settings', '/admin/telemetria'];

  test.beforeEach(async ({ page }) => {
    await login(page);
    await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });
  });

  for (const rota of rotasCoordinator) {
    test(`conta com coordinator acessa ${rota} sem negativa`, async ({ page }) => {
      await page.goto(rota);
      await expect(page).toHaveURL((url) => new URL(url).pathname === rota, { timeout: 15_000 });
      await expect(
        page.getByText(/acesso negado|sem permiss[ãa]o|forbidden|acesso restrito/i),
      ).toHaveCount(0);
    });
  }
});
