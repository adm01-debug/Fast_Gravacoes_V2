// O `DEFAULT_SKIP_LINKS` aponta "Ir para busca" para `#search-input`; sem esse
// id no campo real (GlobalSearchBar, a barra viva do cabecalho) o atalho levava
// a lugar nenhum. A.19.13.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { GlobalSearch } from './GlobalSearch';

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

  it('o campo da busca usa o id recebido por prop', () => {
    render(
      <MemoryRouter>
        <GlobalSearch searchInputId="search-input" onSearch={vi.fn()} onSelect={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Busca global')).toHaveAttribute('id', 'search-input');
  });

  it('sem a prop o campo nao rouba o id (duas instancias na tela)', () => {
    render(
      <MemoryRouter>
        <GlobalSearch onSearch={vi.fn()} onSelect={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Busca global')).not.toHaveAttribute('id');
  });
});
