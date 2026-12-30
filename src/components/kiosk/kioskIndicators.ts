/**
 * A.8.41 — indicadores do card do kiosk.
 *
 * Os badges do card eram decorativos: mostravam "Hist." sem dizer nada. Este
 * modulo calcula, a partir do que a OS ja tem (prazo, quantidade, produzido e
 * hora de inicio), se o operador esta no ritmo ou vai atrasar.
 *
 * Fica separado do componente para poder ser testado sem renderizar a tela.
 */

export interface OsParaRitmo {
  quantity: number;
  produced?: number;
  actualStartTime?: string;
  endTime?: string;
}

export interface RitmoDaOs {
  texto: string;
  detalhe: string;
  /** Classes Tailwind de cor conforme a folga. */
  classe: string;
}

/**
 * Retorna `null` quando nao da para afirmar nada: sem quantidade, sem prazo
 * ou sem hora de inicio. Preferir nada a um selo inventado.
 */
export function ritmoDaOs(job: OsParaRitmo, agora: Date = new Date()): RitmoDaOs | null {
  const { quantity, produced, actualStartTime, endTime } = job;
  if (!quantity || quantity <= 0) return null;
  if (!actualStartTime || !endTime) return null;

  const inicio = new Date(actualStartTime);
  const prazo = new Date(endTime);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(prazo.getTime())) return null;

  const totalMs = prazo.getTime() - inicio.getTime();
  if (totalMs <= 0) return null;

  const decorridoMs = Math.min(Math.max(agora.getTime() - inicio.getTime(), 0), totalMs);
  const esperado = (decorridoMs / totalMs) * quantity;
  const feito = Math.max(0, Math.min(produced ?? 0, quantity));
  const diferenca = feito - esperado;
  const minutosParaPrazo = Math.max(0, Math.round((prazo.getTime() - agora.getTime()) / 60000));

  if (minutosParaPrazo === 0) {
    return {
      texto: 'No prazo',
      detalhe: 'A OS está no fim da janela prevista.',
      classe: 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
    };
  }

  // Tolerância de 5% da quantidade: variação pequena não é atraso.
  const tolerancia = quantity * 0.05;
  if (diferenca >= -tolerancia) {
    return {
      texto: 'No ritmo',
      detalhe: `Faltam ${minutosParaPrazo} min para o prazo.`,
      classe: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
    };
  }

  const pecasAtras = Math.ceil(-diferenca);
  return {
    texto: `${pecasAtras} atrás`,
    detalhe: `Para alcançar o prazo, faltam ${pecasAtras} peça(s) do esperado até agora.`,
    classe: 'bg-destructive/20 text-destructive',
  };
}
