import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { DbJob } from '@/features/jobs';

vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: undefined,
    isDragging: false,
    isSorting: false,
  }),
}));
vi.mock('@dnd-kit/utilities', () => ({ CSS: { Transform: { toString: () => undefined } } }));
vi.mock('@/features/jobs', () => ({
  useJobInventoryCheck: () => ({ lowStockItems: [], outOfStockItems: [], isCheckUnavailable: false }),
  canTransition: () => true,
}));
vi.mock('./KanbanFiltersBar', () => ({}));

import { DraggableJobCard } from './DraggableJobCard';

const job = {
  id: 'job-1',
  order_number: '123',
  client: 'Cliente',
  product: 'Produto',
  quantity: 10,
  produced_quantity: 5,
  priority: 'urgent',
  status: 'pending',
  technique_id: 'tec-1',
  updated_at: new Date().toISOString(),
  scheduled_date: null,
} as unknown as DbJob;

describe('DraggableJobCard — prioridade nao depende so de cor (A.18.105)', () => {
  it('modo compacto escreve a prioridade e o tempo no status', () => {
    render(
      <DraggableJobCard job={job} technique={undefined} machine={null} onClick={vi.fn()} viewMode="compact" />
    );

    expect(screen.getByText('Urgente')).toBeTruthy();
    expect(screen.getByText('<1d')).toBeTruthy();
    expect(screen.getByLabelText('Prioridade Urgente')).toBeTruthy();
  });
});
