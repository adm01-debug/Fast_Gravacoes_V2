import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * A regra geral de embalagem (prazos, alerta amarelo, tipos de embalagem e
 * motivos de defeito) só existia em `packaging_settings`: nenhuma tela gravava,
 * o único acesso era o `select` de usePackagingSettings. Estes testes cobrem o
 * caminho de escrita e a permissão da policy `Staff manage settings`.
 */

const mocks = vi.hoisted(() => ({
  store: {
    linha: null as Record<string, unknown> | null,
    erroSelect: null as { message: string } | null,
    atualizados: [] as Array<{ patch: Record<string, unknown>; id: string }>,
    inseridos: [] as Array<Record<string, unknown>>,
    tabelas: [] as string[],
  },
  papeis: { isCoordinator: true, isManager: false, isAdmin: false },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

vi.mock('@/features/auth', () => ({ useRBAC: () => mocks.papeis }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      mocks.store.tabelas.push(tabela);
      return {
        select: () => ({
          limit: () => ({
            maybeSingle: () =>
              Promise.resolve({
                data: mocks.store.erroSelect ? null : mocks.store.linha,
                error: mocks.store.erroSelect,
              }),
          }),
        }),
        update: (patch: Record<string, unknown>) => ({
          eq: (_coluna: string, valor: string) => {
            mocks.store.atualizados.push({ patch, id: valor });
            return Promise.resolve({ error: null });
          },
        }),
        insert: (linha: Record<string, unknown>) => {
          mocks.store.inseridos.push(linha);
          return Promise.resolve({ error: null });
        },
      };
    },
  },
}));

import { PackagingGeneralSettingsCard } from './PackagingGeneralSettingsCard';

const LINHA = {
  id: 'cfg-1',
  package_types: ['caixa', 'saco'],
  defect_reasons: ['print_misalignment', 'scratch', 'other'],
  weight_unit: 'kg',
  sla_triage_hours: 4,
  sla_packaging_hours: 8,
  sla_total_hours: 24,
  warning_threshold_pct: 75,
};

function renderizar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PackagingGeneralSettingsCard />
    </QueryClientProvider>,
  );
}

describe('PackagingGeneralSettingsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.store.linha = { ...LINHA };
    mocks.store.erroSelect = null;
    mocks.store.atualizados = [];
    mocks.store.inseridos = [];
    mocks.store.tabelas = [];
    mocks.papeis = { isCoordinator: true, isManager: false, isAdmin: false };
  });

  it('mostra a regra do banco e grava prazo, alerta, tipos e motivos editados', async () => {
    renderizar();

    const triagem = await screen.findByLabelText('Triagem (h)');
    expect(triagem).toHaveValue(4);
    expect(screen.getByText('caixa')).toBeInTheDocument();
    expect(screen.getByLabelText('Arranhão')).toBeChecked();
    expect(screen.getByLabelText('Desvio de cor')).not.toBeChecked();

    await userEvent.clear(triagem);
    await userEvent.type(triagem, '6');
    await userEvent.clear(screen.getByLabelText('Alerta amarelo (%)'));
    await userEvent.type(screen.getByLabelText('Alerta amarelo (%)'), '80');

    await userEvent.type(screen.getByLabelText('Tipos de embalagem'), 'caixa reforçada');
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover saco' }));

    await userEvent.click(screen.getByLabelText('Arranhão'));
    await userEvent.click(screen.getByLabelText('Desvio de cor'));

    await userEvent.click(screen.getByRole('button', { name: /Salvar regra geral/i }));

    await waitFor(() => expect(mocks.store.atualizados).toHaveLength(1));
    expect(mocks.store.tabelas).toContain('packaging_settings');
    expect(mocks.store.atualizados[0]).toEqual({
      id: 'cfg-1',
      patch: {
        package_types: ['caixa', 'caixa reforçada'],
        defect_reasons: ['print_misalignment', 'other', 'color_deviation'],
        sla_triage_hours: 6,
        sla_packaging_hours: 8,
        sla_total_hours: 24,
        warning_threshold_pct: 80,
      },
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Regra geral de embalagem salva.');
  });

  it('sem linha no banco, avisa e o primeiro salvamento insere a regra', async () => {
    mocks.store.linha = null;
    renderizar();

    expect(await screen.findByText(/Nenhuma regra geral salva ainda/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Desalinhamento de impressão')).toBeChecked();

    await userEvent.click(screen.getByRole('button', { name: /Salvar regra geral/i }));

    await waitFor(() => expect(mocks.store.inseridos).toHaveLength(1));
    expect(mocks.store.inseridos[0]).toMatchObject({
      package_types: ['caixa', 'saco', 'envelope', 'pallet'],
      sla_triage_hours: 4,
      warning_threshold_pct: 75,
    });
    expect(mocks.store.inseridos[0].defect_reasons).toHaveLength(7);
  });

  it('operador não grava: campos e botão ficam desabilitados', async () => {
    mocks.papeis = { isCoordinator: false, isManager: false, isAdmin: false };
    renderizar();

    expect(await screen.findByLabelText('Triagem (h)')).toBeDisabled();
    expect(screen.getByLabelText('Arranhão')).toBeDisabled();
    expect(screen.getByRole('button', { name: /Salvar regra geral/i })).toBeDisabled();
  });

  it('recusa salvar sem nenhum tipo de embalagem', async () => {
    renderizar();

    await screen.findByText('caixa');
    await userEvent.click(screen.getByRole('button', { name: 'Remover caixa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover saco' }));
    await userEvent.click(screen.getByRole('button', { name: /Salvar regra geral/i }));

    expect(mocks.toastError).toHaveBeenCalledWith('Deixe pelo menos um tipo de embalagem na lista.');
    expect(mocks.store.atualizados).toHaveLength(0);
  });

  it('mostra erro de leitura com botão de tentar novamente', async () => {
    mocks.store.erroSelect = { message: 'permission denied' };
    renderizar();

    expect(await screen.findByText(/permission denied/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tentar novamente/i })).toBeInTheDocument();
  });
});
