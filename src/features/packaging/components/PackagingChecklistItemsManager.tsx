import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertTriangle, Ban, Plus, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useRBAC } from '@/features/auth';
import {
  usePackagingChecklistItems,
  usePackagingChecklistItemMutations,
} from '../hooks/usePackagingChecklistItems';
import type { ChecklistItem } from '../hooks/usePackagingChecklist';

interface FormState {
  id?: string;
  label: string;
  description: string;
  is_required: boolean;
  item_order: number;
  is_active: boolean;
}

function emptyForm(nextOrder: number): FormState {
  return {
    label: '',
    description: '',
    is_required: true,
    item_order: nextOrder,
    is_active: true,
  };
}

export function PackagingChecklistItemsManager() {
  const { data: items, isLoading, isError, error, refetch } = usePackagingChecklistItems();
  const { save, deactivate } = usePackagingChecklistItemMutations();
  const { isCoordinator, isManager } = useRBAC();
  // Policy checklist_items_manage: apenas coordinator ou manager escrevem.
  const canManage = isCoordinator || isManager;

  const nextOrder = (items ?? []).reduce((max, i) => Math.max(max, i.item_order), 0) + 1;
  const [form, setForm] = useState<FormState>(emptyForm(1));

  const reset = () => setForm(emptyForm(nextOrder));

  const startEdit = (item: ChecklistItem) => {
    setForm({
      id: item.id,
      label: item.label,
      description: item.description ?? '',
      is_required: item.is_required,
      item_order: item.item_order,
      is_active: item.is_active,
    });
  };

  const handleSave = () => {
    const label = form.label.trim();
    if (!label) {
      toast.error('Informe o texto do item de conferência.');
      return;
    }
    save.mutate(
      {
        id: form.id,
        label,
        description: form.description || null,
        is_required: form.is_required,
        item_order: form.item_order,
        is_active: form.is_active,
      },
      {
        onSuccess: () => {
          toast.success(form.id ? 'Item atualizado.' : 'Item criado.');
          setForm(emptyForm(form.item_order + 1));
        },
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : 'Erro ao salvar item.';
          toast.error(msg);
        },
      },
    );
  };

  const handleDeactivate = (item: ChecklistItem) => {
    deactivate.mutate(item.id, {
      onSuccess: () => toast.success('Item desativado.'),
      onError: (err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Erro ao desativar item.';
        toast.error(msg);
      },
    });
  };

  const activeRequired = (items ?? []).filter((i) => i.is_active && i.is_required).length;

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-md border p-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Plus className="h-4 w-4" />
          {form.id ? 'Editar item de conferência' : 'Novo item de conferência'}
        </div>

        <div>
          <Label htmlFor="chkitem-label">Item</Label>
          <Input
            id="chkitem-label"
            value={form.label}
            placeholder="Ex.: Conferir quantidade contra a OS"
            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
          />
        </div>

        <div>
          <Label htmlFor="chkitem-description">Orientação (opcional)</Label>
          <Textarea
            id="chkitem-description"
            value={form.description}
            placeholder="Como o operador deve conferir este item"
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label htmlFor="chkitem-order">Ordem</Label>
            <Input
              id="chkitem-order"
              type="number"
              min={0}
              step={1}
              value={form.item_order}
              onChange={(e) => setForm((f) => ({ ...f, item_order: Number(e.target.value) }))}
            />
          </div>
          <div className="flex items-center gap-2 sm:pt-6">
            <Switch
              id="chkitem-required"
              checked={form.is_required}
              onCheckedChange={(v) => setForm((f) => ({ ...f, is_required: v }))}
            />
            <Label htmlFor="chkitem-required">Obrigatório</Label>
          </div>
          <div className="flex items-center gap-2 sm:pt-6">
            <Switch
              id="chkitem-active"
              checked={form.is_active}
              onCheckedChange={(v) => setForm((f) => ({ ...f, is_active: v }))}
            />
            <Label htmlFor="chkitem-active">Ativo</Label>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          {form.id && (
            <Button variant="ghost" onClick={reset}>
              Cancelar
            </Button>
          )}
          <Button
            onClick={handleSave}
            disabled={save.isPending || !canManage}
            title={!canManage ? 'Apenas coordenadores e gerentes cadastram itens de conferência' : undefined}
          >
            <Save className="mr-2 h-4 w-4" />
            {form.id ? 'Salvar alterações' : 'Criar item'}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : isError ? (
        <div className="space-y-2 rounded-md border border-destructive/40 p-3">
          <p className="text-sm text-destructive">
            Erro ao carregar os itens: {error instanceof Error ? error.message : 'falha desconhecida'}
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : !items || items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum item cadastrado. Enquanto não houver item obrigatório ativo, a liberação para envio
          não é bloqueada.
        </p>
      ) : (
        <div className="space-y-2">
          {activeRequired === 0 && (
            <p className="flex items-center gap-2 text-sm text-amber-500">
              <AlertTriangle className="h-4 w-4" />
              Nenhum item obrigatório ativo: a trava de envio segue inativa.
            </p>
          )}
          <div className="overflow-x-auto">
            <Table caption="Itens do checklist de embalagem">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16 text-right">Ordem</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id} className="cursor-pointer" onClick={() => startEdit(item)}>
                    <TableCell className="text-right">{item.item_order}</TableCell>
                    <TableCell>
                      <div className="font-medium">{item.label}</div>
                      {item.description && (
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.is_required ? (
                        <Badge variant="secondary">Obrigatório</Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">
                          Opcional
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.is_active ? (
                        <Badge variant="outline" className="border-primary/50 text-primary">
                          Ativo
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">
                          Inativo
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Desativar ${item.label}`}
                        disabled={!canManage || !item.is_active || deactivate.isPending}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeactivate(item);
                        }}
                      >
                        <Ban className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}
