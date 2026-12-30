import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuditAIAdvisor } from './AuditAIAdvisor';
import type { AuditLogEntry } from '@/lib/schemas/auditLog';

const verificacao = vi.hoisted(() => ({ atual: undefined as unknown }));
const entradasMock = vi.hoisted(() => ({ atual: [] as unknown[] }));

vi.mock('@/features/admin/hooks/useAuditTrail', () => ({
  useAuditTrail: () => ({ data: entradasMock.atual, isLoading: false, error: null }),
  useAuditChainVerification: () => ({ data: verificacao.atual, isFetching: false }),
}));

function entrada(parcial: Partial<AuditLogEntry> = {}): AuditLogEntry {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    entity_type: 'jobs',
    entity_id: 'job-1',
    action: 'UPDATE',
    actor_id: '11111111-1111-4111-8111-111111111111',
    actor_email: 'ana@promo.com.br',
    old_values: null,
    new_values: null,
    changed_fields: null,
    hash: 'hash',
    previous_hash: 'hash-anterior',
    metadata: null,
    created_at: '2026-12-09T10:00:00Z',
    ...parcial,
  };
}

describe('AuditAIAdvisor', () => {
  it('mostra contagens reais da cadeia em vez de 100% Secure', () => {
    verificacao.atual = { total_records: 10, verified: 8, broken: 0, first_broken_id: null };
    entradasMock.atual = [entrada(), entrada({ hash: null })];
    render(<AuditAIAdvisor />);

    expect(screen.getByText(/CADEIA VERIFICADA \(8\)/)).toBeInTheDocument();
    expect(screen.getByText(/Cadeia: 8\/10 registros conferidos/)).toBeInTheDocument();
    expect(screen.queryByText(/100% Secure/)).not.toBeInTheDocument();
  });

  it('denuncia cadeia quebrada com o primeiro registro afetado', () => {
    verificacao.atual = {
      total_records: 10,
      verified: 9,
      broken: 1,
      first_broken_id: '44444444-4444-4444-8444-444444444444',
    };
    entradasMock.atual = [entrada()];
    render(<AuditAIAdvisor />);

    expect(screen.getByText(/CADEIA QUEBRADA \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/44444444-4444-4444-8444-444444444444/)).toBeInTheDocument();
  });

  it('conta autoria real em vez de citar um coordenador fictício', () => {
    verificacao.atual = undefined;
    entradasMock.atual = [entrada(), entrada({ actor_id: null, actor_email: null })];
    render(<AuditAIAdvisor />);

    expect(screen.getByText(/1 de 2 entradas têm autor identificado/)).toBeInTheDocument();
    expect(screen.queryByText(/Coordenador_01/)).not.toBeInTheDocument();
    expect(screen.getByText(/aguardando verificação/)).toBeInTheDocument();
  });
});