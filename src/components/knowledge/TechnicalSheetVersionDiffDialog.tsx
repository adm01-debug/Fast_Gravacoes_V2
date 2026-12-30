import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { RotateCcw } from 'lucide-react';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  diffVersionFields,
  versionAuthorLabel,
  versionRecordLabel,
  type TechnicalSheetVersion,
} from '@/hooks/technical-sheets/useTechnicalSheetVersions';

interface TechnicalSheetVersionDiffDialogProps {
  version: TechnicalSheetVersion | null;
  currentSheet: Record<string, unknown>;
  canRestore: boolean;
  isRestoring: boolean;
  onClose: () => void;
  onRestore: (version: TechnicalSheetVersion) => void;
}

export function TechnicalSheetVersionDiffDialog({
  version,
  currentSheet,
  canRestore,
  isRestoring,
  onClose,
  onRestore,
}: TechnicalSheetVersionDiffDialogProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const diffs = useMemo(
    () => (version ? diffVersionFields(version.data, currentSheet) : []),
    [version, currentSheet],
  );

  if (!version) return null;

  const author = versionAuthorLabel(version);

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{versionRecordLabel(version)} comparado com a ficha atual</DialogTitle>
            <DialogDescription>
              Salva por {author} em {format(new Date(version.created_at), "dd/MM/yyyy 'às' HH:mm")}. A versão guarda
              os campos da ficha (parâmetros, textos e checklist); passos e materiais não entram no histórico.
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[55vh] pr-4">
            {diffs.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Esta versão é igual à ficha atual nos campos guardados.
              </p>
            ) : (
              <div className="space-y-4">
                {diffs.map((diff) => (
                  <div key={diff.key} className="rounded-lg border border-border/50 p-3">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider">{diff.label}</p>
                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <p className="mb-1 text-xs text-muted-foreground">{versionRecordLabel(version)}</p>
                        <pre className="whitespace-pre-wrap break-words rounded bg-muted/40 p-2 text-xs">{diff.before}</pre>
                      </div>
                      <div>
                        <p className="mb-1 text-xs text-muted-foreground">Ficha atual</p>
                        <pre className="whitespace-pre-wrap break-words rounded bg-muted/40 p-2 text-xs">{diff.after}</pre>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Fechar</Button>
            {canRestore && (
              <Button
                className="gap-2"
                disabled={isRestoring || diffs.length === 0}
                onClick={() => setConfirmOpen(true)}
              >
                <RotateCcw className="h-4 w-4" />
                {isRestoring ? 'Restaurando...' : 'Restaurar esta versão'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restaurar o registro {version.version_number}?</AlertDialogTitle>
            <AlertDialogDescription>
              Os campos da ficha voltam ao conteúdo desta versão. O histórico não é apagado: a restauração grava
              uma nova versão. Passos e materiais continuam como estão.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { setConfirmOpen(false); onRestore(version); }}
            >
              Restaurar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
