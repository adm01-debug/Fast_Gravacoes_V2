import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

import { GlobalSearch } from './GlobalSearch';
import { apiLimiter } from '@/lib/rateLimiter';

beforeAll(() => {
  if (!('ResizeObserver' in globalThis)) {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

// A.16.20: o balde da busca existia em `rateLimiter.ts` sem nenhum consumidor.
describe('GlobalSearch - balde da busca (A.16.20)', () => {
  beforeEach(() => {
    apiLimiter.reset();
  });

  it('nao dispara a busca quando a rajada de digitacao esgotou o balde', async () => {
    const onSearch = vi.fn().mockResolvedValue([]);
    render(<GlobalSearch onSearch={onSearch} onSelect={vi.fn()} />);

    // Rajada que esvazia o balde (apiLimiter: 30 tokens).
    for (let i = 0; i < 40; i += 1) apiLimiter.tryAcquire();

    fireEvent.change(screen.getByLabelText('Busca global'), { target: { value: 'laser' } });

    // Passa o debounce (300ms) sem que a busca chegue ao provedor.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('com balde disponivel a busca acontece', async () => {
    const onSearch = vi.fn().mockResolvedValue([]);
    render(<GlobalSearch onSearch={onSearch} onSelect={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Busca global'), { target: { value: 'laser' } });

    await waitFor(() => expect(onSearch).toHaveBeenCalledWith('laser'));
  });
});
