import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const approveMutate = vi.fn();
const rejectMutate = vi.fn();

const documentoPendente = {
  id: 'doc-1',
  title: 'Laudo de tela',
  file_name: 'laudo.pdf',
  file_type: 'application/pdf',
  file_size: 1024,
  file_url: 'technical-documents/laudo.pdf',
  status: 'pending',
  version: 1,
  created_at: new Date('2026-01-05T10:00:00Z').toISOString(),
  technical_sheet_id: 'sheet-1',
};

vi.mock('@/hooks/useDocuments', () => ({
  // A.12.5 — o modal de nova versão usa o hook dedicado
  useCreateDocumentVersion: () => ({ mutate: vi.fn(), isPending: false }),
  useDocuments: () => ({
    documents: [documentoPendente],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    deleteDocument: { mutate: vi.fn(), isPending: false },
    approveDocument: { mutate: approveMutate, isPending: false },
    rejectDocument: { mutate: rejectMutate, isPending: false },
  }),
}));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ role: 'coordinator', user: { id: 'u1' } }),
  RoleGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/documents/DocumentUploadModal', () => ({ DocumentUploadModal: () => null }));
vi.mock('@/components/documents/DocumentViewer', () => ({ DocumentViewer: () => null }));
vi.mock('@/components/common/StoredEvidenceLink', () => ({
  StoredEvidenceLink: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { DocumentsList } from './DocumentsList';

describe('DocumentsList — aprovação de documento (A.12.2 / A.12.8)', () => {
  beforeEach(() => {
    approveMutate.mockReset();
    rejectMutate.mockReset();
  });

  it('aprovar chama approveDocument com o id do documento', () => {
    render(
      <MemoryRouter>
        <DocumentsList technicalSheetId="sheet-1" />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByLabelText('Aprovar documento Laudo de tela'));
    expect(approveMutate).toHaveBeenCalledWith('doc-1');
  });

  it('o botão de rejeitar só libera com motivo de pelo menos 5 caracteres', () => {
    render(
      <MemoryRouter>
        <DocumentsList technicalSheetId="sheet-1" />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByLabelText('Rejeitar documento Laudo de tela'));

    const confirmar = screen.getByRole('button', { name: /^Rejeitar$/i });
    expect(confirmar).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Motivo da rejeição'), { target: { value: 'ilegível' } });
    expect(confirmar).not.toBeDisabled();

    fireEvent.click(confirmar);
    expect(rejectMutate).toHaveBeenCalledWith(
      { documentId: 'doc-1', reason: 'ilegível' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });
});
