import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Button } from '@/components/ui/button';

const Icone = () => <span>i</span>;

/**
 * A.18.66 — nenhum botão-ícone pode ser encolhido abaixo do alvo de toque de
 * 44px que a variante `icon` garante. `h-6`/`h-8` no className venciam o
 * `h-11 w-11` do botão e deixavam o alvo em 24/32px no chão de fábrica.
 * Quem precisa de ícone compacto usa `icon-xs`/`icon-sm`, que sobem para 44px
 * no mobile via `max-md:min-h-11 max-md:min-w-11`.
 */
describe('A.18.66: botões-ícone mantêm o alvo de toque', () => {
  it('icon já é 44px e icon-sm/icon-xs sobem para 44px no mobile', () => {
    const { container } = render(
      <>
        <Button size="icon"><Icone /></Button>
        <Button size="icon-sm"><Icone /></Button>
        <Button size="icon-xs"><Icone /></Button>
      </>,
    );
    const classes = Array.from(container.querySelectorAll('button')).map((b) => b.className);
    expect(classes[0]).toContain('h-11');
    expect(classes[0]).toContain('w-11');
    for (const c of classes.slice(1)) {
      expect(c).toContain('max-md:min-h-11');
      expect(c).toContain('max-md:min-w-11');
    }
  });
});
