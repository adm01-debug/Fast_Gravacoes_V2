import { describe, it, expect, vi } from 'vitest';
import { tecladoDeAcao } from './tecladoDeAcao';


describe('tecladoDeAcao (A.18.69)', () => {
  it('declara o cartão como botão alcançável pelo Tab', () => {
    const props = tecladoDeAcao(vi.fn());
    expect(props.role).toBe('button');
    expect(props.tabIndex).toBe(0);
  });

  it('ativa com Enter e com Espaço, sem rolar a página', () => {
    for (const key of ['Enter', ' ']) {
      const ativar = vi.fn();
      const props = tecladoDeAcao(ativar);
      const event = { key, preventDefault: vi.fn(), stopPropagation: vi.fn() };
      props.onKeyDown(event as any);
      expect(ativar).toHaveBeenCalledTimes(1);
      expect(event.preventDefault).toHaveBeenCalled();
    }
  });

  it('ignora outras teclas', () => {
    const ativar = vi.fn();
    const props = tecladoDeAcao(ativar);
    const event = { key: 'Tab', preventDefault: vi.fn(), stopPropagation: vi.fn() };
    props.onKeyDown(event as any);
    expect(ativar).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
