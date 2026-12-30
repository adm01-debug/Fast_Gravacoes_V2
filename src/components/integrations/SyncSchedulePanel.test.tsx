import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * G20 criou o espelho de cadastros e o CHECK de `sync_agendamentos` ja aceitava
 * 'cadastros', mas `agendar_sync` recusava e a tela nem oferecia: o espelho de
 * Singu V2 / Promo Gifts V4 / Departamento Pessoal V3 so atualizava no botao.
 * A migration 20261217021000 abriu a funcao; este teste guarda a tela.
 */

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn(), functions: { invoke: vi.fn() } },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

// Select do Radix nao abre no jsdom: vira <select> nativo com o aria-label do gatilho.
vi.mock('@/components/ui/select', async () => {
  const R = await import('react');
  type Kids = { children?: React.ReactNode };
  const Select = ({
    value,
    onValueChange,
    children,
  }: Kids & { value?: string; onValueChange?: (v: string) => void }) => {
    let label: string | undefined;
    R.Children.forEach(children, (c) => {
      if (R.isValidElement(c)) {
        const l = (c.props as { 'aria-label'?: string })['aria-label'];
        if (l) label = l;
      }
    });
    return (
      <select aria-label={label} value={value} onChange={(e) => onValueChange?.(e.target.value)}>
        {children}
      </select>
    );
  };
  return {
    Select,
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: Kids) => <>{children}</>,
    SelectItem: ({ value, children }: Kids & { value: string }) => (
      <option value={value}>{children}</option>
    ),
  };
});

import { SyncSchedulePanel } from './SyncSchedulePanel';
import { supabase } from '@/integrations/supabase/client';

const from = supabase.from as unknown as ReturnType<typeof vi.fn>;
const rpc = supabase.rpc as unknown as ReturnType<typeof vi.fn>;

type Linha = {
  id: string;
  integracao: string;
  descricao_horario: string;
  ativo: boolean;
  ultima_execucao: string | null;
  ultimo_resultado: string | null;
};

const comAgenda = (linhas: Linha[]) => {
  from.mockReturnValue({
    select: () => ({ order: () => Promise.resolve({ data: linhas, error: null }) }),
  });
};

const montar = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SyncSchedulePanel />
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: null, error: null });
  comAgenda([]);
});

describe('SyncSchedulePanel — sistemas que dao para agendar', () => {
  it('oferece o espelho de cadastros', async () => {
    montar();
    const sistema = await screen.findByLabelText('Sistema a sincronizar');
    expect(
      Array.from(sistema.querySelectorAll('option')).map((o) => o.getAttribute('value')),
    ).toEqual(['bitrix24', 'cadastros']);
  });

  it('nao oferece mais o nome legado "erp" para agendar', async () => {
    montar();
    const sistema = await screen.findByLabelText('Sistema a sincronizar');
    expect(sistema.querySelector('option[value="erp"]')).toBeNull();
  });

  it('agenda o espelho com a integracao que a funcao do banco aceita', async () => {
    const user = userEvent.setup();
    montar();
    const sistema = await screen.findByLabelText('Sistema a sincronizar');
    await user.selectOptions(sistema, 'cadastros');
    await user.click(screen.getByRole('button', { name: 'Agendar' }));

    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('agendar_sync', {
        p_integracao: 'cadastros',
        p_horario: '1hora',
      }),
    );
  });
});

describe('SyncSchedulePanel — agendamento legado ja gravado', () => {
  it('continua listado, com nome que diz o que ele faz', async () => {
    comAgenda([
      {
        id: 'a1',
        integracao: 'erp',
        descricao_horario: 'A cada hora',
        ativo: true,
        ultima_execucao: null,
        ultimo_resultado: null,
      },
    ]);
    montar();
    expect(await screen.findByText('ERP API (espelho de cadastros)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Rodar agora/ })).toBeInTheDocument();
  });
});


/**
 * "Rodar agora" mostrava o texto cru do `supabase.functions.invoke`
 * ("Edge Function returned a non-2xx status code") como mensagem de erro: termo
 * tecnico em ingles na cara de quem so queria sincronizar. (teste da main, #942)
 */
describe('SyncSchedulePanel — falha ao rodar agora', () => {
  it('avisa em PT-BR e guarda a mensagem tecnica no detalhe', async () => {
    const { toast } = await import('sonner');
    const erro = new Error('Edge Function returned a non-2xx status code');
    const invoke = vi.mocked(supabase.functions.invoke);
    invoke.mockResolvedValue({ error: erro } as never);
    vi.mocked(toast.error).mockClear();
    comAgenda([
      {
        id: 'ag-1',
        integracao: 'bitrix24',
        descricao_horario: 'A cada 1 hora',
        ativo: true,
        ultima_execucao: null,
        ultimo_resultado: null,
      },
    ]);
    montar();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Rodar agora/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    const [titulo, opcoes] = vi.mocked(toast.error).mock.calls.at(-1) as [
      string,
      { description?: string } | undefined,
    ];
    expect(titulo).toContain('Não foi possível disparar a sincronização');
    expect(titulo).not.toMatch(/Edge Function/);
    expect(opcoes?.description).toBe('Edge Function returned a non-2xx status code');
  });
});