import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { AutonomousAbnormalitiesPanel } from './AutonomousAbnormalitiesPanel';

/**
 * O painel lê `public.listar_abnormalidades_autonomas`, a única função do
 * subsistema g18 — criada em 20261207170000, viva em produção e sem nenhum
 * chamador em nenhuma branch até aqui.
 */
const estado = vi.hoisted(() => ({
  valor: { data: [] as unknown[], isLoading: false, error: null as Error | null },
  // Papel do usuário logado: a policy de UPDATE da tabela libera gestor e
  // admin (o coordenador vê o painel mas não pode salvar).
  papel: { isManager: false, isAdmin: false },
}));

vi.mock('@/hooks/useManutencaoAutonoma', () => ({
  useAbnormalidadesAutonomas: () => estado.valor,
}));
vi.mock('@/features/auth', () => ({ useRBAC: () => estado.papel }));
vi.mock('./EncerrarAbnormalidadeDialog', () => ({
  EncerrarAbnormalidadeDialog: ({ abnormalidade }: { abnormalidade: { machine_name: string } }) => (
    <div>encerrando {abnormalidade.machine_name}</div>
  ),
}));

const OCORRENCIA = {
  check_id: 'c1',
  machine_id: 'm1',
  machine_name: 'Silk 01',
  operator_id: 'u1',
  completed_at: '2026-12-08T13:45:00.000Z',
  notes: 'Vazamento de ar na mangueira',
};

beforeEach(() => {
  estado.papel = { isManager: false, isAdmin: false };
});

describe('AutonomousAbnormalitiesPanel', () => {
  it('lista as ocorrências com máquina, data e observação do operador', () => {
    estado.valor = {
      data: [{
        check_id: 'c1',
        machine_id: 'm1',
        machine_name: 'Silk 01',
        operator_id: 'u1',
        completed_at: '2026-12-08T13:45:00.000Z',
        notes: 'Vazamento de ar na mangueira',
      }],
      isLoading: false,
      error: null,
    };

    render(<AutonomousAbnormalitiesPanel />);

    expect(screen.getByText('Silk 01')).toBeInTheDocument();
    expect(screen.getByText('Vazamento de ar na mangueira')).toBeInTheDocument();
    expect(screen.getByText('1 ocorrência')).toBeInTheDocument();
  });

  it('ocorrência sem observação não mostra célula vazia', () => {
    estado.valor = {
      data: [{
        check_id: 'c2', machine_id: 'm1', machine_name: 'Laser 02',
        operator_id: 'u1', completed_at: '2026-12-08T13:45:00.000Z', notes: '   ',
      }],
      isLoading: false,
      error: null,
    };

    render(<AutonomousAbnormalitiesPanel />);

    expect(screen.getByText('sem observação')).toBeInTheDocument();
  });

  it('janela sem abnormalidade diz isso, em vez de tabela vazia', () => {
    estado.valor = { data: [], isLoading: false, error: null };

    render(<AutonomousAbnormalitiesPanel />);

    expect(screen.getByText('Nenhuma abnormalidade na janela')).toBeInTheDocument();
  });

  it('falha de leitura é declarada, não silenciada', () => {
    estado.valor = { data: [], isLoading: false, error: new Error('permission denied for function') };

    render(<AutonomousAbnormalitiesPanel />);

    expect(screen.getByText('Não foi possível ler as abnormalidades')).toBeInTheDocument();
    expect(screen.getByText('permission denied for function')).toBeInTheDocument();
  });

  it('gestor encerra a abnormalidade pela própria tela onde ela aparece', () => {
    estado.valor = { data: [OCORRENCIA], isLoading: false, error: null };
    estado.papel = { isManager: true, isAdmin: false };

    render(<AutonomousAbnormalitiesPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));

    expect(screen.getByText('encerrando Silk 01')).toBeInTheDocument();
  });

  it('quem não é gestão não vê a ação de encerrar', () => {
    estado.valor = { data: [OCORRENCIA], isLoading: false, error: null };
    estado.papel = { isManager: false, isAdmin: false };

    render(<AutonomousAbnormalitiesPanel />);

    expect(screen.getByText('Silk 01')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Encerrar' })).not.toBeInTheDocument();
  });
});
