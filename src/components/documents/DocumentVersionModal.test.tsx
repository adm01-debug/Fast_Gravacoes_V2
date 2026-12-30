import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DocumentVersionModal } from './DocumentVersionModal';
import type { TechnicalDocument } from '@/hooks/useDocuments';

const mutate = vi.fn();

vi.mock('@/hooks/useDocuments', () => ({
  useCreateDocumentVersion: () => ({ mutate, isPending: false }),
}));

const documento = {
  id: 'doc-1',
  title: 'Ficha de gravação',
  version: 2,
  file_type: 'application/pdf',
} as unknown as TechnicalDocument;

function arquivo(nome: string, tipo: string, bytes = 1024) {
  return new File([new Uint8Array(bytes)], nome, { type: tipo });
}

// O Dialog abre em portal, fora do container do render — o input vive no body.
function escolherArquivo(file: File) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

describe('DocumentVersionModal', () => {
  beforeEach(() => mutate.mockReset());

  it('mostra a versão atual do documento e não envia sem arquivo', () => {
    render(
      <DocumentVersionModal document={documento} open onOpenChange={() => {}} />,
    );

    expect(screen.getByText(/está na versão 2/)).toBeInTheDocument();
    const enviar = screen.getByRole('button', { name: 'Enviar nova versão' });
    expect(enviar).toBeDisabled();

    escolherArquivo(arquivo('ficha.pdf', 'application/pdf'));
    expect(screen.getByRole('button', { name: 'Enviar nova versão' })).toBeEnabled();
  });

  it('recusa arquivo de formato não aceito pelo balde', () => {
    render(
      <DocumentVersionModal document={documento} open onOpenChange={() => {}} />,
    );

    escolherArquivo(arquivo('planilha.xlsx', 'application/vnd.ms-excel'));

    expect(screen.getByText(/Formato nao aceito/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar nova versão' })).toBeDisabled();
  });

  it('envia a versão com as notas de mudança', async () => {
    const onOpenChange = vi.fn();
    mutate.mockImplementation((_vars, opcoes) => opcoes?.onSuccess?.());
    render(
      <DocumentVersionModal document={documento} open onOpenChange={onOpenChange} />,
    );

    escolherArquivo(arquivo('ficha-v3.pdf', 'application/pdf'));
    fireEvent.change(screen.getByLabelText('O que mudou nesta versão'), {
      target: { value: '  medidas corrigidas  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar nova versão' }));

    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
    const [variaveis] = mutate.mock.calls[0];
    expect(variaveis.documentId).toBe('doc-1');
    expect(variaveis.changeNotes).toBe('medidas corrigidas');
    expect(variaveis.file.name).toBe('ficha-v3.pdf');
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('não renderiza nada sem documento selecionado', () => {
    render(
      <DocumentVersionModal document={null} open onOpenChange={() => {}} />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
