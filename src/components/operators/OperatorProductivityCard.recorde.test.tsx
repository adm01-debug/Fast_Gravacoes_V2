import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { OperatorProductivityMetrics } from '@/features/production';

const { filtros, ordens } = vi.hoisted(() => ({
  filtros: [] as string[],
  ordens: [] as unknown[][],
}));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const chain = {
        select: () => chain,
        eq: (coluna: string) => {
          filtros.push(coluna);
          return chain;
        },
        gte: (coluna: string) => {
          filtros.push(coluna);
          return chain;
        },
        lte: (coluna: string) => {
          filtros.push(coluna);
          return chain;
        },
        order: (...args: unknown[]) => {
          ordens.push(args);
          return chain;
        },
        limit: () => Promise.resolve({ data: [{ efficiency_rate: '97' }], error: null }),
      };
      return chain;
    },
  },
}));

import { OperatorProductivityCard } from './OperatorProductivityCard';

const operador = {
  operatorId: 'op-1',
  operatorName: 'Ana',
  avatarUrl: null,
  isActive: true,
  assignedMachines: 0,
  machineNames: [],
  efficiencyScore: 70,
  totalJobsCompleted: 0,
  totalPiecesProduced: 0,
  lossRate: 0,
  productionVelocity: 0,
  totalScans: 0,
} as unknown as OperatorProductivityMetrics;

describe('OperatorProductivityCard — recorde pessoal', () => {
  it('lê o histórico sem filtrar pelo período atual', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <OperatorProductivityCard operator={operador} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Recorde: 97%')).toBeInTheDocument();
    expect(filtros).toEqual(['operator_id', 'ranking_type']);
    // Sem a ordem decrescente o limit(1) traria o pior resultado como recorde.
    expect(ordens).toEqual([['efficiency_rate', { ascending: false, nullsFirst: false }]]);
  });
});
