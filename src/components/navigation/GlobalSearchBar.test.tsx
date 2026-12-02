import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { navigateMock, refetchAllMock, refetchInventoryMock } = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  refetchAllMock: vi.fn(),
  refetchInventoryMock: vi.fn(),
}));

const productionState: Record<string, unknown> = {};
const inventoryState: Record<string, unknown> = {};

vi.mock('react-router-dom', () => ({ useNavigate: () => navigateMock }));

vi.mock('@/features/production', () => ({
  useOperatorDashboardData: () => productionState,
}));

vi.mock('@/features/inventory', () => ({
  useInventory: () => inventoryState,
}));

import { GlobalSearchBar } from './GlobalSearchBar';

const JOB = {
  id: 'job-1',
  order_number: 'OP-1234',
  client: 'ACME Brindes',
  product: 'Caneca 300ml',
};

const MACHINE = { id: 'mach-1', name: 'Tampografica 02', code: 'TAMP-02', is_active: true };

const ITEM = {
  id: 'item-1',
  name: 'Tinta Preta ACME',
  category: 'ink',
  current_stock: 12,
  unit: 'L',
};

function setProduction(overrides: Record<string, unknown> = {}) {
  Object.keys(productionState).forEach((k) => delete productionState[k]);
  Object.assign(productionState, {
    jobs: [JOB],
    machines: [MACHINE],
    isLoading: false,
    error: null,
    refetchAll: refetchAllMock,
    ...overrides,
  });
}

function setInventory(overrides: Record<string, unknown> = {}) {
  Object.keys(inventoryState).forEach((k) => delete inventoryState[k]);
  Object.assign(inventoryState, {
    items: [ITEM],
    isLoading: false,
    error: null,
    refetch: refetchInventoryMock,
    ...overrides,
  });
}

describe('GlobalSearchBar — busca global do cabecalho', () => {
  beforeAll(() => {
    // jsdom nao implementa ResizeObserver, exigido pelo posicionamento do Popover.
    if (!('ResizeObserver' in globalThis)) {
      (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  beforeEach(() => {
    navigateMock.mockClear();
    refetchAllMock.mockClear();
    refetchInventoryMock.mockClear();
    localStorage.clear();
    setProduction();
    setInventory();
  });

  it('mostra esqueleto enquanto as leituras nao terminam', () => {
    setProduction({ isLoading: true });
    render(<GlobalSearchBar />);

    expect(screen.getByLabelText('Carregando busca global')).toBeInTheDocument();
    expect(screen.queryByLabelText('Busca global')).not.toBeInTheDocument();
  });

  it('na falha de leitura oferece nova tentativa que chama refetchAll', () => {
    setProduction({ error: new Error('falha de rede') });
    render(<GlobalSearchBar />);

    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    expect(refetchAllMock).toHaveBeenCalledTimes(1);
  });

  // Sem o erro do useInventory a busca dizia "nenhum resultado" quando a
  // leitura de estoque falhava — afirmando que o material nao existe.
  it('na falha de estoque avisa em vez de dizer que nao achou nada', () => {
    setInventory({ error: new Error('falha ao ler estoque'), items: [] });
    render(<GlobalSearchBar />);

    expect(screen.getByText('Busca indisponível')).toBeInTheDocument();
    expect(screen.queryByLabelText('Busca global')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    expect(refetchInventoryMock).toHaveBeenCalledTimes(1);
  });

  it('acha a OS pelo cliente e navega para o item com deep-link de foco', async () => {
    render(<GlobalSearchBar />);

    const input = screen.getByLabelText('Busca global');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'acme' } });

    const hit = await waitFor(() => screen.getByText('OP OP-1234'), { timeout: 3000 });
    expect(screen.getByText('ACME Brindes · Caneca 300ml')).toBeInTheDocument();

    fireEvent.click(hit);
    expect(navigateMock).toHaveBeenCalledWith('/kanban?focus=job-1');
  });

  it('acha maquina e material na mesma busca', async () => {
    render(<GlobalSearchBar />);

    const input = screen.getByLabelText('Busca global');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'tamp' } });

    await waitFor(() => expect(screen.getByText('Tampografica 02')).toBeInTheDocument(), { timeout: 3000 });

    fireEvent.change(input, { target: { value: 'tinta' } });
    await waitFor(() => expect(screen.getByText('Tinta Preta ACME')).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.getByText('12 L em estoque · ink')).toBeInTheDocument();
  });

  it('informa quando nada bate com o termo', async () => {
    render(<GlobalSearchBar />);

    const input = screen.getByLabelText('Busca global');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'zzzz' } });

    await waitFor(() => expect(screen.getByText(/Nenhum resultado para/)).toBeInTheDocument(), { timeout: 3000 });
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('guarda o item escolhido em buscas recentes', async () => {
    render(<GlobalSearchBar />);

    const input = screen.getByLabelText('Busca global');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'acme' } });

    const hit = await waitFor(() => screen.getByText('OP OP-1234'), { timeout: 3000 });
    fireEvent.click(hit);

    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('global-search-recent-v1') ?? '[]')).toEqual(['OP OP-1234'])
    );
  });
});
