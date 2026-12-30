import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

const { passthrough } = vi.hoisted(() => ({
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: passthrough }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/mobile/PullToRefresh', () => ({ MobilePullToRefresh: passthrough }));

// Radix Select nao abre em jsdom; o <select> nativo preserva o contrato que
// importa aqui (onValueChange troca o filtro e a paginacao reage).
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children?: React.ReactNode }) => (
    <select data-testid="filtro" value={value} onChange={(e) => onValueChange(e.target.value)}>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children?: React.ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}));

const estado = {
  jobs: [] as Record<string, unknown>[],
  erro: null as Error | null,
};

vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({
    jobs: estado.jobs,
    machines: [{ id: 'maq-1', code: 'GRV-01', name: 'Laser 1' }],
    getOperatorById: (id: string | null) =>
      id ? { full_name: id === 'op-1' ? 'Ana' : 'Bruno' } : null,
    error: estado.erro,
    refetchAll: vi.fn(),
  }),
}));

import OperatorHistoryPage from './OperatorHistoryPage';

const renderizar = () =>
  render(
    <MemoryRouter>
      <OperatorHistoryPage />
    </MemoryRouter>,
  );

/** Cada job finalizado vira 2 entradas na timeline: iniciou + finalizou. */
function jobsFinalizados(quantidade: number, operadorId: string, prefixo: string) {
  const agora = Date.now();
  return Array.from({ length: quantidade }, (_, i) => ({
    id: `${prefixo}-${i}`,
    operator_id: operadorId,
    machine_id: 'maq-1',
    order_number: `${prefixo}-${String(i).padStart(3, '0')}`,
    product: 'Caneca',
    status: 'finished',
    actual_start_time: new Date(agora - (i + 1) * 3600_000).toISOString(),
    actual_end_time: new Date(agora - i * 3600_000).toISOString(),
    updated_at: new Date(agora - i * 3600_000).toISOString(),
    produced_quantity: 10,
    lost_pieces: 0,
  }));
}

/** Badges de OS: uma por entrada renderizada. */
const entradasNaTela = () => screen.getAllByText(/^(OS|XX)-\d{3}$/).length;

describe('OperatorHistoryPage — paginação da timeline', () => {
  beforeEach(() => {
    estado.jobs = [];
    estado.erro = null;
  });

  it('recorta a página em vez de renderizar a base inteira', () => {
    estado.jobs = jobsFinalizados(15, 'op-1', 'OS'); // 30 entradas
    renderizar();

    expect(screen.getByText('Timeline de Ações (30)')).toBeTruthy();
    expect(entradasNaTela()).toBe(20);
    expect(screen.getByText('1–20 de 30 ações')).toBeTruthy();
  });

  it('"Próxima" mostra o restante da timeline', () => {
    estado.jobs = jobsFinalizados(15, 'op-1', 'OS');
    renderizar();

    fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }));

    expect(entradasNaTela()).toBe(10);
    expect(screen.getByText('21–30 de 30 ações')).toBeTruthy();
  });

  it('trocar o filtro de operador volta para a primeira página', () => {
    estado.jobs = [...jobsFinalizados(15, 'op-1', 'OS'), ...jobsFinalizados(15, 'op-2', 'XX')];
    renderizar();

    fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }));
    expect(screen.getByText('21–40 de 60 ações')).toBeTruthy();

    const filtroOperador = screen
      .getAllByTestId('filtro')
      .find((el) => (el as HTMLSelectElement).value === 'all');
    fireEvent.change(filtroOperador as HTMLSelectElement, { target: { value: 'op-2' } });

    expect(screen.getByText('1–20 de 30 ações')).toBeTruthy();
    expect(entradasNaTela()).toBe(20);
  });

  it('sem ação no período: vazio declarado e nenhum rodapé de paginação', () => {
    renderizar();

    expect(screen.getByText('Nenhuma ação registrada no período selecionado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Próxima página' })).toBeNull();
  });

  it('falha de leitura continua tendo prioridade sobre a timeline', () => {
    estado.jobs = jobsFinalizados(15, 'op-1', 'OS');
    estado.erro = new Error('falhou');
    renderizar();

    expect(screen.getByText('Não foi possível carregar o histórico')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Próxima página' })).toBeNull();
  });
});
