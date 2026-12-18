import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

vi.mock('@/features/inventory', () => ({
  useProductionLots: () => ({
    data: [{
      id: 'lot-1',
      lot_number: 'L-001',
      job_id: 'job-1',
      product_name: 'Caneca',
      quantity: 10,
      produced_quantity: 10,
      status: 'finished',
      production_date: '2026-12-01',
      expiration_date: null,
      notes: null,
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
    }],
    isLoading: false,
  }),
  useLotComponents: () => ({ data: [], isLoading: false }),
  useLotMovements: () => ({
    data: [{
      id: 'mov-1',
      lot_id: 'lot-1',
      movement_type: 'transfer',
      quantity: 5,
      from_location: 'Estoque',
      to_location: 'Produção',
      job_id: 'job-1',
      performed_by: 'user-1',
      performed_by_name: 'Maria Souza',
      reason: null,
      created_at: '2026-12-02T10:00:00Z',
    }],
    isLoading: false,
  }),
}));

vi.mock('@/features/jobs', () => ({
  useJobStatusHistory: () => ({ history: [], isLoading: false }),
}));

import { JobTraceabilityTab } from './JobTraceabilityTab';

describe('JobTraceabilityTab — responsável da movimentação', () => {
  it('mostra quem fez a movimentação no histórico da OS', () => {
    render(<JobTraceabilityTab jobId="job-1" />);

    expect(screen.getByText('por Maria Souza')).toBeInTheDocument();
  });
});
