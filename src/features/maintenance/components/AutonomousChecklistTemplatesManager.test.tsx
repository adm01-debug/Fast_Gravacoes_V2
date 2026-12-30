import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import type { ModeloChecklistGestao } from '@/hooks/useManutencaoAutonoma';

/**
 * A.4.62 / g18 — o cadastro do modelo, que não existia.
 *
 * A migration 20261207170000 declara o modelo como ato humano ("o gestor
 * define; o operador só lê") e criou as policies de INSERT e UPDATE, mas
 * nenhuma linha de `src/` escrevia em `autonomous_checklist_templates`: sem
 * modelo nenhuma máquina tinha checklist e o operador via sempre "nenhum
 * checklist cadastrado". Estes testes provam a escrita que faltava.
 */

const salvar = vi.fn();
const alternar = vi.fn();
let papel = { isCoordinator: true, isManager: false, isAdmin: false };
let modelos: ModeloChecklistGestao[] = [];
let estadoLista = { isLoading: false, isError: false };

vi.mock('@/features/auth/hooks/useRBAC', () => ({ useRBAC: () => papel }));
vi.mock('@/hooks/useManutencaoAutonoma', () => ({
  useMaquinasAtivas: () => ({ data: [{ id: 'maq-1', name: 'Silk 01', code: 'S01' }], isLoading: false }),
  useModelosChecklistGestao: () => ({
    data: modelos,
    isLoading: estadoLista.isLoading,
    isError: estadoLista.isError,
    error: new Error('permission denied for table autonomous_checklist_templates'),
    refetch: vi.fn(),
  }),
  useSalvarModeloChecklist: () => ({ mutate: salvar, isPending: false }),
  useAlternarModeloChecklist: () => ({ mutate: alternar, isPending: false }),
}));
// Select do Radix nao abre no jsdom: vira <select> nativo com o aria-label do gatilho.
vi.mock('@/components/ui/select', async () => {
  const R = await import('react');
  type Kids = { children?: React.ReactNode };
  const Select = ({ value, onValueChange, children }: Kids & { value?: string; onValueChange?: (v: string) => void }) => {
    let label: string | undefined;
    R.Children.forEach(children, (c) => {
      if (R.isValidElement(c)) {
        const l = (c.props as { 'aria-label'?: string })['aria-label'];
        if (l) label = l;
      }
    });
    return (
      <select aria-label={label} value={value} onChange={(e) => onValueChange?.(e.target.value)}>
        {children}
      </select>
    );
  };
  return {
    Select,
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: Kids) => <>{children}</>,
    SelectItem: ({ value, children }: Kids & { value: string }) => <option value={value}>{children}</option>,
  };
});

import { AutonomousChecklistTemplatesManager } from './AutonomousChecklistTemplatesManager';

const MODELO: ModeloChecklistGestao = {
  id: 'tpl-1',
  machine_id: 'maq-1',
  name: 'Início de turno',
  shift: 'manha',
  is_active: true,
  itens: [
    { id: 'pressao', label: 'Pressão da linha', obrigatorio: true, tipo: 'medida', unidade: 'bar', min: 4, max: 6 },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  papel = { isCoordinator: true, isManager: false, isAdmin: false };
  modelos = [];
  estadoLista = { isLoading: false, isError: false };
});

describe('AutonomousChecklistTemplatesManager', () => {
  it('operador não vê o cadastro, como as policies de INSERT/UPDATE exigem', () => {
    papel = { isCoordinator: false, isManager: false, isAdmin: false };
    const { container } = render(<AutonomousChecklistTemplatesManager />);
    expect(container).toBeEmptyDOMElement();
  });

  it('máquina sem modelo mostra o estado vazio, não uma lista falsa', () => {
    render(<AutonomousChecklistTemplatesManager />);
    expect(screen.getByText('Nenhum modelo cadastrado para esta máquina')).toBeInTheDocument();
  });

  it('enquanto carrega não afirma que a máquina está sem modelo', () => {
    estadoLista = { isLoading: true, isError: false };
    render(<AutonomousChecklistTemplatesManager />);
    expect(screen.queryByText('Nenhum modelo cadastrado para esta máquina')).not.toBeInTheDocument();
  });

  it('erro de carga aparece com o motivo e o botão de repetir', () => {
    estadoLista = { isLoading: false, isError: true };
    render(<AutonomousChecklistTemplatesManager />);
    expect(screen.getByText('Não foi possível carregar os modelos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('lista o modelo com a contagem de itens e o estado de ativação', () => {
    modelos = [{ ...MODELO, is_active: false }];
    render(<AutonomousChecklistTemplatesManager />);
    expect(screen.getByText('Início de turno')).toBeInTheDocument();
    expect(screen.getByText('1 item · turno manha')).toBeInTheDocument();
    expect(screen.getByText('Inativo')).toBeInTheDocument();
  });

  it('modelo sem nome nem item não é gravado e a tela diz o que falta', () => {
    render(<AutonomousChecklistTemplatesManager />);

    fireEvent.click(screen.getByRole('button', { name: /Novo modelo/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Criar modelo' }));

    expect(screen.getByText('Dê um nome ao modelo de checklist.')).toBeInTheDocument();
    expect(screen.getByText('Inclua pelo menos um item com descrição.')).toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
  });

  it('cria o modelo com os itens normalizados e o turno escolhido', () => {
    render(<AutonomousChecklistTemplatesManager />);

    fireEvent.click(screen.getByRole('button', { name: /Novo modelo/ }));
    fireEvent.change(screen.getByLabelText('Nome do modelo'), { target: { value: 'Início de turno' } });
    fireEvent.change(screen.getByLabelText('Turno do modelo'), { target: { value: 'noite' } });
    fireEvent.change(screen.getByLabelText('Descrição do item 1'), { target: { value: 'Pressão da linha' } });
    fireEvent.change(screen.getByLabelText('Tipo do item 1'), { target: { value: 'medida' } });
    fireEvent.change(screen.getByLabelText('Unidade do item 1'), { target: { value: 'bar' } });
    fireEvent.change(screen.getByLabelText('Mínimo do item 1'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Máximo do item 1'), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar modelo' }));

    expect(salvar).toHaveBeenCalledTimes(1);
    const [payload] = salvar.mock.calls[0];
    expect(payload).toMatchObject({
      id: null,
      machine_id: 'maq-1',
      name: 'Início de turno',
      shift: 'noite',
      is_active: true,
    });
    expect(payload.itens).toEqual([
      { id: 'pressao_da_linha', label: 'Pressão da linha', obrigatorio: true, tipo: 'medida', unidade: 'bar', min: 4, max: 6 },
    ]);
  });

  it('faixa invertida trava o envio em vez de gerar abnormalidade falsa', () => {
    render(<AutonomousChecklistTemplatesManager />);

    fireEvent.click(screen.getByRole('button', { name: /Novo modelo/ }));
    fireEvent.change(screen.getByLabelText('Nome do modelo'), { target: { value: 'Início de turno' } });
    fireEvent.change(screen.getByLabelText('Descrição do item 1'), { target: { value: 'Pressão' } });
    fireEvent.change(screen.getByLabelText('Tipo do item 1'), { target: { value: 'medida' } });
    fireEvent.change(screen.getByLabelText('Mínimo do item 1'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Máximo do item 1'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar modelo' }));

    expect(screen.getByText('A faixa de "Pressão" está invertida: o mínimo é maior que o máximo.')).toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
  });

  it('editar carrega o modelo e envia o id, mantendo o identificador do item', () => {
    modelos = [MODELO];
    render(<AutonomousChecklistTemplatesManager />);

    fireEvent.click(screen.getByRole('button', { name: 'Editar modelo Início de turno' }));
    expect(screen.getByLabelText('Nome do modelo')).toHaveValue('Início de turno');

    fireEvent.change(screen.getByLabelText('Descrição do item 1'), { target: { value: 'Pressão da linha de ar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(salvar).toHaveBeenCalledTimes(1);
    const [payload] = salvar.mock.calls[0];
    expect(payload.id).toBe('tpl-1');
    expect(payload.itens[0]).toMatchObject({ id: 'pressao', label: 'Pressão da linha de ar' });
  });

  it('desativar o modelo chama a mutação com is_active invertido', () => {
    modelos = [MODELO];
    render(<AutonomousChecklistTemplatesManager />);

    fireEvent.click(screen.getByRole('button', { name: 'Desativar modelo Início de turno' }));

    expect(alternar).toHaveBeenCalledWith({ id: 'tpl-1', is_active: false });
  });

  it('adicionar item abre uma linha nova sem perder a primeira', () => {
    render(<AutonomousChecklistTemplatesManager />);

    fireEvent.click(screen.getByRole('button', { name: /Novo modelo/ }));
    fireEvent.change(screen.getByLabelText('Descrição do item 1'), { target: { value: 'Limpeza' } });
    fireEvent.click(screen.getByRole('button', { name: /Adicionar item/ }));

    expect(screen.getByLabelText('Descrição do item 1')).toHaveValue('Limpeza');
    expect(screen.getByLabelText('Descrição do item 2')).toHaveValue('');
  });
});
