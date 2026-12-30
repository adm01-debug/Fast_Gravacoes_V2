import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

const refetchSheets = vi.fn();
const estado = { comErro: true };

vi.mock('@/hooks/useTechnicalSheets', () => ({
  useTechnicalSheets: () => ({
    sheets: [],
    isLoadingSheets: false,
    sheetsError: estado.comErro ? new Error('Failed to fetch') : null,
    refetchSheets,
    categories: [],
    materials: [],
  }),
  useTechnicalSheetMutations: () => ({
    createSheet: { mutateAsync: vi.fn() },
    updateSheet: { mutateAsync: vi.fn() },
    deleteSheet: { mutateAsync: vi.fn() },
  }),
}));
vi.mock('@/hooks/technical-sheets/useRegisterSheetView', () => ({ useRegisterSheetView: () => ({ mutate: vi.fn() }) }));
vi.mock('@/features/jobs', () => ({ useTechniques: () => ({ data: [] }) }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: 'coordinator', user: { id: 'u1' } }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ order: () => ({ data: [], error: null }) }) }) }) } }));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }: React.PropsWithChildren) => <div>{children}</div> }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/knowledge/TechnicalSheetViewer', () => ({ TechnicalSheetViewer: () => null }));
vi.mock('@/components/knowledge/TechnicalSheetEditor', () => ({ TechnicalSheetEditor: () => null }));
vi.mock('@/components/knowledge/KnowledgeBaseStats', () => ({ KnowledgeBaseStats: () => <div>ESTATISTICAS</div> }));
vi.mock('@/components/knowledge/KnowledgeSheetList', () => ({ KnowledgeSheetList: () => <div>LISTA DE FICHAS</div> }));

import TechnicalKnowledgeBase from './TechnicalKnowledgeBase';

const renderizar = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <TechnicalKnowledgeBase />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('TechnicalKnowledgeBase — falha de leitura (etapa 295)', () => {
  beforeEach(() => {
    refetchSheets.mockReset();
    estado.comErro = true;
  });

  // Ficha técnica é a instrução de como gravar a peça. Lista vazia por falha de
  // leitura faz o operador concluir que não existe ficha para o produto.
  it('mostra o erro em vez da lista vazia quando a leitura falha', () => {
    renderizar();

    expect(screen.getByText('Não foi possível carregar as fichas técnicas')).toBeInTheDocument();
    expect(screen.queryByText('LISTA DE FICHAS')).toBeNull();
    expect(screen.queryByText('ESTATISTICAS')).toBeNull();
  });

  it('o botão de tentar de novo relê as fichas', () => {
    renderizar();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    expect(refetchSheets).toHaveBeenCalledTimes(1);
  });

  it('sem erro, a tela normal volta a aparecer', () => {
    estado.comErro = false;
    renderizar();

    expect(screen.getByText('LISTA DE FICHAS')).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar as fichas técnicas')).toBeNull();
  });
});
