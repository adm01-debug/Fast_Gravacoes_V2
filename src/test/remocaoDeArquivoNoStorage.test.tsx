import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// Trava o defeito: a tela dizia que a foto e o documento foram removidos e o
// arquivo continuava no balde privado. production-photos e technical-documents
// nao tinham policy de DELETE em storage.objects (migration 20261206121500) e
// nenhum lugar do codigo chamava remocao de objeto — handleRemovePhoto so
// tirava do array local e deleteDocument apagava so a linha.

const removeStoredFile = vi.fn();
vi.mock('@/lib/storage', () => ({
  uploadOwnedFile: (bucket: string, path: string) => Promise.resolve({ path: `uid/${path}`, signedUrl: '' }),
  removeStoredFile: (...args: unknown[]) => removeStoredFile(...args),
}));

const toastError = vi.fn();
const toastSuccess = vi.fn();
const toastBase = vi.fn();
vi.mock('sonner', () => ({
  toast: Object.assign((...a: unknown[]) => toastBase(...a), {
    success: (...a: unknown[]) => toastSuccess(...a),
    error: (...a: unknown[]) => toastError(...a),
    warning: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  }),
}));

const leituraFileUrl = vi.fn();
const delecaoDaLinha = vi.fn();
vi.mock('@/features/jobs/hooks/useFirstPieceApproval', () => ({
  // FAST[17] entrou no registro de producao: aqui o teste so olha a foto.
  usePrimeiraPeca: () => ({ isLoading: false, aprovada: true, vigente: null, registros: [] }),
  useRegistrarPrimeiraPeca: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/features/auth/hooks/useRBAC', () => ({
  useRBAC: () => ({ role: 'operator', isLoading: false }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: (colunas: string) => {
        if (colunas === 'file_url') {
          return { eq: () => ({ maybeSingle: () => Promise.resolve(leituraFileUrl()) }) };
        }
        const consulta: Record<string, unknown> = {};
        consulta.eq = () => consulta;
        consulta.order = () => consulta;
        consulta.then = (resolve: (v: unknown) => unknown) =>
          Promise.resolve({ data: [], error: null }).then(resolve);
        return consulta;
      },
      delete: () => ({ eq: () => ({ select: () => Promise.resolve(delecaoDaLinha()) }) }),
    }),
  },
}));

<<<<<<< HEAD
=======
const toastDoHook = vi.fn();
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: (...a: unknown[]) => toastDoHook(...a) }) }));

// A.18b.42: a confirmacao da remocao saiu do `window.confirm` para o dialogo
// do app; o teste controla a resposta pelo mock do contexto.
const confirmMock = vi.fn();
vi.mock('@/contexts/ConfirmationContext', () => ({
  useConfirmation: () => ({ confirm: (...a: unknown[]) => confirmMock(...a), isOpen: false, options: null, resolve: null }),
  ConfirmationProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
vi.mock('@/lib/file-validation', () => ({ validateFileMagicBytes: () => Promise.resolve({ isValid: true }) }));
vi.mock('@/lib/imageCompression', () => ({
  compressImage: (file: File) => Promise.resolve(file),
  mapComLimite: <T, R>(itens: T[], _limite: number, fn: (item: T) => Promise<R>) => Promise.all(itens.map(fn)),
}));
vi.mock('@/contexts/OfflineSyncContext', () => ({
  useOfflineSyncContext: () => ({ isOnline: true, registerProductionOffline: vi.fn() }),
}));
vi.mock('@/components/common/StoredEvidenceImage', () => ({
  StoredEvidenceImage: ({ stored }: { stored: string }) => <span>{stored}</span>,
}));
vi.mock('@/features/jobs', () => ({
  jobsService: { updateJob: vi.fn() },
  JobConflictError: class JobConflictError extends Error {},
}));

import { useDocuments } from '@/hooks/useDocuments';
import { ProductionRegistrationModal } from '@/components/operator/ProductionRegistrationModal';
import { ConfirmationProvider } from '@/contexts/ConfirmationContext';

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  // A.18.41: a confirmacao da lixeira passou a ser o dialogo do sistema.
  return (
    <QueryClientProvider client={client}>
      <ConfirmationProvider>{children}</ConfirmationProvider>
    </QueryClientProvider>
  );
}

/** Envia uma foto pelo input escondido e devolve a lixeira da miniatura. */
async function enviarFoto(rotuloBotao: RegExp) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  const arquivo = new File(['x'], 'foto.png', { type: 'image/png' });
  Object.defineProperty(input, 'files', { value: [arquivo], configurable: true });
  fireEvent.change(input);
  await waitFor(() => expect(screen.getByLabelText(rotuloBotao)).toBeTruthy());
  return screen.getByLabelText(rotuloBotao);
}

describe('remocao de arquivo do Storage (foto e documento)', () => {
  beforeEach(() => {
    removeStoredFile.mockReset();
    removeStoredFile.mockResolvedValue(true);
    leituraFileUrl.mockReset();
    delecaoDaLinha.mockReset();
    toastError.mockReset();
    toastSuccess.mockReset();
<<<<<<< HEAD
    toastBase.mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
=======
    toastDoHook.mockReset();
    confirmMock.mockReset();
    confirmMock.mockResolvedValue(true);
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
  });

  it('deleteDocument apaga o arquivo do balde antes de apagar a linha', async () => {
    leituraFileUrl.mockResolvedValue({ data: { file_url: 'uid/documents/ficha.pdf' }, error: null });
    delecaoDaLinha.mockResolvedValue({ data: [{ id: 'doc-1' }], error: null });

    const { result } = renderHook(() => useDocuments(), { wrapper });
    await act(async () => {
      await result.current.deleteDocument.mutateAsync('doc-1');
    });

    expect(removeStoredFile).toHaveBeenCalledWith('uid/documents/ficha.pdf', 'technical-documents');
    expect(delecaoDaLinha).toHaveBeenCalled();
  });

  it('deleteDocument nao apaga a linha nem diz sucesso quando o arquivo fica no servidor', async () => {
    leituraFileUrl.mockResolvedValue({ data: { file_url: 'uid/documents/ficha.pdf' }, error: null });
    removeStoredFile.mockRejectedValue(new Error('Arquivo não removido do servidor'));

    const { result } = renderHook(() => useDocuments(), { wrapper });
    await act(async () => {
      await expect(result.current.deleteDocument.mutateAsync('doc-1')).rejects.toThrow(/não removido/);
    });

    expect(delecaoDaLinha).not.toHaveBeenCalled();
    expect(toastBase).not.toHaveBeenCalledWith('Documento removido!');
  });

  it('deleteDocument nao diz sucesso quando a RLS barra o DELETE da linha (0 linhas, sem erro)', async () => {
    leituraFileUrl.mockResolvedValue({ data: { file_url: 'uid/documents/ficha.pdf' }, error: null });
    delecaoDaLinha.mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useDocuments(), { wrapper });
    await act(async () => {
      await expect(result.current.deleteDocument.mutateAsync('doc-1')).rejects.toThrow(/sem permissão/);
    });
  });

  it('a lixeira da foto de producao apaga o objeto do balde', async () => {
    const job = { id: 'job-1', quantity: 10, lost_pieces: 0, notes: '', order_number: 'OS-1' };
    render(
      <ProductionRegistrationModal
        job={job as never}
        open
        onOpenChange={() => {}}
      />,
      { wrapper },
    );

    const lixeira = await enviarFoto(/Remover foto 1/);
    await act(async () => {
      fireEvent.click(lixeira);
    });
    // A.18.41: a exclusao pede confirmacao no dialogo do sistema.
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(screen.queryByText('Excluir permanentemente esta foto do servidor?')).toBeNull());

    expect(removeStoredFile).toHaveBeenCalledWith(expect.stringContaining('uid/job-1/'), 'production-photos');
    await waitFor(() => expect(screen.queryByLabelText(/Remover foto 1/)).toBeNull());
  });

  it('a foto de producao fica na tela quando o servidor nao apaga o objeto', async () => {
    removeStoredFile.mockRejectedValue(new Error('Arquivo não removido do servidor'));
    const job = { id: 'job-1', quantity: 10, lost_pieces: 0, notes: '', order_number: 'OS-1' };
    render(<ProductionRegistrationModal job={job as never} open onOpenChange={() => {}} />, { wrapper });

    const lixeira = await enviarFoto(/Remover foto 1/);
    await act(async () => {
      fireEvent.click(lixeira);
    });
    // A.18.41: a exclusao pede confirmacao no dialogo do sistema.
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(screen.queryByText('Excluir permanentemente esta foto do servidor?')).toBeNull());

    expect(toastError).toHaveBeenCalledWith('Erro ao remover foto do servidor');
    expect(screen.getByLabelText(/Remover foto 1/)).toBeTruthy();
  });

});
