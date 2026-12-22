// A.18b.42: as duas telas que apagam foto do balde `production-photos` saíram do
// `window.confirm` e usam o diálogo do sistema (ConfirmationContext).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ler = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

const TELAS = [
  'src/components/operator/ProductionRegistrationModal.tsx',
  'src/components/operator/FirstPieceModal.tsx',
];

describe('A.18b.42 — exclusão de foto usa o diálogo do sistema', () => {
  for (const tela of TELAS) {
    it(`${tela} não chama window.confirm`, () => {
      const codigo = ler(tela).replace(/^\s*\/\/.*$/gm, '');
      expect(codigo).not.toMatch(/window\.confirm\s*\(/);
    });

    it(`${tela} usa useConfirmation com ação destrutiva`, () => {
      const codigo = ler(tela);
      expect(codigo).toMatch(/useConfirmation/);
      expect(codigo).toMatch(/variant:\s*'destructive'/);
      expect(codigo).toMatch(/Excluir permanentemente esta foto\?/);
    });
  }
});