import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

/**
 * Guardas de fronteira de import (A.18b.31 e A.19.38).
 *
 * - Recharts entra sempre por `@/lib/recharts`: importar direto de `recharts`
 *   volta a dividir o ESM da lib entre chunks e quebra o build de produção
 *   (TDZ `Cannot access 'A' before initialization`).
 * - O barril `design-system/sections/animations` precisa de consumidor: foi
 *   criado para agrupar os 6 blocos de animação e ficou órfão.
 */
function grep(argumentos: string[]): string {
  try {
    return execFileSync('grep', argumentos, { cwd: process.cwd(), encoding: 'utf8' });
  } catch (erro) {
    const saida = (erro as { status?: number }).status;
    if (saida === 1) return '';
    throw erro;
  }
}

describe('fronteiras de import', () => {
  it('nenhum arquivo importa recharts fora de @/lib/recharts', () => {
    const diretos = grep(['-rln', "from 'recharts'", 'src', '--include=*.tsx'])
      .split('\n')
      .filter(Boolean);
    expect(diretos).toEqual([]);
  });

  it('o barril de animações tem importador', () => {
    const consumidores = grep(['-rln', "from './animations'", 'src/components/design-system/sections', '--include=*.tsx'])
      .split('\n')
      .filter(Boolean);
    expect(consumidores.length).toBeGreaterThan(0);
  });
});
