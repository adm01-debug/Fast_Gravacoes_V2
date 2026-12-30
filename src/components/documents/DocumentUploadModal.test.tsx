import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// N1: o input oferecia .doc/.docx, que o balde technical-documents recusa
// (so imagem + PDF, migration 20261130091000), e escondia webp/heic/heif,
// que ele aceita. Tambem nao havia checagem de tamanho antes do envio.
vi.mock('@/hooks/useDocuments', () => ({
  useDocuments: () => ({ uploadDocument: { mutateAsync: vi.fn() } }),
}));
vi.mock('@/hooks/useTechnicalSheets', () => ({
  useTechnicalSheets: () => ({ sheets: [] }),
}));

import { DocumentUploadModal } from './DocumentUploadModal';

// O Dialog renderiza em portal, fora do container do render.
function selecionar(container: HTMLElement, arquivo: File) {
  const raiz = container.ownerDocument;
  const input = raiz.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [arquivo] } });
  return input;
}

describe('DocumentUploadModal', () => {
  it('aceita os formatos que o balde aceita e nao oferece doc/docx', () => {
    const { container } = render(<DocumentUploadModal open onOpenChange={() => {}} />);
    const accept = container.ownerDocument
      .querySelector('input[type="file"]')!
      .getAttribute('accept')!;

    expect(accept).toContain('.pdf');
    expect(accept).toContain('.webp');
    expect(accept).toContain('.heic');
    expect(accept).not.toContain('.doc');
  });

  it('recusa arquivo acima de 20 MB antes de tentar o envio', () => {
    const { container } = render(<DocumentUploadModal open onOpenChange={() => {}} />);
    const grande = new File(['x'], 'desenho.pdf', { type: 'application/pdf' });
    Object.defineProperty(grande, 'size', { value: 21 * 1024 * 1024 });

    const input = selecionar(container, grande);

    expect(screen.getByRole('alert').textContent).toMatch(/limite/i);
    expect(input.value).toBe('');
  });

  it('recusa formato fora da lista do balde', () => {
    const { container } = render(<DocumentUploadModal open onOpenChange={() => {}} />);
    const doc = new File(['x'], 'contrato.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    selecionar(container, doc);

    expect(screen.getByRole('alert').textContent).toMatch(/formato/i);
  });

  it('aceita PDF dentro do limite e preenche o titulo', () => {
    const { container } = render(<DocumentUploadModal open onOpenChange={() => {}} />);

    selecionar(container, new File(['x'], 'desenho-tecnico.pdf', { type: 'application/pdf' }));

    expect(screen.queryByRole('alert')).toBeNull();
    expect(
      (container.ownerDocument.getElementById('title') as HTMLInputElement).value
    ).toBe('desenho-tecnico');
  });
});
