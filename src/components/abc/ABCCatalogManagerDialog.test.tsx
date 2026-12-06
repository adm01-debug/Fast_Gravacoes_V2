import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ABCCatalogManagerDialog } from './ABCCatalogManagerDialog';
import type { ABCActivity, ABCCostPool } from '@/hooks/useABCCosts';

const atividade: ABCActivity = {
  id: 'atv-1',
  name: 'Gravação a laser',
  description: 'Corte e marcação',
  cost_driver: 'machine_hours',
  technique_id: null,
  is_active: true,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

const pool: ABCCostPool = {
  id: 'pool-1',
  name: 'Mão de obra direta',
  description: null,
  pool_type: 'direct_labor',
  monthly_budget: 10000,
  is_active: true,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
};

const handlers = {
  onCreateActivity: vi.fn(),
  onUpdateActivity: vi.fn(),
  onDeactivateActivity: vi.fn(),
  onCreateCostPool: vi.fn(),
  onUpdateCostPool: vi.fn(),
  onDeactivateCostPool: vi.fn(),
};

function renderDialog(props: Partial<React.ComponentProps<typeof ABCCatalogManagerDialog>> = {}) {
  return render(
    <ABCCatalogManagerDialog
      open
      onOpenChange={vi.fn()}
      activities={[atividade]}
      costPools={[pool]}
      techniques={[{ id: 'laser', name: 'Laser' }]}
      canManage
      isSaving={false}
      {...handlers}
      {...props}
    />,
  );
}

/** Radix Tabs troca de aba no mousedown, nao no click. */
const abrirAba = (nome: string) =>
  fireEvent.mouseDown(screen.getByRole('tab', { name: nome }), { button: 0, ctrlKey: false });

/** Radix Select precisa das APIs de ponteiro que o jsdom nao implementa. */
const escolherNoSelect = (rotuloDoCampo: string, opcao: string) => {
  fireEvent.pointerDown(screen.getByRole('combobox', { name: rotuloDoCampo }), {
    button: 0,
    ctrlKey: false,
    pointerType: 'mouse',
  });
  fireEvent.click(screen.getByRole('option', { name: opcao }));
};

describe('ABCCatalogManagerDialog', () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cria atividade com nome e direcionador escolhidos na tela', () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: '  Gravação UV  ' } });
    escolherNoSelect('Direcionador de custo', 'Quantidade');
    fireEvent.click(screen.getByRole('button', { name: /Adicionar atividade/ }));

    expect(handlers.onCreateActivity).toHaveBeenCalledWith({
      name: 'Gravação UV',
      description: null,
      cost_driver: 'quantity',
      technique_id: null,
    });
  });

  it('não grava atividade sem direcionador, que o cálculo lançaria como quantidade 1', () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Montagem' } });

    const botao = screen.getByRole('button', { name: /Adicionar atividade/ });
    expect(botao).toBeDisabled();
    fireEvent.click(botao);
    expect(handlers.onCreateActivity).not.toHaveBeenCalled();
  });

  it('carrega a atividade no formulário para renomear e salva com o id', () => {
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: /Editar/ }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Gravação a laser CO2' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar atividade/ }));

    expect(handlers.onUpdateActivity).toHaveBeenCalledWith({
      id: 'atv-1',
      name: 'Gravação a laser CO2',
      description: 'Corte e marcação',
      cost_driver: 'machine_hours',
      technique_id: null,
    });
    expect(handlers.onCreateActivity).not.toHaveBeenCalled();
  });

  it('desativa atividade somente depois da confirmação', () => {
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    expect(handlers.onDeactivateActivity).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirmar/ }));
    expect(handlers.onDeactivateActivity).toHaveBeenCalledWith('atv-1');
  });

  it('cria pool de custo com tipo e orçamento na aba de pools', () => {
    renderDialog();

    abrirAba('Pools de custo');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Overhead fábrica' } });
    escolherNoSelect('Tipo', 'Overhead');
    fireEvent.change(screen.getByLabelText('Orçamento mensal (R$)'), { target: { value: '2500.75' } });
    fireEvent.click(screen.getByRole('button', { name: /Adicionar pool/ }));

    expect(handlers.onCreateCostPool).toHaveBeenCalledWith({
      name: 'Overhead fábrica',
      description: null,
      pool_type: 'overhead',
      monthly_budget: 2500.75,
    });
  });

  it('carrega o pool no formulário para editar e salva com o id, sem duplicar', () => {
    renderDialog();

    abrirAba('Pools de custo');
    fireEvent.click(screen.getByRole('button', { name: /Editar/ }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Mão de obra CNC' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar pool/ }));

    expect(handlers.onUpdateCostPool).toHaveBeenCalledWith({
      id: 'pool-1',
      name: 'Mão de obra CNC',
      description: null,
      pool_type: 'direct_labor',
      monthly_budget: 10000,
    });
    expect(handlers.onCreateCostPool).not.toHaveBeenCalled();
  });

  it('desativa pool de custo somente depois da confirmação', () => {
    renderDialog();

    abrirAba('Pools de custo');
    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }));
    expect(handlers.onDeactivateCostPool).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirmar/ }));
    expect(handlers.onDeactivateCostPool).toHaveBeenCalledWith('pool-1');
    expect(handlers.onDeactivateActivity).not.toHaveBeenCalled();
  });

  it('mostra o catálogo em leitura e esconde as ações para quem não é coordenação', () => {
    renderDialog({ canManage: false });

    expect(screen.getByText(/Somente a coordenação pode alterar o catálogo/)).toBeInTheDocument();
    expect(screen.getByText('Gravação a laser')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adicionar atividade/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desativar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
  });

  it('avisa quando não há atividade nem pool cadastrado', () => {
    renderDialog({ activities: [], costPools: [] });

    expect(screen.getByText(/Nenhuma atividade cadastrada/)).toBeInTheDocument();

    abrirAba('Pools de custo');
    expect(screen.getByText(/Nenhum pool de custo cadastrado/)).toBeInTheDocument();
  });
});
