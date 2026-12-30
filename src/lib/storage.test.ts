import { describe, it, expect, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: () => ({ createSignedUrl: vi.fn() }) } },
}));

import { parseStoredFileRef, toStoredFileRef } from './storage';

describe('parseStoredFileRef', () => {
  it('lê o caminho novo `<balde>/<caminho>` gravado pela etapa 021', () => {
    expect(parseStoredFileRef('maintenance-photos/abc/def/foto.jpg')).toEqual({
      bucket: 'maintenance-photos',
      path: 'abc/def/foto.jpg',
    });
  });

  it('lê a URL assinada antiga (extrai balde e caminho, descarta o token)', () => {
    expect(
      parseStoredFileRef(
        'https://x.supabase.co/storage/v1/object/sign/technical-documents/u1/doc.pdf?token=eyJhbGci'
      )
    ).toEqual({ bucket: 'technical-documents', path: 'u1/doc.pdf' });
  });

  it('lê a URL pública antiga', () => {
    expect(
      parseStoredFileRef(
        'https://x.supabase.co/storage/v1/object/public/technical-documents/u1/doc.pdf'
      )
    ).toEqual({ bucket: 'technical-documents', path: 'u1/doc.pdf' });
  });

  it('devolve null para link externo que não é do storage', () => {
    expect(parseStoredFileRef('https://drive.google.com/file/d/abc')).toBeNull();
  });

  it('devolve null para valores vazios, nulos ou sem caminho', () => {
    expect(parseStoredFileRef('')).toBeNull();
    expect(parseStoredFileRef(null)).toBeNull();
    expect(parseStoredFileRef(undefined)).toBeNull();
    expect(parseStoredFileRef('   ')).toBeNull();
    expect(parseStoredFileRef('sem-balde')).toBeNull();
    expect(parseStoredFileRef('balde/')).toBeNull();
  });

  it('faz ciclo completo com toStoredFileRef', () => {
    const ref = toStoredFileRef('maintenance-photos', 'u/foto.jpg');
    expect(ref).toBe('maintenance-photos/u/foto.jpg');
    expect(parseStoredFileRef(ref)).toEqual({ bucket: 'maintenance-photos', path: 'u/foto.jpg' });
  });
});