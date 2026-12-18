import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const consultas: Array<{ tabela: string; colunas: string; filtros: Array<[string, string, unknown]> }> = [];

let linhasDaTrilha: Array<Record<string, unknown>> = [];
let perfis: Array<{ id: string; full_name: string | null }> = [];
let erroDaTrilha: (Error & { code?: string }) | null = null;
let erroDosPerfis: { message: string } | null = null;

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      select: (colunas: string) => {
        const registro = { tabela, colunas, filtros: [] as Array<[string, string, unknown]> };
        consultas.push(registro);
        const cadeia = {
          eq: (coluna: string, valor: unknown) => {
            registro.filtros.push(['eq', coluna, valor]);
            return cadeia;
          },
          in: (coluna: string, valor: unknown) => {
            registro.filtros.push(['in', coluna, valor]);
            return Promise.resolve({ data: perfis, error: erroDosPerfis });
          },
          order: () => Promise.resolve({ data: linhasDaTrilha, error: erroDaTrilha }),
        };
        return cadeia;
      },
    }),
  },
}));

const { ExecutionRecordView } = await import('./ExecutionRecordView');

const record = {
  id: 'exec-1',
  status: 'approved',
  downtime_minutes: 30,
  total_cost: 0,
  machine: { name: 'Laser 01', code: 'L01' },
};

const renderView = (
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }),
) => {
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(ExecutionRecordView, {
        record,
        validationErrors: [],
        onApprove: vi.fn(),
        onSendCorrection: vi.fn(),
      }),
    ),
  );
};

describe('ExecutionRecordView — histórico de alterações da execução TPM', () => {
  beforeEach(() => {
    consultas.length = 0;
    linhasDaTrilha = [];
    perfis = [];
    erroDaTrilha = null;
    erroDosPerfis = null;
  });

  it('mostra quem mudou o status, o valor anterior e o novo', async () => {
    linhasDaTrilha = [
      {
        id: 'log-1',
        field_name: 'status',
        old_value: 'completed',
        new_value: 'correction_requested',
        created_at: '2026-12-01T12:00:00.000Z',
        changed_by: 'user-1',
      },
    ];
    perfis = [{ id: 'user-1', full_name: 'Supervisora Ana' }];

    renderView();

    expect(await screen.findByText('Supervisora Ana')).toBeInTheDocument();
    expect(screen.getByText('Revisar')).toBeInTheDocument();
    expect(screen.getByText('Correção Solicitada')).toBeInTheDocument();

    // Sem FK para profiles o embed devolveria PGRST200: os nomes vem de uma
    // consulta separada a profiles, unida em memoria.
    const trilha = consultas.find((c) => c.tabela === 'tpm_execution_audit_logs');
    expect(trilha?.colunas).not.toMatch(/profiles/);
    expect(trilha?.filtros).toEqual([['eq', 'execution_id', 'exec-1']]);
    expect(consultas.some((c) => c.tabela === 'profiles')).toBe(true);
  });

  it('mantem a observacao reescrita visivel mesmo sem o nome do autor', async () => {
    linhasDaTrilha = [
      {
        id: 'log-2',
        field_name: 'notes',
        old_value: 'Troca de correia',
        new_value: 'Troca de correia e rolamento',
        created_at: '2026-12-02T09:30:00.000Z',
        changed_by: 'user-2',
      },
    ];
    erroDosPerfis = { message: 'RLS' };

    renderView();

    expect(await screen.findByText('Usuário não identificado')).toBeInTheDocument();
    expect(screen.getByText('Observações')).toBeInTheDocument();
    expect(screen.getByText('Troca de correia')).toBeInTheDocument();
    expect(screen.getByText('Troca de correia e rolamento')).toBeInTheDocument();
  });

  it('avisa quando nao ha alteracao registrada', async () => {
    renderView();

    expect(
      await screen.findByText('Nenhuma alteração de status ou observação registrada.'),
    ).toBeInTheDocument();
  });

  it('avisa quando a leitura da trilha falha', async () => {
    // RLS nega a leitura (42501): o tratador de retry nao repete esse erro.
    erroDaTrilha = Object.assign(new Error('permission denied for table tpm_execution_audit_logs'), {
      code: '42501',
    });

    renderView();

    expect(
      await screen.findByText('Não foi possível carregar o histórico de alterações desta execução.'),
    ).toBeInTheDocument();
  });

  it('rele a trilha quando o modal recarrega os detalhes depois de aprovar', async () => {
    linhasDaTrilha = [
      {
        id: 'log-3',
        field_name: 'status',
        old_value: 'completed',
        new_value: 'approved',
        created_at: '2026-12-03T08:00:00.000Z',
        changed_by: null,
      },
    ];

    // Aprovar ou pedir correcao chama ExecutionDetailsModal.loadDetails, que
    // troca a view pelo spinner e a remonta no mesmo QueryClient. Com cache
    // "fresco" a linha que o trigger acabou de gravar ficava de fora da trilha.
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const antes = renderView(client);
    expect(await screen.findByText('Aprovado', { selector: 'td' })).toBeInTheDocument();
    antes.unmount();

    const depois = renderView(client);
    await screen.findByText('Aprovado', { selector: 'td' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    depois.unmount();

    const leituras = consultas.filter((c) => c.tabela === 'tpm_execution_audit_logs');
    expect(leituras).toHaveLength(2);
  });
});
