import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const update = vi.fn((payload: unknown) => ({
  eq: vi.fn((_coluna: string, _valor: unknown) => {
    void payload;
    return Promise.resolve({ error: null });
  }),
}));
const select = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => select(),
      update: (payload: unknown) => update(payload),
    }),
  },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));


import { FeatureFlagsPanel } from './FeatureFlagsPanel';

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <FeatureFlagsPanel />
    </QueryClientProvider>,
  );
}

describe('FeatureFlagsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lista as flags do banco com o estado real', async () => {
    select.mockResolvedValue({
      data: [
        { id: '1', name: 'mfa_totp_enabled', description: 'Exige MFA', is_enabled: true, rules: null },
        { id: '2', name: 'ai_scheduling_optimization', description: 'IA', is_enabled: false, rules: { pct: 10 } },
      ],
      error: null,
    });
    montar();
    expect(await screen.findByText('mfa_totp_enabled')).toBeInTheDocument();
    expect(screen.getByText('ai_scheduling_optimization')).toBeInTheDocument();
    expect(screen.getByText('regras')).toBeInTheDocument();
    expect(screen.getByLabelText('Ativar mfa_totp_enabled')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Ativar ai_scheduling_optimization')).toHaveAttribute('aria-checked', 'false');
  });

  it('desligar uma flag grava is_enabled no banco', async () => {
    select.mockResolvedValue({
      data: [{ id: '1', name: 'mfa_totp_enabled', description: null, is_enabled: true, rules: null }],
      error: null,
    });
    montar();
    fireEvent.click(await screen.findByLabelText('Ativar mfa_totp_enabled'));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect((update.mock.calls[0] as unknown[])[0]).toMatchObject({ is_enabled: false });
  });

  it('sem flags mostra o estado vazio', async () => {
    select.mockResolvedValue({ data: [], error: null });
    montar();
    expect(await screen.findByText(/Nenhuma flag cadastrada/)).toBeInTheDocument();
  });

  it('cadastra uma flag nova', async () => {
    select.mockResolvedValue({ data: [], error: null });
    const insert = vi.fn(() => Promise.resolve({ error: null }));
    const { supabase } = await import('@/integrations/supabase/client');
    (supabase.from as unknown as () => Record<string, unknown>) = () => ({
      select: () => select(),
      update: (payload: unknown) => update(payload),
      insert,
    });

    montar();
    fireEvent.change(screen.getByLabelText('Nome (ex.: gamification)'), {
      target: { value: 'gamification' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));

    await waitFor(() => expect(insert).toHaveBeenCalledWith({
      name: 'gamification',
      description: null,
      is_enabled: true,
    }));
  });
});
