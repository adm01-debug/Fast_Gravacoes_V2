// Redimensiona e recomprime uma imagem (JPEG ou PNG) em JPEG.
//
// Antes esta function era um stub que respondia 501. Agora é o plano B da
// compressão do navegador (`src/lib/imageCompression.ts`): quando o aparelho do
// operador não consegue decodificar a foto, o arquivo sobe para cá, é
// reduzido e volta. O navegador continua sendo o caminho normal.
//
// Contrato:
//   POST  corpo = bytes da imagem; Content-Type = image/jpeg | image/png
//   query: maxDimension (px, 320–4096, padrão 1920) e quality (1–100, padrão 82)
//   200   corpo = JPEG; Content-Type = application/octet-stream (o supabase-js só
//         devolve binário para esse tipo); cabeçalhos x-output-type, x-original-bytes,
//         x-output-bytes
//   401   sem sessão · 413 maior que 12 MB · 415 tipo não suportado · 422 imagem ilegível
//
// Qualquer usuário autenticado pode usar: é a mesma ação que o navegador faria
// sozinho, sobre um arquivo que a própria pessoa envia.

import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { authenticate, jsonError } from "../_shared/auth.ts";

const MAX_BYTES = 12 * 1024 * 1024;
const TIPOS = new Set(["image/jpeg", "image/png"]);

function inteiroEntre(valor: string | null, min: number, max: number, padrao: number): number {
  const n = Number(valor);
  return Number.isFinite(n) && valor !== null && valor !== "" ? Math.min(max, Math.max(min, Math.round(n))) : padrao;
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: "image-optimizer", requestId });
  const cors = withRequestId(getCorsHeaders(req), requestId);

  if (req.method !== "POST") {
    return jsonError("METHOD_NOT_ALLOWED", "Use POST.", { requestId, corsHeaders: cors, status: 405 });
  }

  const auth = await authenticate(req, {
    supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "",
    supabaseAnonKey: Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    requestId,
    corsHeaders: cors,
  });
  if (!auth.ok) return auth.response;

  const tipo = (req.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  if (!TIPOS.has(tipo)) {
    return jsonError("UNSUPPORTED_MEDIA_TYPE", "Envie image/jpeg ou image/png.", {
      requestId, corsHeaders: cors, status: 415,
    });
  }

  const declarado = Number(req.headers.get("Content-Length") ?? "0");
  if (declarado > MAX_BYTES) {
    return jsonError("PAYLOAD_TOO_LARGE", "Imagem maior que 12 MB.", { requestId, corsHeaders: cors, status: 413 });
  }

  const url = new URL(req.url);
  const maxDimension = inteiroEntre(url.searchParams.get("maxDimension"), 320, 4096, 1920);
  const quality = inteiroEntre(url.searchParams.get("quality"), 1, 100, 82);

  try {
    const entrada = new Uint8Array(await req.arrayBuffer());
    if (entrada.byteLength > MAX_BYTES) {
      return jsonError("PAYLOAD_TOO_LARGE", "Imagem maior que 12 MB.", { requestId, corsHeaders: cors, status: 413 });
    }

    const imagem = await Image.decode(entrada);
    if (!(imagem instanceof Image)) {
      return jsonError("UNPROCESSABLE", "Imagem animada não é suportada.", { requestId, corsHeaders: cors, status: 422 });
    }

    const maior = Math.max(imagem.width, imagem.height);
    if (maior > maxDimension) {
      const f = maxDimension / maior;
      imagem.resize(Math.max(1, Math.round(imagem.width * f)), Math.max(1, Math.round(imagem.height * f)));
    }

    const saida = await imagem.encodeJPEG(quality);
    log.info("optimized", { in: entrada.byteLength, out: saida.byteLength });

    // Nunca devolve um arquivo maior que o original.
    const final = saida.byteLength < entrada.byteLength ? saida : entrada;
    const tipoFinal = final === saida ? "image/jpeg" : tipo;
    return new Response(new Uint8Array(final), {
      status: 200,
      headers: {
        ...cors,
        "Content-Type": "application/octet-stream",
        "x-output-type": tipoFinal,
        "x-original-bytes": String(entrada.byteLength),
        "x-output-bytes": String(final.byteLength),
      },
    });
  } catch (error) {
    log.warn("decode.failed", { message: error instanceof Error ? error.message : String(error) });
    return jsonError("UNPROCESSABLE", "Não foi possível ler a imagem.", { requestId, corsHeaders: cors, status: 422 });
  }
});
