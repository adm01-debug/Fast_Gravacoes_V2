import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

// A linha do tempo de status estava presa ao lote: sem registro em
// production_lots a aba devolvia "Sem dados de rastreabilidade" e escondia o
// job_status_history, que o trigger tr_audit_job_status grava em toda troca de
// status (docs/contexto/supabase/triggers.md), independente de lote.

type Lot = {
  id: string;
  job_id: string;
  lot_number: string;
  production_date: string;
  status: string;
};

type HistoryItem = {
  id: string;
  job_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  created_at: string;
  changed_by_profile?: { full_name: string };
};

let lots: Lot[] = [];
let history: HistoryItem[] = [];

vi.mock('@/features/inventory', () => ({
  useProductionLots: () => ({ data: lots, isLoading: false }),
  useLotComponents: () => ({ data: [], isLoading: false }),
  useLotMovements: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/features/jobs', () => ({
  useJobStatusHistory: () => ({ history, isLoading: false }),
}));

import { JobTraceabilityTab } from './JobTraceabilityTab';

const HISTORY: HistoryItem[] = [
  {
    id: 'h2',
    job_id: 'job-1',
    previous_status: 'in_progress',
    new_status: 'completed',
    changed_by: 'u1',
    created_at: '2026-03-02T13:45:00Z',
    changed_by_profile: { full_name: 'Ana Souza' },
  },
  {
    id: 'h1',
    job_id: 'job-1',
    previous_status: null,
    new_status: 'pending',
    changed_by: null,
    created_at: '2026-03-01T09:00:00Z',
  },
];

describe('JobTraceabilityTab — histórico de status sem lote', () => {
  beforeEach(() => {
    lots = [];
    history = [];
    vi.clearAllMocks();
  });

  it('mostra a linha do tempo de status de OS sem lote de produção', () => {
    history = HISTORY;

    render(<JobTraceabilityTab jobId="job-1" />);

    // O vazio do lote continua, mas só no bloco do lote.
    expect(screen.getByText('Sem dados de rastreabilidade')).toBeInTheDocument();
    // E o audit de status aparece com os dados do banco.
    expect(screen.getByText('Rastreabilidade de Fluxo (Status Audit)')).toBeInTheDocument();
    expect(screen.getByText('completed')).toBeInTheDocument();
    expect(screen.getByText('anterior: in_progress')).toBeInTheDocument();
    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
  });

  it('mostra o vazio do histórico quando a OS sem lote nunca trocou de status', () => {
    render(<JobTraceabilityTab jobId="job-1" />);

    expect(screen.getByText('Nenhum histórico de status registrado.')).toBeInTheDocument();
  });

  it('mantém lote e histórico juntos quando a OS tem lote', () => {
    lots = [
      {
        id: 'lot-1',
        job_id: 'job-1',
        lot_number: 'LOTE-9',
        production_date: '2026-03-01',
        status: 'finished',
      },
    ];
    history = HISTORY;

    render(<JobTraceabilityTab jobId="job-1" />);

    expect(screen.getByText('Lote: LOTE-9')).toBeInTheDocument();
    expect(screen.getByText('Rastreabilidade de Fluxo (Status Audit)')).toBeInTheDocument();
    expect(screen.queryByText('Sem dados de rastreabilidade')).not.toBeInTheDocument();
  });
});
