import { useState } from 'react';
import { Pencil, Settings2, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useRBAC } from '@/features/auth';
import type { MaintenanceType } from '@/features/maintenance/hooks/useTPM';
import {
  slugTipoManutencao,
  useMaintenanceTypesMutations,
  type MaintenanceTypeFormData,
} from '@/features/maintenance/hooks/useMaintenanceTypesMutations';

const FORM_VAZIO: MaintenanceTypeFormData = {
  name: '',
  description: '',
  default_interval_days: 30,
  color: '#3b82f6',
};

interface MaintenanceTypesManagerDialogProps {
  maintenanceTypes: MaintenanceType[];
}

/**
 * Cadastro dos tipos de manutencao a partir do proprio agendamento: antes
 * disso a lista so tinha leitura e um tipo novo dependia de alteracao direta
 * no banco. A policy `Coordinators can manage maintenance types` e estrita
 * (admin nao herda coordinator), por isso quem nao tem o papel nao ve a acao.
 */
export function MaintenanceTypesManagerDialog({
  maintenanceTypes,
}: MaintenanceTypesManagerDialogProps) {
  const { role } = useRBAC();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MaintenanceTypeFormData>(FORM_VAZIO);
  const [typeToDelete, setTypeToDelete] = useState<MaintenanceType | null>(null);
  const { createType, updateType, deleteType } = useMaintenanceTypesMutations();

  // `isCoordinator` do front tambem e verdadeiro para admin; a policy usa
  // app_private.has_role(uid,'coordinator'), que exige a linha exata em
  // user_roles. Gate pelo papel cru para o admin nao clicar e levar 0 linhas.
  if (role !== 'coordinator') return null;

  const isSaving = createType.isPending || updateType.isPending;
  const erro: unknown = createType.error ?? updateType.error ?? deleteType.error;
  const mensagemErro = erro ? (erro instanceof Error ? erro.message : String(erro)) : null;
  const idGerado = slugTipoManutencao(form.name);

  const limparForm = () => {
    setEditingId(null);
    setForm(FORM_VAZIO);
  };

  const handleSave = () => {
    if (editingId) {
      updateType.mutate({ id: editingId, form }, { onSuccess: limparForm });
      return;
    }
    createType.mutate(form, { onSuccess: limparForm });
  };

  const handleEdit = (type: MaintenanceType) => {
    setEditingId(type.id);
    setForm({
      name: type.name,
      description: type.description ?? '',
      default_interval_days: type.default_interval_days,
      color: type.color,
    });
  };

  const handleConfirmDelete = () => {
    const alvo = typeToDelete;
    if (!alvo) return;
    setTypeToDelete(null);
    deleteType.mutate(alvo.id, {
      onSuccess: () => {
        if (editingId === alvo.id) limparForm();
      },
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(aberto) => {
        setOpen(aberto);
        if (!aberto) limparForm();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Settings2 className="h-4 w-4" />
          Gerenciar tipos
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-title">Tipos de Manutenção</DialogTitle>
          <DialogDescription>
            Cadastre, renomeie ou exclua os tipos usados nos planos de TPM (preventiva,
            corretiva, lubrificação...).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <span className="text-sm font-medium leading-none">Tipos cadastrados</span>
          {maintenanceTypes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum tipo cadastrado ainda. Use o formulário abaixo para criar o primeiro.
            </p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {maintenanceTypes.map((type) => (
                <li
                  key={type.id}
                  className="flex items-center gap-2 rounded-md border px-2 py-1.5"
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: type.color }}
                  />
                  <span className="flex-1 truncate text-sm">
                    {type.name}{' '}
                    <span className="text-muted-foreground">
                      ({type.default_interval_days} dias)
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar ${type.name}`}
                    onClick={() => handleEdit(type)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Excluir ${type.name}`}
                    disabled={deleteType.isPending}
                    onClick={() => setTypeToDelete(type)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-4 border-t pt-4">
          <div className="space-y-2">
            <Label htmlFor="tipo-manutencao-nome">
              {editingId ? 'Nome do tipo (editando)' : 'Nome do novo tipo *'}
            </Label>
            <Input
              id="tipo-manutencao-nome"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Ex: Lubrificação"
            />
            {!editingId && idGerado && (
              <p className="text-xs text-muted-foreground">
                Identificador: <code>{idGerado}</code>
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="tipo-manutencao-descricao">Descrição</Label>
            <Textarea
              id="tipo-manutencao-descricao"
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Quando este tipo é usado..."
              rows={2}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="tipo-manutencao-intervalo">Intervalo padrão (dias)</Label>
              <Input
                id="tipo-manutencao-intervalo"
                type="number"
                min={1}
                value={form.default_interval_days}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    default_interval_days: parseInt(e.target.value, 10) || 30,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tipo-manutencao-cor">Cor</Label>
              <Input
                id="tipo-manutencao-cor"
                type="color"
                value={form.color}
                onChange={(e) => setForm((prev) => ({ ...prev, color: e.target.value }))}
              />
            </div>
          </div>

          {mensagemErro && (
            <p role="alert" className="text-sm text-destructive">
              {mensagemErro}
            </p>
          )}

          <div className="flex justify-end gap-3">
            {editingId && (
              <Button type="button" variant="outline" onClick={limparForm}>
                Cancelar edição
              </Button>
            )}
            <Button
              type="button"
              disabled={isSaving || !form.name.trim() || form.default_interval_days < 1}
              onClick={handleSave}
            >
              {isSaving ? 'Salvando...' : editingId ? 'Salvar tipo' : 'Criar tipo'}
            </Button>
          </div>
        </div>
      </DialogContent>

      <AlertDialog
        open={typeToDelete !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setTypeToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {typeToDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              O tipo sai da lista de agendamento. Se já houver agendamento, checklist ou
              registro usando este tipo, o banco recusa a exclusão.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Confirmar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
