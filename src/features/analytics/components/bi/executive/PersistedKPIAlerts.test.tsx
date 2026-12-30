import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PersistedKPIAlerts } from './PersistedKPIAlerts';
import type { PersistedKPIAlert } from '@/features/analytics/hooks/useKPIAlerts';

// A constraint kpi_alerts_severity_check grava severity em maiusculas
// ('WARNING' | 'CRITICAL'). A comparacao com 'critical' minusculo pintava
// todo alerta critico com o estilo de aviso leve.

let alertas: PersistedKPIAlert[] = [];

let papel: string = 'admin';
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: papel }) }));

vi.mock('@/features/analytics/hooks/useKPIAlerts', () => ({
  useKPIAlerts: () => ({
    alertas,
    total: alertas.length,
    isLoading: false,
    error: null,
    resolveAlert: { isPending: false, mutate: () => {} },
  }),
}));

const criarAlerta = (severity: string | null): PersistedKPIAlert => ({
  id: 'alerta-1',
  machine_id: null,
  metric_name: 'taxa_perda',
  metric_value: 12,
  threshold: 5,
  severity,
  is_resolved: false,
  created_at: '2026-01-02T10:00:00.000Z',
});

const cartaoDoAlerta = () => screen.getByText('taxa_perda', { exact: false, selector: 'p' }).closest('div.rounded-xl');

describe('PersistedKPIAlerts', () => {
  beforeEach(() => {
    papel = 'admin';
  });

  it('pinta de vermelho o alerta com severity CRITICAL do banco', () => {
    alertas = [criarAlerta('CRITICAL')];
    render(<PersistedKPIAlerts />);

    const cartao = cartaoDoAlerta();
    expect(cartao?.className).toContain('bg-red-500/10');
    expect(cartao?.className).toContain('border-red-500/20');
    expect(cartao?.querySelector('.text-red-500')).not.toBeNull();
  });

  it('mantém o estilo de aviso para severity WARNING', () => {
    alertas = [criarAlerta('WARNING')];
    render(<PersistedKPIAlerts />);

    const cartao = cartaoDoAlerta();
    expect(cartao?.className).toContain('bg-warning/10');
    expect(cartao?.className).not.toContain('bg-red-500/10');
  });

  it('trata severity ausente como aviso', () => {
    alertas = [criarAlerta(null)];
    render(<PersistedKPIAlerts />);

    const cartao = cartaoDoAlerta();
    expect(cartao?.className).toContain('bg-warning/10');
    expect(screen.getByText('aviso')).toBeTruthy();
  });

  // A.9.78: /kpis é liberado para coordinator; a policy de kpi_alerts passou a
  // liberar o coordenador, então ele vê os alertas em vez do aviso de permissão.
  it('coordenador vê os alertas e não o aviso de permissão', () => {
    papel = 'coordinator';
    alertas = [criarAlerta('CRITICAL')];
    render(<PersistedKPIAlerts />);

    expect(screen.getByText('taxa_perda', { exact: false, selector: 'p' })).toBeTruthy();
    expect(screen.queryByText(/Peça a um/)).toBeNull();
  });

  it('operador segue avisado de que não lê os alertas', () => {
    papel = 'operator';
    alertas = [];
    render(<PersistedKPIAlerts />);

    expect(screen.getByText(/Peça a um/)).toBeTruthy();
    expect(screen.getByText('Nenhum alerta aberto.')).toBeTruthy();
  });
});
