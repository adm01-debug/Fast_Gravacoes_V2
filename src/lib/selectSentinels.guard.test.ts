import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function arquivosTsx(dir: string, saida: string[] = []): string[] {
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const caminho = join(dir, entrada.name);
    if (entrada.isDirectory()) arquivosTsx(caminho, saida);
    else if (entrada.name.endsWith('.tsx')) saida.push(caminho);
  }
  return saida;
}

describe('Radix Select — value vazio desabilita o item (A.18b.126)', () => {
  it('nenhum SelectItem do projeto usa value=""', () => {
    const culpados = arquivosTsx(join(process.cwd(), 'src'))
      .filter((arquivo) => /<SelectItem[^>]*\svalue=""/.test(readFileSync(arquivo, 'utf8')))
      .map((arquivo) => arquivo.replace(process.cwd() + '/', ''));

    expect(culpados).toEqual([]);
  });
});
