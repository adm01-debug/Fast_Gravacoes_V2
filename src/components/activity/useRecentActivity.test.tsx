import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

// #168/#169: o painel "Atividade Recente" lia useActivityLog e ninguem
// chamava addEntry — nunca mostrava nada. Agora le a trilha real (audit_log).

const trail: { data?: unknown; isLoading?: boolean } = {};

vi.mock('@/features/admin/hooks/useAuditTrail', () => ({
  useAuditTrail: () => ({ data: trail.data, isLoading: trail.isLoading ?? false }),
}));

import { useRecentActivity } from './ActivityLog';

describe('useRecentActivity', () => {
  it('vazio quando nao ha registros', () => {
    trail.data = [];
    const { result } = renderHook(() => useRecentActivity());
    expect(result.current.entries).toHaveLength(0);
  });

  it('converte os registros do audit_log no formato do painel', () => {
    trail.data = [
      {
        id: 'aaaaaaaa-0000-0000-0000-000000000001',
        entity_type: 'jobs',
        entity_id: 'ffffffff-0000-0000-0000-000000000001',
        action: 'UPDATE',
        actor_id: 'u-1',
        actor_email: 'ana@promo.com',
        changed_fields: ['status'],
        old_values: { status: 'pending' },
        new_values: { status: 'in_progress' },
        created_at: '2026-12-05T12:00:00Z',
      },
    ];
    const { result } = renderHook(() => useRecentActivity());
    const [entry] = result.current.entries;

    expect(entry.type).toBe('update');
    expect(entry.title).toContain('OS ffffffff');
    expect(entry.user).toEqual({ name: 'ana@promo.com' });
    expect(entry.changes).toEqual([{ field: 'status', from: 'pending', to: 'in_progress' }]);
    expect(entry.timestamp.toISOString()).toBe('2026-12-05T12:00:00.000Z');
  });

  it('cria/remove mapeiam para os tipos certos', () => {
    trail.data = [
      { id: 'a1', entity_type: 'machines', entity_id: 'x', action: 'INSERT', actor_id: null, actor_email: null, changed_fields: null, old_values: null, new_values: null, created_at: '2026-12-05T12:00:00Z' },
      { id: 'a2', entity_type: 'jobs', entity_id: 'y', action: 'DELETE', actor_id: null, actor_email: null, changed_fields: null, old_values: null, new_values: null, created_at: '2026-12-05T11:00:00Z' },
    ];
    const { result } = renderHook(() => useRecentActivity());
    expect(result.current.entries.map((e) => e.type)).toEqual(['create', 'delete']);
    expect(result.current.entries[0].title).toContain('Máquina');
  });
});
