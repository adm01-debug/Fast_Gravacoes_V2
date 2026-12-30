import { z } from 'zod';

/**
 * Categorias que a tela de estoque filtra (`InventoryPage.tsx:178-182`). A
 * coluna `inventory_items.category` e `text` livre no banco, mas oferecer
 * valor fora desta lista criaria item que nenhum filtro encontra.
 */
export const INVENTORY_CATEGORIES = [
  { value: 'ink', label: 'Tintas' },
  { value: 'screen', label: 'Telas' },
  { value: 'solvent', label: 'Solventes' },
  { value: 'consumable', label: 'Consumíveis' },
  { value: 'other', label: 'Outros' },
] as const;

export const inventoryCategorySchema = z.enum(['ink', 'screen', 'solvent', 'consumable', 'other']);

/**
 * Formulario de cadastro de item de catalogo (etapa 280).
 *
 * `current_stock` NAO entra: o saldo vem das movimentacoes
 * (`inventory_movements` + gatilho `update_inventory_stock`), e gravar saldo
 * pelo formulario criaria estoque sem movimentacao de origem. O item nasce com
 * o default 0 da coluna.
 */
export const inventoryItemFormSchema = z.object({
  name: z.string().trim().min(2, 'Dê um nome com pelo menos 2 letras').max(120, 'No máximo 120 caracteres'),
  category: inventoryCategorySchema,
  unit: z.string().trim().min(1, 'Informe a unidade (ex.: kg, L, un)').max(16, 'No máximo 16 caracteres'),
  // Sem `z.coerce`: o campo chega como numero porque o <Input type="number">
  // entrega `valueAsNumber`. Campo apagado vira NaN e cai em "Informe um
  // numero", em vez de virar 0 em silencio.
  min_stock_level: z
    .number({ error: 'Informe um número' })
    .min(0, 'O mínimo não pode ser negativo')
    .max(1_000_000, 'Valor acima do limite'),
  price_per_unit: z
    .number({ error: 'Informe um número' })
    .min(0, 'O preço não pode ser negativo')
    .max(1_000_000, 'Valor acima do limite'),
  location: z.string().trim().max(80, 'No máximo 80 caracteres').optional().or(z.literal('')),
  specification: z.string().trim().max(500, 'No máximo 500 caracteres').optional().or(z.literal('')),
});

/** Valores digitados no formulario (numero ainda pode chegar como texto). */
export type InventoryItemFormInput = z.input<typeof inventoryItemFormSchema>;
/** Valores validados, com os numeros ja coagidos. */
export type InventoryItemFormData = z.output<typeof inventoryItemFormSchema>;

/** Converte o formulario na linha que vai para o banco. */
export function toInventoryItemRow(data: InventoryItemFormData) {
  return {
    name: data.name.trim(),
    category: data.category,
    unit: data.unit.trim(),
    min_stock_level: data.min_stock_level,
    price_per_unit: data.price_per_unit,
    location: data.location?.trim() ? data.location.trim() : null,
    specification: data.specification?.trim() ? data.specification.trim() : null,
  };
}
