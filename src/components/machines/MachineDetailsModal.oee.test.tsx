import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';

// Furos 1 e 2 do grupo 216a: o painel "Saúde em Tempo Real (OEE Real)" mostrava
// 100% de disponibilidade/performance/qualidade/OEE para qualquer máquina sem
// job finalizado, e ignorava os estados de carregamento e erro do
// useSchedulingData (jobs = [] durante o fetch gerava o mesmo 100% fabricado,
// e a técnica indefinida virava a afirmação falsa "Não vinculada").

type HookState = {
  jobs?: unknown[];
  isLoadingJobs?: boolean;
  isLoadingTechniques?: boolean;
  error?: unknown;
  technique?: unknown;
};

let hookState: HookState = {};

vi.mock('./MachineHistoryTab', () => ({ MachineHistoryTab: () => null }));
vi.mock('./MachineReliabilityTab', () => ({ MachineReliabilityTab: () => null }));

vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({
    jobs: hookState.jobs ?? [],
    isLoadingJobs: hookState.isLoadingJobs ?? false,
    isLoadingTechniques: hookState.isLoadingTechniques ?? false,
    error: hookState.error ?? null,
    getTechniqueById: () => hookState.technique,
  }),
}));

// Mantém a matemática real do OEE; só o hook de rede é substituído.
vi.mock('@/features/production', async () => {
  const actual = await vi.importActual<typeof import('@/features/production/services/oeeCalculations')>(
    '@/features/production/services/oeeCalculations'
  );
  return { calculateRealOEE: actual.calculateRealOEE };
});

import { MachineDetailsModal } from './MachineDetailsModal';

const MACHINE = { id: 'm1', code: 'MQ-01', name: 'Laser Alpha', is_active: true, technique_id: 't1' };

const TECHNIQUE = { id: 't1', name: 'Gravação a Laser', color: '#f00', setup_time: 23 };

function renderModal() {
  render(<MachineDetailsModal machine={MACHINE} open onOpenChange={() => {}} />);
  return within(screen.getByRole('dialog'));
}

describe('MachineDetailsModal — OEE sem base real', () => {
  beforeEach(() => {
    hookState = {};
    vi.clearAllMocks();
  });

  it('não mostra 100% quando a máquina não tem job finalizado', () => {
    hookState = {
      technique: TECHNIQUE,
      jobs: [
        // Job desta máquina, mas em andamento: não fecha nada, não mede nada.
        {
          id: 'j1', machine_id: 'm1', status: 'in_progress',
          actual_start_time: '2026-03-02T10:00:00Z', actual_end_time: null,
          estimated_duration: 60, produced_quantity: null, lost_pieces: 0,
        },
      ],
    };
    const dialog = renderModal();

    expect(dialog.getByText(/Saúde em Tempo Real/)).toBeInTheDocument();
    // Nenhum número inventado em nenhum dos quatro indicadores.
    expect(dialog.queryAllByText('100%')).toHaveLength(0);
    expect(dialog.queryAllByText('--')).toHaveLength(4);
    expect(dialog.getByText(/Sem job finalizado nesta máquina/)).toBeInTheDocument();
    // E nada de "Produção: 0 pçs", que soaria como medição feita.
    expect(dialog.queryByText(/Produção:/)).toBeNull();
  });

  it('diz que está carregando em vez de medir sobre uma lista vazia', () => {
    hookState = { isLoadingJobs: true, isLoadingTechniques: true, jobs: [] };
    const dialog = renderModal();

    expect(dialog.queryAllByText('100%')).toHaveLength(0);
    expect(dialog.queryAllByText('--')).toHaveLength(4);
    expect(dialog.getByText(/Carregando apontamentos/)).toBeInTheDocument();
    // Furo 2: a técnica da máquina ainda não chegou — não é "Não vinculada".
    expect(dialog.queryByText('Não vinculada')).toBeNull();
    expect(dialog.getAllByText('Carregando…').length).toBeGreaterThan(0);
  });

  it('diz que a consulta falhou em vez de medir sobre uma lista vazia', () => {
    hookState = { error: new Error('falha de rede'), jobs: [] };
    const dialog = renderModal();

    expect(dialog.queryAllByText('100%')).toHaveLength(0);
    expect(dialog.queryAllByText('--')).toHaveLength(4);
    expect(dialog.getByText(/Não foi possível carregar os apontamentos/)).toBeInTheDocument();
    // Furo 2: com a consulta falhada não se afirma que a máquina não tem técnica.
    expect(dialog.queryByText('Não vinculada')).toBeNull();
    expect(dialog.getByText('Indisponível')).toBeInTheDocument();
  });

  it('mede normalmente quando há job finalizado', () => {
    hookState = {
      technique: TECHNIQUE,
      jobs: [
        {
          id: 'j1', machine_id: 'm1', status: 'finished',
          actual_start_time: '2026-03-02T10:00:00Z', actual_end_time: '2026-03-02T11:00:00Z',
          estimated_duration: 60, produced_quantity: 100, lost_pieces: 10,
        },
      ],
    };
    const dialog = renderModal();

    expect(dialog.getByText('9.1%')).toBeInTheDocument();
    expect(dialog.getByText('8.2%')).toBeInTheDocument();
    expect(dialog.getByText('Produção: 90 pçs')).toBeInTheDocument();
    expect(dialog.queryByText('--')).toBeNull();
    expect(dialog.getByText('23 min')).toBeInTheDocument();
  });
});
