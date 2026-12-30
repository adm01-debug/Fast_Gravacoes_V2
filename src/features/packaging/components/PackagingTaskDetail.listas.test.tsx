import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { PackagingTaskDetail } from './PackagingTaskDetail';

/**
 * As listas de tipo de embalagem e de motivo de defeito moram em
 * `packaging_settings`, mas os formulários usavam constantes locais: nada
 * repassava `package_types` nem `defect_reasons` do banco. Aqui os formulários
 * são espiões que publicam as listas recebidas.
 */

const settings = {
  id: 'cfg-1',
  package_types: ['caixa reforçada', 'pallet'],
  defect_reasons: ['scratch', 'other'],
  weight_unit: 'kg',
  sla_triage_hours: 4,
  sla_packaging_hours: 8,
  sla_total_hours: 24,
  warning_threshold_pct: 75,
};

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ isCoordinator: true, isManager: false, isAdmin: false }),
}));
vi.mock('../hooks/usePackagingSettings', () => ({
  usePackagingSettings: () => ({ data: settings }),
  computeSla: () => null,
}));
vi.mock('../hooks/usePackagingSlaOverrides', () => ({
  usePackagingSlaOverrides: () => ({ data: [] }),
}));
vi.mock('../hooks/usePackagingTask', () => ({
  usePackagingTask: () => ({
    task: {
      id: 'task-1',
      job_id: 'job-1',
      status: 'packaging',
      assigned_to: 'operator-1',
      received_quantity: 100,
      approved_quantity: 0,
      rejected_quantity: 0,
      notes: null,
      jobs: { order_number: 'PED-1', client: 'Cliente', product: 'Caneca' },
    },
    defects: [],
    isLoading: false,
    assign: { mutate: vi.fn(), isPending: false },
    changeStatus: { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false },
    releaseHold: { mutate: vi.fn(), isPending: false },
    registerPackaging: { mutateAsync: vi.fn(), isPending: false },
    recordDefect: { mutateAsync: vi.fn(), isPending: false },
  }),
}));
vi.mock('./DefectTriageForm', () => ({
  DefectTriageForm: ({ defectReasons }: { defectReasons?: string[] }) => (
    <div data-testid="defect-triage-form">{(defectReasons ?? ['sem-lista']).join(',')}</div>
  ),
}));
vi.mock('./PackagingRegisterForm', () => ({
  PackagingRegisterForm: ({ defaultPackageTypes }: { defaultPackageTypes?: string[] }) => (
    <div data-testid="packaging-register-form">{(defaultPackageTypes ?? ['sem-lista']).join(',')}</div>
  ),
}));
vi.mock('./PackagingChecklistPanel', () => ({ PackagingChecklistPanel: () => <div /> }));
vi.mock('./PackagingAuditTimeline', () => ({ PackagingAuditTimeline: () => <div /> }));
vi.mock('./PackagingThermalLabel', () => ({ PackagingThermalLabel: () => <div /> }));
vi.mock('./DelayReasonDialog', () => ({ DelayReasonDialog: () => <div /> }));

describe('PackagingTaskDetail — listas vindas de packaging_settings', () => {
  beforeEach(() => vi.clearAllMocks());

  it('passa os tipos de embalagem do banco para o formulário de registro', async () => {
    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    await userEvent.click(screen.getByRole('tab', { name: /Embalagem/i }));

    expect(screen.getByTestId('packaging-register-form')).toHaveTextContent('caixa reforçada,pallet');
  });

  it('passa os motivos de defeito do banco para a triagem', async () => {
    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    await userEvent.click(screen.getByRole('tab', { name: /Triagem/i }));

    expect(screen.getByTestId('defect-triage-form')).toHaveTextContent('scratch,other');
  });
});
