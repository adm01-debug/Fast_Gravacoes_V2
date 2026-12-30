import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import type { TechnicalDocument } from '@/hooks/useDocuments';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const approveMutate = vi.fn();
const rejectMutate = vi.fn();
const refetch = vi.fn();

const docPendente: TechnicalDocument = {
  id: 'doc-1',
  technical_sheet_id: null,
  title: 'Desenho da matriz',
  description: null,
  file_url: 'documents/desenho.pdf',
  file_name: 'desenho.pdf',
  file_size: 2048,
  file_type: 'application/pdf',
  version: 2,
  is_current: true,
  status: 'pending',
  approved_by: null,
  approved_at: null,
  rejection_reason: null,
  uploaded_by: 'u2',
  created_at: '2026-01-10T12:00:00.000Z',
  updated_at: '2026-01-10T12:00:00.000Z',
};

const docAprovado: TechnicalDocument = { ...docPendente, id: 'doc-2', title: 'Ficha liberada', status: 'approved' };

const estado = {
  documents: [docPendente, docAprovado] as TechnicalDocument[],
  isLoading: false,
  error: null as Error | null,
  role: 'coordinator' as string | null,
};

vi.mock('@/hooks/useDocuments', () => ({
  useDocuments: () => ({
    documents: estado.documents,
    isLoading: estado.isLoading,
    error: estado.error,
    refetch,
    approveDocument: { mutate: approveMutate, isPending: false },
    rejectDocument: { mutate: rejectMutate, isPending: false },
  }),
  useDocumentVersions: () => ({ data: [], isLoading: false, error: null, refetch: vi.fn() }),
}));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: estado.role, user: { id: 'u1' } }) }));
vi.mock('@/components/documents/DocumentVersionsDialog', () => ({
  DocumentVersionsDialog: ({
    open,
    document,
  }: {
    open: boolean;
    document: TechnicalDocument | null;
  }) => (open ? <div>dialogo-de-versoes v{document?.version}</div> : null),
}));

import { DocumentApprovalPanel } from './DocumentApprovalPanel';

describe('DocumentApprovalPanel — fila de aprovação', () => {
  beforeEach(() => {
    approveMutate.mockReset();
    rejectMutate.mockReset();
    refetch.mockReset();
    estado.documents = [docPendente, docAprovado];
    estado.isLoading = false;
    estado.error = null;
    estado.role = 'coordinator';
  });

  // Antes do painel, approveDocument não tinha nenhum consumidor: o documento
  // ficava "pendente" para sempre e o operador nunca recebia o arquivo.
  it('aprovar chama a mutation com o id do documento', () => {
    render(<DocumentApprovalPanel />);

    expect(screen.getByText('Desenho da matriz')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /aprovar/i }));

    expect(approveMutate).toHaveBeenCalledWith('doc-1');
  });

  it('só lista o que está pendente', () => {
    render(<DocumentApprovalPanel />);

    expect(screen.queryByText('Ficha liberada')).toBeNull();
  });

  it('rejeitar exige motivo e envia o motivo digitado', () => {
    render(<DocumentApprovalPanel />);

    fireEvent.click(screen.getByRole('button', { name: /rejeitar/i }));

    const confirmar = screen.getByRole('button', { name: /confirmar rejeição/i });
    expect(confirmar).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Motivo da rejeição'), {
      target: { value: 'Falta a cota de dobra' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confirmar rejeição/i }));

    expect(rejectMutate).toHaveBeenCalledWith(
      { documentId: 'doc-1', reason: 'Falta a cota de dobra' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it('não rejeita com motivo em branco', () => {
    render(<DocumentApprovalPanel />);

    fireEvent.click(screen.getByRole('button', { name: /rejeitar/i }));
    fireEvent.change(screen.getByLabelText('Motivo da rejeição'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /confirmar rejeição/i }));

    expect(rejectMutate).not.toHaveBeenCalled();
  });

  it('abre o diálogo de versões do documento em análise', () => {
    render(<DocumentApprovalPanel />);

    expect(screen.queryByText(/dialogo-de-versoes/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /versões/i }));

    expect(screen.getByText(/dialogo-de-versoes v2/)).toBeInTheDocument();
  });

  // O diálogo lê o registro da query: guardar o documento clicado mostraria a
  // versão anterior como "Atual" depois de enviar uma nova versão.
  it('o diálogo de versões acompanha a nova versão do documento', () => {
    const { rerender } = render(<DocumentApprovalPanel />);

    fireEvent.click(screen.getByRole('button', { name: /versões/i }));
    expect(screen.getByText(/dialogo-de-versoes v2/)).toBeInTheDocument();

    estado.documents = [{ ...docPendente, version: 3 }, docAprovado];
    rerender(<DocumentApprovalPanel />);

    expect(screen.getByText(/dialogo-de-versoes v3/)).toBeInTheDocument();
  });

  // A policy "Coordinators can manage documents" aceita coordinator E manager.
  it('o manager também aprova', () => {
    estado.role = 'manager';
    render(<DocumentApprovalPanel />);

    fireEvent.click(screen.getByRole('button', { name: /aprovar/i }));

    expect(approveMutate).toHaveBeenCalledWith('doc-1');
  });

  it('o operador não vê a fila', () => {
    estado.role = 'operator';
    const { container } = render(<DocumentApprovalPanel />);

    expect(container).toBeEmptyDOMElement();
  });

  it('falha de leitura não é lida como fila vazia', () => {
    estado.error = new Error('Failed to fetch');
    estado.documents = [];
    render(<DocumentApprovalPanel />);

    expect(screen.getByText('Não foi possível carregar a fila de aprovação')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum documento aguardando aprovação')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('mostra carregando enquanto a fila não chega', () => {
    estado.isLoading = true;
    estado.documents = [];
    render(<DocumentApprovalPanel />);

    expect(screen.getByText(/carregando fila de aprovação/i)).toBeInTheDocument();
  });

  it('fila vazia quando nada está pendente', () => {
    estado.documents = [docAprovado];
    render(<DocumentApprovalPanel />);

    expect(screen.getByText('Nenhum documento aguardando aprovação')).toBeInTheDocument();
  });
});
