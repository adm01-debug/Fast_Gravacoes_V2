import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SyncSchedulePanel } from './SyncSchedulePanel';

/**
 * "Rodar agora" mostrava o texto cru do `supabase.functions.invoke`
 * ("Edge Function returned a non-2xx status code") como mensagem de erro: termo
 * técnico em inglês na cara de quem só queria sincronizar.
 */

const invoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: async () => ({ data: [], error: null }) }),
    }),
    rpc: async () => ({ error: null }),
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
  },
}));

const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: (...args: unknown[]) => toastError(...args),
  },
}));

const agendamento = {
  id: 'ag-1',
  integracao: 'bitrix24',
  descricao_horario: 'A cada 1 hora',
  ativo: true,
  ultima_execucao: null,
  ultimo_resultado: null,
};

const renderizar = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['sync-agendamentos'], [agendamento]);
  return render(
    <QueryClientProvider client={queryClient}>
      <SyncSchedulePanel />
    </QueryClientProvider>
  );
};

beforeEach(() => {
  invoke.mockReset();
  toastError.mockReset();
});

describe('SyncSchedulePanel — falha ao rodar agora', () => {
  it('avisa em PT-BR e guarda a mensagem técnica no detalhe', async () => {
    invoke.mockResolvedValue({ error: new Error('Edge Function returned a non-2xx status code') });
    renderizar();

    await userEvent.click(screen.getByRole('button', { name: /Rodar agora/ }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    const [titulo, opcoes] = toastError.mock.calls[0] as [string, { description?: string }];
    expect(titulo).toBe('Não foi possível disparar a sincronização.');
    expect(titulo).not.toMatch(/Edge Function/);
    expect(opcoes?.description).toBe('Edge Function returned a non-2xx status code');
  });
});
