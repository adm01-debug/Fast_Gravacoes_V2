// A.6.10 — a leitura de QR era o único ponto de entrada da producao sem
// nenhum teste, porque o parsing morava dentro do componente (dependia de
// camera, Supabase e estado React). Aqui fica so a decisao "o que este texto
// quer dizer", que da para exercitar caso a caso.

export type QrPayloadKind = 'operator_badge' | 'inventory' | 'lot' | 'job_id' | 'job_order' | 'invalid';

export interface QrPayload {
  kind: QrPayloadKind;
  id?: string;
  name?: string;
  orderNumber?: string;
}

const idFromQuery = (text: string, key: 'j' | 'q'): string | null => {
  const match = text.match(new RegExp(`[?&]${key}=([^&]+)`));
  return match ? decodeURIComponent(match[1]) : null;
};

/**
 * Formatos aceitos:
 * - JSON `{"type":"operator_badge","id":...}` (cracha de operador)
 * - JSON `{"type":"inventory","id":...}` (etiqueta de estoque)
 * - JSON `{"type":"LOT","id":...}` (etiqueta de lote, gerada por LotQRCode)
 * - JSON `{"type":"job","id":...}` (formato legado)
 * - URL `${origin}/track?q=<pedido>&j=<jobId>` (JobQRCode) — `j=` vence `q=`
 *   porque identifica o job exato, enquanto `order_number` pode repetir.
 */
export function parseQrPayload(decodedText: string): QrPayload {
  const text = (decodedText ?? '').trim();
  if (!text) return { kind: 'invalid' };

  try {
    const data = JSON.parse(text) as { type?: string; id?: string; name?: string };
    if (data?.type === 'operator_badge' && data.id) {
      return { kind: 'operator_badge', id: data.id, name: data.name };
    }
    if (data?.type === 'inventory' && data.id) {
      return { kind: 'inventory', id: data.id };
    }
    if (data?.type === 'LOT' && data.id) {
      return { kind: 'lot', id: data.id };
    }
    if (data?.type === 'job' && data.id) {
      return { kind: 'job_id', id: data.id };
    }
    return { kind: 'invalid' };
  } catch {
    // Nao e JSON: cai para o formato de URL.
  }

  const jobId = idFromQuery(text, 'j');
  if (jobId) return { kind: 'job_id', id: jobId };

  const orderNumber = idFromQuery(text, 'q');
  if (orderNumber) return { kind: 'job_order', orderNumber };

  return { kind: 'invalid' };
}
