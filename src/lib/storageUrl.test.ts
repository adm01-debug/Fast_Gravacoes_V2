import { describe, expect, it } from 'vitest';
import { parseStoragePath, sanitizeStorageUrl } from '@/lib/storageUrl';

describe('parseStoragePath', () => {
  it('le o caminho de uma URL assinada do Storage', () => {
    const stored =
      'https://proj.supabase.co/storage/v1/object/sign/tpm-evidences/uid/execution-evidences/foto.jpg?token=abc';
    expect(parseStoragePath(stored, 'tpm-evidences')).toEqual({
      bucket: 'tpm-evidences',
      path: 'uid/execution-evidences/foto.jpg',
    });
  });

  it('reconhece o balde no caminho cru gravado como `<balde>/<uid>/...`', () => {
    expect(parseStoragePath('tpm-evidences/uid/execution-evidences/foto.jpg', 'production-photos')).toEqual({
      bucket: 'tpm-evidences',
      path: 'uid/execution-evidences/foto.jpg',
    });
    expect(parseStoragePath('technical-documents/uid/documents/manual.pdf', 'production-photos')).toEqual({
      bucket: 'technical-documents',
      path: 'uid/documents/manual.pdf',
    });
  });

  it('usa o balde informado quando o caminho e `<uid>/...`', () => {
    expect(parseStoragePath('uid/execution-evidences/foto.jpg', 'execution-evidence')).toEqual({
      bucket: 'execution-evidence',
      path: 'uid/execution-evidences/foto.jpg',
    });
  });

  it('nao trata URL externa nem data:/blob: como objeto do Storage', () => {
    expect(parseStoragePath('https://exemplo.com/foto.jpg', 'tpm-evidences')).toBeNull();
    expect(parseStoragePath('data:image/png;base64,AAA', 'tpm-evidences')).toBeNull();
    expect(parseStoragePath('blob:https://x/uuid', 'tpm-evidences')).toBeNull();
  });
});

describe('sanitizeStorageUrl', () => {
  it('mantem https/http e caminho do proprio site', () => {
    expect(sanitizeStorageUrl('https://proj.supabase.co/a.jpg')).toBe('https://proj.supabase.co/a.jpg');
    expect(sanitizeStorageUrl('/storage/v1/object/sign/x/a.jpg')).toBe('/storage/v1/object/sign/x/a.jpg');
    // //host e protocolo-relativo: vira URL absoluta do host informado, nunca script.
    expect(sanitizeStorageUrl('//cdn.example/x.jpg')).toBe('https://cdn.example/x.jpg');
  });

  it('descarta esquemas executaveis', () => {
    expect(sanitizeStorageUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeStorageUrl('data:text/html,<script>1</script>')).toBe('');
    expect(sanitizeStorageUrl('vbscript:msgbox(1)')).toBe('');
    expect(sanitizeStorageUrl('file:///etc/passwd')).toBe('');
    expect(sanitizeStorageUrl(null)).toBe('');
  });
});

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

  it('lê URL pública/autenticada antiga de balde privado e reassina pelo caminho', () => {
    // Gravadas entre 22/05 e 21/11/2026 (getPublicUrl em balde privado, #242):
    // o link original não abre; o caminho extraído é reassinado na exibição.
    expect(
      parseStoragePath(
        'https://x.supabase.co/storage/v1/object/public/production-photos/u1/lote/foto%201.jpg',
        'production-photos'
      )
    ).toEqual({ bucket: 'production-photos', path: 'u1/lote/foto 1.jpg' });
    expect(
      parseStoragePath(
        'https://x.supabase.co/storage/v1/object/authenticated/technical-documents/u1/doc.pdf',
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