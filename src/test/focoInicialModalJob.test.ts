import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.18.119: sem onOpenAutoFocus o Radix levava o foco para o primeiro
// focavel do modal (o "X" de fechar), entao o leitor de tela lia "Fechar" antes
// do numero da ordem e o teclado comecava no lugar errado.
const raiz = path.resolve(__dirname, '../..');
const modal = readFileSync(path.join(raiz, 'src/components/jobs/JobDetailsModal.tsx'), 'utf8');

describe('A.18.119 ? foco inicial do modal de job', () => {
  it('o modal define onOpenAutoFocus e cancela o foco padrao', () => {
    expect(modal).toMatch(/onOpenAutoFocus=\{\(e\) => \{[\s\S]*?e\.preventDefault\(\)/);
  });

  it('o foco vai para o titulo da ordem, que recebe tabIndex=-1', () => {
    expect(modal).toMatch(/tituloRef\.current\?\.focus/);
    expect(modal).toMatch(/<DialogTitle\s+ref=\{tituloRef\}\s+tabIndex=\{-1\}/);
  });

  it('o useRef do titulo e declarado no topo do componente (antes do early return)', () => {
    const ref = modal.indexOf('const tituloRef = useRef');
    // O early return deixou de ser `null` puro: o checklist fica fora dele,
    // para continuar na tela quando o job e zerado ao fechar o detalhe.
    const early = modal.indexOf('if (!jobView) return');
    expect(ref).toBeGreaterThan(-1);
    expect(early).toBeGreaterThan(ref);
  });
});
