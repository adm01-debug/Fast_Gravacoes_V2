import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { VisualReference } from './TechnicalSheetVisualReference';

// A.12.12: a imagem de referencia fica no balde privado; o componente precisa
// pedir URL assinada em vez de jogar o caminho cru dentro de um <img>.
const resolveStoredFileUrl = vi.fn(async (_stored: string, _bucket: string) => 'https://storage/assinado.jpg');

vi.mock('@/lib/storage', () => ({
  uploadOwnedFile: vi.fn(),
  resolveStoredFileUrl: (stored: string, bucket: string) => resolveStoredFileUrl(stored, bucket),
}));

beforeEach(() => resolveStoredFileUrl.mockClear());

describe('VisualReference', () => {
  it('resolve o caminho gravado para URL assinada', async () => {
    render(<VisualReference goldStandardUrl="uid-1/referencias/ouro.jpg" />);
    await waitFor(() => expect(screen.getByAltText(/Padr.o Ouro/)).toHaveAttribute('src', 'https://storage/assinado.jpg'));
  });

  it('mantem URL externa como veio', () => {
    render(<VisualReference failureStandardUrl="https://drive.exemplo/falha.jpg" />);
    expect(resolveStoredFileUrl).not.toHaveBeenCalled();
    expect(screen.getByAltText(/Padr.o Falha/)).toHaveAttribute('src', 'https://drive.exemplo/falha.jpg');
  });
});
