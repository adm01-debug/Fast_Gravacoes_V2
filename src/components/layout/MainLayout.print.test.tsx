/**
 * A.14.8 - impressao sem chrome de navegacao.
 *
 * A regra `@media print` sozinha nao resolve: ela depende de cada elemento
 * fixo de tela estar marcado. Este teste trava os pontos que o lote 14
 * apontou como faltantes (menu lateral e barra de Acoes Rapidas).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const raiz = path.resolve(__dirname, '..', '..', '..');
const layout = readFileSync(path.join(raiz, 'src/components/layout/MainLayout.tsx'), 'utf8');
const sidebar = readFileSync(path.join(raiz, 'src/components/layout/AppSidebar.tsx'), 'utf8');
const css = readFileSync(path.join(raiz, 'src/index.css'), 'utf8');

describe('A.14.8 impressao', () => {
  it('o menu lateral nao sai no papel', () => {
    expect(sidebar).toMatch(/'print-hidden flex flex-col h-screen bg-sidebar/);
  });

  it('as duas barras de Acoes Rapidas ficam escondidas na impressao', () => {
    const barras = layout.split('\n').filter((l) => l.includes('role="toolbar"'));
    expect(barras).toHaveLength(2);
    for (const linha of barras) expect(linha).toContain('print-hidden');
  });

  it('o bloco @media print anula altura e rolagem da area de conteudo', () => {
    const bloco = css.slice(css.indexOf('@media print'));
    expect(bloco).toContain('overflow: visible !important;');
    expect(bloco).toContain('.print-header-spacing');
  });
});
