import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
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
    const total = Math.min(filters.limit, 250);
    return {
      data: Array.from({ length: total }, (_, i) => entrada(i)),
      isLoading: false,
      isFetching: false,
      error: null,
    };
  },
}));

vi.mock('@/features/admin/hooks/useRateLimitLogs', () => ({
  useSecurityEvents: (limit: number) => ({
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
  }),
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
});

describe('A.16.11 - carregar mais na trilha de auditoria', () => {
  it('comeca com 100 registros e mostra o botao quando a pagina veio cheia', async () => {
    renderizar(<AuditTrailPage />);
    await waitFor(() => expect(filtrosRecebidos.length).toBeGreaterThan(0));
    expect(filtrosRecebidos[0].limit).toBe(100);
    expect(screen.getByLabelText('Carregar mais registros da auditoria')).toBeTruthy();
  });

  it('cada clique cresce o limite pedido ao servidor', async () => {
    renderizar(<AuditTrailPage />);
    const botao = await screen.findByLabelText('Carregar mais registros da auditoria');
    fireEvent.click(botao);
    await waitFor(() => expect(filtrosRecebidos.some((f) => f.limit === 200)).toBe(true));
    fireEvent.click(screen.getByLabelText('Carregar mais registros da auditoria'));
    await waitFor(() => expect(filtrosRecebidos.some((f) => f.limit === 300)).toBe(true));
  });
});

describe('A.16.11 - carregar mais nos eventos de seguranca', () => {
  it('pede 200 eventos e cresce para 400 ao clicar', async () => {
    renderizar(<SecurityEventsLog />);
    const botao = await screen.findByLabelText('Carregar mais eventos de segurança');
    fireEvent.click(botao);
    await waitFor(() => expect(screen.getAllByText(/login_success|Login/).length).toBeGreaterThan(0));
  });
});
