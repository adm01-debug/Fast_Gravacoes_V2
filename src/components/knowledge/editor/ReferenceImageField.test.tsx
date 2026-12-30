import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ReferenceImageField } from './ReferenceImageField';

// A.12.12: a referencia visual era so URL digitada; agora a imagem sobe para o
// balde privado e o banco guarda o caminho do objeto, nao a URL assinada.
const uploadOwnedFile = vi.fn();
const resolveStoredFileUrl = vi.fn(async (_stored: string, _bucket: string) => 'https://storage/exemplo-assinado.jpg');
const showErrorToast = vi.fn();

vi.mock('@/lib/storage', () => ({
  uploadOwnedFile: (bucket: string, path: string, file: File) => uploadOwnedFile(bucket, path, file),
  resolveStoredFileUrl: (stored: string, bucket: string) => resolveStoredFileUrl(stored, bucket),
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: (error: unknown, contexto: string) => showErrorToast(error, contexto) }));

function renderCampo(value = '', onChange = vi.fn()) {
  render(
    <ReferenceImageField
      id="ref-24"
      label="Imagem - Padrao de Ouro"
      description="Resultado perfeito"
      value={value}
      onChange={onChange}
    />
  );
  return onChange;
}

beforeEach(() => {
  uploadOwnedFile.mockReset();
  resolveStoredFileUrl.mockClear();
  showErrorToast.mockReset();
});

describe('ReferenceImageField', () => {
  it('envia a imagem para o balde privado e grava o caminho do objeto', async () => {
    uploadOwnedFile.mockResolvedValue({ path: 'uid-1/referencias-visuais/foto.png', signedUrl: 'https://x' });
    const onChange = renderCampo();

    const arquivo = new File(['x'], 'foto.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Selecionar arquivo de Imagem - Padrao de Ouro'), {
      target: { files: [arquivo] },
    });

    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(uploadOwnedFile).toHaveBeenCalledWith('technical-documents', expect.stringContaining('referencias-visuais/'), arquivo);
    expect(onChange).toHaveBeenCalledWith('uid-1/referencias-visuais/foto.png');
  });

  it('mostra o caminho gravado por URL assinada', async () => {
    renderCampo('uid-1/referencias-visuais/foto.png');
    await waitFor(() => expect(screen.getByAltText('Imagem - Padrao de Ouro')).toHaveAttribute('src', 'https://storage/exemplo-assinado.jpg'));
  });

  it('aceita URL externa antiga sem pedir assinatura', () => {
    renderCampo('https://drive.exemplo/ouro.jpg');
    expect(resolveStoredFileUrl).not.toHaveBeenCalled();
    expect(screen.getByAltText('Imagem - Padrao de Ouro')).toHaveAttribute('src', 'https://drive.exemplo/ouro.jpg');
  });

  it('avisa quando o envio falha e nao grava caminho', async () => {
    uploadOwnedFile.mockRejectedValue(new Error('sem rede'));
    const onChange = renderCampo();

    fireEvent.change(screen.getByLabelText('Selecionar arquivo de Imagem - Padrao de Ouro'), {
      target: { files: [new File(['x'], 'foto.png', { type: 'image/png' })] },
    });

    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('remove a referencia', () => {
    const onChange = renderCampo('https://drive.exemplo/ouro.jpg');
    fireEvent.click(screen.getByRole('button', { name: /Remover/i }));
    expect(onChange).toHaveBeenCalledWith('');
  });
});
