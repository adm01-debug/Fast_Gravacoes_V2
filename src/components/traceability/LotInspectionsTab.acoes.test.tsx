import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

const updateInspectionMutate = vi.fn();
const deleteInspectionMutate = vi.fn();

vi.mock('@/features/inventory', () => ({
  useTraceabilityMutations: () => ({
    addInspection: { mutate: vi.fn(), isPending: false },
    updateInspection: { mutate: (...a: unknown[]) => updateInspectionMutate(...a), isPending: false },
    deleteInspection: { mutate: (...a: unknown[]) => deleteInspectionMutate(...a), isPending: false },
  }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), storage: { from: vi.fn() } },
}));

vi.mock('@/components/common/StoredEvidenceImage', () => ({
  StoredEvidenceImage: () => React.createElement('img', { alt: 'Evidência' }),
}));

import { LotInspectionsTab } from './LotInspectionsTab';
import type { LotQualityInspection, ProductionLot } from '@/features/inventory';

const lot = {
  id: 'lot-1',
  lot_number: 'L-001',
  job_id: null,
  product_name: 'Caneca',
  quantity: 10,
  produced_quantity: 10,
  status: 'in_production',
  production_date: '2026-12-01',
  expiration_date: null,
  notes: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
} as ProductionLot;

const inspecao = {
  id: 'insp-1',
  lot_id: 'lot-1',
  inspection_type: 'Visual',
  result: 'approved',
  inspector_id: null,
  inspector_name: 'Maria',
  sample_size: 5,
  defects_found: 0,
  notes: null,
  photos: [],
  inspected_at: '2026-12-01T10:00:00Z',
  created_at: '2026-12-01T10:00:00Z',
} as LotQualityInspection;

describe('LotInspectionsTab — corrigir e excluir inspeção', () => {
  beforeEach(() => vi.clearAllMocks());

  it('corrige uma inspeção existente enviando id e lot_id', () => {
    render(<LotInspectionsTab lot={lot} inspections={[inspecao]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Editar inspeção Visual' }));
    fireEvent.change(screen.getByDisplayValue('Visual'), { target: { value: 'Dimensional' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Inspeção' }));

    expect(updateInspectionMutate).toHaveBeenCalledTimes(1);
    expect(updateInspectionMutate.mock.calls[0][0]).toMatchObject({
      id: 'insp-1',
      lot_id: 'lot-1',
      inspection_type: 'Dimensional',
      inspector_name: 'Maria',
    });
  });

  it('só exclui depois da confirmação', () => {
    render(<LotInspectionsTab lot={lot} inspections={[inspecao]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir inspeção Visual' }));
    expect(deleteInspectionMutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(deleteInspectionMutate).toHaveBeenCalledWith({ id: 'insp-1', lot_id: 'lot-1' });
  });
});
