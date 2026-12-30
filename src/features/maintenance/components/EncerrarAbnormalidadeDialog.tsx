import { useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useEncerrarAbnormalidadeAutonoma, type AbnormalidadeAutonoma } from '@/hooks/useManutencaoAutonoma';

/**
 * Encerramento da abnormalidade apontada no turno (A.4.62 / g18).
 *
 * A tabela tem a policy de UPDATE desde 20261207170000 e nenhuma tela a usava:
 * a abnormalidade entrava no painel da gestão e ficava lá para sempre. Aqui a
 * gestão diz o que foi feito e o registro volta para "concluído" — com a nota
 * somada à observação do operador, que não se perde.
 */
export function EncerrarAbnormalidadeDialog({
  abnormalidade,
  aoFechar,
}: {
  abnormalidade: AbnormalidadeAutonoma;
  aoFechar: () => void;
}) {
  const [conclusao, setConclusao] = useState('');
  const [mostrarErro, setMostrarErro] = useState(false);
  const encerrar = useEncerrarAbnormalidadeAutonoma();

  function enviar() {
    const texto = conclusao.trim();
    if (texto === '') {
      setMostrarErro(true);
      return;
    }

    encerrar.mutate(
      { id: abnormalidade.check_id, notes: abnormalidade.notes, conclusao: texto },
      { onSuccess: aoFechar },
    );
  }

  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto) aoFechar(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Encerrar abnormalidade — {abnormalidade.machine_name}</DialogTitle>
          <DialogDescription>
            Registre o que foi feito. A ocorrência sai da lista de pendências e o registro do
            operador volta para “concluído”, mantendo a observação original.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {abnormalidade.notes?.trim() && (
            <div className="rounded-md border bg-muted/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Observação do operador</p>
              <p className="text-sm whitespace-pre-line">{abnormalidade.notes}</p>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="conclusao-abnormalidade">O que foi feito</Label>
            <Textarea
              id="conclusao-abnormalidade"
              rows={3}
              placeholder="Ex.: mangueira de ar trocada e pressão conferida com o operador."
              value={conclusao}
              onChange={(e) => { setConclusao(e.target.value); setMostrarErro(false); }}
            />
          </div>

          {mostrarErro && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Descreva o que foi feito</AlertTitle>
              <AlertDescription>
                Encerrar sem nota apagaria a pendência sem dizer como ela foi resolvida.
              </AlertDescription>
            </Alert>
          )}

          {encerrar.isError && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Não foi possível encerrar</AlertTitle>
              <AlertDescription>
                {encerrar.error instanceof Error ? encerrar.error.message : 'Erro desconhecido.'}
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={encerrar.isPending}>
            Cancelar
          </Button>
          <Button onClick={enviar} disabled={encerrar.isPending}>
            {encerrar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Encerrar abnormalidade
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
