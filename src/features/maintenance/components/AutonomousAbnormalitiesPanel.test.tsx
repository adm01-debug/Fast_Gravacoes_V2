import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AutonomousAbnormalitiesPanel } from './AutonomousAbnormalitiesPanel';

/**
 * O painel lê `public.listar_abnormalidades_autonomas`, a única função do
 * subsistema g18 — criada em 20261207170000, viva em produção e sem nenhum
 * chamador em nenhuma branch até aqui.
 */
const estado = vi.hoisted(() => ({
  valor: { data: [] as unknown[], isLoading: false, error: null as Error | null },
}));

vi.mock('@/hooks/useManutencaoAutonoma', () => ({
  useAbnormalidadesAutonomas: () => estado.valor,
}));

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
});
