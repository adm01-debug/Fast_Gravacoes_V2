import type { InventoryItem } from '../hooks/useInventory';

/**
 * Forma mínima de um movimento para a curva. Fica mais frouxa que
 * `InventoryMovement` porque o PostgREST devolve `item_id`/`created_at` como
 * anuláveis no select com joins que a página usa.
 */
export interface MovimentoParaAbc {
  item_id: string | null;
  type: string;
  quantity: number;
  created_at: string | null;
}

/**
 * Classificação ABC (Pareto) do estoque.
 *
 * Critério: valor consumido no período. Para cada item soma-se a quantidade
 * consumida (movimentos `OUT`) e multiplica-se pelo preço unitário atual — é
 * o mesmo preço que a tela usa para valorizar o estoque, então a curva e o
 * card de valor nunca discordam.
 *
 * Item sem nenhum `OUT` no período também entra na lista, com consumo zero:
 * deixá-lo fora faria a tela esconder justamente o material parado, que é o
 * que mais interessa em gestão de estoque.
 *
 * Cortes clássicos de Pareto: A até 80% do valor acumulado, B até 95%, C o
 * resto. Só os itens com consumo > 0 disputam A/B; os de consumo zero vão
 * direto para C.
 */

export type ClasseAbc = 'A' | 'B' | 'C';

export interface CurvaAbcLinha {
  itemId: string;
  nome: string;
  categoria: string;
  unidade: string;
  /** Quantidade consumida (OUT) no período. */
  quantidadeConsumida: number;
  precoUnitario: number;
  /** quantidadeConsumida * precoUnitario. */
  valorConsumido: number;
  /** Percentual do valor consumido total do período. */
  percentual: number;
  /** Percentual acumulado (ordem decrescente de valor). */
  percentualAcumulado: number;
  classe: ClasseAbc;
  estoqueAtual: number;
  /** Dias de cobertura no ritmo do período; null quando não houve consumo. */
  coberturaDias: number | null;
}

export interface CurvaAbcResumo {
  linhas: CurvaAbcLinha[];
  totalValorConsumido: number;
  porClasse: Record<ClasseAbc, { itens: number; valor: number; percentual: number }>;
  /** Período efetivamente considerado, em dias. */
  diasPeriodo: number;
  /** true quando não há nenhum movimento OUT no período. */
  semConsumo: boolean;
}

export const CURVA_ABC_LIMITE_A = 80;
export const CURVA_ABC_LIMITE_B = 95;

export function classificarAbc(percentualAcumulado: number): ClasseAbc {
  if (percentualAcumulado <= CURVA_ABC_LIMITE_A) return 'A';
  if (percentualAcumulado <= CURVA_ABC_LIMITE_B) return 'B';
  return 'C';
}

export function calcularCurvaAbc(
  items: InventoryItem[],
  movements: readonly MovimentoParaAbc[],
  options: { dias?: number; agora?: Date } = {},
): CurvaAbcResumo {
  const dias = options.dias ?? 90;
  const agora = options.agora ?? new Date();
  const inicio = new Date(agora.getTime() - dias * 24 * 60 * 60 * 1000).getTime();

  const consumoPorItem = new Map<string, number>();
  for (const m of movements) {
    if (m.type !== 'OUT' || !m.item_id || !m.created_at) continue;
    const quando = new Date(m.created_at).getTime();
    if (Number.isNaN(quando) || quando < inicio) continue;
    const qtd = Number(m.quantity) || 0;
    if (qtd <= 0) continue;
    consumoPorItem.set(m.item_id, (consumoPorItem.get(m.item_id) ?? 0) + qtd);
  }

  const brutas = items
    // Item desativado sai do catálogo ativo; classificá-lo sugeriria compra
    // de material que a empresa resolveu não usar mais.
    .filter((item) => item.is_active !== false)
    .map((item) => {
      const quantidadeConsumida = consumoPorItem.get(item.id) ?? 0;
      const precoUnitario = Number(item.price_per_unit) || 0;
      return {
        itemId: item.id,
        nome: item.name,
        categoria: String(item.category ?? ''),
        unidade: item.unit,
        quantidadeConsumida,
        precoUnitario,
        valorConsumido: quantidadeConsumida * precoUnitario,
        estoqueAtual: Number(item.current_stock) || 0,
      };
    })
    .sort((a, b) => b.valorConsumido - a.valorConsumido || a.nome.localeCompare(b.nome));

  const totalValorConsumido = brutas.reduce((soma, l) => soma + l.valorConsumido, 0);

  const linhas: CurvaAbcLinha[] = [];
  let acumulado = 0;
  for (const linha of brutas) {
    const percentual = totalValorConsumido > 0 ? (linha.valorConsumido / totalValorConsumido) * 100 : 0;
    acumulado += percentual;
    linhas.push({
      ...linha,
      percentual,
      percentualAcumulado: acumulado,
      classe: linha.valorConsumido > 0 ? classificarAbc(acumulado) : 'C',
      coberturaDias: linha.quantidadeConsumida > 0
        ? (linha.estoqueAtual / (linha.quantidadeConsumida / dias))
        : null,
    });
  }

  const porClasse: Record<ClasseAbc, { itens: number; valor: number; percentual: number }> = {
    A: { itens: 0, valor: 0, percentual: 0 },
    B: { itens: 0, valor: 0, percentual: 0 },
    C: { itens: 0, valor: 0, percentual: 0 },
  };
  for (const linha of linhas) {
    const alvo = porClasse[linha.classe];
    alvo.itens += 1;
    alvo.valor += linha.valorConsumido;
  }
  for (const classe of ['A', 'B', 'C'] as const) {
    porClasse[classe].percentual = totalValorConsumido > 0
      ? (porClasse[classe].valor / totalValorConsumido) * 100
      : 0;
  }

  return { linhas, totalValorConsumido, porClasse, diasPeriodo: dias, semConsumo: totalValorConsumido <= 0 };
}
