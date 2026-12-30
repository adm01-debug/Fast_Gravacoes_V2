import { describe, it, expect, vi, beforeEach } from 'vitest';

const upload = vi.fn();
const createSignedUrl = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } } })) },
    storage: {
      from: () => ({ upload, createSignedUrl }),
    },
  },
}));

import { packagingService, MAX_DEFECT_PHOTO_BYTES } from './packagingService';

function fileFromBytes(name: string, bytes: number[], type = 'image/jpeg') {
  return new File([new Uint8Array(bytes)], name, { type });
}

// Assinaturas reais: PNG completa (so o magic number nao basta para o file-type
// reconhecer 2.0) e MZ, que e o cabecalho de um .exe.
const PNG_HEADER = [
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
];
const EXE_HEADER = [0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00];

describe('packagingService.uploadDefectPhoto', () => {
  beforeEach(() => {
    upload.mockReset();
    createSignedUrl.mockReset();
    upload.mockResolvedValue({ error: null });
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://exemplo/foto.png' } });
  });

  it('recusa executavel renomeado para .jpg sem tocar no storage', async () => {
    const disguised = fileFromBytes('foto.jpg', EXE_HEADER, 'image/jpeg');

    await expect(packagingService.uploadDefectPhoto('task-1', disguised)).rejects.toThrow(
      /Tipo de arquivo inválido|não foi possível/i,
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it('aceita imagem com assinatura PNG e devolve o caminho do objeto', async () => {
    const png = fileFromBytes('foto.png', PNG_HEADER, 'image/png');

    // Grava o caminho, nao a URL assinada: a assinatura de 30 dias expirava e
    // a evidencia deixava de abrir (etapa 021).
    const stored = await packagingService.uploadDefectPhoto('task-1', png);

    expect(stored).toMatch(/^user-1\/packaging\/task-1\/.+-foto\.png$/);
    expect(stored).not.toContain('https://');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  // O balde production-photos recusa acima de 10 MB (migration
  // 20261129260000_etapa023_limites_dos_buckets.sql:18). Sem esta checagem a
  // foto subia inteira pela rede da fabrica para o storage recusar no fim.
  it('recusa foto acima de 10 MB sem tocar no storage', async () => {
    const grande = new File([new Uint8Array(PNG_HEADER)], 'foto.png', { type: 'image/png' });
    Object.defineProperty(grande, 'size', { value: MAX_DEFECT_PHOTO_BYTES + 1 });

    await expect(packagingService.uploadDefectPhoto('task-1', grande)).rejects.toThrow(
      /máximo 10 MB/i,
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it('aceita foto exatamente no limite de 10 MB', async () => {
    const noLimite = new File([new Uint8Array(PNG_HEADER)], 'foto.png', { type: 'image/png' });
    Object.defineProperty(noLimite, 'size', { value: MAX_DEFECT_PHOTO_BYTES });

    await expect(packagingService.uploadDefectPhoto('task-1', noLimite)).resolves.toMatch(
      /^user-1\/packaging\/task-1\//,
    );
    expect(upload).toHaveBeenCalledTimes(1);
  });
});
