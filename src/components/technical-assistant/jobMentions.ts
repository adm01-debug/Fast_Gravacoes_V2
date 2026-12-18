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


export interface MaquinaCitavel {
  id: string;
  name: string;
  code?: string | null;
}

export interface MencaoMaquina {
  machineId: string;
  nome: string;
  codigo: string | null;
}

function escaparRegex(texto: string) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * A.11.5: citacao de maquina na resposta vira link para a tela da maquina.
 * Casa pelo nome ou pelo codigo da maquina, sem diferenciar maiuscula/minuscula.
 * Nome curto (< 4) e codigo curto (< 3) ficam de fora: casariam com palavra
 * comum do texto ("M1", "Ser") e transformariam texto corrido em link falso.
 */
export function extrairMencoesDeMaquina(texto: string, maquinas: MaquinaCitavel[]): MencaoMaquina[] {
  if (!texto || maquinas.length === 0) return [];

  const achadas = new Map<string, MencaoMaquina>();
  const candidatas = maquinas
    .map((maquina) => ({
      maquina,
      termos: [
        maquina.name?.trim() ?? '',
        maquina.code?.trim() ?? '',
      ].filter((termo, indice) => (indice === 0 ? termo.length >= 4 : termo.length >= 3)),
    }))
    .filter((candidata) => candidata.termos.length > 0);

  for (const { maquina, termos } of candidatas) {
    const citada = termos.some((termo) => {
      const padrao = new RegExp(`\\b${escaparRegex(termo)}\\b`, 'i');
      return padrao.test(texto);
    });
    if (citada) {
      achadas.set(maquina.id, {
        machineId: maquina.id,
        nome: maquina.name,
        codigo: maquina.code?.trim() || null,
      });
    }
  }

  return Array.from(achadas.values());
}
