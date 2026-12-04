import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { act, render } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

// Os tres destinos da busca global (`/kanban?focus=`, `/machines?focus=` e
// `/inventory?focus=`) precisam de um elemento `data-focus-id` na tela, senao o
// deep-link leva a tela certa e nao destaca nada. Este teste monta o cartao
// REAL de cada tela junto do hook REAL e cobra o destaque no DOM.

vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: () => {},
    transform: null,
    transition: undefined,
    isDragging: false,
    isSorting: false,
  }),
}));

vi.mock('@/features/jobs', () => ({
  useJobInventoryCheck: () => ({ lowStockItems: [], outOfStockItems: [] }),
}));

vi.mock('@/components/machines/MachineCard', () => ({
  MachineCard: ({ machine }: { machine: { name: string } }) => <div>{machine.name}</div>,
}));

vi.mock('@/components/inventory/QRLabelModal', () => ({ QRLabelModal: () => null }));

import type { DbJob, DbMachine } from '@/features/jobs';
import { useDeepLinkFocus } from './use-deeplink-focus';
import { DraggableJobCard } from '@/components/kanban/DraggableJobCard';
import { MachinesByTechniqueList } from '@/components/machines/MachinesByTechniqueList';
import { InventoryCard } from '@/features/inventory/components/inventory-page/InventoryCard';

function FocusHarness({ children }: { children: React.ReactNode }) {
  useDeepLinkFocus();
  return <>{children}</>;
}

function renderWithFocus(focus: string, children: React.ReactNode) {
  const utils = render(
    <MemoryRouter initialEntries={[`/x?focus=${focus}`]}>
      <FocusHarness>{children}</FocusHarness>
    </MemoryRouter>
  );
  // O hook espera a transicao de pagina antes da primeira tentativa (350ms).
  act(() => {
    vi.advanceTimersByTime(500);
  });
  return utils;
}

const JOB = {
  id: 'job-1',
  order_number: 'OP-1234',
  client: 'ACME Brindes',
  product: 'Caneca 300ml',
  priority: 'medium',
  status: 'production',
  quantity: 100,
  produced_quantity: 10,
  updated_at: new Date().toISOString(),
  scheduled_date: null,
  technique_id: 'tec-1',
  machine_id: null,
};

const MACHINE = {
  id: 'mach-1',
  name: 'Tampografica 02',
  code: 'TAMP-02',
  is_active: true,
  technique_id: 'tec-1',
};

const ITEM = {
  id: 'item-1',
  name: 'Tinta Preta ACME',
  category: 'ink',
  current_stock: 12,
  unit: 'L',
  min_stock_level: 5,
  location: 'A1',
  specification: null,
  price_per_unit: 10,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('deep-link ?focus= nos tres destinos da busca global', () => {
  beforeAll(() => {
    if (!window.matchMedia) {
      window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia;
    }
    // jsdom nao implementa scrollIntoView, que o hook chama ao achar o alvo.
    Element.prototype.scrollIntoView = function scrollIntoView() {};
  });

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('destaca o cartao da OS no Kanban', () => {
    const { container } = renderWithFocus(
      JOB.id,
      <DraggableJobCard
        job={JOB as unknown as DbJob}
        technique={undefined}
        machine={null}
        onClick={() => {}}
      />
    );

    const alvo = container.querySelector(`[data-focus-id="${JOB.id}"]`);
    expect(alvo, 'cartao do Kanban sem data-focus-id').not.toBeNull();
    expect(alvo?.classList.contains('deeplink-focus-highlight')).toBe(true);
  });

  it('destaca a maquina na lista de maquinas', () => {
    const { container } = renderWithFocus(
      MACHINE.id,
      <MachinesByTechniqueList
        machinesByTechnique={{ 'tec-1': [MACHINE as unknown as DbMachine] }}
        getTechniqueById={() => undefined}
        selectedMachines={new Set<string>()}
        onToggleSelect={() => {}}
        onToggleGroup={() => {}}
        oeeData={null}
        onOpenSettings={() => {}}
        onShowQR={() => {}}
        onShowDetails={() => {}}
      />
    );

    const alvo = container.querySelector(`[data-focus-id="${MACHINE.id}"]`);
    expect(alvo, 'maquina sem data-focus-id').not.toBeNull();
    expect(alvo?.classList.contains('deeplink-focus-highlight')).toBe(true);
  });

  it('destaca o material no estoque', () => {
    const { container } = renderWithFocus(
      ITEM.id,
      <InventoryCard
        item={ITEM}
        onMovement={async () => undefined}
        isSelected={false}
        onSelect={() => {}}
        canAdjustStock
      />
    );

    const alvo = container.querySelector(`[data-focus-id="${ITEM.id}"]`);
    expect(alvo, 'material sem data-focus-id').not.toBeNull();
    expect(alvo?.classList.contains('deeplink-focus-highlight')).toBe(true);
  });
});
