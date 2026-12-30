// A.4.21: os cartoes de OEE por estudio mostravam "consumíveis" sempre vazio
// porque nenhuma fonte existia. A fonte real que já está no sistema são as
// fichas técnicas das máquinas (`technical_sheets.consumables`): o insumo
// recomendado e a quantidade por uso. O cálculo abaixo transforma isso em
// nivel de 0 a 100 comparando o estoque atual com o mínimo definido no estoque.
import type { Json } from '@/integrations/supabase/types';

export interface ConsumableLike {
  /** Aceita as duas formas usadas na ficha técnica: id do item ou nome livre. */
  id?: string | null;
  name?: string | null;
  quantity?: string | null;
}

export interface StockItemLike {
  id: string;
  name: string;
  current_stock?: number | null;
  min_stock_level?: number | null;
}

export interface StudioConsumableLevel {
  name: string;
  level: number;
  currentStock: number;
  minStock: number;
}

/** Normaliza um texto para comparação de nomes (acento, caixa, espaço). */
export function normalizarNome(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Extrai a lista de consumíveis de uma ficha técnica (campo JSON livre). */
export function extrairConsumiveis(consumables: Json | null | undefined): ConsumableLike[] {
  if (!Array.isArray(consumables)) return [];
  return consumables.filter(
    (item): item is Json & ConsumableLike => typeof item === 'object' && item !== null,
  ) as ConsumableLike[];
}

/**
 * Nível de cada insumo: quanto do estoque cobre o mínimo definido.
 * Abaixo do mínimo = aviso (level reflete a proporção, 0 a 100).
 */
export function niveisDeConsumiveis(
  consumables: ConsumableLike[],
  estoque: StockItemLike[],
): StudioConsumableLevel[] {
  const porId = new Map(estoque.map((i) => [i.id, i]));
  const porNome = new Map(estoque.map((i) => [normalizarNome(i.name), i]));
  const vistos = new Set<string>();
  const result: StudioConsumableLevel[] = [];

  for (const c of consumables) {
    const item =
      (c.id ? porId.get(c.id) : undefined) ??
      (c.name ? porNome.get(normalizarNome(c.name)) : undefined);
    if (!item || vistos.has(item.id)) continue;
    vistos.add(item.id);

    const atual = Number(item.current_stock ?? 0);
    const minimo = Number(item.min_stock_level ?? 0);
    // Sem mínimo definido, o "cheio" é o próprio estoque atual: mostra 100%
    // em vez de inventar um limite.
    const referencia = minimo > 0 ? minimo : atual;
    const level = referencia > 0 ? Math.max(0, Math.min(100, Math.round((atual / referencia) * 100))) : 0;

    result.push({ name: item.name, level, currentStock: atual, minStock: minimo });
  }

  return result.sort((a, b) => a.level - b.level);
}
