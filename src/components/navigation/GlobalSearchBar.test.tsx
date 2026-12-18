import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { navigateMock, refetchAllMock, refetchInventoryMock } = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  refetchAllMock: vi.fn(),
  refetchInventoryMock: vi.fn(),
}));

const productionState: Record<string, unknown> = {};
const inventoryState: Record<string, unknown> = {};
const authState: Record<string, unknown> = {};

vi.mock('react-router-dom', () => ({ useNavigate: () => navigateMock }));

vi.mock('@/features/production', () => ({
  useOperatorDashboardData: () => productionState,
}));

vi.mock('@/features/inventory', () => ({
  useInventory: () => inventoryState,
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => authState,
}));

import { GlobalSearchBar } from './GlobalSearchBar';

const JOB = {
  id: 'job-1',
  order_number: 'OP-1234',
  client: 'ACME Brindes',
  product: 'Caneca 300ml',
  status: 'production',
};

// `cancelled` nao tem coluna no Kanban (8 colunas para 11 status): a OS
// aparecia na busca e o `?focus=` nao achava cartao nenhum.
const JOB_CANCELADA = {
  id: 'job-cancelada',
  order_number: 'OP-9999',
  client: 'ACME Cancelada',
  product: 'Caneca 500ml',
  status: 'cancelled',
};

const MACHINE = { id: 'mach-1', name: 'Tampografica 02', code: 'TAMP-02', is_active: true };

// Casa com o mesmo termo da OS e do material: um unico "acme" cobre as tres
// secoes, e a OS encontrada prova que a busca rodou (o debounce de 300ms faz
// "Nenhum resultado" aparecer antes da primeira consulta).
const MACHINE_ACME = { id: 'mach-2', name: 'Prensa ACME 7', code: 'PR-7', is_active: true };

const ITEM = {
  id: 'item-1',
  name: 'Tinta Preta ACME',
  category: 'ink',
  current_stock: 12,
  unit: 'L',
};

/** O destaque do termo quebrado em <mark> parte o texto do <p>; compara o conteudo inteiro. */
function porTextoVisivel(texto: string) {
  return (_conteudo: string, elemento: Element | null) =>
    elemento?.tagName === 'P' && elemento.textContent?.trim() === texto;
}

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

function setAuth(overrides: Record<string, unknown> = {}) {
  Object.keys(authState).forEach((k) => delete authState[k]);
  Object.assign(authState, { role: 'coordinator', isLoading: false, ...overrides });
}

async function buscar(termo: string) {
  const input = screen.getByLabelText('Busca global');
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: termo } });
  return input;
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
    setAuth();
  });

  it('mostra esqueleto enquanto as leituras nao terminam', () => {
    setProduction({ isLoading: true });
    render(<GlobalSearchBar />);

    expect(screen.getByLabelText('Carregando busca global')).toBeInTheDocument();
    expect(screen.queryByLabelText('Busca global')).not.toBeInTheDocument();
  });

  it('mostra esqueleto enquanto o papel nao esta resolvido', () => {
    setAuth({ role: null, isLoading: true });
    render(<GlobalSearchBar />);

    expect(screen.getByLabelText('Carregando busca global')).toBeInTheDocument();
  });

  // So quando as duas leituras falham a busca nao tem nada a oferecer.
  it('com as duas leituras falhando oferece nova tentativa nas duas', () => {
    setProduction({ error: new Error('falha de rede'), jobs: [], machines: [] });
    setInventory({ error: new Error('falha ao ler estoque'), items: [] });
    render(<GlobalSearchBar />);

    expect(screen.getByText('Busca indisponível')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
    expect(refetchAllMock).toHaveBeenCalledTimes(1);
    expect(refetchInventoryMock).toHaveBeenCalledTimes(1);
  });

  // Furo 4: `readError = productionError ?? inventoryError` derrubava a barra
  // inteira quando so o estoque falhava.
  it('falha so do estoque esconde o estoque e mantem o resto buscavel', async () => {
    setInventory({ error: new Error('falha ao ler estoque'), items: [] });
    render(<GlobalSearchBar />);

    expect(screen.queryByText('Busca indisponível')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Busca global')).toBeInTheDocument();

    await buscar('acme');

    await waitFor(() => expect(screen.getByText('OP OP-1234')).toBeInTheDocument(), { timeout: 3000 });
    const aviso = screen.getByText('Estoque indisponível');
    expect(aviso).toBeInTheDocument();

    fireEvent.click(aviso);
    expect(refetchInventoryMock).toHaveBeenCalledTimes(1);
    expect(navigateMock).not.toHaveBeenCalled();
    // O aviso nao e um termo de busca: nao entra no historico.
    expect(localStorage.getItem('global-search-recent-v1')).toBeNull();
  });

  it('falha so da producao esconde OS e maquinas e mantem o estoque buscavel', async () => {
    setProduction({ error: new Error('falha de rede'), jobs: [], machines: [] });
    render(<GlobalSearchBar />);

    expect(screen.queryByText('Busca indisponível')).not.toBeInTheDocument();

    await buscar('tinta');

    await waitFor(() => expect(screen.getByText(porTextoVisivel('Tinta Preta ACME'))).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.getByText('Ordens e máquinas indisponíveis')).toBeInTheDocument();
  });

  it('acha a OS pelo cliente e navega para o item com deep-link de foco', async () => {
    render(<GlobalSearchBar />);

    await buscar('acme');

    const hit = await waitFor(() => screen.getByText('OP OP-1234'), { timeout: 3000 });
    expect(screen.getByText('ACME Brindes · Caneca 300ml')).toBeInTheDocument();

    fireEvent.click(hit);
    expect(navigateMock).toHaveBeenCalledWith('/kanban?focus=job-1');
  });

  // Furo 2: o Kanban desenha 8 colunas para os 11 status do schema.
  it('nao oferece OS cujo status nao tem cartao no Kanban', async () => {
    setProduction({ jobs: [JOB_CANCELADA, JOB] });
    render(<GlobalSearchBar />);

    await buscar('acme');

    await waitFor(() => expect(screen.getByText('OP OP-1234')).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.queryByText('OP OP-9999')).not.toBeInTheDocument();
    expect(screen.queryByText('ACME Cancelada · Caneca 500ml')).not.toBeInTheDocument();
  });

  it('acha maquina e material na mesma busca', async () => {
    render(<GlobalSearchBar />);

    const input = await buscar('tamp');

    await waitFor(() => expect(screen.getByText(porTextoVisivel('Tampografica 02'))).toBeInTheDocument(), { timeout: 3000 });

    fireEvent.change(input, { target: { value: 'tinta' } });
    await waitFor(() => expect(screen.getByText(porTextoVisivel('Tinta Preta ACME'))).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.getByText('12 L em estoque · ink')).toBeInTheDocument();
  });

  it('destaca o termo encontrado no titulo do resultado', async () => {
    render(<GlobalSearchBar />);

    await buscar('tinta');

    const destaque = await waitFor(() => screen.getByText('Tinta', { selector: 'mark' }), { timeout: 3000 });
    expect(destaque).toBeInTheDocument();
  });

  // Furo 3: /machines e /inventory exigem coordinator|manager em AppRoutes, mas
  // a barra e renderizada para todos os papeis — o operador via o resultado e
  // era barrado ao clicar.
  it('para o operador nao oferece maquina nem estoque', async () => {
    setAuth({ role: 'operator' });
    setProduction({ machines: [MACHINE, MACHINE_ACME] });
    render(<GlobalSearchBar />);

    await buscar('acme');

    // A OS aparecendo prova que a consulta rodou: a ausencia das outras duas
    // secoes e filtro de papel, nao busca que nao aconteceu.
    await waitFor(() => expect(screen.getByText('OP OP-1234')).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.queryByText(porTextoVisivel('Prensa ACME 7'))).not.toBeInTheDocument();
    expect(screen.queryByText(porTextoVisivel('Tinta Preta ACME'))).not.toBeInTheDocument();
  });

  it('para o coordenador o mesmo termo traz as tres secoes', async () => {
    setProduction({ machines: [MACHINE, MACHINE_ACME] });
    render(<GlobalSearchBar />);

    await buscar('acme');

    await waitFor(() => expect(screen.getByText('OP OP-1234')).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.getByText(porTextoVisivel('Prensa ACME 7'))).toBeInTheDocument();
    expect(screen.getByText(porTextoVisivel('Tinta Preta ACME'))).toBeInTheDocument();
  });

  it('para o operador a OS continua buscavel', async () => {
    setAuth({ role: 'operator' });
    render(<GlobalSearchBar />);

    await buscar('acme');

    const hit = await waitFor(() => screen.getByText('OP OP-1234'), { timeout: 3000 });
    fireEvent.click(hit);
    expect(navigateMock).toHaveBeenCalledWith('/kanban?focus=job-1');
  });

  it('o admin ve as tres secoes', async () => {
    setAuth({ role: 'admin' });
    setProduction({ machines: [MACHINE, MACHINE_ACME] });
    render(<GlobalSearchBar />);

    await buscar('acme');

    await waitFor(() => expect(screen.getByText('OP OP-1234')).toBeInTheDocument(), { timeout: 3000 });
    expect(screen.getByText(porTextoVisivel('Prensa ACME 7'))).toBeInTheDocument();
    expect(screen.getByText(porTextoVisivel('Tinta Preta ACME'))).toBeInTheDocument();
  });

  it('sem papel resolvido nao renderiza a barra', () => {
    setAuth({ role: null, isLoading: false });
    const { container } = render(<GlobalSearchBar />);

    expect(container).toBeEmptyDOMElement();
  });

  it('informa quando nada bate com o termo', async () => {
    render(<GlobalSearchBar />);

    await buscar('zzzz');

    await waitFor(() => expect(screen.getByText(/Nenhum resultado para/)).toBeInTheDocument(), { timeout: 3000 });
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('guarda o item escolhido em buscas recentes', async () => {
    render(<GlobalSearchBar />);

    await buscar('acme');

    const hit = await waitFor(() => screen.getByText('OP OP-1234'), { timeout: 3000 });
    fireEvent.click(hit);

    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('global-search-recent-v1') ?? '[]')).toEqual(['OP OP-1234'])
    );
  });
});
