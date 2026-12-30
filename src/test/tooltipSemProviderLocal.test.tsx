import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';

// A.18b.66: o ui/tooltip.tsx monta um TooltipProvider por Tooltip. Qualquer
// montagem local (ou global) do Provider vira camada redundante.
function arquivosFontes(dir: string): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(dir)) {
    const p = path.join(dir, nome);
    if (statSync(p).isDirectory()) {
      saida.push(...arquivosFontes(p));
    } else if (/\.tsx?$/.test(nome) && !/\.test\.tsx?$/.test(nome)) {
      saida.push(p);
    }
  }
  return saida;
}

const raiz = path.join(process.cwd(), 'src');
const primitivo = path.join(raiz, 'components', 'ui', 'tooltip.tsx');
const fontes = arquivosFontes(raiz).filter((f) => f !== primitivo);
const comProvider = fontes.filter((f) => readFileSync(f, 'utf8').includes('TooltipProvider'));

describe('TooltipProvider nao e montado em duplicidade (A.18b.66)', () => {
  it('o primitivo Tooltip monta o proprio TooltipProvider', () => {
    const fonte = readFileSync(primitivo, 'utf8');
    expect(fonte).toMatch(/<TooltipProvider delayDuration=\{delayDuration\}>\s*<TooltipPrimitive\.Root/);
  });

  it('nenhum arquivo de aplicacao importa ou monta TooltipProvider', () => {
    expect(comProvider.map((f) => path.relative(raiz, f))).toEqual([]);
  });
});
