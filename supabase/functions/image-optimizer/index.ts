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
<<<<<<< HEAD
import { checkRateLimit } from "../_shared/rateLimit.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
=======
import { camposDeZod, respostaDeContratoInvalido } from "../_shared/contractError.ts";
import { imageOptimizerQuerySchema } from "../_shared/validation.ts";
>>>>>>> 753b1cf848 (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)

const MAX_BYTES = 12 * 1024 * 1024;
const TIPOS = new Set(["image/jpeg", "image/png"]);

<<<<<<< HEAD
// A.16.50/A.16.59: decodificar e recomprimir imagem é caro em CPU e a função
// ficava sem limite algum. 40 por minuto cobre o uso real (plano B da
// compressão do navegador, um arquivo por foto que falhou no aparelho) e trava
// quem tenta transformar a função em serviço de processamento de imagem.
const RATE_LIMIT_MAX = 40;
const RATE_LIMIT_WINDOW_SECONDS = 60;

function inteiroEntre(valor: string | null, min: number, max: number, padrao: number): number {
  const n = Number(valor);
  return Number.isFinite(n) && valor !== null && valor !== "" ? Math.min(max, Math.max(min, Math.round(n))) : padrao;
}

=======
>>>>>>> 753b1cf848 (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)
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

  // A.16.50/A.16.59: limite por usuário autenticado — a CPU é gasta por
  // requisição, então o teto é sobre quem consome, não sobre o IP do NAT.
  const rateClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );
  const rateLimited = await checkRateLimit(rateClient, {
    endpoint: "image-optimizer",
    identity: {
      userId: auth.ctx.userId,
      email: auth.ctx.email,
      ip: req.headers.get("x-forwarded-for"),
    },
    max: RATE_LIMIT_MAX,
    windowSeconds: RATE_LIMIT_WINDOW_SECONDS,
    corsHeaders: cors,
    requestId,
  });
  if (rateLimited) return rateLimited;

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

  // Antes `inteiroEntre` engolia qualquer coisa: `?quality=abc` virava 82 e
  // `?maxDimension=99999` virava 4096 em silencio — o chamador acreditava ter
  // pedido uma coisa e recebia outra. Agora valor fora da faixa ou que nao e
  // numero e recusado no formato unico (422 + code/message/fields). A v2 e o
  // padrao aqui: esta function ja respondia `{ok:false, error:{code,message}}`.
  const url = new URL(req.url);
  const bruto = {
    maxDimension: url.searchParams.get("maxDimension") ?? undefined,
    quality: url.searchParams.get("quality") ?? undefined,
  };
  const query = imageOptimizerQuerySchema.safeParse(bruto);
  if (!query.success) {
    return respostaDeContratoInvalido({
      campos: camposDeZod(query.error, bruto),
      ctx: { corsHeaders: cors, requestId, contractVersion: 2 },
    });
  }
  const { maxDimension, quality } = query.data;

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
