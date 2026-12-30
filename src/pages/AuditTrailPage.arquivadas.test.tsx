import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

const papel = { isManager: false, isAdmin: false };

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/features/admin', () => ({
  useAuditTrail: () => ({ data: [], isLoading: false, error: null }),
}));
vi.mock('@/features/admin/components/audit/AuditFilters', () => ({ AuditFilters: () => null }));
vi.mock('@/features/admin/components/audit/AuditEntryCard', () => ({ AuditEntryCard: () => null }));
vi.mock('@/features/admin/components/audit/AuditChainStatus', () => ({ AuditChainStatus: () => null }));
vi.mock('@/features/admin/components/audit/AuditAIAdvisor', () => ({ AuditAIAdvisor: () => null }));
vi.mock('@/features/admin/components/audit/AuditTrailDrawer', () => ({ AuditTrailDrawer: () => null }));
vi.mock('@/features/admin/components/audit/AuditDataImportTab', () => ({ AuditDataImportTab: () => null }));
vi.mock('@/features/admin/components/audit/AuditDataImportPanel', () => ({ AuditDataImportPanel: () => null }));
vi.mock('@/components/jobs/ArchivedJobsTab', () => ({
  ArchivedJobsTab: () => <div data-testid="aba-arquivadas" />,
}));
vi.mock('@/features/auth/hooks/useRBAC', () => ({
  useRBAC: () => ({ isManager: papel.isManager, isAdmin: papel.isAdmin }),
}));

import AuditTrailPage from './AuditTrailPage';

describe('AuditTrailPage - aba Arquivadas', () => {
  beforeEach(() => {
    papel.isManager = false;
    papel.isAdmin = false;
  });

  it('registra a aba de OS arquivadas para gerente e abre o histórico', () => {
    papel.isManager = true;
    render(<MemoryRouter><AuditTrailPage /></MemoryRouter>);
    const aba = screen.getByRole('tab', { name: /Arquivadas/i });
    expect(aba).toBeInTheDocument();
    fireEvent.mouseDown(aba);
    fireEvent.click(aba);
    expect(screen.getByTestId('aba-arquivadas')).toBeInTheDocument();
  });

  it('registra a aba de OS arquivadas para admin', () => {
    papel.isAdmin = true;
    render(<MemoryRouter><AuditTrailPage /></MemoryRouter>);
    expect(screen.getByRole('tab', { name: /Arquivadas/i })).toBeInTheDocument();
  });

  it('esconde a aba para coordenador, que não passa pela policy de archived_jobs', () => {
    render(<MemoryRouter><AuditTrailPage /></MemoryRouter>);
    expect(screen.queryByRole('tab', { name: /Arquivadas/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('aba-arquivadas')).not.toBeInTheDocument();
  });
});
