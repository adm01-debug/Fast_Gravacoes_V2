import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const { selects } = vi.hoisted(() => ({ selects: [] as { table: string; columns: string }[] }));

vi.mock('@/integrations/supabase/client', () => {
  const linhas: Record<string, unknown[]> = {
    job_status_history: [],
    machine_event_audit: [{ id: 'e1', machine_id: 'm1', performed_by: 'u1', machines: { name: 'Laser 1' } }],
    profiles: [{ id: 'u1', full_name: 'Ana' }],
  };
  return {
    supabase: {
      from: (table: string) => {
        const resposta = Promise.resolve({ data: linhas[table] ?? [], error: null });
        const chain = {
          select: (columns: string) => {
            selects.push({ table, columns });
            return chain;
          },
          order: () => chain,
          limit: () => resposta,
          in: () => resposta,
        };
        return chain;
      },
    },
  };
});

import { useDetailedAuditTrail } from './useDetailedAuditTrail';

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(
    QueryClientProvider,
    { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
    children,
  );

describe('useDetailedAuditTrail — trilha de máquinas', () => {
  // performed_by referencia auth.users: o PostgREST recusa o embed de profiles,
  // entao o nome vem de uma consulta separada.
  it('busca o autor em profiles sem embed', async () => {
    const { result } = renderHook(() => useDetailedAuditTrail(), { wrapper });

    await waitFor(() => expect(result.current.machineAudits).toHaveLength(1));

    expect(result.current.machineAudits[0].profiles).toEqual({ full_name: 'Ana' });
    expect(result.current.machineAudits[0].machines).toEqual({ name: 'Laser 1' });
    const auditoria = selects.find(s => s.table === 'machine_event_audit');
    expect(auditoria?.columns).not.toContain('profiles');
  });
});
