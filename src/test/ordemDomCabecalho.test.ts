import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.18.88: as barras de acoes rapidas vinham antes do <header> na ordem do
// DOM. Quem navega por teclado/leitor de tela tabulava pelos controles
// flutuantes antes do titulo e do "Voltar" da pagina.
const raiz = path.resolve(__dirname, '../..');
const layout = readFileSync(path.join(raiz, 'src/components/layout/MainLayout.tsx'), 'utf8');

describe('A.18.88 ? ordem de DOM do cabe?alho global', () => {
  it('o <header> da pagina vem antes das barras na ordem do DOM', () => {
    const mobile = layout.indexOf('Mobile/Tablet top bar');
    const desktop = layout.indexOf('Desktop top bar');
    // O arquivo descreve o cabecalho em comentarios antes do JSX: procurar a
    // tag de verdade, nao a primeira mencioncao em texto.
    const header = layout.indexOf('<header className');
    expect(mobile).toBeGreaterThan(-1);
    expect(desktop).toBeGreaterThan(-1);
    expect(header).toBeLessThan(mobile);
    expect(header).toBeLessThan(desktop);
  });
});
