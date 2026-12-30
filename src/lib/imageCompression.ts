/**
 * Compressao de imagem no navegador antes do envio (etapa 183, achado PERF-07).
 *
 * O operador registra producao pelo telefone, na rede da fabrica: uma foto de
 * celular moderno tem de 3 a 8 MB e ia inteira para o balde. Aqui a imagem e
 * redesenhada num canvas com teto no lado maior e recomprimida em JPEG antes
 * de subir.
 *
 * Teto escolhido: 1920 px no lado maior, qualidade 0,82. A foto precisa servir
 * de PROVA (defeito, numero de serie, medida no instrumento), e 1920 px mantem
 * isso legivel — o que cai e o excesso de sensor, nao a evidencia. Na pratica
 * uma foto de 4 a 8 MB sai entre 300 e 800 KB.
 *
 * Nada aqui substitui o limite do balde (etapa 023): o cliente comprime, o
 * servidor garante.
 */

export interface CompressImageOptions {
  /** Teto do lado maior, em pixels. */
  maxDimension?: number;
  /** Qualidade do JPEG, de 0 a 1. */
  quality?: number;
}

export const COMPRESSAO_PADRAO: Required<CompressImageOptions> = {
  maxDimension: 1920,
  quality: 0.82,
};

/** Formatos que vale redimensionar. PDF e documento NAO entram aqui. */
const COMPRIMIVEL = /^image\/(jpeg|png|webp|heic|heif)$/i;

/** O tipo e comprimivel e o navegador tem como desenhar? */
export function podeComprimir(file: File): boolean {
  if (!COMPRIMIVEL.test(file.type)) return false;
  return typeof document !== 'undefined' && typeof createImageBitmap === 'function';
}

function escala(largura: number, altura: number, teto: number): { w: number; h: number } {
  const maior = Math.max(largura, altura);
  if (maior <= teto) return { w: largura, h: altura };
  const f = teto / maior;
  return { w: Math.max(1, Math.round(largura * f)), h: Math.max(1, Math.round(altura * f)) };
}

/** Tipos que a edge `image-optimizer` sabe decodificar. */
const OTIMIZAVEL_NO_SERVIDOR = /^image\/(jpeg|png)$/i;

/**
 * Plano B: o aparelho nao decodificou a foto, entao a edge `image-optimizer`
 * tenta reduzi-la. Nunca lanca e so troca o arquivo se o resultado for menor.
 */
async function comprimirNoServidor(file: File, maxDimension: number, quality: number): Promise<File> {
  if (!OTIMIZAVEL_NO_SERVIDOR.test(file.type)) return file;
  try {
    const { supabase } = await import('@/integrations/supabase/client');
    const { data, error } = await supabase.functions.invoke(
      `image-optimizer?maxDimension=${maxDimension}&quality=${Math.round(quality * 100)}`,
      { body: file, headers: { 'Content-Type': file.type } },
    );
    if (error || !(data instanceof Blob) || data.size === 0 || data.size >= file.size) return file;
    const nome = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([data], nome, { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return file;
  }
}

/**
 * Devolve uma versao menor do arquivo, ou o PROPRIO arquivo quando comprimir
 * nao ajuda (tipo nao comprimivel, navegador sem suporte, falha ao decodificar,
 * ou resultado maior que o original — acontece com imagem ja otimizada).
 *
 * Se o aparelho nao consegue decodificar a foto, tenta a edge `image-optimizer`.
 * Nunca lanca: upload de evidencia nao pode falhar por causa da compressao.
 */
export async function compressImage(file: File, options: CompressImageOptions = {}): Promise<File> {
  if (!podeComprimir(file)) return file;
  const { maxDimension, quality } = { ...COMPRESSAO_PADRAO, ...options };

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const { w, h } = escala(bitmap.width, bitmap.height, maxDimension);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    });
    if (!blob || blob.size >= file.size) return file;

    const nome = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], nome, { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return comprimirNoServidor(file, maxDimension, quality);
  } finally {
    bitmap?.close?.();
  }
}

/**
 * Executa as tarefas com teto de simultaneidade, preservando a ordem do
 * resultado. Os envios eram em serie (um `await` por foto dentro do laco): com
 * cinco fotos na rede da fabrica, o operador esperava cinco vezes.
 */
export async function mapComLimite<T, R>(
  itens: readonly T[],
  limite: number,
  tarefa: (item: T, indice: number) => Promise<R>,
): Promise<R[]> {
  const resultado = new Array<R>(itens.length);
  let proximo = 0;
  const trabalhadores = Array.from({ length: Math.max(1, Math.min(limite, itens.length)) }, async () => {
    while (proximo < itens.length) {
      const i = proximo++;
      resultado[i] = await tarefa(itens[i], i);
    }
  });
  await Promise.all(trabalhadores);
  return resultado;
}
