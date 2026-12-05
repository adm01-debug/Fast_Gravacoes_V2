// Verificação da assinatura dos Auth Hooks do Supabase (formato Standard Webhooks).
//
// O Supabase assina cada chamada de hook com HMAC-SHA256 sobre
// `${webhook-id}.${webhook-timestamp}.${corpo-bruto}` usando o segredo do hook.
// O segredo chega em `v1,whsec_<base64>`; a parte útil é o base64 depois de
// `whsec_`.
//
// Rejeitamos timestamp fora da janela para impedir replay de uma requisição
// capturada. Erro de ambiente retorna `false` (fail-closed): um hook de
// segurança que aceita tudo quando falta configuração não é hook de segurança.

const JANELA_SEGUNDOS = 5 * 60;

export interface VerificacaoResultado {
  ok: boolean;
  motivo?: 'sem_segredo' | 'sem_assinatura' | 'timestamp_invalido' | 'timestamp_vencido' | 'assinatura_invalida';
}

function decodificarSegredo(segredo: string): Uint8Array<ArrayBuffer> | null {
  const limpo = segredo.startsWith('v1,whsec_')
    ? segredo.slice('v1,whsec_'.length)
    : segredo.startsWith('whsec_')
      ? segredo.slice('whsec_'.length)
      : segredo;
  try {
    const bin = atob(limpo);
    return Uint8Array.from(bin, c => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;
  } catch {
    return null;
  }
}

/** Extrai a assinatura `v1,<base64>` do header `webhook-signature` (pode ter várias, separadas por espaço). */
function extrairAssinaturas(header: string | null): string[] {
  if (!header) return [];
  return header
    .split(' ')
    .map(parte => parte.trim())
    .filter(parte => parte.startsWith('v1,'))
    .map(parte => parte.slice('v1,'.length));
}

export async function verificarAssinaturaAuthHook(input: {
  segredo: string | undefined;
  id: string | null;
  timestamp: string | null;
  assinatura: string | null;
  corpo: string;
  agoraSegundos?: number;
}): Promise<VerificacaoResultado> {
  const { segredo, id, timestamp, assinatura, corpo } = input;

  if (!segredo) return { ok: false, motivo: 'sem_segredo' };

  const chaveBruta = decodificarSegredo(segredo);
  if (!chaveBruta) return { ok: false, motivo: 'sem_segredo' };

  if (!id || !timestamp || !assinatura) return { ok: false, motivo: 'sem_assinatura' };

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return { ok: false, motivo: 'timestamp_invalido' };

  const agora = input.agoraSegundos ?? Math.floor(Date.now() / 1000);
  if (Math.abs(agora - ts) > JANELA_SEGUNDOS) return { ok: false, motivo: 'timestamp_vencido' };

  const assinaturas = extrairAssinaturas(assinatura);
  if (assinaturas.length === 0) return { ok: false, motivo: 'sem_assinatura' };

  const chave = await crypto.subtle.importKey(
    'raw',
    chaveBruta,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const encoder = new TextEncoder();
  const alvo = encoder.encode(`${id}.${timestamp}.${corpo}`);

  for (const b64 of assinaturas) {
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      const bin = atob(b64);
      bytes = Uint8Array.from(bin, c => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>;
    } catch {
      continue;
    }
    const valida = await crypto.subtle.verify('HMAC', chave, bytes, alvo);
    if (valida) return { ok: true };
  }

  return { ok: false, motivo: 'assinatura_invalida' };
}

/** `webhook-signature` pode vir em `x-supabase-signature` (nome atual) ou `webhook-signature`. */
export function lerHeadersAssinatura(req: Request) {
  return {
    id: req.headers.get('webhook-id') ?? req.headers.get('x-supabase-webhook-id'),
    timestamp: req.headers.get('webhook-timestamp') ?? req.headers.get('x-supabase-webhook-timestamp'),
    assinatura: req.headers.get('webhook-signature') ?? req.headers.get('x-supabase-signature'),
  };
}
