import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import type { MaintenanceType } from '@/features/maintenance/hooks/types';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));

const papel = { role: 'coordinator' as string | null };
vi.mock('@/features/auth', () => ({
  useRBAC: () => ({ role: papel.role, isCoordinator: papel.role === 'coordinator' || papel.role === 'admin' }),
  useAuth: () => ({ user: null }),
}));

interface Chamada {
  tabela: string;
  op: 'insert' | 'update' | 'delete';
  payload?: Record<string, unknown>;
  filtros: Array<[string, unknown]>;
  colunasSelecionadas?: string;
}

const chamadas: Chamada[] = [];
let linhaDevolvida: { id: string } | null = { id: 'lubrificacao' };

vi.mock('@/integrations/supabase/client', () => {
  const cadeia = (registro: Chamada) => {
    const api: Record<string, unknown> = {
      eq: (coluna: string, valor: unknown) => {
        registro.filtros.push([coluna, valor]);
        return api;
      },
      select: (colunas: string) => {
        registro.colunasSelecionadas = colunas;
        return { maybeSingle: () => Promise.resolve({ data: linhaDevolvida, error: null }) };
      },
    };
    return api;
  };
  const registrar = (
    tabela: string,
    op: 'insert' | 'update' | 'delete',
    payload?: Record<string, unknown>,
  ) => {
    const registro: Chamada = { tabela, op, payload, filtros: [] };
    chamadas.push(registro);
    return cadeia(registro);
  };
  return {
    supabase: {
      from: (tabela: string) => ({
        insert: (payload: Record<string, unknown>) => registrar(tabela, 'insert', payload),
        update: (payload: Record<string, unknown>) => registrar(tabela, 'update', payload),
        delete: () => registrar(tabela, 'delete'),
      }),
    },
  };
});

import { ConfirmationProvider } from '@/contexts/ConfirmationContext';
import { CreateScheduleModal } from './CreateScheduleModal';

const tipoPreventiva: MaintenanceType = {
  id: 'preventiva',
  name: 'Preventiva',
  description: null,
  default_interval_days: 30,
  color: '#3b82f6',
  created_at: new Date().toISOString(),
};

function renderAgendamento(maintenanceTypes: MaintenanceType[] = [tipoPreventiva]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <QueryClientProvider client={queryClient}>
      <ConfirmationProvider>
      <CreateScheduleModal
        machines={[{ id: 'm1', name: 'Laser 01', code: 'L01' }]}
        maintenanceTypes={maintenanceTypes}
        onSubmit={vi.fn()}
        isSubmitting={false}
        isOpen
        onOpenChange={vi.fn()}
      />
      </ConfirmationProvider>
    </QueryClientProvider>,
  );
  return { invalidate };
}

describe('cadastro de tipo de manutencao no agendamento TPM', () => {
  beforeEach(() => {
    // CreateScheduleModal e o dialog de tipos vivem em portais do Radix, que
    // podem sobreviver ao fim do teste anterior e deixar o botao "Gerenciar
    // tipos" no body. Sem este cleanup explicito os casos de papel ficam
    // intermitentes.
    cleanup();
    expect(document.body.textContent).toBe('');
    chamadas.length = 0;
    linhaDevolvida = { id: 'lubrificacao' };
    papel.role = 'coordinator';
  });

  it('coordenador cria um tipo novo pelo modal de agendamento e a lista e invalidada', async () => {
    const { invalidate } = renderAgendamento();

    fireEvent.click(screen.getByRole('button', { name: /Gerenciar tipos/i }));

    fireEvent.change(screen.getByLabelText(/Nome do novo tipo/i), {
      target: { value: 'Lubrificação' },
    });
    fireEvent.change(screen.getByLabelText(/Intervalo padrão/i), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: /Criar tipo/i }));

    await waitFor(() => expect(chamadas).toHaveLength(1));
    expect(chamadas[0]).toMatchObject({
      tabela: 'maintenance_types',
      op: 'insert',
      payload: {
        id: 'lubrificacao',
        name: 'Lubrificação',
        default_interval_days: 15,
        color: '#3b82f6',
      },
      colunasSelecionadas: 'id',
    });
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['maintenance-types'] }),
    );
  });

  it('edicao mantem o id e so muda nome, descricao, intervalo e cor', async () => {
    linhaDevolvida = { id: 'preventiva' };
    renderAgendamento();

    fireEvent.click(screen.getByRole('button', { name: /Gerenciar tipos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Editar Preventiva/i }));
    fireEvent.change(screen.getByLabelText(/Nome do tipo \(editando\)/i), {
      target: { value: 'Preventiva mensal' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar tipo/i }));

    await waitFor(() => expect(chamadas).toHaveLength(1));
    expect(chamadas[0].op).toBe('update');
    expect(chamadas[0].payload).not.toHaveProperty('id');
    expect(chamadas[0].payload).toMatchObject({ name: 'Preventiva mensal' });
    expect(chamadas[0].filtros).toEqual([['id', 'preventiva']]);
  });

  it('excluir exige confirmacao antes de apagar', async () => {
    linhaDevolvida = { id: 'preventiva' };
    renderAgendamento();

    fireEvent.click(screen.getByRole('button', { name: /Gerenciar tipos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Excluir Preventiva/i }));
    expect(chamadas).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /^Confirmar$/i }));
    await waitFor(() => expect(chamadas).toHaveLength(1));
    expect(chamadas[0].op).toBe('delete');
    expect(chamadas[0].filtros).toEqual([['id', 'preventiva']]);
  });

  it('gravacao barrada pela RLS (0 linhas) nao e tratada como sucesso', async () => {
    linhaDevolvida = null;
    const { invalidate } = renderAgendamento();

    fireEvent.click(screen.getByRole('button', { name: /Gerenciar tipos/i }));
    fireEvent.change(screen.getByLabelText(/Nome do novo tipo/i), {
      target: { value: 'Lubrificação' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Criar tipo/i }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/coordenador/i));
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['maintenance-types'] });
  });

  // O min={1} do input nao vale nada aqui: salvar e um onClick, nao um submit
  // de form, logo a validacao nativa do HTML nunca roda.
  it('intervalo menor que 1 dia nao pode ser salvo', () => {
    renderAgendamento();

    fireEvent.click(screen.getByRole('button', { name: /Gerenciar tipos/i }));
    fireEvent.change(screen.getByLabelText(/Nome do novo tipo/i), {
      target: { value: 'Lubrificação' },
    });
    fireEvent.change(screen.getByLabelText(/Intervalo padrão/i), { target: { value: '-5' } });

    expect(screen.getByRole('button', { name: /Criar tipo/i })).toBeDisabled();
    expect(chamadas).toHaveLength(0);
  });

  it('operador nao ve o cadastro, mas continua escolhendo o tipo', () => {
    papel.role = 'operator';
    renderAgendamento();

    expect(screen.queryByRole('button', { name: /Gerenciar tipos/i })).toBeNull();
    expect(screen.getByText('Tipo de Manutenção *')).toBeInTheDocument();
  });

  // app_private.has_role e estrito (user_roles com a linha exata): admin nao
  // herda coordinator, logo a acao nao pode aparecer so porque
  // useRBAC().isCoordinator inclui admin.
  it('admin tambem nao ve o cadastro, porque a policy exige coordinator', () => {
    papel.role = 'admin';
    renderAgendamento();

    expect(screen.queryByRole('button', { name: /Gerenciar tipos/i })).toBeNull();
  });
});
