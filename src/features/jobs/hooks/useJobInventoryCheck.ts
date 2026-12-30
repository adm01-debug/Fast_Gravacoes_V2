import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useInventory } from '@/features/inventory';

interface SheetMaterial {
  name: string;
  quantity: number | null;
  inventory_item_id: string | null;
}

export function useJobInventoryCheck(techniqueId?: string) {
  // F-149: sem o erro, "estoque indisponivel" e "estoque suficiente" eram a
  // mesma coisa e o cartao da OS nao mostrava nenhum aviso de falta.
  const { items: inventoryItems, isLoading: isLoadingInventory, error: inventoryError } = useInventory();

  const {
    data: sheetMaterials,
    isLoading: isLoadingSheets,
    error: sheetsError,
  } = useQuery<SheetMaterial[]>({
    queryKey: ['sheet-materials-check', techniqueId],
    queryFn: async () => {
      if (!techniqueId) return [];

      // Get the most recent/published technical sheet for this technique
      const { data: sheets, error: sheetsQueryError } = await supabase
        .from('technical_sheets')
        .select('id')
        .eq('technique_id', techniqueId)
        .eq('status', 'published')
        .order('version', { ascending: false })
        .limit(1);
      if (sheetsQueryError) throw sheetsQueryError;

      if (!sheets || sheets.length === 0) return [];

      const { data: materials, error: materialsError } = await supabase
        .from('technical_sheet_materials')
        // F-155: o vinculo com o estoque e o FK inventory_item_id; antes so
        // o nome era lido e o casamento era por "includes" (quebrava com
        // qualquer diferenca de grafia, e "papel" casava com "papelao").
        .select('name, quantity, inventory_item_id')
        .eq('technical_sheet_id', sheets[0].id);
      if (materialsError) throw materialsError;

      return (materials || []) as SheetMaterial[];
    },
    enabled: !!techniqueId,
  });

  const availability = {
    isAvailable: true,
    lowStockItems: [] as string[],
    outOfStockItems: [] as string[],
  };

  if (sheetMaterials && inventoryItems) {
    sheetMaterials.forEach(mat => {
      const invItem = mat.inventory_item_id
        // Vinculo explicito: id e unico, sem ambiguidade.
        ? inventoryItems.find(i => i.id === mat.inventory_item_id)
        // Legado sem vinculo: nome igual, comparado inteiro. "includes"
        // fazia "papel" casar com "papelao" e escondia falta de estoque.
        : inventoryItems.find(i => i.name.trim().toLowerCase() === mat.name.trim().toLowerCase());
      if (invItem) {
        if (invItem.current_stock <= 0) {
          availability.isAvailable = false;
          availability.outOfStockItems.push(mat.name);
        } else if (invItem.current_stock <= invItem.min_stock_level) {
          availability.lowStockItems.push(mat.name);
        }
      }
    });
  }

  // F-149: consulta que falhou nao vira "tudo disponivel" nem "nada falta" —
  // o cartao mostra que nao deu para conferir o material.
  const checkError = inventoryError ?? sheetsError ?? null;

  return {
    ...availability,
    checkError,
    isCheckUnavailable: Boolean(checkError),
    isLoading: isLoadingInventory || isLoadingSheets,
  };
}
