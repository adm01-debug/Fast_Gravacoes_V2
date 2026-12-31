import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WebVitalsCard } from './WebVitalsCard';

const { limit, filtroNome } = vi.hoisted(() => ({ limit: vi.fn(), filtroNome: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => {
  const q = { select: () => q, in: (...a: unknown[]) => { filtroNome(...a); return q; }, gte: () => q, lte: () => q, order: () => q, limit };
  return { supabase: { from: () => q } };
});

const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <WebVitalsCard from="2026-12-30T00:00:00Z" to="2026-12-31T00:00:00Z" periodKey="24h" />
    </QueryClientProvider>,
  );

describe('WebVitalsCard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('mostra a media das medicoes que webVitals.ts grava', async () => {
    limit.mockResolvedValue({
      data: [
        { name: 'web-vital:LCP', duration_ms: 2000 },
        { name: 'web-vital:LCP', duration_ms: 3000 },
        { name: 'web-vital:CLS', duration_ms: 0.05 },
      ],
      error: null,
    });
    abrir();

    expect(await screen.findByText('2.50s')).toBeInTheDocument();
    expect(screen.getByText('0.050')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText(/média de 3 medições/i)).toBeInTheDocument();
    expect(filtroNome).toHaveBeenCalledWith('name', ['web-vital:LCP', 'web-vital:INP', 'web-vital:CLS']);
  });

  it('avisa quando nao ha medicao no periodo', async () => {
    limit.mockResolvedValue({ data: [], error: null });
    abrir();
    expect(await screen.findByText(/nenhuma medição de velocidade/i)).toBeInTheDocument();
  });

  it('mostra erro de leitura em vez de fingir periodo vazio', async () => {
    limit.mockResolvedValue({ data: null, error: { message: 'negado' } });
    abrir();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
