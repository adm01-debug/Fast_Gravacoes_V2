import { rmSync } from 'node:fs';
import { test as teardown } from '@playwright/test';
import { ARQUIVO_SESSAO } from './helpers/e2e-setup';

// O executor pode ser uma máquina que persiste: os tokens não ficam no disco.
teardown('apaga a sessão salva', () => {
  rmSync(ARQUIVO_SESSAO, { force: true });
});
