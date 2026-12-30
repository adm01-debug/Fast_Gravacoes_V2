import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/imageCompression', () => ({
  compressImage: vi.fn(async (f: File) => f),
}));
const validateMock = vi.fn();
vi.mock('@/lib/file-validation', () => ({
  validateFileMagicBytes: (...args: unknown[]) => validateMock(...args),
}));

import { prepararEvidenciaDeManutencao } from './evidenceValidation';

describe('prepararEvidenciaDeManutencao (A.1.44)', () => {
  beforeEach(() => validateMock.mockReset());

  it('recusa arquivo com assinatura invalida sem comprimir', async () => {
    const { compressImage } = await import('@/lib/imageCompression');
    validateMock.mockResolvedValueOnce({ isValid: false, error: 'Tipo de arquivo não permitido: text/plain' });
    const falso = new File(['MZ'], 'evidencia.jpg', { type: 'image/jpeg' });

    const r = await prepararEvidenciaDeManutencao(falso);

    expect(r).toEqual({ ok: false, erro: 'Arquivo recusado: Tipo de arquivo não permitido: text/plain' });
    expect(compressImage).not.toHaveBeenCalled();
  });

  it('devolve o arquivo comprimido quando os magic bytes conferem', async () => {
    const comprimido = new File(['x'], 'evidencia.webp', { type: 'image/webp' });
    const { compressImage } = await import('@/lib/imageCompression');
    vi.mocked(compressImage).mockResolvedValueOnce(comprimido);
    validateMock.mockResolvedValueOnce({ isValid: true });
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'evidencia.png', { type: 'image/png' });

    const r = await prepararEvidenciaDeManutencao(png);

    expect(validateMock).toHaveBeenCalledWith(png);
    expect(r).toEqual({ ok: true, arquivo: comprimido });
  });
});
