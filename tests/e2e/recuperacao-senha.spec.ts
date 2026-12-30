import { test, expect } from '@playwright/test';

/**
 * Etapa 297 (A.15.37) — fluxo de recuperação de senha ponta a ponta.
 *
 * Os testes de `src/test/recuperacaoSenha.test.ts` travam o código e a
 * configuração do Auth; estes cobrem o que o usuário vê. Nenhum deles grava no
 * banco: o pedido real cria linha em `password_reset_requests`, então a
 * submissão fica fora do E2E de propósito (a regra de "um pedido pendente por
 * e-mail" é do RPC `request_password_reset`, coberta por teste unitário).
 */
test.describe('Recuperação de senha', () => {
  test('o diálogo de recuperação avisa que o gestor precisa aprovar', async ({ page }) => {
    await page.goto('/auth');
    await page.getByRole('button', { name: /Esqueci minha senha|Forgot password|Olvidé mi contraseña/i }).click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog')).toContainText(/aprova[çc][ãa]o|approval|aprobaci[óo]n/i);
    await expect(page.locator('#forgot-email')).toBeVisible();
  });

  test('sem sessão de recuperação a tela avisa link inválido e volta ao login', async ({ page }) => {
    await page.goto('/reset-password');

    // Sem hash `type=recovery` e sem sessão: a página mostra o card de link
    // inválido e redireciona para /auth em ~2 s.
    // O texto real vem de `auth.invalidResetLink` ("Link de redefinição inválido
    // ou expirado" em pt-BR, "Invalid or expired reset link" em en-US,
    // "Enlace de restablecimiento inválido o expirado" em es-ES): a regex antiga
    // só aceitava "Link inválido", que a UI nunca renderiza.
    await expect(page.getByText(/Link .{0,30}inv[áa]lido|Invalid or expired reset link|Enlace .{0,30}inv[áa]lido/i).first())
      .toBeVisible({ timeout: 8000 });
    await expect(page).toHaveURL(/\/auth/, { timeout: 12000 });
  });

  test('nenhuma rota pública entrega a tela de troca de senha sem token', async ({ page }) => {
    await page.goto('/reset-password');
    await expect(page.getByRole('button', { name: /Salvar|Atualizar|Redefinir|Update|Guardar/i })).toHaveCount(0);
  });
});
