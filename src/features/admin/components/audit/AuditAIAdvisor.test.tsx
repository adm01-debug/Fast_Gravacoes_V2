import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// #125 / A.11: o painel mostrava 4 "insights de IA" fixos no codigo
// ("Coordenador_01", "21 CFR Part 11", "100% Secure") como se fossem analise
// forense real. Estes testes garantem que o texto passa a vir dos dados.

const chainState: { data?: unknown; isLoading?: boolean; isError?: boolean } = {};
const trailState: { data?: unknown; isLoading?: boolean; isError?: boolean } = {};

vi.mock('@/features/admin/hooks/useAuditTrail', () => ({
  useAuditChainVerification: () => ({ data: undefined, isLoading: false, isError: false, ...chainState }),
  useAuditTrail: () => ({ data: undefined, isLoading: false, isError: false, ...trailState }),
}));

import { AuditAIAdvisor } from './AuditAIAdvisor';

function evento(minuto: number, actor: string, campo = 'status') {
  return {
    id: `00000000-0000-0000-0000-00000000000${minuto}`,
    entity_type: 'jobs',
    entity_id: 'e-1',
    action: 'UPDATE',
    actor_id: actor,
    actor_email: `${actor}@promo.com`,
    old_values: null,
    new_values: null,
    changed_fields: [campo],
    hash: 'h',
    previous_hash: 'p',
    metadata: null,
    created_at: new Date(Date.UTC(2026, 0, 1, 12, minuto)).toISOString(),
  };
}

describe('AuditAIAdvisor', () => {
  beforeEach(() => {
    delete chainState.data;
    delete trailState.data;
  });

  it('nunca mostra o conteudo ficticio antigo', () => {
    chainState.data = { total_records: 10, verified: 10, broken: 0, first_broken_id: null };
    trailState.data = [];
    render(<AuditAIAdvisor />);

    expect(screen.queryByText(/Coordenador_01/)).toBeNull();
    expect(screen.queryByText(/21 CFR/)).toBeNull();
    expect(screen.queryByText(/100% Secure/)).toBeNull();
  });

  it('mostra a integridade real da cadeia, nao um 100% fixo', () => {
    chainState.data = { total_records: 100, verified: 97, broken: 3, first_broken_id: 'abc' };
    trailState.data = [];
    render(<AuditAIAdvisor />);

    expect(screen.getByText('Cadeia de integridade rompida')).toBeInTheDocument();
    expect(screen.getByText(/3 de 100 registros verificados/)).toBeInTheDocument();
    expect(screen.getByText('Chain Health: 97% íntegro')).toBeInTheDocument();
  });

  it('aponta o usuario que concentrou eventos numa janela curta', () => {
    chainState.data = { total_records: 4, verified: 4, broken: 0, first_broken_id: null };
    trailState.data = [evento(0, 'ana'), evento(1, 'ana'), evento(2, 'ana'), evento(50, 'bia')];
    render(<AuditAIAdvisor />);

    expect(screen.getByText('Concentração de eventos')).toBeInTheDocument();
    expect(screen.getByText(/"ana@promo.com" gerou 3 eventos/)).toBeInTheDocument();
  });

  it('nao inventa padrao quando ha so um evento', () => {
    chainState.data = { total_records: 1, verified: 1, broken: 0, first_broken_id: null };
    trailState.data = [evento(0, 'ana')];
    render(<AuditAIAdvisor />);

    expect(screen.queryByText('Concentração de eventos')).toBeNull();
    expect(screen.getByText(/Todos os 1 eventos recentes têm autor identificado/)).toBeInTheDocument();
  });

  it('trilha vazia diz que nao ha dado para analisar', () => {
    chainState.data = undefined;
    trailState.data = [];
    render(<AuditAIAdvisor />);

    expect(screen.getByText(/Nenhum evento na trilha ainda/)).toBeInTheDocument();
    expect(screen.getByText('Chain Health: sem dados')).toBeInTheDocument();
  });
});
