import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FirstPieceQueue } from './FirstPieceQueue';

const estado = vi.hoisted(() => ({
  role: 'coordinator' as string,
  fila: { data: [] as unknown[], error: null as Error | null },
}));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: estado.role }) }));
vi.mock('@/features/jobs/hooks/useFirstPieceApproval', () => ({ useFilaPrimeiraPeca: () => estado.fila }));

const peca = (id: string, status: string) => ({
  id,
  job_id: `job-${id}`,
  registrado_em: '2026-12-20T12:00:00Z',
  jobs: { order_number: `OS-${id}`, product: 'Caneca', client: 'Cliente A', status },
});

const montar = () => render(<MemoryRouter><FirstPieceQueue /></MemoryRouter>);

describe('FirstPieceQueue', () => {
  beforeEach(() => {
    estado.role = 'coordinator';
    estado.fila = { data: [peca('1', 'production'), peca('2', 'cancelled')], error: null };
  });

  it('lista as OS abertas e leva direto à aba da primeira peça', () => {
    montar();
    expect(screen.getByRole('heading', { name: /aguardando sua aprovação \(1\)/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /OS-1 · Caneca/ })).toHaveAttribute(
      'href',
      '/kanban?modal=job&id=job-1&jobTab=first-piece',
    );
    expect(screen.queryByText(/OS-2/)).not.toBeInTheDocument();
  });

  it('não aparece para o operador nem com a fila vazia', () => {
    estado.role = 'operator';
    const { container, unmount } = montar();
    expect(container).toBeEmptyDOMElement();
    unmount();

    estado.role = 'manager';
    estado.fila = { data: [], error: null };
    expect(montar().container).toBeEmptyDOMElement();
  });

  it('avisa quando a leitura falha, em vez de sumir como se não houvesse nada', () => {
    estado.fila = { data: [], error: new Error('rede') };
    montar();
    expect(screen.getByText(/Não foi possível carregar/)).toBeInTheDocument();
  });
});
