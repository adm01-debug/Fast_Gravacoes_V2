import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A.18.66 — o chão de fábrica opera em tablet, de luva. A variante `icon` do
 * Button já nasce com 44x44px (button.tsx), mas ~130 usos sobrescreviam o
 * tamanho com `h-6/h-7/h-8/h-9` no className e encolhiam o alvo de volta para
 * 24–36px. Este teste trava a regressão: nenhum `size="icon"` pode voltar a
 * declarar largura/altura menor que 44px no className.
 */
const MENOR_PERMITIDO = 11; // 11 * 4px = 44px

function arquivosTsx(dir: string): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivosTsx(caminho));
    else if (nome.endsWith('.tsx') && !nome.includes('.test.')) saida.push(caminho);
  }
  return saida;
}

function tagsButton(fonte: string): { linha: number; tag: string }[] {
  const tags: { linha: number; tag: string }[] = [];
  const inicio = /<Button\b/g;
  let m: RegExpExecArray | null;
  while ((m = inicio.exec(fonte))) {
    let i = m.index + m[0].length;
    let profundidade = 0;
    let aspas: string | null = null;
    while (i < fonte.length) {
      const c = fonte[i];
      if (aspas) {
        if (c === aspas && fonte[i - 1] !== '\\') aspas = null;
      } else if (c === '"' || c === "'" || c === '`') {
        aspas = c;
      } else if (c === '{') {
        profundidade++;
      } else if (c === '}') {
        profundidade--;
      } else if (c === '>' && profundidade === 0) {
        break;
      }
      i++;
    }
    const tag = fonte.slice(m.index, i + 1);
    if (/\bsize="icon"/.test(tag)) {
      tags.push({ linha: fonte.slice(0, m.index).split('\n').length, tag });
    }
  }
  return tags;
}

describe('alvo de toque dos botões-ícone (A.18.66)', () => {
  it('nenhum size="icon" encolhe o botão abaixo de 44px', () => {
    const infracoes: string[] = [];
    for (const arquivo of arquivosTsx(join(process.cwd(), 'src'))) {
      const fonte = readFileSync(arquivo, 'utf8');
      for (const { linha, tag } of tagsButton(fonte)) {
        const classe = tag.match(/className=(\{`[^`]*`\}|\{[^}]*\}|"[^"]*"|'[^']*')/s)?.[1] ?? '';
        for (const token of classe.matchAll(/(?<![\w-])[hw]-(1[0-0]|[4-9])(?![\w-])/g)) {
          if (Number(token[1]) < MENOR_PERMITIDO) {
            infracoes.push(`${arquivo.replace(process.cwd(), '')}:${linha} usa ${token[0]}`);
          }
        }
      }
    }
    expect(infracoes).toEqual([]);
  });
});
