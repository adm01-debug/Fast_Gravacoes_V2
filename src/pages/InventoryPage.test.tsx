import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import InventoryPage from './InventoryPage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import { useInventory } from '@/features/inventory';

// Total mock of dependencies
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div data-testid="mock-main-layout">{children}</div>,
}));

vi.mock('@/features/inventory', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    useInventory: vi.fn(),
    useInventoryMovements: vi.fn().mockReturnValue({ data: [], isLoading: false }),
    // Estes componentes consomem useInventory/useInventoryMovements pelo barrel —
    // carregá-los via importOriginal cria um ciclo barrel→componente→barrel e
    // faz o hook real rodar fora do mock. Stubamos aqui; a página é o que está
    // sob teste.
    InventoryHistoryTable: () => <div data-testid="mock-inventory-history" />,
    AIPredictionValidationModal: () => null,
  };
});

// Mock useRBAC
vi.mock('@/features/auth', () => ({
  useRBAC: () => ({ hasPermission: () => true }),
  useAuth: () => ({ user: { id: 'user-1' } }),
  PermissionGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Mock WarehouseMap to avoid complexity
vi.mock('@/components/inventory/WarehouseMap', () => ({
  WarehouseMap: () => <div data-testid="mock-warehouse-map">Map</div>,
}));

// Mock InventoryStats
vi.mock('@/components/inventory/InventoryStats', () => ({
  InventoryStats: () => <div data-testid="mock-inventory-stats">Stats</div>,
}));

// Mock useDebounce para retornar o valor imediatamente nos testes
vi.mock('@/hooks/useDebounce', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useDebounce')>()),
  useDebounce: (val: any) => val,
}));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      gcTime: 0,
    },
  },
});

describe('InventoryPage - Skeletons e Estabilidade', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
  });

  it('deve exibir skeletons enquanto os itens do estoque estão carregando', async () => {
    const mockUseInventory = vi.mocked(useInventory);
    
    mockUseInventory.mockReturnValue({
      items: [],
      isLoading: true,
      recordMovement: vi.fn(),
      deleteMovement: vi.fn(),
      transferItems: vi.fn(),
      isTransferring: false,
      calculateAI: vi.fn(),
      isCalculatingAI: false,
      stats: { movementsCount24h: 0, inventoryValue: 0 },
    } as any);

    render(
<<<<<<< HEAD
      <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <InventoryPage />
          </QueryClientProvider>
        </MemoryRouter>
<<<<<<< HEAD
      </>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
    );

    const skeletons = document.querySelectorAll('.animate-pulse');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('deve manter o layout estável durante a transição de carregamento', async () => {
    const mockUseInventory = vi.mocked(useInventory);

    const mockItems = [
      {
        id: '1',
        name: 'Tinta Azul',
        category: 'ink',
        current_stock: 10,
        unit: 'L',
        min_stock_level: 5,
        location: 'A1',
        specification: 'Premium',
        price_per_unit: 50,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
    ];

    mockUseInventory.mockReturnValue({
      items: mockItems,
      isLoading: false,
      recordMovement: vi.fn(),
      deleteMovement: vi.fn(),
      transferItems: vi.fn(),
      isTransferring: false,
      calculateAI: vi.fn(),
      isCalculatingAI: false,
      stats: { movementsCount24h: 2, inventoryValue: 500 },
    } as any);

    render(
<<<<<<< HEAD
      <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <InventoryPage />
          </QueryClientProvider>
        </MemoryRouter>
<<<<<<< HEAD
      </>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
    );

    await waitFor(() => {
      expect(screen.getByText('Tinta Azul')).toBeDefined();
    });
    
    expect(screen.getByText('10')).toBeDefined();
  });

  it('deve filtrar itens corretamente', async () => {
    const mockUseInventory = vi.mocked(useInventory);
    const mockItems = [
      { id: '1', name: 'Tinta Azul', category: 'ink', current_stock: 10, unit: 'L', min_stock_level: 5 },
      { id: '2', name: 'Solvente X', category: 'solvent', current_stock: 5, unit: 'L', min_stock_level: 2 }
    ];

    mockUseInventory.mockReturnValue({
      items: mockItems,
      isLoading: false,
      stats: { movementsCount24h: 0, inventoryValue: 0 },
    } as any);

    render(
<<<<<<< HEAD
      <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <InventoryPage />
          </QueryClientProvider>
        </MemoryRouter>
<<<<<<< HEAD
      </>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
    );

    const searchInput = screen.getByPlaceholderText(/Buscar material/i);
    fireEvent.change(searchInput, { target: { value: 'Solvente' } });

    await waitFor(() => {
      expect(screen.queryByText('Tinta Azul')).toBeNull();
      expect(screen.getByText('Solvente X')).toBeDefined();
    });
  });
});






// Etapa 281: o cadastro (280) já existia nesta tela, mas não havia como
// corrigir um item depois de criado. O modal é o mesmo; o que prende a tela a
// ele é o lápis do cartão passar o item e o envio ir para updateItem.
describe('InventoryPage - edição de item (etapa 281)', () => {
  const ITEM = {
    id: 'item-1',
    name: 'Tinta Azul',
    category: 'ink',
    current_stock: 10,
    unit: 'L',
    min_stock_level: 5,
    location: 'A1',
    specification: 'Premium',
    price_per_unit: 50,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const hook = (over: Record<string, unknown> = {}) => ({
    items: [ITEM],
    isLoading: false,
    error: null,
    canManageItems: true,
    recordMovement: vi.fn(),
    deleteMovement: vi.fn(),
    transferItems: vi.fn(),
    isTransferring: false,
    calculateAI: vi.fn(),
    isCalculatingAI: false,
    createItem: vi.fn().mockResolvedValue('item-1'),
    isCreatingItem: false,
    updateItem: vi.fn().mockResolvedValue('item-1'),
    isUpdatingItem: false,
    stats: { movementsCount24h: 0, inventoryValue: 0 },
    ...over,
  });

  const renderPage = () => render(
<<<<<<< HEAD
    <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <InventoryPage />
        </QueryClientProvider>
      </MemoryRouter>
<<<<<<< HEAD
    </>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
  );

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
  });

  it('o lápis do cartão abre o modal já em modo de edição', async () => {
    vi.mocked(useInventory).mockReturnValue(hook() as any);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /editar tinta azul/i }));

    expect(await screen.findByText('Editar item de estoque')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('Tinta Azul');
  });

  it('salvar envia para updateItem com o id do item, não para createItem', async () => {
    const updateItem = vi.fn().mockResolvedValue('item-1');
    const createItem = vi.fn();
    vi.mocked(useInventory).mockReturnValue(hook({ updateItem, createItem }) as any);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /editar tinta azul/i }));
    await screen.findByText('Editar item de estoque');
    fireEvent.change(screen.getByLabelText('Estoque mínimo'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => expect(updateItem).toHaveBeenCalledTimes(1));
    expect(updateItem.mock.calls[0][0].id).toBe('item-1');
    expect(updateItem.mock.calls[0][0].form).toMatchObject({ name: 'Tinta Azul', min_stock_level: 9 });
    expect(createItem).not.toHaveBeenCalled();
  });

  it('o botão Novo Item continua abrindo o cadastro, não a edição', async () => {
    const createItem = vi.fn().mockResolvedValue('novo');
    const updateItem = vi.fn();
    vi.mocked(useInventory).mockReturnValue(hook({ createItem, updateItem }) as any);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /novo item/i }));

    expect(await screen.findByText('Novo item de estoque')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('');
  });

  it('quem não pode gerenciar não vê o lápis', async () => {
    vi.mocked(useInventory).mockReturnValue(hook({ canManageItems: false }) as any);
    renderPage();

    await screen.findByText('Tinta Azul');
    expect(screen.queryByRole('button', { name: /editar tinta azul/i })).toBeNull();
  });
});

// Etapa 194 (recuperado de claude/feat-estoque-cadastra-e-edita-item-261202-1750):
// o estoque era somente leitura — sem mutation de inventory_items, dava para
// movimentar quantidade, nunca cadastrar ou corrigir um material. Os testes
// originais daquela branch supunham um hook que nao recebia `canManageItems`;
// foram adaptados ao hook real (a permissao vem de `useInventory`).
describe('InventoryPage - cadastro e edicao de material', () => {
  const ITEM = {
    id: 'item-1',
    name: 'Tinta Azul',
    category: 'ink',
    current_stock: 10,
    unit: 'L',
    min_stock_level: 5,
    location: 'A1',
    specification: 'Premium',
    price_per_unit: 50,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const baseHook = (over: Record<string, unknown> = {}) => ({
    items: [ITEM],
    isLoading: false,
    error: null,
    canManageItems: true,
    recordMovement: vi.fn(),
    deleteMovement: vi.fn(),
    transferItems: vi.fn(),
    isTransferring: false,
    calculateAI: vi.fn(),
    isCalculatingAI: false,
    createItem: vi.fn().mockResolvedValue('item-1'),
    isCreatingItem: false,
    updateItem: vi.fn().mockResolvedValue('item-1'),
    isUpdatingItem: false,
    ...over,
  });

  const renderPage = () => render(
<<<<<<< HEAD
    <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <InventoryPage />
        </QueryClientProvider>
      </MemoryRouter>
<<<<<<< HEAD
    </>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
  );

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
  });

  it('o botao Novo Item abre o formulario de cadastro', async () => {
    vi.mocked(useInventory).mockReturnValue(baseHook() as any);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /novo item/i }));

    expect(await screen.findByText('Novo item de estoque')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('');
    expect(screen.getByRole('button', { name: /cadastrar item/i })).toBeInTheDocument();
  });

  it('cadastrar grava os campos digitados', async () => {
    const createItem = vi.fn().mockResolvedValue('item-1');
    vi.mocked(useInventory).mockReturnValue(baseHook({ createItem }) as any);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /novo item/i }));
    await screen.findByText('Novo item de estoque');

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Solvente 300' } });
    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'L' } });
    fireEvent.change(screen.getByLabelText('Estoque mínimo'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Preço por unidade (R$)'), { target: { value: '19.9' } });

    fireEvent.click(screen.getByRole('button', { name: /cadastrar item/i }));

    await waitFor(() => expect(createItem).toHaveBeenCalledTimes(1));
    expect(createItem.mock.calls[0][0]).toMatchObject({
      name: 'Solvente 300',
      unit: 'L',
      min_stock_level: 3,
      price_per_unit: 19.9,
    });
  });

  it('nao grava sem nome e mostra o erro', async () => {
    const createItem = vi.fn();
    vi.mocked(useInventory).mockReturnValue(baseHook({ createItem }) as any);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /novo item/i }));
    await screen.findByText('Novo item de estoque');
    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'L' } });
    fireEvent.click(screen.getByRole('button', { name: /cadastrar item/i }));

    expect(await screen.findByText(/pelo menos 2 letras/i)).toBeInTheDocument();
    expect(createItem).not.toHaveBeenCalled();
  });

  it('o lapis do cartao edita o material e envia o id', async () => {
    const updateItem = vi.fn().mockResolvedValue('item-1');
    vi.mocked(useInventory).mockReturnValue(baseHook({ updateItem }) as any);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /editar tinta azul/i }));
    expect(await screen.findByText('Editar item de estoque')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('Tinta Azul');

    fireEvent.change(screen.getByLabelText('Estoque mínimo'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar altera/i }));

    await waitFor(() => expect(updateItem).toHaveBeenCalledTimes(1));
    expect(updateItem.mock.calls[0][0].id).toBe('item-1');
    expect(updateItem.mock.calls[0][0].form).toMatchObject({ name: 'Tinta Azul', min_stock_level: 9 });
  });
});
