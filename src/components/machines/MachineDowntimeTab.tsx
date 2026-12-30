import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Play, Square, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { useMachineDowntime, type DowntimeType } from '@/features/production/hooks/useMachineDowntime';

const TIPOS: Array<{ value: DowntimeType; label: string }> = [
  { value: 'setup', label: 'Setup' },
  { value: 'maintenance', label: 'Manutencao' },
  { value: 'breakdown', label: 'Quebra' },
  { value: 'idle', label: 'Ociosidade' },
  { value: 'other', label: 'Outro' },
];

const ROTULO_TIPO = Object.fromEntries(TIPOS.map((t) => [t.value, t.label])) as Record<string,string>;

const duracaoMinutos = (inicio: string, fim?: string | null) =>
  Math.max(0, Math.round((new Date(fim ?? Date.now()).getTime() - new Date(inicio).getTime()) / 60000));

/**
 * Aba "Paradas" do perfil da maquina. O hook useMachineDowntime existia com
 * leitura e mutacoes completas, mas nenhuma tela o consumia - as paradas eram
 * gravadas por fora e nunca apareciam para o operador.
 */
export function MachineDowntimeTab({ machineId }: { machineId: string }) {
  const { downtimes, isLoading, startDowntime, endDowntime } = useMachineDowntime(machineId);
  const [tipo, setTipo] = useState<DowntimeType>('breakdown');

  const paradas = downtimes ?? [];
  const aberta = paradas.find((d) => !d.end_time);
  const totalMinutos = paradas.reduce((acc, d) => acc + duracaoMinutos(d.start_time, d.end_time), 0);

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando paradas...</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-44">
          <Select value={tipo} onValueChange={(v) => setTipo(v as DowntimeType)} disabled={Boolean(aberta)}>
            <SelectTrigger aria-label="Tipo da parada"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TIPOS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {aberta ? (
          <Button size="sm" onClick={() => endDowntime({ id: aberta.id, endTime: new Date().toISOString() })}>
            <Square className="h-4 w-4 mr-2" />
            Encerrar parada
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={() => startDowntime({ machine_id: machineId, downtime_type: tipo, start_time: new Date().toISOString() })}
          >
            <Play className="h-4 w-4 mr-2" />
            Registrar parada
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          Tempo total parado: <strong>{totalMinutos} min</strong>
        </span>
      </div>

      {paradas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma parada registrada para esta maquina.</p>
      ) : (
        <div className="space-y-2">
          {paradas.map((d) => (
            <Card key={d.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <Badge variant={d.end_time ? 'secondary' : 'destructive'}>
                    {ROTULO_TIPO[d.downtime_type] ?? d.downtime_type}
                  </Badge>
                  <span className="text-sm">
                    {format(new Date(d.start_time), 'dd/MM/yyyy HH:mm')}
                    {d.end_time ? ` - ${format(new Date(d.end_time), 'HH:mm')}` : ' - em andamento'}
                  </span>
                </div>
                <span className="text-xs font-medium">{duracaoMinutos(d.start_time, d.end_time)} min</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
