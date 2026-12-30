import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// A.1.44: a extensao vinha do navegador, entao um .exe renomeado para .pdf
// passava pela regra de nome e chegava ao balde technical-documents.

const uploadOwnedFile = vi.fn();
const validateFileMagicBytes = vi.fn();
const insertSingle = vi.fn();

vi.mock('@/lib/storage', () => ({
  uploadOwnedFile: (...a: unknown[]) => uploadOwnedFile(...a),
  removeStoredFile: vi.fn(),
}));
vi.mock('@/lib/file-validation', () => ({
  validateFileMagicBytes: (...a: unknown[]) => validateFileMagicBytes(...a),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } } })) },
    from: () => ({
      insert: () => ({
        select: () => ({ single: () => insertSingle() }),
      }),
    }),
  },
}));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn() }) }));

import { useDocuments } from './useDocuments';

const envolver = ({ children }: React.PropsWithChildren) => {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: cliente }, children);
};

const arquivoFalso = (nome: string) => new File([new Uint8Array([0x4d, 0x5a])], nome, { type: 'application/pdf' });

describe('useDocuments.uploadDocument ? magic bytes (A.1.44)', () => {
  beforeEach(() => {
    uploadOwnedFile.mockReset().mockResolvedValue({ path: 'uid-1/documents/x.pdf', signedUrl: 'https://exemplo/x.pdf' });
    insertSingle.mockReset().mockResolvedValue({ data: { id: 'doc-1' }, error: null });
    validateFileMagicBytes.mockReset();
  });

  it('recusa arquivo cujo conteudo nao corresponde ao formato e nao sobe nada', async () => {
    validateFileMagicBytes.mockResolvedValueOnce({ isValid: false, error: 'Tipo de arquivo inv?lido: application/x-msdownload.' });
    const { result } = renderHook(() => useDocuments(), { wrapper: envolver });

    await act(async () => {
      await result.current.uploadDocument.mutateAsync({ file: arquivoFalso('desenho.pdf'), title: 'Desenho' }).catch(() => undefined);
    });

    await waitFor(() => expect(result.current.uploadDocument.isError).toBe(true));
    expect(uploadOwnedFile).not.toHaveBeenCalled();
    expect(String(result.current.uploadDocument.error)).toContain('nao corresponde ao formato');
  });

  it('sobe arquivo valido com nome de objeto em uuid e extensao do tipo, nunca o nome do cliente', async () => {
    validateFileMagicBytes.mockResolvedValueOnce({ isValid: true });
    insertSingle.mockResolvedValueOnce({ data: { id: 'doc-1' }, error: null });
    const { result } = renderHook(() => useDocuments(), { wrapper: envolver });

    await act(async () => {
      await result.current.uploadDocument.mutateAsync({ file: arquivoFalso('../../../etc/passwd.pdf'), title: 'Desenho' }).catch(() => undefined);
    });

    await waitFor(() => expect(uploadOwnedFile).toHaveBeenCalled());
    const caminho = String(uploadOwnedFile.mock.calls[0][1]);
    expect(uploadOwnedFile.mock.calls[0][0]).toBe('technical-documents');
    expect(caminho).toMatch(/^documents\/[0-9a-f-]{36}\.pdf$/);
    // heic/heif fora da lista porque o file-type nao identifica o container.
    expect(vi.mocked(validateFileMagicBytes).mock.calls[0][1]).not.toContain('image/heic');
  });
});
