import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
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
import { Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  SheetCatalogEntry,
  SheetCatalogKind,
  sheetCatalogLabels,
  useSheetCatalog,
  useSheetCatalogMutations,
} from '@/hooks/technical-sheets/useSheetCatalogMutations';

interface SheetCatalogManagerDialogProps {
  kind: SheetCatalogKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Cadastro/renomeio/exclusao do catalogo de apoio da ficha tecnica. Aberto pelo
 * editor (EditorBasicInfo), ao lado dos selects de categoria e material, so para
 * quem tem o papel de coordenador — a policy das tabelas e estrita.
 */
export function SheetCatalogManagerDialog({
  kind,
  open,
  onOpenChange,
}: SheetCatalogManagerDialogProps) {
  const { titulo, singular, vazio } = sheetCatalogLabels(kind);
  const { data: entries, isLoading, error } = useSheetCatalog(kind, open);
  const { createEntry, renameEntry, deleteEntry } = useSheetCatalogMutations(kind);

  const [novoNome, setNovoNome] = useState('');
  const [novaDescricao, setNovaDescricao] = useState('');
  const [editando, setEditando] = useState<{ id: string; name: string; description: string } | null>(
    null,
  );
  const [paraExcluir, setParaExcluir] = useState<SheetCatalogEntry | null>(null);

  const falha = createEntry.error || renameEntry.error || deleteEntry.error;
  const mensagemFalha = falha instanceof Error ? falha.message : null;

  const handleCriar = async () => {
    if (!novoNome.trim()) return;
    try {
      await createEntry.mutateAsync({ name: novoNome, description: novaDescricao });
      setNovoNome('');
      setNovaDescricao('');
    } catch {
      // Mensagem exibida abaixo (mensagemFalha) e no toast do hook.
    }
  };

  const handleRenomear = async () => {
    if (!editando || !editando.name.trim()) return;
    try {
      await renameEntry.mutateAsync({
        id: editando.id,
        name: editando.name,
        description: editando.description,
      });
      setEditando(null);
    } catch {
      // Mantem o formulario aberto para corrigir.
    }
  };

  const handleExcluir = async () => {
    if (!paraExcluir) return;
    try {
      await deleteEntry.mutateAsync({ id: paraExcluir.id, name: paraExcluir.name });
    } catch {
      // FK em uso ou falta de papel: mensagem fica na tela.
    }
    setParaExcluir(null);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>
              Itens cadastrados aqui ficam disponíveis nos selects da ficha técnica.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2 rounded-lg border border-border/50 p-3">
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="catalogo-nome" className="text-xs">
                    Nome *
                  </Label>
                  <Input
                    id="catalogo-nome"
                    value={novoNome}
                    onChange={(e) => setNovoNome(e.target.value)}
                    placeholder={`Nome d${kind === 'materials' ? 'o material' : 'a categoria'}`}
                    className="h-8"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="catalogo-descricao" className="text-xs">
                    Descrição
                  </Label>
                  <Input
                    id="catalogo-descricao"
                    value={novaDescricao}
                    onChange={(e) => setNovaDescricao(e.target.value)}
                    placeholder="Opcional"
                    className="h-8"
                  />
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-8 gap-1"
                onClick={handleCriar}
                disabled={!novoNome.trim() || createEntry.isPending}
              >
                {createEntry.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Plus className="h-3 w-3" />
                )}
                Adicionar
              </Button>
            </div>

            {mensagemFalha && (
              <p role="alert" className="text-xs text-destructive">
                {mensagemFalha}
              </p>
            )}

            <div className="max-h-72 space-y-2 overflow-y-auto">
              {isLoading && <p className="text-xs text-muted-foreground">Carregando...</p>}
              {!isLoading && !!error && (
                <p role="alert" className="text-xs text-destructive">
                  Não foi possível carregar a lista.
                </p>
              )}
              {!isLoading && !error && (entries?.length ?? 0) === 0 && (
                <p className="rounded-lg border border-dashed p-4 text-center text-xs italic text-muted-foreground">
                  {vazio}
                </p>
              )}
              {!isLoading &&
                !error &&
                (entries || []).map((entry) =>
                  editando?.id === entry.id ? (
                    <div
                      key={entry.id}
                      className="flex items-center gap-2 rounded-lg border border-border/50 p-2"
                    >
                      <Input
                        value={editando.name}
                        onChange={(e) =>
                          setEditando((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                        }
                        aria-label={`Novo nome de ${entry.name}`}
                        className="h-8"
                      />
                      <Input
                        value={editando.description}
                        onChange={(e) =>
                          setEditando((prev) =>
                            prev ? { ...prev, description: e.target.value } : prev,
                          )
                        }
                        aria-label={`Nova descrição de ${entry.name}`}
                        placeholder="Descrição"
                        className="h-8"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Salvar"
                        onClick={handleRenomear}
                        disabled={!editando.name.trim() || renameEntry.isPending}
                      >
                        {renameEntry.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Cancelar edição"
                        onClick={() => setEditando(null)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div
                      key={entry.id}
                      className="flex items-center gap-2 rounded-lg border border-border/50 p-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{entry.name}</p>
                        {entry.description && (
                          <p className="truncate text-xs text-muted-foreground">
                            {entry.description}
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Renomear ${entry.name}`}
                        onClick={() =>
                          setEditando({
                            id: entry.id,
                            name: entry.name,
                            description: entry.description || '',
                          })
                        }
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Excluir ${entry.name}`}
                        onClick={() => setParaExcluir(entry)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ),
                )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!paraExcluir}
        onOpenChange={(aberto) => {
          if (!aberto) setParaExcluir(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {singular.toLowerCase()}?</AlertDialogTitle>
            <AlertDialogDescription>
              {`"${paraExcluir?.name ?? ''}" será excluído do catálogo. Não há como desfazer.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleExcluir} disabled={deleteEntry.isPending}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
