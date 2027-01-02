import { test as setup } from '@playwright/test';
import { loginNaTela, salvarSessao } from './helpers/e2e-setup';

setup('login único da execução (com segundo fator)', async ({ page }) => {
  setup.setTimeout(120_000);
  await loginNaTela(page);
  await salvarSessao(page);
});
