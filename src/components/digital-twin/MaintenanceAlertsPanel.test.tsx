import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MaintenanceAlertsPanel } from './MaintenanceAlertsPanel';
import { useTPMData } from '@/features/maintenance/hooks/useTPMData';
import type { MaintenanceAlert } from '@/features/maintenance/hooks/types';

const navigate = vi.fn();
const refetchAll = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
}));

vi.mock('@/features/maintenance/hooks/useTPMData', () => ({
  useTPMData: vi.fn(),
}));

const alerta = (id: string, tipo: MaintenanceAlert['alert_type'], maquina = `Máquina ${id}`): MaintenanceAlert => ({
  id,
  schedule_id: `plano-${id}`,
  machine_id: `maq-${id}`,
  alert_type: tipo,
  message: `Plano preventivo ${id} precisa de atenção`,
  is_read: false,
  is_resolved: false,
  resolved_by: null,
  resolved_at: null,
  created_at: '2026-12-01T10:00:00.000Z',
  machine: { id: `maq-${id}`, name: maquina, code: `M${id}` },
});

function mockarHook(opcoes: { alerts?: MaintenanceAlert[]; error?: unknown; isLoading?: boolean }) {
  vi.mocked(useTPMData).mockReturnValue({
    alerts: opcoes.alerts ?? [],
    isLoading: opcoes.isLoading ?? false,
    error: opcoes.error ?? null,
    refetchAll,
  } as unknown as ReturnType<typeof useTPMData>);
}

describe('MaintenanceAlertsPanel — painel real do gêmeo digital (etapa 171)', () => {
  beforeEach(() => {
    navigate.mockClear();
    refetchAll.mockClear();
  });

  it('lista o alerta em aberto com máquina, tipo e data', () => {
    mockarHook({ alerts: [alerta('1', 'overdue')] });
    render(<MaintenanceAlertsPanel />);

    expect(screen.getByText(/Máquina 1/)).toBeInTheDocument();
    expect(screen.getByText('Atrasada')).toBeInTheDocument();
    expect(screen.getByText(/Plano preventivo 1 precisa de atenção/)).toBeInTheDocument();
    expect(screen.getByText(/01\/12 às/)).toBeInTheDocument();
  });

  it('leva ao TPM quando há alerta', () => {
    mockarHook({ alerts: [alerta('1', 'critical'), alerta('2', 'due')] });
    render(<MaintenanceAlertsPanel />);

    fireEvent.click(screen.getByRole('button', { name: /2 alerta\(s\) no TPM/i }));
    expect(navigate).toHaveBeenCalledWith('/tpm');
  });

  it('não oferece o atalho do TPM quando não há alerta', () => {
    mockarHook({ alerts: [] });
    render(<MaintenanceAlertsPanel />);

    expect(screen.getByText('Sem alerta em aberto')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /no TPM/i })).toBeNull();
  });

  it('mostra falha de leitura com opção de tentar novamente', () => {
    mockarHook({ error: new Error('boom') });
    render(<MaintenanceAlertsPanel />);

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(refetchAll).toHaveBeenCalled();
  });

  it('ignora alerta já resolvido', () => {
    mockarHook({ alerts: [{ ...alerta('9', 'overdue'), is_resolved: true }] });
    render(<MaintenanceAlertsPanel />);

    expect(screen.getByText('Sem alerta em aberto')).toBeInTheDocument();
  });
});