import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import InventoryPage from './InventoryPage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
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
vi.mock('@/hooks/useDebounce', () => ({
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
      <HelmetProvider>
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <InventoryPage />
          </QueryClientProvider>
        </MemoryRouter>
      </HelmetProvider>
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
      <HelmetProvider>
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <InventoryPage />
          </QueryClientProvider>
        </MemoryRouter>
      </HelmetProvider>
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
      <HelmetProvider>
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <InventoryPage />
          </QueryClientProvider>
        </MemoryRouter>
      </HelmetProvider>
    );

    const searchInput = screen.getByPlaceholderText(/Buscar material/i);
    fireEvent.change(searchInput, { target: { value: 'Solvente' } });

    await waitFor(() => {
      expect(screen.queryByText('Tinta Azul')).toBeNull();
      expect(screen.getByText('Solvente X')).toBeDefined();
    });
  });
});






// Etapa 194: o estoque era somente leitura. O botão "Novo Item" tinha sido
// removido da página ("não havia ação/modal de criação implementado") e
// useInventory não tinha nenhuma mutation de inventory_items — dava para
// movimentar quantidade, nunca cadastrar ou corrigir um material.
describe('InventoryPage - cadastro e edição de material', () => {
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
    recordMovement: vi.fn(),
    deleteMovement: vi.fn(),
    transferItems: vi.fn(),
    isTransferring: false,
    calculateAI: vi.fn(),
    isCalculatingAI: false,
    createItem: vi.fn().mockResolvedValue(ITEM),
    isCreatingItem: false,
    updateItem: vi.fn().mockResolvedValue(ITEM),
    isUpdatingItem: false,
    stats: { movementsCount24h: 0, inventoryValue: 0 },
    ...over,
  });

  const renderPage = () => render(
    <HelmetProvider>
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <InventoryPage />
        </QueryClientProvider>
      </MemoryRouter>
    </HelmetProvider>
  );

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
  });

  it('o botão Novo Item abre o formulário de cadastro', async () => {
    vi.mocked(useInventory).mockReturnValue(baseHook() as any);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /novo item/i }));

    expect(await screen.findByText('Novo material')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cadastrar material/i })).toBeInTheDocument();
  });

  it('cadastrar grava os campos digitados, com nulo no que ficou vazio', async () => {
    const createItem = vi.fn().mockResolvedValue(ITEM);
    vi.mocked(useInventory).mockReturnValue(baseHook({ createItem }) as any);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /novo item/i }));
    await screen.findByText('Novo material');

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Solvente 300' } });
    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'L' } });
    fireEvent.change(screen.getByLabelText('Estoque atual'), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText('Mínimo'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Preço unitário (R$)'), { target: { value: '19.9' } });

    fireEvent.click(screen.getByRole('button', { name: /cadastrar material/i }));

    await waitFor(() => expect(createItem).toHaveBeenCalledTimes(1));
    expect(createItem).toHaveBeenCalledWith({
      name: 'Solvente 300',
      category: 'consumable',
      unit: 'L',
      current_stock: 12,
      min_stock_level: 3,
      price_per_unit: 19.9,
      location: null,
      specification: null,
    });
  });

  it('não grava sem nome e mostra o erro', async () => {
    const createItem = vi.fn();
    vi.mocked(useInventory).mockReturnValue(baseHook({ createItem }) as any);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /novo item/i }));
    await screen.findByText('Novo material');
    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'L' } });
    fireEvent.click(screen.getByRole('button', { name: /cadastrar material/i }));

    expect(await screen.findByText('Informe o nome do material')).toBeInTheDocument();
    expect(createItem).not.toHaveBeenCalled();
  });

  it('o lápis do cartão edita o material e envia o id', async () => {
    const updateItem = vi.fn().mockResolvedValue(ITEM);
    vi.mocked(useInventory).mockReturnValue(baseHook({ updateItem }) as any);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /editar tinta azul/i }));
    expect(await screen.findByText('Editar material')).toBeInTheDocument();
    // Abre com os valores do item, não em branco.
    expect(screen.getByLabelText('Nome')).toHaveValue('Tinta Azul');

    fireEvent.change(screen.getByLabelText('Estoque atual'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => expect(updateItem).toHaveBeenCalledTimes(1));
    expect(updateItem).toHaveBeenCalledWith({
      id: 'item-1',
      values: expect.objectContaining({ name: 'Tinta Azul', current_stock: 7, location: 'A1' }),
    });
  });
});
