import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';
import type { DocumentVersion, TechnicalDocument } from '@/hooks/useDocuments';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const createVersionMutate = vi.fn();
const versionsRefetch = vi.fn();

const versao1: DocumentVersion = {
  id: 'ver-1',
  document_id: 'doc-1',
  version: 1,
  file_url: 'documents/desenho-v1.pdf',
  file_name: 'desenho-v1.pdf',
  file_size: 1024,
  change_notes: 'Primeira emissão',
  uploaded_by: 'u2',
  created_at: '2026-01-05T12:00:00.000Z',
};

const estado = {
  versions: [versao1] as DocumentVersion[],
  isLoading: false,
  error: null as Error | null,
  role: 'coordinator' as string | null,
};

vi.mock('@/hooks/useDocuments', () => ({
  useDocuments: () => ({
    createVersion: { mutate: createVersionMutate, isPending: false },
  }),
  useDocumentVersions: () => ({
    data: estado.versions,
    isLoading: estado.isLoading,
    error: estado.error,
    refetch: versionsRefetch,
  }),
}));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: estado.role, user: { id: 'u1' } }) }));
vi.mock('@/components/common/StoredEvidenceLink', () => ({
  StoredEvidenceLink: ({ children }: { children: React.ReactNode }) => <a href="#stub">{children}</a>,
}));

import { DocumentVersionsDialog } from './DocumentVersionsDialog';

const documento: TechnicalDocument = {
  id: 'doc-1',
  technical_sheet_id: null,
  title: 'Desenho da matriz',
  description: null,
  file_url: 'documents/desenho-v2.pdf',
  file_name: 'desenho-v2.pdf',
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

describe('DocumentVersionsDialog — histórico de versões', () => {
  beforeEach(() => {
    createVersionMutate.mockReset();
    versionsRefetch.mockReset();
    estado.versions = [versao1];
    estado.isLoading = false;
    estado.error = null;
    estado.role = 'coordinator';
  });

  // useDocumentVersions não tinha consumidor: quem aprovava não via o que mudou.
  it('lista a versão atual e as anteriores', () => {
    render(<DocumentVersionsDialog document={documento} open onOpenChange={() => {}} />);

    expect(screen.getByText('desenho-v2.pdf')).toBeInTheDocument();
    expect(screen.getByText('Atual')).toBeInTheDocument();
    expect(screen.getByText('desenho-v1.pdf')).toBeInTheDocument();
    expect(screen.getByText('Primeira emissão')).toBeInTheDocument();
  });

  it('falha de leitura não é lida como "sem versão anterior"', () => {
    estado.error = new Error('Failed to fetch');
    estado.versions = [];
    render(<DocumentVersionsDialog document={documento} open onOpenChange={() => {}} />);

    expect(screen.getByText('Não foi possível carregar as versões')).toBeInTheDocument();
    expect(screen.queryByText(/nenhuma versão anterior/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));
    expect(versionsRefetch).toHaveBeenCalledTimes(1);
  });

  it('mostra carregando e, sem histórico, diz que está na primeira versão', () => {
    estado.isLoading = true;
    estado.versions = [];
    const { unmount } = render(
      <DocumentVersionsDialog document={documento} open onOpenChange={() => {}} />,
    );
    expect(screen.getByText(/carregando versões/i)).toBeInTheDocument();
    unmount();

    estado.isLoading = false;
    render(<DocumentVersionsDialog document={documento} open onOpenChange={() => {}} />);
    expect(screen.getByText(/nenhuma versão anterior/i)).toBeInTheDocument();
  });

  it('enviar nova versão chama createVersion com arquivo e notas', () => {
    render(<DocumentVersionsDialog document={documento} open onOpenChange={() => {}} />);

    const enviar = screen.getByRole('button', { name: /enviar nova versão/i });
    expect(enviar).toBeDisabled();

    const arquivo = new File(['x'], 'desenho-v3.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Arquivo'), { target: { files: [arquivo] } });
    fireEvent.change(screen.getByLabelText('O que mudou (opcional)'), {
      target: { value: 'Cota de dobra corrigida' },
    });
    fireEvent.click(screen.getByRole('button', { name: /enviar nova versão/i }));

    expect(createVersionMutate).toHaveBeenCalledWith(
      { documentId: 'doc-1', file: arquivo, changeNotes: 'Cota de dobra corrigida' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  // O input de arquivo é nativo: sem remontar, ele seguia exibindo o arquivo
  // já enviado ao lado do botão desabilitado.
  it('depois do envio o formulário da nova versão volta vazio', () => {
    render(<DocumentVersionsDialog document={documento} open onOpenChange={() => {}} />);

    const arquivo = new File(['x'], 'desenho-v3.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Arquivo'), { target: { files: [arquivo] } });
    fireEvent.change(screen.getByLabelText('O que mudou (opcional)'), {
      target: { value: 'Cota de dobra corrigida' },
    });
    fireEvent.click(screen.getByRole('button', { name: /enviar nova versão/i }));

    const opcoes = createVersionMutate.mock.calls[0][1] as { onSuccess: () => void };
    act(() => {
      opcoes.onSuccess();
    });

    expect((screen.getByLabelText('Arquivo') as HTMLInputElement).files).toHaveLength(0);
    expect(screen.getByLabelText('O que mudou (opcional)')).toHaveValue('');
    expect(screen.getByRole('button', { name: /enviar nova versão/i })).toBeDisabled();
  });

  // document_versions só aceita coordinator na policy de escrita.
  it('o manager vê o histórico mas não envia versão', () => {
    estado.role = 'manager';
    render(<DocumentVersionsDialog document={documento} open onOpenChange={() => {}} />);

    expect(screen.getByText('desenho-v1.pdf')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /enviar nova versão/i })).toBeNull();
  });
});
