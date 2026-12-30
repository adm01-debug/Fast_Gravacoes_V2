import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));

import { compressImage, podeComprimir, mapComLimite, COMPRESSAO_PADRAO } from './imageCompression';

const arquivo = (nome: string, tipo: string, bytes = 5_000_000) =>
  new File([new Uint8Array(bytes)], nome, { type: tipo });

describe('podeComprimir (etapa 183)', () => {
  const original = globalThis.createImageBitmap;
  beforeEach(() => {
    // jsdom nao tem createImageBitmap; no navegador do operador tem. O guarda da
    // funcao confere isso de proposito, para o upload nunca depender dele.
    globalThis.createImageBitmap = vi.fn() as never;
  });
  afterEach(() => {
    globalThis.createImageBitmap = original;
  });

  it('sem createImageBitmap no ambiente, nada e comprimido', () => {
    globalThis.createImageBitmap = undefined as never;
    expect(podeComprimir(arquivo('f.jpg', 'image/jpeg'))).toBe(false);
  });

  it('aceita imagem e recusa PDF, Word e tipo vazio', () => {
    expect(podeComprimir(arquivo('f.jpg', 'image/jpeg'))).toBe(true);
    expect(podeComprimir(arquivo('f.heic', 'image/heic'))).toBe(true);
    // Documento tecnico NAO e redimensionado — o plano proibe.
    expect(podeComprimir(arquivo('d.pdf', 'application/pdf'))).toBe(false);
    expect(podeComprimir(arquivo('d.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))).toBe(false);
    expect(podeComprimir(arquivo('x', ''))).toBe(false);
  });
});

describe('compressImage (etapa 183)', () => {
  const originalCreate = globalThis.createImageBitmap;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.createImageBitmap = originalCreate;
  });

  function prepararCanvas(saidaBytes: number) {
    const drawImage = vi.fn();
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage }),
      toBlob: (cb: (b: Blob | null) => void) => cb(new Blob([new Uint8Array(saidaBytes)], { type: 'image/jpeg' })),
    };
    vi.spyOn(document, 'createElement').mockReturnValue(canvas as unknown as HTMLCanvasElement);
    return { canvas, drawImage };
  }

  it('reduz o lado maior ao teto e devolve JPEG menor', async () => {
    globalThis.createImageBitmap = vi.fn(async () => ({ width: 4032, height: 3024, close: vi.fn() })) as never;
    const { canvas } = prepararCanvas(400_000);

    const saida = await compressImage(arquivo('foto.heic', 'image/heic', 6_000_000));

    // 4032x3024 com teto de 1920 -> 1920x1440 (proporcao preservada).
    expect(canvas.width).toBe(COMPRESSAO_PADRAO.maxDimension);
    expect(canvas.height).toBe(1440);
    expect(saida.type).toBe('image/jpeg');
    expect(saida.name).toBe('foto.jpg');
    expect(saida.size).toBeLessThan(6_000_000);
  });

  it('imagem menor que o teto nao e ampliada', async () => {
    globalThis.createImageBitmap = vi.fn(async () => ({ width: 800, height: 600, close: vi.fn() })) as never;
    const { canvas } = prepararCanvas(50_000);

    await compressImage(arquivo('p.png', 'image/png', 200_000));

    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(600);
  });

  it('devolve o original quando comprimir nao ajuda (resultado maior)', async () => {
    globalThis.createImageBitmap = vi.fn(async () => ({ width: 1000, height: 1000, close: vi.fn() })) as never;
    prepararCanvas(900_000);
    const original = arquivo('ja-otimizada.jpg', 'image/jpeg', 100_000);

    const saida = await compressImage(original);

    expect(saida).toBe(original);
  });

  it('falha ao decodificar nao quebra o envio: devolve o original', async () => {
    globalThis.createImageBitmap = vi.fn(async () => { throw new Error('corrompida'); }) as never;
    invoke.mockResolvedValue({ data: null, error: { message: 'illegible' } });
    const original = arquivo('ruim.jpg', 'image/jpeg');

    await expect(compressImage(original)).resolves.toBe(original);
  });

  it('aparelho nao decodifica: a edge image-optimizer devolve a versao menor', async () => {
    globalThis.createImageBitmap = vi.fn(async () => { throw new Error('sem suporte'); }) as never;
    invoke.mockResolvedValue({ data: new Blob([new Uint8Array(400_000)]), error: null });
    const original = arquivo('foto.png', 'image/png');

    const saida = await compressImage(original);

    expect(saida).not.toBe(original);
    expect(saida.type).toBe('image/jpeg');
    expect(saida.name).toBe('foto.jpg');
    expect(saida.size).toBe(400_000);
    expect(invoke).toHaveBeenCalledWith(
      `image-optimizer?maxDimension=${COMPRESSAO_PADRAO.maxDimension}&quality=82`,
      expect.objectContaining({ headers: { 'Content-Type': 'image/png' } }),
    );
  });

  it('a edge devolve arquivo maior ou lança: fica o original', async () => {
    globalThis.createImageBitmap = vi.fn(async () => { throw new Error('sem suporte'); }) as never;
    const original = arquivo('foto.jpg', 'image/jpeg', 1000);

    invoke.mockResolvedValue({ data: new Blob([new Uint8Array(5000)]), error: null });
    await expect(compressImage(original)).resolves.toBe(original);

    invoke.mockRejectedValue(new Error('rede'));
    await expect(compressImage(original)).resolves.toBe(original);
  });

  it('WebP que o aparelho nao decodifica nao vai para a edge (ela so le JPEG e PNG)', async () => {
    globalThis.createImageBitmap = vi.fn(async () => { throw new Error('sem suporte'); }) as never;
    invoke.mockClear();
    const original = arquivo('foto.webp', 'image/webp');

    await expect(compressImage(original)).resolves.toBe(original);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('PDF passa intacto, sem tocar em canvas', async () => {
    const spy = vi.spyOn(document, 'createElement');
    const original = arquivo('manual.pdf', 'application/pdf');

    expect(await compressImage(original)).toBe(original);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('mapComLimite (etapa 183)', () => {
  it('preserva a ordem e nunca passa do teto de simultaneidade', async () => {
    let emVoo = 0;
    let pico = 0;
    const itens = [1, 2, 3, 4, 5, 6, 7];

    const r = await mapComLimite(itens, 3, async (n) => {
      emVoo += 1;
      pico = Math.max(pico, emVoo);
      await new Promise((res) => setTimeout(res, 5));
      emVoo -= 1;
      return n * 2;
    });

    expect(r).toEqual([2, 4, 6, 8, 10, 12, 14]);
    expect(pico).toBeLessThanOrEqual(3);
    expect(pico).toBeGreaterThan(1);
  });

  it('lista vazia nao cria trabalhador', async () => {
    await expect(mapComLimite([], 3, async () => 1)).resolves.toEqual([]);
  });
});
