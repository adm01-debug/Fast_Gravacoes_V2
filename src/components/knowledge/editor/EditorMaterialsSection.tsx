import { useState } from 'react';
import { Plus, X, Package, Pencil } from 'lucide-react';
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
  /** A.12.1: material cadastrado pode ser corrigido sem recriar o vinculo de estoque. */
  onUpdate: (m: { id: string; name: string; specification: string | null; quantity: string | null; notes: string | null; inventory_item_id: string | null }) => void;
  onDelete: (id: string) => void;
  isAdding: boolean;
  isUpdating?: boolean;
}

const VAZIO = { name: '', specification: '', quantity: '', notes: '', inventory_item_id: '' };

export function EditorMaterialsSection({ materials, sheetId, onAdd, onUpdate, onDelete, isAdding, isUpdating = false }: EditorMaterialsSectionProps) {
  const [newMaterial, setNewMaterial] = useState(VAZIO);
  const [editing, setEditing] = useState<{ id: string; name: string; specification: string; quantity: string; notes: string; inventory_item_id: string } | null>(null);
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
    setNewMaterial(VAZIO);
  };

  const handleSave = () => {
    if (!editing || !editing.name.trim()) return;
    onUpdate({
      id: editing.id,
      name: editing.name.trim(),
      specification: editing.specification.trim() || null,
      quantity: editing.quantity.trim() || null,
      notes: editing.notes.trim() || null,
      inventory_item_id: editing.inventory_item_id || null,
    });
    setEditing(null);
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
            <button
              className="ml-1 hover:text-primary"
              aria-label={`Editar material ${m.name}`}
              onClick={() => setEditing({
                id: m.id,
                name: m.name,
                specification: m.specification ?? '',
                quantity: m.quantity ?? '',
                notes: m.notes ?? '',
                inventory_item_id: m.inventory_item_id ?? '',
              })}
            >
              <Pencil className="h-3 w-3" />
            </button>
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

      {editing && (
        <div className="p-4 rounded-lg border border-primary/30 bg-primary/5 space-y-3">
          <p className="text-xs font-semibold text-primary">Editando material</p>
          <div className="grid grid-cols-2 gap-2">
            <Input aria-label="Nome do material em edição" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <Input aria-label="Quantidade em edição" placeholder="Quantidade" value={editing.quantity} onChange={(e) => setEditing({ ...editing, quantity: e.target.value })} />
          </div>
          <Input aria-label="Especificação em edição" placeholder="Especificação técnica" value={editing.specification} onChange={(e) => setEditing({ ...editing, specification: e.target.value })} />
          <Input aria-label="Notas em edição" placeholder="Notas" value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
          <Select
            value={editing.inventory_item_id || 'none'}
            onValueChange={(v) => setEditing({ ...editing, inventory_item_id: v === 'none' ? '' : v })}
          >
            <SelectTrigger className="h-9" aria-label="Item de estoque em edição">
              <SelectValue placeholder="Item de estoque (opcional)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sem vínculo com o estoque</SelectItem>
              {(inventoryItems ?? []).map(i => (
                <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex gap-2">
            <Button size="sm" onClick={handleSave} disabled={isUpdating || !editing.name.trim()}>Salvar material</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
          </div>
        </div>
      )}

      <div className="p-4 rounded-lg border border-dashed border-border/50 space-y-3">
        <p className="text-xs text-muted-foreground">Adicionar material:</p>
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="Nome do material" value={newMaterial.name} onChange={(e) => setNewMaterial({ ...newMaterial, name: e.target.value })} />
          <Input placeholder="Quantidade" value={newMaterial.quantity} onChange={(e) => setNewMaterial({ ...newMaterial, quantity: e.target.value })} />
        </div>
        <Input placeholder="Especificação técnica" value={newMaterial.specification} onChange={(e) => setNewMaterial({ ...newMaterial, specification: e.target.value })} />
        <Input placeholder="Notas" value={newMaterial.notes} onChange={(e) => setNewMaterial({ ...newMaterial, notes: e.target.value })} />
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
