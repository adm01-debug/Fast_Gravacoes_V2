import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import { toast } from 'sonner';
import TraceabilityPage from './TraceabilityPage';
import { useProductionLots, useTraceabilityMutations, type ProductionLot } from '@/features/inventory';
import { useJobs } from '@/features/jobs';

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// Só os hooks de dados são mockados: CreateLotModal e LotLabelPrint rodam de verdade,
// é justamente a integração deles que este teste prova.
vi.mock('@/features/inventory', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, useProductionLots: vi.fn(), useTraceabilityMutations: vi.fn() };
});

vi.mock('@/features/jobs', () => ({ useJobs: vi.fn() }));

// `useFormDraft` (rascunho do lote) usa `useDebouncedCallback`: o mock precisa
// manter os dois exports.
vi.mock('@/hooks/useDebounce', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, useDebounce: (v: unknown) => v };
});

// A.18.122: a pagina grava rascunho do lote por usuario.
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'usuario-de-teste' } }),
}));

// jsdom não tem layout: o virtualizador real mede 0px de altura e não renderiza
// linha nenhuma, então as ações por lote ficariam fora do DOM.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 64,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, key: index, start: index * 64, size: 64 })),
  }),
}));

vi.mock('@/components/traceability/LotDetailsModal', () => ({ default: () => null }));
vi.mock('@/components/traceability/LotGenealogyView', () => ({ default: () => null }));
vi.mock('@/components/traceability/LotQRCode', () => ({ LotQRCode: () => null }));
vi.mock('@/components/traceability/TraceabilityStatsCards', () => ({ TraceabilityStatsCards: () => null }));
vi.mock('@/components/traceability/BlockchainIntegrityCard', () => ({ BlockchainIntegrityCard: () => null }));
vi.mock('@/components/traceability/ElectronicSignatureDialog', () => ({ ElectronicSignatureDialog: () => null }));
vi.mock('@/components/voice/VoiceCommands', () => ({ VoiceButton: () => null }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/navigation/FavoritesManager', () => ({
  FavoriteButton: () => null,
  FavoritesDropdown: () => null,
}));

const LOT: ProductionLot = {
  id: 'lot-1',
  lot_number: 'LOT-20261202-AAAA',
  job_id: null,
  product_name: 'Caneca Gravada',
  quantity: 10,
  produced_quantity: 4,
  status: 'active',
  production_date: '2026-12-01',
  expiration_date: null,
  notes: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const mutate = vi.fn();

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <TraceabilityPage />
        </MemoryRouter>
      </QueryClientProvider>
    </>,
  );
}

// jsdom não implementa ResizeObserver, de que o Slider do LotLabelPrint depende.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe('TraceabilityPage — criação de lote e etiqueta', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', ResizeObserverStub);
    vi.mocked(useProductionLots).mockReturnValue({ data: [LOT], isLoading: false } as never);
    vi.mocked(useJobs).mockReturnValue({
      data: [{ id: 'job-1', order_number: 'OS-001', client: 'Cliente A' }],
      isLoading: false,
    } as never);
    vi.mocked(useTraceabilityMutations).mockReturnValue({
      createLot: { mutate, isPending: false },
    } as never);
  });

  it('o botão "Novo Lote" abre o CreateLotModal, com os campos que só ele oferece', async () => {
    renderPage();

    expect(screen.queryByText('Criar Novo Lote')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Novo Lote/i }));

    await waitFor(() => expect(screen.getByText('Criar Novo Lote')).toBeInTheDocument());
    // Validade e observações já iam para o handler, mas não tinham campo na tela antiga.
    expect(screen.getByText('Data de Validade (opcional)')).toBeInTheDocument();
    expect(screen.getByText('Observações')).toBeInTheDocument();
  });

  it('o botão "Gerar" preenche o número e "Criar Lote" dispara a mutation', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Novo Lote/i }));
    await waitFor(() => expect(screen.getByText('Criar Novo Lote')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Gerar' }));
    const numero = screen.getByPlaceholderText('LOT-20251220-XXXX') as HTMLInputElement;
    expect(numero.value).toMatch(/^LOT-\d{8}-[A-Z0-9]{4}$/);

    fireEvent.change(screen.getByPlaceholderText('Nome do produto'), { target: { value: 'Caneca' } });
    fireEvent.change(screen.getByPlaceholderText('0'), { target: { value: '5' } });

    fireEvent.click(screen.getByRole('button', { name: 'Criar Lote' }));

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0]).toMatchObject({ product_name: 'Caneca', quantity: 5 });
  });

  async function preencherLote(quantidade: string) {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Novo Lote/i }));
    await waitFor(() => expect(screen.getByText('Criar Novo Lote')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Gerar' }));
    fireEvent.change(screen.getByPlaceholderText('Nome do produto'), { target: { value: 'Caneca' } });
    fireEvent.change(screen.getByPlaceholderText('0'), { target: { value: quantidade } });
    expect(screen.getByPlaceholderText('0')).toHaveValue(quantidade);
    fireEvent.click(screen.getByRole('button', { name: 'Criar Lote' }));
  }

  // O campo trocava o que foi digitado em silêncio: "2,5" virava 2, "-3" virava 3 e "1.000" virava 0 ou 1.
  it.each([
    ['1500', 1500],
    ['1.000', 1000],
    ['1.000.000', 1_000_000],
  ])('quantidade %s grava %i', async (digitado, gravado) => {
    await preencherLote(digitado);
    expect(mutate.mock.calls[0][0]).toMatchObject({ quantity: gravado });
  });

  it.each([
    ['2,5', 'Quantidade deve ser um número inteiro'],
    ['2.5', 'Quantidade deve ser um número inteiro'],
    ['1,000', 'Quantidade deve ser um número inteiro'],
    ['-3', 'Quantidade deve ser positiva'],
    ['0.500', 'Quantidade deve ser um número inteiro'],
  ])('quantidade %s é recusada com aviso, sem gravar', async (digitado, aviso) => {
    const erro = vi.spyOn(toast, 'error');
    await preencherLote(digitado);
    expect(mutate).not.toHaveBeenCalled();
    expect(erro).toHaveBeenCalledWith(aviso);
  });

  // Quantidade recusada vira null no JSON do rascunho; o aviso tem de ser o de campo vazio.
  it('rascunho sem quantidade válida volta vazio e avisa que ela falta', async () => {
    localStorage.setItem(
      'fg-form-draft:create-lot:v1:usuario-de-teste',
      JSON.stringify({
        values: {
          lot_number: 'LOT-20261215-ABCD',
          product_name: 'Caneca',
          quantity: null,
          job_id: '',
          production_date: '2026-12-15',
          expiration_date: '',
          notes: '',
        },
        saved_at: '2026-12-15T10:00:00.000Z',
      }),
    );
    const erro = vi.spyOn(toast, 'error');

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Novo Lote/i }));
    await waitFor(() => expect(screen.getByText('Criar Novo Lote')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Criar Lote' }));

    expect(mutate).not.toHaveBeenCalled();
    expect(erro).toHaveBeenCalledWith('Quantidade deve ser positiva');
  });

  it('a ação de etiqueta na linha do lote abre o LotLabelPrint', async () => {
    renderPage();

    const botaoEtiqueta = await screen.findByRole('button', {
      name: `Imprimir etiqueta do lote ${LOT.lot_number}`,
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(botaoEtiqueta);

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());
    expect(screen.getByText('Imprimir Etiquetas (1 lote)')).toBeInTheDocument();
    expect(screen.getByText('Tamanho da Etiqueta')).toBeInTheDocument();
    expect(screen.getAllByText(LOT.lot_number).length).toBeGreaterThan(0);
  });

  it('devolve o rascunho do lote quando a pagina reabre', async () => {
    localStorage.setItem(
      'fg-form-draft:create-lot:v1:usuario-de-teste',
      JSON.stringify({
        values: {
          lot_number: 'LOT-20261215-ABCD',
          product_name: 'Caneca Gravada',
          quantity: 7,
          job_id: '',
          production_date: '2026-12-15',
          expiration_date: '',
          notes: '',
        },
        saved_at: '2026-12-15T10:00:00.000Z',
      }),
    );

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Novo Lote/i }));
    await waitFor(() => expect(screen.getByText('Criar Novo Lote')).toBeInTheDocument());

    expect(screen.getByPlaceholderText('LOT-20251220-XXXX')).toHaveValue('LOT-20261215-ABCD');
    expect(screen.getByPlaceholderText('Nome do produto')).toHaveValue('Caneca Gravada');
  });

  it('descarta o rascunho do lote so depois que o lote e criado', async () => {
    const CHAVE = 'fg-form-draft:create-lot:v1:usuario-de-teste';
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Novo Lote/i }));
    await waitFor(() => expect(screen.getByText('Criar Novo Lote')).toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText('Nome do produto'), { target: { value: 'Chaveiro' } });
    await waitFor(() => expect(localStorage.getItem(CHAVE)).toContain('Chaveiro'), { timeout: 2000 });

    fireEvent.change(screen.getByPlaceholderText('LOT-20251220-XXXX'), { target: { value: 'LOT-20261215-EFGH' } });
    fireEvent.change(screen.getByPlaceholderText('0'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar Lote' }));

    expect(mutate).toHaveBeenCalledTimes(1);
    // Enquanto a mutation nao responde, o rascunho continua guardado.
    expect(localStorage.getItem(CHAVE)).toContain('Chaveiro');

    const opcoes = mutate.mock.calls[0][1];
    act(() => {
      opcoes.onSuccess();
    });
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });
});
