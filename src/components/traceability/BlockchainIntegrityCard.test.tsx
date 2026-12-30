import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import { BlockchainIntegrityCard } from './BlockchainIntegrityCard';

const renderCard = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <BlockchainIntegrityCard />
    </QueryClientProvider>
  );

describe('BlockchainIntegrityCard - A.6.16/17/18', () => {
  beforeEach(() => rpc.mockReset());

  it('nao mostra hash, latencia nem SLA escritos no codigo', () => {
    rpc.mockResolvedValue({ data: [], error: null });
    renderCard();
    expect(screen.queryByText(/0x3f2a/)).toBeNull();
    expect(screen.queryByText(/12 ms/)).toBeNull();
    expect(screen.queryByText(/SLA 100%/)).toBeNull();
    expect(screen.queryByText(/Genesis Block/i)).toBeNull();
  });

  it('nao afirma integridade antes de conferir', () => {
    rpc.mockResolvedValue({ data: [], error: null });
    renderCard();
    expect(screen.getByText(/ainda n\u00e3o foi conferida/i)).toBeInTheDocument();
    expect(screen.queryByText(/Cadeia \u00edntegra/i)).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('verifica pela RPC real e mostra o resultado conferido', async () => {
    rpc.mockResolvedValue({
      data: [{ total_records: 120, verified: 118, broken: 0, first_broken_id: null }],
      error: null,
    });
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: /Verificar cadeia/i }));

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('verify_audit_chain', { _limit: 1000 }));
    expect(await screen.findByText(/Cadeia \u00edntegra/i)).toBeInTheDocument();
    expect(screen.getByText(/118 de 120 registros conferidos/)).toBeInTheDocument();
    // Registros sem hash nao podem virar "100% verificado".
    expect(screen.getByText(/2 registro\(s\) do lote sem hash/)).toBeInTheDocument();
  });

  it('aponta registro fora da cadeia e nao esconde o problema', async () => {
    rpc.mockResolvedValue({
      data: [{ total_records: 10, verified: 8, broken: 2, first_broken_id: 'a1b2c3d4-0000-4000-8000-000000000001' }],
      error: null,
    });
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: /Verificar cadeia/i }));

    expect(await screen.findByText(/2 registro\(s\) fora da cadeia/i)).toBeInTheDocument();
    expect(screen.getByText(/primeiro problema: a1b2c3d4-0000-4000-8000-000000000001/)).toBeInTheDocument();
    expect(screen.queryByText(/Cadeia \u00edntegra/i)).toBeNull();
  });

  it('erro de verificacao nao vira selo de integridade', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: /Verificar cadeia/i }));

    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(await screen.findByText(/N\u00e3o foi poss\u00edvel verificar a cadeia agora/i)).toBeInTheDocument();
    expect(screen.queryByText(/Cadeia \u00edntegra/i)).toBeNull();
  });
});
