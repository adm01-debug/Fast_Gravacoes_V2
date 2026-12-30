import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// A aba busca fornecedores (RPC espelho) e materiais; o teste só exercita corrigir/excluir.
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
    from: vi.fn(() => ({
      select: vi.fn(() => ({ order: vi.fn().mockResolvedValue({ data: [], error: null }) })),
    })),
  },
}));

const updateComponentMutate = vi.fn();
const deleteComponentMutate = vi.fn();

vi.mock('@/features/inventory', () => ({
  useTraceabilityMutations: () => ({
    addComponent: { mutate: vi.fn(), isPending: false },
    updateComponent: { mutate: (...a: unknown[]) => updateComponentMutate(...a), isPending: false },
    deleteComponent: { mutate: (...a: unknown[]) => deleteComponentMutate(...a), isPending: false },
  }),
  useProductionLots: () => ({ data: [] }),
}));

const papel = { atual: 'coordinator' as string | null };
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ role: papel.atual }),
}));

import { LotComponentsTab } from './LotComponentsTab';
import type { LotComponent, ProductionLot } from '@/features/inventory';
import { ConfirmationProvider } from '@/contexts/ConfirmationContext';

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

const componente = {
  id: 'comp-1',
  lot_id: 'lot-1',
  component_lot_id: null,
  material_id: null,
  component_name: 'Tinta Azul',
  quantity_used: 2,
  unit: 'L',
  supplier: 'Acme',
  batch_number: 'B-9',
  notes: null,
  created_at: '2026-12-01T10:00:00Z',
} as LotComponent;

function renderTab(components: LotComponent[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <ConfirmationProvider>
        <LotComponentsTab lot={lot} components={components} />
      </ConfirmationProvider>
    </QueryClientProvider>,
  );
}

describe('LotComponentsTab — corrigir e excluir componente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    papel.atual = 'coordinator';
  });

  it('corrige um componente existente enviando id e lot_id', () => {
    renderTab([componente]);

    fireEvent.click(screen.getByRole('button', { name: 'Editar Tinta Azul' }));
    const nome = screen.getByDisplayValue('Tinta Azul');
    fireEvent.change(nome, { target: { value: 'Tinta Verde' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(updateComponentMutate).toHaveBeenCalledTimes(1);
    expect(updateComponentMutate.mock.calls[0][0]).toMatchObject({
      id: 'comp-1',
      lot_id: 'lot-1',
      component_name: 'Tinta Verde',
      quantity_used: 2,
    });
  });

  it('só exclui depois da confirmação', async () => {
    renderTab([componente]);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Tinta Azul' }));
    expect(deleteComponentMutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(deleteComponentMutate).toHaveBeenCalledWith({ id: 'comp-1', lot_id: 'lot-1' }));
  });

  it('esconde as ações de quem não tem papel aceito pela policy', () => {
    papel.atual = 'operator';
    renderTab([componente]);

    expect(screen.queryByRole('button', { name: 'Editar Tinta Azul' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Excluir Tinta Azul' })).toBeNull();
  });
});
