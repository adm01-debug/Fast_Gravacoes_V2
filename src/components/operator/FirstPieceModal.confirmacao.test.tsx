import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// A.18b.42/A.18b.43: a exclusao da foto da primeira peca usa o dialogo da app.
const confirmar = vi.hoisted(() => vi.fn());
const removerArquivo = vi.hoisted(() => vi.fn());

vi.mock('@/contexts/ConfirmationContext', () => ({
  useConfirmation: () => ({ confirm: (...args: unknown[]) => confirmar(...args) }),
}));
vi.mock('@/lib/storage', () => ({
  uploadOwnedFile: (_bucket: string, path: string) =>
    Promise.resolve({ path: `uid/${path}`, signedUrl: '' }),
  removeStoredFile: (...args: unknown[]) => removerArquivo(...args),
}));
vi.mock('@/lib/file-validation', () => ({
  validateFileMagicBytes: () => Promise.resolve({ isValid: true }),
}));
vi.mock('@/lib/imageCompression', () => ({
  compressImage: (file: File) => Promise.resolve(file),
}));
vi.mock('@/features/jobs/hooks/useFirstPieceApproval', () => ({
  usePrimeiraPeca: () => ({ vigente: null, aprovada: false, isLoading: false }),
  useRegistrarPrimeiraPeca: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { FirstPieceModal } from './FirstPieceModal';

const job = { id: 'job-1', order_number: 'OS-1', product: 'Caneca' };

async function enviarFoto() {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  const arquivo = new File(['x'], 'foto.png', { type: 'image/png' });
  Object.defineProperty(input, 'files', { value: [arquivo], configurable: true });
  fireEvent.change(input);
  return waitFor(() => screen.getByLabelText('Remover foto 1'));
}

describe('FirstPieceModal - confirmacao de exclusao', () => {
  beforeEach(() => {
    confirmar.mockReset();
    removerArquivo.mockReset();
    removerArquivo.mockResolvedValue(true);
  });

  it('pede o dialogo da app antes de apagar a foto', async () => {
    confirmar.mockResolvedValue(true);
    render(<FirstPieceModal open onOpenChange={() => {}} job={job} />);
    fireEvent.click(await enviarFoto());

    await waitFor(() => expect(confirmar).toHaveBeenCalledTimes(1));
    expect(confirmar.mock.calls[0][0]).toMatchObject({
      title: 'Excluir foto do servidor?',
      variant: 'destructive',
    });
    await waitFor(() => expect(removerArquivo).toHaveBeenCalledWith(
      expect.stringContaining('uid/primeira-peca/job-1/'),
      'production-photos',
    ));
    await waitFor(() => expect(screen.queryByLabelText('Remover foto 1')).toBeNull());
  });

  it('cancelar no dialogo mantem a foto', async () => {
    confirmar.mockResolvedValue(false);
    render(<FirstPieceModal open onOpenChange={() => {}} job={job} />);
    fireEvent.click(await enviarFoto());

    await waitFor(() => expect(confirmar).toHaveBeenCalledTimes(1));
    expect(removerArquivo).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Remover foto 1')).toBeTruthy();
  });
});
