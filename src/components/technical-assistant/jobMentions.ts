// A.11.5: mencoes a ordens de servico numa resposta do assistente tecnico.
// Ficam num modulo proprio para poderem ser testadas sem montar o chat.
export interface OrdemCitavel {
  id: string;
  order_number: string;
}

export interface MencaoOS {
  jobId: string;
  orderNumber: string;
}

/**
 * "OS 1234", "OS #1234" e "os 001234" viram o mesmo numero. So entra a mencao
 * que corresponde a uma OS existente no contexto do chat; numero solto que nao
 * existe continua texto.
 */
const PADRAO_OS = /\bOS\s*#?\s*([0-9]{1,8})\b/gi;

function chaveDoNumero(bruto: string) {
  const semZeros = String(Number(bruto));
  return Number.isNaN(Number(bruto)) ? bruto : semZeros;
}

export function extrairMencoesDeOS(texto: string, ordens: OrdemCitavel[]): MencaoOS[] {
  if (!texto || ordens.length === 0) return [];

  const porNumero = new Map<string, OrdemCitavel>();
  for (const ordem of ordens) {
    const numero = ordem.order_number?.trim();
    if (!numero) continue;
    porNumero.set(numero, ordem);
    const chave = chaveDoNumero(numero);
    if (!porNumero.has(chave)) porNumero.set(chave, ordem);
  }

  const encontradas = new Map<string, MencaoOS>();
  PADRAO_OS.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PADRAO_OS.exec(texto)) !== null) {
    const bruto = match[1];
    const ordem = porNumero.get(bruto) ?? porNumero.get(chaveDoNumero(bruto));
    if (ordem) {
      encontradas.set(ordem.id, { jobId: ordem.id, orderNumber: ordem.order_number });
    }
  }

  return Array.from(encontradas.values());
}
