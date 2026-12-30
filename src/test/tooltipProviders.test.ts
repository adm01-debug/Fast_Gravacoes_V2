import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// A.18b.66: `ui/tooltip.tsx` monta um TooltipProvider por Tooltip (e repassa o
// delayDuration), entao nenhuma tela deve montar o proprio provider local.
const raiz = join(process.cwd(), 'src');

function arquivosFonte(dir: string): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      saida.push(...arquivosFonte(caminho));
    } else if (/\.(tsx?|jsx?)$/.test(nome) && !/\.test\./.test(nome)) {
      saida.push(caminho);
    }
  }
  return saida;
}

describe('TooltipProvider unico (A.18b.66)', () => {
  it('nenhuma tela ou componente monta TooltipProvider local', () => {
    const infratores = arquivosFonte(raiz)
      .filter((caminho) => {
        const rel = relative(raiz, caminho).split(sep).join('/');
        return rel !== 'components/ui/tooltip.tsx';
      })
      .filter((caminho) => /<TooltipProvider[\s>]/.test(readFileSync(caminho, 'utf-8')));
    expect(infratores).toEqual([]);
  });

  it('Tooltip repassa delayDuration ao provider interno', () => {
    const tooltip = readFileSync(join(raiz, 'components/ui/tooltip.tsx'), 'utf-8');
    expect(tooltip).toMatch(/delayDuration\?: number/);
    expect(tooltip).toMatch(/<TooltipProvider delayDuration=\{delayDuration\}>/);
  });
});
