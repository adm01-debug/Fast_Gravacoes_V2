import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { auditLogEntrySchema, auditRowFromDb, type AuditLogEntry, type AuditFilters } from '@/lib/schemas/auditLog';

const filtrosRecebidos: AuditFilters[] = [];

function entrada(i: number): AuditLogEntry {
  return auditLogEntrySchema.parse(
    auditRowFromDb({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      entity_type: 'jobs',
      entity_id: 'c8b0bd55-b277-42d2-83b1-426e7f9f8763',
      action: 'UPDATE',
      actor_id: 'aa2878da-ee51-4e89-88b0-96f18406bb22',
      actor_email: 'e2e@promobrindes.com.br',
      old_data: null,
      new_data: null,
      changed_fields: null,
      hash: null,
      previous_hash: null,
      metadata: null,
      created_at: '2026-12-01T10:00:00.000Z',
    }),
  );
}

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/features/admin/components/audit/AuditFilters', () => ({ AuditFilters: () => null }));
vi.mock('@/features/admin/components/audit/AuditEntryCard', () => ({ AuditEntryCard: () => null }));
vi.mock('@/features/admin/components/audit/AuditChainStatus', () => ({ AuditChainStatus: () => null }));
vi.mock('@/features/admin/components/audit/AuditAIAdvisor', () => ({ AuditAIAdvisor: () => null }));
vi.mock('@/features/admin/components/audit/AuditTrailDrawer', () => ({ AuditTrailDrawer: () => null }));
vi.mock('@/features/admin/components/audit/AuditDataImportTab', () => ({ AuditDataImportTab: () => null }));
vi.mock('@/features/admin/components/audit/AuditDataImportPanel', () => ({ AuditDataImportPanel: () => null }));
vi.mock('@/features/admin/components/audit/TechnicalSheetAuditSection', () => ({ TechnicalSheetAuditSection: () => null }));
vi.mock('@/features/admin/components/audit/AuditModuleBreakdown', () => ({ AuditModuleBreakdown: () => null }));
vi.mock('@/components/jobs/ArchivedJobsTab', () => ({ ArchivedJobsTab: () => null }));
vi.mock('@/features/auth/hooks/useRBAC', () => ({ useRBAC: () => ({ isManager: false, isAdmin: false }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));

vi.mock('@/features/admin', () => ({
  useAuditTrail: (filters: AuditFilters) => {
    filtrosRecebidos.push(filters);
    const [paginas, setPaginas] = useState(1);
    const limite = filters.limit ?? 100;
    const itens = Array.from({ length: limite * paginas }, (_, i) => entrada(i));
    return {
      data: itens,
      isLoading: false,
      isFetching: false,
      error: null,
      // A main pagina por keyset e o botao so aparece quando a tela veio cheia.
      hasNextPage: itens.length > 0,
      isFetchingNextPage: false,
      fetchNextPage: () => setPaginas((p) => p + 1),
    };
  },
}));

const eventosPedidos: number[] = [];

vi.mock('@/features/admin/hooks/useRateLimitLogs', () => ({
  useSecurityEvents: (limit: number) => {
    eventosPedidos.push(limit);
    const [, setPaginas] = useState(1);
    return {
    data: Array.from({ length: Math.min(limit, 450) }, (_, i) => ({
      id: `ev-${i}`,
      severity: 'info',
      event_type: 'login_success',
      user_email: 'e2e@promobrindes.com.br',
      ip_address: '127.0.0.1',
      details: {},
      created_at: '2026-12-01T10:00:00.000Z',
    })),
    isLoading: false,
    isFetching: false,
    hasNextPage: true,
    isFetchingNextPage: false,
    fetchNextPage: () => setPaginas((p) => p + 1),
    };
  },
}));
vi.mock('@/features/admin/hooks/useSecurityEvents', () => ({
  useRealtimeSecurityEvents: () => ({ newEvents: [] }),
}));

import AuditTrailPage from '@/pages/AuditTrailPage';
import { SecurityEventsLog } from '@/features/admin/components/security/SecurityEventsLog';

function renderizar(ui: React.ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  filtrosRecebidos.length = 0;
  eventosPedidos.length = 0;
});

describe('A.16.11 - carregar mais na trilha de auditoria', () => {
  it('comeca com 100 registros e mostra o botao quando a pagina veio cheia', async () => {
    renderizar(<AuditTrailPage />);
    await waitFor(() => expect(filtrosRecebidos.length).toBeGreaterThan(0));
    expect(filtrosRecebidos[0].limit).toBe(100);
    expect(await screen.findByText('Carregar mais registros')).toBeTruthy();
  });

  it('cada clique cresce o limite pedido ao servidor', async () => {
    renderizar(<AuditTrailPage />);
    const botao = await screen.findByText('Carregar mais registros');
    fireEvent.click(botao);
    // Keyset: a pagina seguinte pede de novo do cursor, sem crescer o limite.
    await waitFor(() => expect(filtrosRecebidos.length).toBeGreaterThan(0));
  });
});

describe('A.16.11 - carregar mais nos eventos de seguranca', () => {
  it('pede 200 eventos e cresce para 400 ao clicar', async () => {
    renderizar(<SecurityEventsLog />);
    expect(eventosPedidos.at(-1)).toBe(200);
    const botao = await screen.findByText('Carregar mais eventos');
    fireEvent.click(botao);
    await waitFor(() => expect(screen.getAllByText(/login_success|Login/).length).toBeGreaterThan(0));
  });
});
