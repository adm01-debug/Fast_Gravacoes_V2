import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { auditRowFromDb, auditLogEntrySchema, type AuditLogEntry } from '@/lib/schemas/auditLog';

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/features/admin/components/audit/AuditFilters', () => ({ AuditFilters: () => null }));
vi.mock('@/features/admin/components/audit/AuditEntryCard', () => ({ AuditEntryCard: () => null }));
vi.mock('@/features/admin/components/audit/AuditChainStatus', () => ({ AuditChainStatus: () => null }));
vi.mock('@/features/admin/components/audit/AuditAIAdvisor', () => ({ AuditAIAdvisor: () => null }));
vi.mock('@/features/admin/components/audit/AuditTrailDrawer', () => ({ AuditTrailDrawer: () => null }));
vi.mock('@/features/admin/components/audit/AuditDataImportTab', () => ({ AuditDataImportTab: () => <div>import-lotes</div> }));
vi.mock('@/features/admin/components/audit/AuditDataImportPanel', () => ({ AuditDataImportPanel: () => <div>import-cadastro</div> }));
vi.mock('@/features/auth/hooks/useRBAC', () => ({ useRBAC: () => ({ isManager: false, isAdmin: false }) }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

function linha(entityType: string, id: string): AuditLogEntry {
  return auditLogEntrySchema.parse(
    auditRowFromDb({
      id,
      entity_type: entityType,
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

// jobs e' o unico entity_type que a lista fixa antiga acertava; shipments e
// user_role sao gravados pelo audit_logistics_changes e pelo log_role_changes e
// nao apareciam em nenhuma barra.
const entradas = [
  linha('jobs', '5e1f97a3-c237-4a5f-8ef0-9cfa7d1277e1'),
  linha('jobs', '1c3f97a3-c237-4a5f-8ef0-9cfa7d1277e2'),
  linha('shipments', '2c3f97a3-c237-4a5f-8ef0-9cfa7d1277e3'),
  linha('user_role', '3c3f97a3-c237-4a5f-8ef0-9cfa7d1277e4'),
];

vi.mock('@/features/admin', () => ({
  useAuditTrail: () => ({ data: entradas, isLoading: false, error: null }),
}));

import AuditTrailPage from './AuditTrailPage';
import { supabase } from '@/integrations/supabase/client';

function construtor(resultado: { data?: unknown[] | null; error?: unknown }) {
  const builder: Record<string, unknown> = {};
  for (const metodo of ['select', 'order', 'limit', 'gte', 'lte']) {
    builder[metodo] = vi.fn(() => builder);
  }
  builder.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve({ data: resultado.data ?? null, error: resultado.error ?? null }).then(resolve);
  return builder;
}

function renderizar() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <AuditTrailPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function eventosDe(rotulo: string) {
  return screen.getByText(rotulo).parentElement?.textContent ?? '';
}

describe('AuditTrailPage — alterações por módulo', () => {
  it('lista os módulos que o audit_log realmente grava e soma máquina e ficha técnica', async () => {
    (supabase.from as unknown as ReturnType<typeof vi.fn>).mockImplementation((tabela: string) =>
      tabela === 'machine_event_audit'
        ? construtor({ data: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }] })
        : construtor({ data: [{ id: 'f1' }] }),
    );

    renderizar();
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Visão 360/i }));

    await waitFor(() => expect(screen.getByText('Máquinas')).toBeInTheDocument());

    expect(eventosDe('Ordens de serviço')).toContain('2 eventos');
    expect(eventosDe('Envios')).toContain('1 eventos');
    expect(eventosDe('Papéis de usuário')).toContain('1 eventos');
    // machine_event_audit e technical_sheet_audit: trilha propria, fora do audit_log.
    expect(eventosDe('Máquinas')).toContain('3 eventos');
    expect(eventosDe('Fichas técnicas')).toContain('1 eventos');

    // Nenhuma barra de zero eterno: 'machines'/'technical_sheets'/'maintenance'
    // nunca chegam ao audit_log.
    expect(screen.queryByText('machines')).toBeNull();
    expect(screen.queryByText('technical_sheets')).toBeNull();
    expect(screen.queryByText('maintenance')).toBeNull();
    expect(screen.queryByText('0 eventos')).toBeNull();
  });

  it('avisa quando não consegue ler a trilha de máquina e de ficha técnica', async () => {
    (supabase.from as unknown as ReturnType<typeof vi.fn>).mockImplementation(() =>
      construtor({ error: { message: 'permission denied' } }),
    );

    renderizar();
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Visão 360/i }));

    await waitFor(() =>
      expect(
        screen.getByText(/Não foi possível somar a trilha de máquina e de ficha técnica/i),
      ).toBeInTheDocument(),
    );
    // A trilha do audit_log continua somada mesmo sem as tabelas laterais.
    expect(eventosDe('Ordens de serviço')).toContain('2 eventos');
  });
});

// O painel de importacao de cadastro (maquinas e itens de inventario) ficou
// pronto em src/features/admin/components/audit/AuditDataImportPanel.tsx e
// nunca foi montado em tela. A aba de importacao agora cobre as duas coisas:
// lotes (AuditDataImportTab) e cadastro (AuditDataImportPanel).
describe('AuditTrailPage - aba de importacao', () => {
  it('mostra a importacao de lotes e a de cadastro na mesma aba', async () => {
    (supabase.from as unknown as ReturnType<typeof vi.fn>).mockImplementation(() =>
      construtor({ data: [] }),
    );

    renderizar();
    fireEvent.mouseDown(screen.getByRole('tab', { name: /Importa/i }));

    await waitFor(() => expect(screen.getByText('import-lotes')).toBeInTheDocument());
    expect(screen.getByText('import-cadastro')).toBeInTheDocument();
  });
});
