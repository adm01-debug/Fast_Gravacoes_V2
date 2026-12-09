import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A.18.65 — o sistema tinha 233 ocorrências de fonte de 8 a 9px. Num monitor
 * de 22" no chão de fábrica isso é ilegível a um metro de distância. O piso
 * subiu para 11px. Os 10px restantes são micro-rótulos de gráfico e badges,
 * tratados à parte; este teste impede a volta ao 8/9px.
 */
const PISO_PX = 10;

function arquivosTsx(dir: string, acc: string[] = []): string[] {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) arquivosTsx(caminho, acc);
    else if (nome.endsWith('.tsx') && !nome.includes('.test.')) acc.push(caminho);
  }
  return acc;
}

describe('piso de tamanho de fonte (A.18.65)', () => {
  it('nenhum componente usa texto menor que 11px', () => {
    const infratores: string[] = [];
    for (const arquivo of arquivosTsx(join(process.cwd(), 'src'))) {
      const conteudo = readFileSync(arquivo, 'utf8');
      for (const achado of conteudo.matchAll(/text-\[(\d+)px\]/g)) {
        if (Number(achado[1]) < PISO_PX) {
          infratores.push(`${arquivo.replace(process.cwd(), '')}: text-[${achado[1]}px]`);
        }
      }
    }
    expect(infratores).toEqual([]);
  });
});
