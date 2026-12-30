import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { PackagingTaskDetail } from './PackagingTaskDetail';
import type { PackagingTaskStatus } from '../types/packaging.schema';

/**
 * Tarefa parada por defeito crítico (ou job cancelado) fica em `on_hold`.
 * Antes deste conserto nenhuma tela liberava: o bloco de ação só aparecia em
 * tarefa sem responsável, e o formulário de embalagem destravava a tarefa sem
 * registro nenhum (`registerPackaging` grava status 'packaging').
 */

const releaseMutate = vi.fn();
const assignMutate = vi.fn();

let auth = { isCoordinator: false, isManager: false, isAdmin: false };
let task: Record<string, unknown> | null = null;

vi.mock('@/features/auth', () => ({ useAuth: () => auth }));
vi.mock('../hooks/usePackagingSettings', () => ({
  usePackagingSettings: () => ({ data: null }),
  computeSla: () => null,
}));
vi.mock('../hooks/usePackagingSlaOverrides', () => ({
  usePackagingSlaOverrides: () => ({ data: [] }),
}));
vi.mock('../hooks/usePackagingTask', () => ({
  usePackagingTask: () => ({
    task,
    defects: [],
    isLoading: false,
    assign: { mutate: (...args: unknown[]) => assignMutate(...args), isPending: false },
    changeStatus: { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false },
    releaseHold: { mutate: (...args: unknown[]) => releaseMutate(...args), isPending: false },
    registerPackaging: { mutateAsync: vi.fn(), isPending: false },
    recordDefect: { mutateAsync: vi.fn(), isPending: false },
  }),
}));
vi.mock('./DefectTriageForm', () => ({ DefectTriageForm: () => <div data-testid="defect-triage-form" /> }));
vi.mock('./PackagingRegisterForm', () => ({
  PackagingRegisterForm: () => <div data-testid="packaging-register-form" />,
}));
vi.mock('./PackagingChecklistPanel', () => ({ PackagingChecklistPanel: () => <div /> }));
vi.mock('./PackagingAuditTimeline', () => ({ PackagingAuditTimeline: () => <div /> }));
vi.mock('./PackagingThermalLabel', () => ({ PackagingThermalLabel: () => <div /> }));
vi.mock('./DelayReasonDialog', () => ({ DelayReasonDialog: () => <div /> }));

const makeTask = (status: PackagingTaskStatus) => ({
  id: 'task-1',
  job_id: 'job-1',
  status,
  assigned_to: 'operator-1',
  received_quantity: 100,
  approved_quantity: 0,
  rejected_quantity: 0,
  notes: null,
  jobs: { order_number: 'PED-1', client: 'Cliente', product: 'Caneca', status: 'packaging', cancel_reason: null },
});

describe('PackagingTaskDetail — liberar tarefa em espera', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth = { isCoordinator: false, isManager: false, isAdmin: false };
    task = makeTask('on_hold');
  });

  it('coordenador vê a liberação em tarefa on_hold com responsável e envia a observação', async () => {
    auth = { isCoordinator: true, isManager: false, isAdmin: false };
    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    const liberar = screen.getByRole('button', { name: /Liberar para triagem/i });
    expect(liberar).toBeDisabled();
    expect(screen.getByRole('button', { name: /Retomar embalagem/i })).toBeDisabled();

    await userEvent.type(
      screen.getByLabelText(/Observação obrigatória/i),
      'Peças separadas e retrabalho aberto',
    );
    await userEvent.click(screen.getByRole('button', { name: /Liberar para triagem/i }));

    expect(releaseMutate).toHaveBeenCalledTimes(1);
    expect(releaseMutate.mock.calls[0][0]).toEqual({
      status: 'in_triage',
      notes: 'Peças separadas e retrabalho aberto',
    });
  });

  it('operador não vê a liberação e continua esperando o coordenador', () => {
    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    expect(screen.queryByRole('button', { name: /Liberar para triagem/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Retomar embalagem/i })).toBeNull();
    expect(screen.queryByLabelText(/Observação obrigatória/i)).toBeNull();
    expect(screen.getByText(/aguardando coordenador/i)).toBeInTheDocument();
  });

  it('em on_hold o formulário de embalagem não destrava a tarefa sem registro', async () => {
    auth = { isCoordinator: true, isManager: false, isAdmin: false };
    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    await userEvent.click(screen.getByRole('tab', { name: /Embalagem/i }));

    expect(screen.queryByTestId('packaging-register-form')).toBeNull();
    expect(screen.getByText(/só depois da liberação/i)).toBeInTheDocument();
  });

  it('fora da espera o formulário de embalagem continua disponível', async () => {
    task = makeTask('packaging');
    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    await userEvent.click(screen.getByRole('tab', { name: /Embalagem/i }));

    expect(screen.getByTestId('packaging-register-form')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Liberar para triagem/i })).toBeNull();
  });
});

/**
 * OS cancelada poe a tarefa em `on_hold` por gatilho no banco
 * (trg_job_cancelled_hold_packaging), sem nota nenhuma. A tela mostrava o mesmo
 * bloco do defeito critico e convidava o coordenador a liberar um pedido morto.
 */
describe('PackagingTaskDetail — espera causada por OS cancelada', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth = { isCoordinator: true, isManager: false, isAdmin: false };
    task = {
      ...makeTask('on_hold'),
      jobs: {
        order_number: 'PED-1',
        client: 'Cliente',
        product: 'Caneca',
        status: 'cancelled',
        cancel_reason: 'Cliente desistiu do pedido',
      },
    };
  });

  it('mostra o cancelamento da OS como causa e não convida o coordenador a liberar', () => {
    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    expect(screen.getByText(/Tarefa em espera: OS cancelada/i)).toBeInTheDocument();
    expect(screen.getByText(/Motivo do cancelamento: Cliente desistiu do pedido/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Liberar para triagem/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Retomar embalagem/i })).toBeNull();
    expect(screen.queryByLabelText(/Observação obrigatória/i)).toBeNull();
    // O texto antigo sugeria defeito critico como causa da espera.
    expect(screen.queryByPlaceholderText(/defeito crítico/i)).toBeNull();
  });

  it('na aba Embalagem a espera aparece como OS cancelada, não como falta de liberação', async () => {
    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    await userEvent.click(screen.getByRole('tab', { name: /Embalagem/i }));

    expect(screen.getByText(/porque a OS foi cancelada/i)).toBeInTheDocument();
    expect(screen.queryByText(/só depois da liberação/i)).toBeNull();
    expect(screen.queryByTestId('packaging-register-form')).toBeNull();
  });

  /**
   * Triagem e a aba PADRAO (`<Tabs defaultValue="triage">`): era o unico caminho
   * da tela que CRIA OS nova. Defeito com decisao 'rework' dispara
   * trg_packaging_defect_create_rework -> on_packaging_defect_create_rework_job,
   * que faz INSERT em public.jobs com status 'queue' e parent_job_id = esta OS,
   * sem checar o status dela. Em OS cancelada isso reabre producao de pedido morto.
   */
  it('na aba Triagem (a padrão) não oferece registro de defeito', () => {
    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    expect(screen.queryByTestId('defect-triage-form')).toBeNull();
    expect(screen.queryByText(/Registre peças com defeito/i)).toBeNull();
    expect(screen.getByText(/não registre defeito por aqui/i)).toBeInTheDocument();
  });

  it('com a OS viva a triagem continua aberta na mesma tarefa em espera', () => {
    task = makeTask('on_hold');

    render(<PackagingTaskDetail taskId="task-1" onOpenChange={() => {}} />);

    expect(screen.getByTestId('defect-triage-form')).toBeInTheDocument();
  });
});
