import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';

import { GlobalSearch } from './GlobalSearch';

// O `DEFAULT_SKIP_LINKS` aponta "Ir para busca" para `#search-input`; sem esse
// id no campo real o atalho levava a lugar nenhum.
describe('GlobalSearch - alvo do atalho de busca', () => {
  beforeAll(() => {
    if (!('ResizeObserver' in globalThis)) {
      (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  it('o campo da busca tem o id que o skip link procura', () => {
    render(<GlobalSearch onSearch={vi.fn()} onSelect={vi.fn()} />);

    expect(screen.getByLabelText('Busca global')).toHaveAttribute('id', 'search-input');
  });
});