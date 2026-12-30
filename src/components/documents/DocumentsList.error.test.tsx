import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const refetch = vi.fn();
const estado = { comErro: true };

vi.mock('@/hooks/useDocuments', () => ({
  // A.12.5 — o modal de nova versão usa o hook dedicado
  useCreateDocumentVersion: () => ({ mutate: vi.fn(), isPending: false }),
  useDocuments: () => ({
    documents: [],
    isLoading: false,
    error: estado.comErro ? new Error('Failed to fetch') : null,
    refetch,
    deleteDocument: { mutate: vi.fn(), isPending: false },
    approveDocument: { mutate: vi.fn(), isPending: false },
    rejectDocument: { mutate: vi.fn(), isPending: false },
  }),
}));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ role: 'coordinator', user: { id: 'u1' } }),
  RoleGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/documents/DocumentUploadModal', () => ({ DocumentUploadModal: () => null }));
vi.mock('@/components/documents/DocumentViewer', () => ({ DocumentViewer: () => null }));

import { DocumentsList } from './DocumentsList';

describe('DocumentsList — falha de leitura (etapa 166)', () => {
  beforeEach(() => {
    refetch.mockReset();
    estado.comErro = true;
  });

  // Sem este ramo, a falha de leitura caía no "Nenhum documento encontrado" e o
  // usuário concluía que a ficha técnica não tem anexo nenhum.
  it('não diz "nenhum documento" quando a leitura falhou', () => {
    render(
      <MemoryRouter>
        <DocumentsList technicalSheetId="sheet-1" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Não foi possível carregar os documentos')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum documento encontrado')).toBeNull();
  });

  it('o botão de tentar de novo relê a lista', () => {
    render(
      <MemoryRouter>
        <DocumentsList technicalSheetId="sheet-1" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('sem erro, volta a dizer que não há documento', () => {
    estado.comErro = false;
    render(
      <MemoryRouter>
        <DocumentsList technicalSheetId="sheet-1" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Nenhum documento encontrado')).toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar os documentos')).toBeNull();
  });
});
