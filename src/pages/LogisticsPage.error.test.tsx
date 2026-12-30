import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'pt-BR' } }),
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const refetch = vi.fn();
const estado = { comErro: true };

vi.mock('@/features/inventory', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useLogistics: () => ({
      providers: { data: [], isLoading: false },
      archiveShipment: { mutate: vi.fn(), isPending: false },
      shipments: estado.comErro
        ? { data: undefined, isLoading: false, error: new Error('Failed to fetch'), refetch }
        : { data: [], isLoading: false, error: null, refetch },
      updateShipment: { mutate: vi.fn(), isPending: false },
    }),
  };
});

vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: 'admin' }) }));
vi.mock('@/components/logistics/ShippingProviderModal', () => ({ ShippingProviderModal: () => null }));
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/logistics/CreateShipmentModal', () => ({ CreateShipmentModal: () => null }));
vi.mock('@/components/logistics/EditShipmentModal', () => ({ EditShipmentModal: () => null }));

import LogisticsPage from './LogisticsPage';

const renderizar = () =>
  render(
<<<<<<< HEAD
    <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <LogisticsPage />
        </MemoryRouter>
      </QueryClientProvider>
<<<<<<< HEAD
    </>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
  );

describe('LogisticsPage — falha de leitura e botão de filtro morto', () => {
  beforeEach(() => {
    refetch.mockReset();
    estado.comErro = true;
  });

  // Etapa 168: sem este bloco, a falha de leitura deixava a tela com zero em
  // todos os cartões e a lista vazia — indistinguível de "nenhum envio" — e o
  // total de custos somava 0, o que leva a decisão de negócio errada.
  it('mostra o erro em vez de zerar os números quando a leitura falha', () => {
    renderizar();

    expect(screen.getByText('Não foi possível carregar os envios')).toBeInTheDocument();
    // Nenhum número da operação aparece: os cartões de contagem não renderizam.
    expect(screen.queryByText('Em Trânsito')).toBeNull();
    expect(screen.queryByText(/Custo Total/i)).toBeNull();
  });

  it('o botão de tentar de novo relê os envios', () => {
    renderizar();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  // Etapa 176: havia um botão de filtro habilitado e sem nenhuma ação ao lado da
  // busca. Não existe serviço de filtro avançado no módulo, então ele foi
  // removido em vez de ganhar um handler vazio.
  it('não tem botão de filtro sem ação ao lado da busca', () => {
    estado.comErro = false;
    renderizar();

    const botoes = screen.getAllByRole('button');
    const semNomeAcessivel = botoes.filter((b) => (b.textContent ?? '').trim() === '' && !b.getAttribute('aria-label'));
    expect(semNomeAcessivel).toEqual([]);
  });
});
