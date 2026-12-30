import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { auditRowFromDb, auditLogEntrySchema, type AuditLogEntry } from '@/lib/schemas/auditLog';

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/features/admin/components/audit/AuditFilters', () => ({ AuditFilters: () => null }));
vi.mock('@/features/admin/components/audit/AuditChainStatus', () => ({ AuditChainStatus: () => null }));
vi.mock('@/features/admin/components/audit/AuditAIAdvisor', () => ({ AuditAIAdvisor: () => null }));
// A aba de arquivadas e' condicionada ao papel: sem este mock, useRBAC chama
// useAuth e lanca fora do AuthProvider.
vi.mock('@/features/auth/hooks/useRBAC', () => ({ useRBAC: () => ({ isManager: false, isAdmin: false }) }));

const linha = {
  id: '5e1f97a3-c237-4a5f-8ef0-9cfa7d1277e1',
  entity_type: 'jobs',
  entity_id: 'c8b0bd55-b277-42d2-83b1-426e7f9f8763',
  action: 'UPDATE',
  actor_id: 'aa2878da-ee51-4e89-88b0-96f18406bb22',
  actor_email: 'e2e@promobrindes.com.br',
  old_data: { status: 'production' },
  new_data: { status: 'delayed' },
  changed_fields: null,
  hash: '261944a4a6f08b2801b05220f982af67',
  previous_hash: '1a566113daf43f45666ea2e1a20847bc',
  metadata: {},
  created_at: '2026-11-26T00:09:28.929943+00:00',
};
const entrada: AuditLogEntry = auditLogEntrySchema.parse(auditRowFromDb(linha));

vi.mock('@/features/admin', () => ({
  useAuditTrail: () => ({ data: [entrada], isLoading: false, error: null }),
}));

const useEntityAuditTrail = vi.fn(() => ({ data: [entrada], isLoading: false, error: null }));
vi.mock('@/features/admin/hooks/useAuditTrail', () => ({
  useEntityAuditTrail: (...args: unknown[]) => useEntityAuditTrail(...(args as [])),
}));

const exportAuditTrail = vi.fn();
vi.mock('@/features/admin/hooks/useDataExport', () => ({
  useDataExport: () => ({ exportAuditTrail, isExporting: false }),
}));

import AuditTrailPage from './AuditTrailPage';

describe('AuditTrailPage — trilha por entidade', () => {
  beforeEach(() => {
    useEntityAuditTrail.mockClear();
    exportAuditTrail.mockClear();
  });

  it('a gaveta fica fechada e sem consulta por entidade antes do clique', () => {
    render(
      <MemoryRouter>
        <AuditTrailPage />
      </MemoryRouter>,
    );
    expect(screen.queryByText('Trilha de Auditoria')).toBeNull();
    expect(useEntityAuditTrail).toHaveBeenCalledWith('', undefined, expect.anything());
  });

  it('clicar na linha da tabela abre a gaveta e consulta a entidade daquela linha', () => {
    render(
      <MemoryRouter>
        <AuditTrailPage />
      </MemoryRouter>,
    );
    const linhaClicavel = screen.getByLabelText(/Ver trilha completa de jobs c8b0bd55/);
    fireEvent.click(linhaClicavel);

    expect(screen.getByText('Trilha de Auditoria')).toBeTruthy();
    expect(useEntityAuditTrail).toHaveBeenLastCalledWith(
      'jobs',
      'c8b0bd55-b277-42d2-83b1-426e7f9f8763',
      expect.anything(),
    );
  });

  it('os botoes de exportacao da gaveta respeitam o formato escolhido', () => {
    render(
      <MemoryRouter>
        <AuditTrailPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByLabelText(/Ver trilha completa de jobs c8b0bd55/));

    fireEvent.click(screen.getByRole('button', { name: 'CSV' }));
    expect(exportAuditTrail).toHaveBeenLastCalledWith(
      expect.objectContaining({ entityType: 'jobs', entityId: 'c8b0bd55-b277-42d2-83b1-426e7f9f8763' }),
      expect.any(String),
      'csv',
    );

    fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
    expect(exportAuditTrail).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.any(String),
      'pdf',
    );
  });
});
