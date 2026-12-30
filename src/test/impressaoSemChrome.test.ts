import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.14.8: menu lateral e barras de atalho saiam na impressao. A classe
// print-hidden e a que o @media print de index.css usa para esconder.
const raiz = path.resolve(__dirname, '../..');
const ler = (p: string) => readFileSync(path.join(raiz, p), 'utf8');

const BARRAS: Array<[string, RegExp]> = [
  ['src/components/layout/AppSidebar.tsx', /'print-hidden flex flex-col h-screen/],
  ['src/components/layout/MainLayout.tsx', /print-hidden fixed top-4 right-4/],
  ['src/components/layout/MainLayout.tsx', /print-hidden fixed top-2 right-3/],
  ['src/components/navigation/MobileHeader.tsx', /'print-hidden fixed top-0 left-0 right-0 z-40'/],
  ['src/components/navigation/MobileNavigation.tsx', /'print-hidden fixed bottom-0 left-0 right-0 z-50/],
  ['src/components/navigation/MobileQuickActions.tsx', /print-hidden fixed bottom-20 right-4/],
  ['src/components/shortcuts/KeyboardShortcuts.tsx', /print-hidden fixed bottom-4 left-1\/2/],
];

describe('A.14.8 ? nada de chrome de navegacao na impressao', () => {
  it('a regra de impressao esconde print-hidden e [data-print=hide]', () => {
    const css = ler('src/index.css');
    expect(css).toMatch(/@media print \{[\s\S]*\.print-hidden,[\s\S]*\[data-print="hide"\] \{\s*display: none !important;/);
  });

  it.each(BARRAS)('%s tem print-hidden na barra fixa', (arquivo, padrao) => {
    expect(ler(arquivo)).toMatch(padrao);
  });
});
