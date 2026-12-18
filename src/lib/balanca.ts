export type ErroBalanca = 'sem-suporte' | 'cancelado' | 'sem-leitura';

export class BalancaError extends Error {
  readonly motivo: ErroBalanca;
  constructor(motivo: ErroBalanca, mensagem: string) {
    super(mensagem);
    this.name = 'BalancaError';
    this.motivo = motivo;
  }
}

const BAUD_RATE = 9600;
const ESPERA_MS = 6000;

export interface OpcoesLeitura {
  /** Tempo total esperando o peso aparecer no buffer. Padrão 6 s. */
  esperaMs?: number;
}

/**
 * Extrai o primeiro peso válido do texto cru que a balança serial manda.
 *
 * As balanças de bancada do galpão falam formatos diferentes: Toledo (kg),
 * Filizola e a linha genérica mandam linhas terminadas em CR/LF com o número
 * no meio ("  12.345 kg", "ST,GS,+  12.345kg", "12,345"). A função aceita
 * vírgula ou ponto como decimal, descarta o resto do texto e devolve kg.
 */
export function extrairPeso(texto: string): number | null {
  if (!texto) return null;
  // Vírgula só vira ponto quando está claramente no papel de decimal.
  const normalizado = texto.replace(/(\d),(\d)/g, '$1.$2');
  const casados = normalizado.match(/[-+]?\d+(?:\.\d+)?/g);
  if (!casados) return null;
  for (const bruto of casados) {
    const valor = Number.parseFloat(bruto);
    // Balança de bancada não pesa 0 kg nem 1 t: o filtro evita capturar o
    // "0" de "ST,GS" ou um número de versão solto no buffer.
    if (Number.isFinite(valor) && valor > 0 && valor < 1000) return valor;
  }
  return null;
}

function temSerial(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.serial);
}

export function balancaDisponivel(): boolean {
  return temSerial();
}

/**
 * Abre a porta serial escolhida pelo operador e devolve o primeiro peso válido.
 *
 * A porta é escolhida pelo navegador (diálogo nativo) porque o Chrome exige
 * gesto do usuário; a escolha fica memorizada e a próxima leitura abre direto.
 * A porta é sempre fechada antes de sair, para outra aba poder usar a balança.
 */
export async function lerPesoDaBalanca(opcoes: OpcoesLeitura = {}): Promise<number> {
  const serial = navigator.serial;
  if (!serial) {
    throw new BalancaError('sem-suporte', 'Este navegador não lê balança serial. Use o Chrome ou o Edge no balcão.');
  }

  const esperaMs = opcoes.esperaMs ?? ESPERA_MS;
  let porta: SerialPort | null = null;

  try {
    porta = await serial.requestPort();
    await porta.open({ baudRate: BAUD_RATE });
  } catch (erro) {
    const cancelado = erro instanceof DOMException && erro.name === 'NotFoundError';
    throw new BalancaError(
      cancelado ? 'cancelado' : 'sem-leitura',
      cancelado ? 'Nenhuma balança selecionada.' : 'Não foi possível abrir a balança. Confira o cabo USB.',
    );
  }

  try {
    const leitor = porta.readable?.getReader();
    if (!leitor) throw new BalancaError('sem-leitura', 'A balança abriu sem fluxo de dados.');

    const decoder = new TextDecoder();
    let buffer = '';
    const limite = Date.now() + esperaMs;
    let peso: number | null = null;

    while (Date.now() < limite && peso === null) {
      const restante = Math.max(0, limite - Date.now());
      const leitura = await Promise.race([
        leitor.read(),
        new Promise<null>((resolver) => setTimeout(() => resolver(null), restante)),
      ]);
      if (leitura === null || leitura.done) break;
      buffer += decoder.decode(leitura.value as Uint8Array, { stream: true });
      // O peso chega a cada ~200 ms; assim que um número válido aparece, sai.
      peso = extrairPeso(buffer);
      if (buffer.length > 2048) buffer = buffer.slice(-512);
    }

    await leitor.cancel().catch(() => undefined);

    if (peso === null) {
      throw new BalancaError('sem-leitura', 'A balança não enviou peso. Confira se há peça em cima e tente de novo.');
    }
    return peso;
  } finally {
    await porta.close().catch(() => undefined);
  }
}