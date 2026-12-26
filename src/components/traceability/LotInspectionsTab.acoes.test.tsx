import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

vi.mock('@/lib/storage', () => ({ uploadOwnedFile: vi.fn(async (_b: string, path: string) => ({ path, signedUrl: 'https://exemplo/x.jpg' })) }));
vi.mock('@/lib/file-validation', () => ({ validateFileMagicBytes: vi.fn(async () => ({ isValid: true })) }));
// A.1.11: comprime antes de subir e envia em paralelo.
vi.mock('@/lib/imageCompression', () => ({
  compressImage: vi.fn(async (f: File) => f),
  mapComLimite: async (itens: readonly unknown[], _l: number, tarefa: (i: unknown, n: number) => Promise<unknown>) =>
    Promise.all(itens.map(tarefa)),
}));

vi.mock('@/components/common/StoredEvidenceImage', () => ({
  StoredEvidenceImage: () => React.createElement('img', { alt: 'Evidência' }),
}));

import { LotInspectionsTab } from './LotInspectionsTab';
import type { LotQualityInspection, ProductionLot } from '@/features/inventory';
import { uploadOwnedFile } from '@/lib/storage';
import { compressImage } from '@/lib/imageCompression';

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

describe('A.1.11 - fotos da inspecao comprimidas e em paralelo', () => {
  it('recomprime cada foto antes de enviar e grava as duas', async () => {
    render(<LotInspectionsTab lot={lot} inspections={[]} />);

    fireEvent.click(screen.getByRole('button', { name: /Nova Inspe/ }));
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeTruthy();

    const fotos = [
      new File(['a'], 'amostra-1.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'amostra-2.jpg', { type: 'image/jpeg' }),
    ];
    fireEvent.change(input, { target: { files: fotos } });

    await waitFor(() => expect(vi.mocked(uploadOwnedFile)).toHaveBeenCalledTimes(2));
    expect(vi.mocked(compressImage)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(uploadOwnedFile).mock.calls.every((c) => c[0] === 'production-photos')).toBe(true);
    expect(String(vi.mocked(uploadOwnedFile).mock.calls[0][1])).toContain('inspections/lot-1/');
  });
});

describe('LotInspectionsTab — QA.295 estado de erro da leitura', () => {
  beforeEach(() => vi.clearAllMocks());

  it('com a leitura falhando, avisa e oferece tentar de novo em vez de dizer que nao ha inspecao', () => {
    const tentar = vi.fn();
    render(<LotInspectionsTab lot={lot} inspections={undefined} erroLeitura onTentarNovamente={tentar} />);

    expect(screen.getByText('Não foi possível carregar as inspeções')).toBeTruthy();
    expect(screen.queryByText(/nenhuma inspe/i)).toBeNull();
    expect(screen.queryByText('Dashboard de Qualidade')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(tentar).toHaveBeenCalledTimes(1);
  });

  it('com a leitura ok, mostra os cartoes de qualidade junto da lista', () => {
    render(<LotInspectionsTab lot={lot} inspections={[inspecao]} />);
    expect(screen.getByText('Dashboard de Qualidade')).toBeTruthy();
    expect(screen.queryByText('Não foi possível carregar as inspeções')).toBeNull();
  });
});
