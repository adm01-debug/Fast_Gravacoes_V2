import { useState } from 'react';
import { Plus, X, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { TechnicalSheetMaterial } from '@/hooks/useTechnicalSheets';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useInventory } from '@/features/inventory';

interface EditorMaterialsSectionProps {
  materials: TechnicalSheetMaterial[];
  sheetId: string;
  onAdd: (m: { technical_sheet_id: string; name: string; specification?: string; quantity?: string; notes?: string; inventory_item_id?: string | null }) => Promise<unknown>;
  onDelete: (id: string) => void;
  isAdding: boolean;
}

export function EditorMaterialsSection({ materials, sheetId, onAdd, onDelete, isAdding }: EditorMaterialsSectionProps) {
  const [newMaterial, setNewMaterial] = useState({ name: '', specification: '', quantity: '', notes: '', inventory_item_id: '' });
  // F-155: ligar o material a um item de estoque pelo id e o que permite a
  // checagem de disponibilidade da OS funcionar sem depender do nome.
  const { items: inventoryItems } = useInventory();

  const handleAdd = async () => {
    if (!newMaterial.name) return;
    await onAdd({
      technical_sheet_id: sheetId,
      name: newMaterial.name,
      specification: newMaterial.specification || undefined,
      quantity: newMaterial.quantity || undefined,
      notes: newMaterial.notes || undefined,
      inventory_item_id: newMaterial.inventory_item_id || null,
    });
    setNewMaterial({ name: '', specification: '', quantity: '', notes: '', inventory_item_id: '' });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <Package className="h-4 w-4 text-primary" />
        Materiais e Insumos ({materials.length})
      </h3>

      <div className="flex flex-wrap gap-2">
        {materials.map(m => (
          <Badge key={m.id} variant="secondary" className="gap-1">
            {m.name}
            {m.quantity && <span className="text-muted-foreground">({m.quantity})</span>}
            {m.inventory_item_id && <Package className="h-3 w-3 text-primary" aria-label="Ligado ao estoque" />}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button className="ml-1 hover:text-destructive" aria-label={`Remover material ${m.name}`}><X className="h-3 w-3" /></button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Remover material?</AlertDialogTitle>
                  <AlertDialogDescription>O material "{m.name}" será removido da ficha.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => onDelete(m.id)}>Remover</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </Badge>
        ))}
      </div>

      <div className="p-4 rounded-lg border border-dashed border-border/50 space-y-3">
        <p className="text-xs text-muted-foreground">Adicionar material:</p>
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="Nome do material" value={newMaterial.name} onChange={(e) => setNewMaterial({ ...newMaterial, name: e.target.value })} />
          <Input placeholder="Quantidade" value={newMaterial.quantity} onChange={(e) => setNewMaterial({ ...newMaterial, quantity: e.target.value })} />
        </div>
        <Select
          value={newMaterial.inventory_item_id || 'none'}
          onValueChange={(v) => setNewMaterial({ ...newMaterial, inventory_item_id: v === 'none' ? '' : v })}
        >
          <SelectTrigger className="h-9">
            <SelectValue placeholder="Item de estoque (opcional)" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Sem vínculo com o estoque</SelectItem>
            {(inventoryItems ?? []).map(i => (
              <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" onClick={handleAdd} disabled={isAdding}>
          <Plus className="h-4 w-4 mr-1" />Adicionar Material
        </Button>
      </div>
    </div>
  );
}
