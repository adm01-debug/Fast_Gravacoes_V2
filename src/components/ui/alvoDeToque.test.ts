import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A.18.66 — o sistema é usado em tablet no chão de fábrica, com luva. O
 * tamanho `icon` do botão tinha 40×40px, abaixo do mínimo de 44×44 recomendado
 * para alvo de toque. Como é a variante compartilhada por ~160 botões, subir
 * aqui corrige a plataforma inteira de uma vez.
 */
const MINIMO_PX = 44;

function px(classe: string): number {
  // Escala do Tailwind: 1 = 0,25rem = 4px.
  return Number(classe.slice(2)) * 4;
}

describe('alvo de toque (A.18.66)', () => {
  it('a variante icon do Button tem pelo menos 44x44px', () => {
    const fonte = readFileSync(join(process.cwd(), 'src/components/ui/button.tsx'), 'utf8');
    const linha = fonte.split('\n').find((l) => l.includes('icon: "h-'));
    expect(linha, 'variante icon não encontrada em button.tsx').toBeTruthy();
    const alturas = [...linha!.matchAll(/[hw]-\d+/g)].map((m) => px(m[0]));
    expect(Math.min(...alturas)).toBeGreaterThanOrEqual(MINIMO_PX);
  });
});
