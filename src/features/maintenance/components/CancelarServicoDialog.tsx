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
import { Alert, AlertDescription } from '@/components/ui/alert';
import type { MaintenanceSchedule } from '@/features/maintenance/hooks/useTPM';

/**
 * E496: cancelar um servico sem falsificar execucao.
 *
 * O motivo e obrigatorio porque e ele que explica, depois, por que a maquina
 * passou aquele periodo sem preventiva no historico de MTBF/MTTR. O
 * vencimento e reagendado pela RPC; nada se apaga.
 */
export function CancelarServicoDialog({
  schedule,
  aoFechar,
  cancelando,
  aoConfirmar,
}: {
  schedule: MaintenanceSchedule;
  aoFechar: () => void;
  cancelando: boolean;
  aoConfirmar: (motivo: string) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [mostrarErro, setMostrarErro] = useState(false);

  function enviar() {
    const texto = motivo.trim();
    if (texto.length < 5) {
      setMostrarErro(true);
      return;
    }
    aoConfirmar(texto);
  }

  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto) aoFechar(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" />
            Cancelar serviço de manutenção
          </DialogTitle>
          <DialogDescription>
            {schedule.name} ? {schedule.machine?.name ?? 'máquina'}
          </DialogDescription>
        </DialogHeader>

        <Alert variant="default" className="border-warning/40 bg-warning/10">
          <AlertDescription className="text-sm">
            O serviço sai da fila, o aviso pendente ? encerrado e o pr?ximo vencimento
            ? reagendado. O que j? foi executado continua no histórico ? nada se apaga.
          </AlertDescription>
        </Alert>

        <div className="space-y-2">
          <Label htmlFor="motivo-cancelamento">Por que está cancelando? (obrigatório)</Label>
          <Textarea
            id="motivo-cancelamento"
            placeholder="Ex.: máquina parada para reforma, pe?a em falta, serviço incorporado a outra rotina"
            value={motivo}
            onChange={(evento) => {
              setMotivo(evento.target.value);
              setMostrarErro(false);
            }}
            rows={3}
            maxLength={500}
          />
          {mostrarErro && (
            <p className="text-xs text-destructive">
              Escreva pelo menos 5 caracteres ? o motivo fica no histórico da máquina.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={cancelando}>
            Voltar
          </Button>
          <Button variant="destructive" onClick={enviar} disabled={cancelando}>
            {cancelando ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
            Cancelar serviço
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
