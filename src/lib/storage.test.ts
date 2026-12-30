import { describe, it, expect, vi, beforeEach } from 'vitest';

const createSignedUrl = vi.fn();
const remove = vi.fn();
const list = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: {
      from: () => ({ createSignedUrl, remove, list }),
    },
  },
}));

import { parseStoredFileRef, removeStoredFile, resolveStoredFileUrl } from './storage';

describe('evidencia gravada no banco (etapa 021)', () => {
  beforeEach(() => {
    createSignedUrl.mockReset();
    remove.mockReset();
    list.mockReset();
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

  it('apaga o objeto do caminho gravado', async () => {
    remove.mockResolvedValue({ data: [{ name: 'user-1/foto.png' }], error: null });

    await expect(removeStoredFile('user-1/foto.png', 'production-photos')).resolves.toBe(true);
    expect(remove).toHaveBeenCalledWith(['user-1/foto.png']);
  });

  // A policy de DELETE barrada nao devolve erro: o storage-api responde 200 com
  // lista vazia, igual ao 204 com 0 linhas do PostgREST. Sem esta checagem a
  // tela anunciava "removido" com o arquivo intacto no servidor.
  it('falha quando a policy barra o DELETE e o arquivo continua no balde', async () => {
    remove.mockResolvedValue({ data: [], error: null });
    list.mockResolvedValue({ data: [{ name: 'foto.png' }], error: null });

    await expect(removeStoredFile('user-1/foto.png', 'production-photos')).rejects.toThrow(
      /não removido/,
    );
    expect(list).toHaveBeenCalledWith('user-1', { search: 'foto.png' });
  });

  // Lista vazia tambem acontece quando o objeto ja saiu do balde. Tratar isso
  // como falha deixava a linha do documento indeletavel para sempre.
  it('considera apagado o objeto que ja nao esta no balde', async () => {
    remove.mockResolvedValue({ data: [], error: null });
    list.mockResolvedValue({ data: [], error: null });

    await expect(removeStoredFile('user-1/foto.png', 'production-photos')).resolves.toBe(true);
  });

  it('propaga erro do storage', async () => {
    remove.mockResolvedValue({ data: null, error: new Error('boom') });

    await expect(removeStoredFile('user-1/foto.png', 'production-photos')).rejects.toThrow('boom');
  });

  it('nao tenta apagar URL externa nem valor vazio', async () => {
    await expect(removeStoredFile('https://drive.exemplo/foto.png', 'production-photos')).resolves.toBe(false);
    await expect(removeStoredFile(null, 'production-photos')).resolves.toBe(false);
    expect(remove).not.toHaveBeenCalled();
  });
});
