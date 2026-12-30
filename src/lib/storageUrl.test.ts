import { describe, it, expect } from 'vitest';
import { parseStoragePath } from './storageUrl';

describe('parseStoragePath — formatos realmente gravados no banco', () => {
  it('lê o caminho cru gravado pela etapa 021 (`<uid>/...`)', () => {
    expect(parseStoragePath('abc-123/documents/x.pdf', 'technical-documents')).toEqual({
      bucket: 'technical-documents',
      path: 'abc-123/documents/x.pdf',
    });
  });

  it('lê a URL assinada antiga (extrai balde e caminho, descarta o token)', () => {
    expect(
      parseStoragePath(
        'https://x.supabase.co/storage/v1/object/sign/technical-documents/u1/doc.pdf?token=eyJ',
        'technical-documents'
      )
    ).toEqual({ bucket: 'technical-documents', path: 'u1/doc.pdf' });
  });

  it('lê o formato da migration 022 (`<balde>/<caminho>`) sem duplicar o balde', () => {
    // A migration 20261129250000 grava `<balde>/<caminho>` em file_url,
    // photo_url e nos arrays de fotos. Se o balde vier do prefixo, o caminho
    // não pode repeti-lo — senão a assinatura falha e a evidência some.
    expect(parseStoragePath('technical-documents/u1/doc.pdf', 'technical-documents')).toEqual({
      bucket: 'technical-documents',
      path: 'u1/doc.pdf',
    });
    expect(parseStoragePath('maintenance-photos/u/foto.jpg', 'maintenance-photos')).toEqual({
      bucket: 'maintenance-photos',
      path: 'u/foto.jpg',
    });
  });

  it('usa o balde padrão quando o prefixo não é um balde conhecido', () => {
    expect(parseStoragePath('abc-123/foto.jpg', 'maintenance-photos')).toEqual({
      bucket: 'maintenance-photos',
      path: 'abc-123/foto.jpg',
    });
  });

  it('trata URL externa e valores vazios como não redirecionáveis', () => {
    expect(parseStoragePath('https://drive.google.com/x', 'b')).toBeNull();
    expect(parseStoragePath('data:image/png;base64,AAA', 'b')).toBeNull();
    expect(parseStoragePath('', 'b')).toBeNull();
    expect(parseStoragePath('/', 'b')).toBeNull();
  });
});