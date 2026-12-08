import { useState } from 'react';
import { format, formatDistanceStrict } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Plus, Square, Loader2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMachineDowntime, type DowntimeType } from '@/features/production';

const TYPE_LABEL: Record<DowntimeType, string> = {
  setup: 'Setup',
  maintenance: 'Manutenção',
  breakdown: 'Quebra',
  idle: 'Ociosa',
  other: 'Outra',
};

const TYPE_CLASS: Record<DowntimeType, string> = {
  setup: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
  maintenance: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
  breakdown: 'bg-destructive/10 text-destructive border-destructive/30',
  idle: 'bg-muted text-muted-foreground border-border',
  other: 'bg-muted text-muted-foreground border-border',
};

/** Aba de paradas da maquina: registra e encerra, com duracao por registro. */
export function MachineDowntimeTab({ machineId }: { machineId: string }) {
  const { downtimes, isLoading, startDowntime, endDowntime } = useMachineDowntime(machineId);
  const [downtimeType, setDowntimeType] = useState<DowntimeType>('setup');
  const [reason, setReason] = useState('');

  const handleStart = () => {
    startDowntime(
      {
        machine_id: machineId,
        downtime_type: downtimeType,
        start_time: new Date().toISOString(),
        reason: reason.trim() || null,
      },
      { onSuccess: () => setReason('') }
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-[160px_1fr_auto] sm:items-end">
        <div className="space-y-1">
          <Label htmlFor="downtime-type" className="text-xs">Motivo</Label>
          <Select value={downtimeType} onValueChange={(v) => setDowntimeType(v as DowntimeType)}>
            <SelectTrigger id="downtime-type" className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(TYPE_LABEL) as DowntimeType[]).map((t) => (
                <SelectItem key={t} value={t}>{TYPE_LABEL[t]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="downtime-reason" className="text-xs">Observação</Label>
          <Input
            id="downtime-reason"
            className="h-9"
            value={reason}
            placeholder="Opcional"
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <Button size="sm" className="h-9" onClick={handleStart}>
          <Plus className="mr-1 h-4 w-4" /> Registrar parada
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-8 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando paradas...
        </div>
      ) : !downtimes?.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Nenhuma parada registrada para esta máquina.
        </p>
      ) : (
        <ul className="divide-y divide-border/50 rounded-lg border border-border/50">
          {downtimes.map((d) => {
            const running = !d.end_time;
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <Badge variant="outline" className={TYPE_CLASS[d.downtime_type as DowntimeType] ?? TYPE_CLASS.other}>
                  {TYPE_LABEL[d.downtime_type as DowntimeType] ?? d.downtime_type}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {format(new Date(d.start_time), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                </span>
                <span className="flex-1 text-xs text-muted-foreground truncate">{d.reason ?? ''}</span>
                <span className="flex items-center gap-1 text-xs font-medium">
                  <Clock className="h-3 w-3" />
                  {running
                    ? 'em andamento'
                    : formatDistanceStrict(new Date(d.end_time as string), new Date(d.start_time), { locale: ptBR })}
                </span>
                {running && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => endDowntime({ id: d.id, endTime: new Date().toISOString() })}
                  >
                    <Square className="mr-1 h-3 w-3" /> Encerrar
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
