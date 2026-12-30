import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AutonomousChecklistForm } from './AutonomousChecklistForm';
import type { ItemChecklist } from '@/lib/manutencaoAutonoma';

/**
 * A.4.62 / g18 — a tela que faltava.
 *
 * `autonomous_checklist_templates`, `autonomous_maintenance_checks` e
 * `listar_abnormalidades_autonomas` existem em produção desde
 * 20261207170000 (conferido no snapshot do banco vivo em `origin/contexto`) e
 * nenhuma linha do aplicativo as alcançava. Este teste prova o que a tela
 * decide: medida fora da faixa vira abnormalidade sem o operador dizer, e
 * item obrigatório em branco não deixa gravar.
 */

const registrar = vi.fn();

const ITENS: ItemChecklist[] = [
  { id: 'limpeza', label: 'Limpeza da mesa', obrigatorio: true, tipo: 'ok_nao_ok', unidade: null, min: null, max: null },
  { id: 'pressao', label: 'Pressão da linha', obrigatorio: true, tipo: 'medida', unidade: 'bar', min: 4, max: 6 },
];

vi.mock('@/hooks/useManutencaoAutonoma', () => ({
  useMaquinasAtivas: () => ({ data: [{ id: 'maq-1', name: 'Silk 01', code: 'S01' }], isLoading: false }),
  useChecklistsAutonomos: () => ({
    data: [{ id: 'tpl-1', machine_id: 'maq-1', name: 'Início de turno', shift: 'manha', itens: ITENS }],
    isLoading: false,
  }),
  useRegistrarManutencaoAutonoma: () => ({ mutate: registrar, isPending: false }),
}));

beforeEach(() => {
  registrar.mockClear();
});

describe('AutonomousChecklistForm', () => {
  it('com uma máquina e um checklist ativos, já mostra os itens sem exigir escolha', () => {
    render(<AutonomousChecklistForm />);

    expect(screen.getByText('Limpeza da mesa')).toBeInTheDocument();
    expect(screen.getByText('Pressão da linha')).toBeInTheDocument();
    expect(screen.getByText('Faixa aceita: 4 a 6 bar')).toBeInTheDocument();
  });

  it('medida fora da faixa do modelo é marcada como abnormalidade sem o operador escolher isso', () => {
    render(<AutonomousChecklistForm />);

    fireEvent.change(screen.getByLabelText('Medida de Pressão da linha'), { target: { value: '9' } });

    expect(screen.getByText('fora da faixa')).toBeInTheDocument();
    expect(screen.getByText('será registrado como abnormalidade')).toBeInTheDocument();
  });

  it('medida dentro da faixa não abre abnormalidade', () => {
    render(<AutonomousChecklistForm />);

    fireEvent.change(screen.getByLabelText('Medida de Pressão da linha'), { target: { value: '5' } });

    expect(screen.getByText('na faixa')).toBeInTheDocument();
    expect(screen.queryByText('será registrado como abnormalidade')).not.toBeInTheDocument();
  });

  it('item obrigatório em branco impede a gravação e diz o que falta', () => {
    render(<AutonomousChecklistForm />);

    fireEvent.click(screen.getByRole('button', { name: /Registrar rotina/ }));

    expect(screen.getByText('Faltam respostas obrigatórias')).toBeInTheDocument();
    expect(screen.getByText('Responda "Limpeza da mesa".')).toBeInTheDocument();
    expect(screen.getByText('Informe a medida de "Pressão da linha".')).toBeInTheDocument();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('checklist completo grava com o turno do modelo e as respostas montadas', () => {
    render(<AutonomousChecklistForm />);

    fireEvent.click(screen.getByRole('button', { name: /^OK$/ }));
    fireEvent.change(screen.getByLabelText('Medida de Pressão da linha'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /Registrar rotina/ }));

    expect(registrar).toHaveBeenCalledTimes(1);
    const [payload] = registrar.mock.calls[0];
    expect(payload).toMatchObject({
      machine_id: 'maq-1',
      template_id: 'tpl-1',
      shift: 'manha',
      notes: null,
    });
    expect(payload.responses).toEqual([
      { item_id: 'limpeza', label: 'Limpeza da mesa', status: 'ok', valor: null, unidade: null },
      { item_id: 'pressao', label: 'Pressão da linha', status: 'ok', valor: 5, unidade: 'bar' },
    ]);
  });

  it('“Não OK” é resposta válida: grava, e grava como abnormalidade', () => {
    render(<AutonomousChecklistForm />);

    fireEvent.click(screen.getByRole('button', { name: /Não OK/ }));
    fireEvent.change(screen.getByLabelText('Medida de Pressão da linha'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /Registrar rotina/ }));

    expect(registrar).toHaveBeenCalledTimes(1);
    const [payload] = registrar.mock.calls[0];
    expect(payload.responses[0].status).toBe('nao_ok');
  });
});
