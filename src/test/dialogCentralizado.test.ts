import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
const keyframes = css.match(/@keyframes dialog-in \{[\s\S]*?\n {2}\}/)?.[0] ?? '';

// Dialog e AlertDialog se centralizam com translate(-50%, -50%) e usam esta
// animacao com fill `forwards`: um `transform` no keyframe substitui o translate
// e joga o modal para o canto inferior direito, com os botoes fora da tela.
describe('entrada de modal', () => {
  it('nao sobrescreve o transform que centraliza o modal', () => {
    expect(keyframes).toContain('opacity');
    expect(keyframes).not.toMatch(/transform\s*:/);
  });

  it.each(['dialog', 'alert-dialog'])('%s cabe na tela e rola quando o conteudo e maior', (nome) => {
    const fonte = readFileSync(path.join(process.cwd(), `src/components/ui/${nome}.tsx`), 'utf8');
    expect(fonte).toContain('max-h-[90vh]');
    expect(fonte).toContain('overflow-y-auto');
  });
});
