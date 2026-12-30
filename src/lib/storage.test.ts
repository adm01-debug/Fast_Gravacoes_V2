import { describe, it, expect, vi, beforeEach } from 'vitest';

const createSignedUrl = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: {
      from: () => ({ createSignedUrl }),
    },
  },
}));

import { parseStoredFileRef, resolveStoredFileUrl } from './storage';

describe('evidencia gravada no banco (etapa 021)', () => {
  beforeEach(() => {
    createSignedUrl.mockReset();
  });

  it('le o caminho cru gravado pelos registros novos', () => {
    expect(parseStoredFileRef('user-1/documents/abc.pdf', 'technical-documents')).toEqual({
      bucket: 'technical-documents',
      path: 'user-1/documents/abc.pdf',
    });
  });

  it('recupera balde e caminho de uma URL assinada antiga', () => {
    const signed =
      'https://proj.supabase.co/storage/v1/object/sign/production-photos/user-1/foto.png?token=xyz';

    expect(parseStoredFileRef(signed, 'production-photos')).toEqual({
      bucket: 'production-photos',
      path: 'user-1/foto.png',
    });
  });

  it('pede assinatura nova para o caminho gravado', async () => {
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://novo/assinado' }, error: null });

    await expect(
      resolveStoredFileUrl('user-1/foto.png', 'production-photos'),
    ).resolves.toBe('https://novo/assinado');
    expect(createSignedUrl).toHaveBeenCalledWith('user-1/foto.png', 600);
  });

  it('nao tenta assinar URL externa', async () => {
    await expect(
      resolveStoredFileUrl('https://drive.exemplo/foto.png', 'production-photos'),
    ).resolves.toBe('https://drive.exemplo/foto.png');
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
