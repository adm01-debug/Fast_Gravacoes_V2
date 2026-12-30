import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity, Thermometer, Zap, Gauge } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, Tooltip } from '@/lib/recharts';
import { useSensorReadings, ROTULO_ORIGEM } from '../hooks/useSensorReadings';

interface VirtualSensorPanelProps {
  machineId: string;
}

const formatarHora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/**
 * G21/A.9.91 — o painel lia Math.random() a cada 2 s e nenhum numero vinha de
 * medicao: toda maquina mostrava a mesma telemetria "ao vivo", e nada ficava
 * gravado. A migration 20261207290000 criou `maintenance_sensor_readings` para
 * isto; faltava o lado da tela, que e o que este componente passa a fazer.
 *
 * Regra: nenhum valor e inventado. Sem leitura para a maquina, a tela diz que
 * nao ha leitura — nao desenha numero nem grafico. A origem da ultima leitura
 * (sensor / registro manual / simulado) aparece no cabecalho, porque o proprio
 * COMMENT da tabela manda nunca apresentar `source=simulado` como sensor.
 */
export function VirtualSensorPanel({ machineId }: VirtualSensorPanelProps) {
  const { data: readings = [], isLoading, isError, error } = useSensorReadings({
    machineId,
    limit: 20,
    enabled: Boolean(machineId),
  });

  const ultima = readings.length > 0 ? readings[readings.length - 1] : null;
  const serie = readings.map((r) => ({
    time: formatarHora(r.recorded_at),
    vibration: r.vibration ?? null,
    temperature: r.temperature ?? null,
  }));

  const valor = (v: number | null | undefined, casas: number, unidade: string) =>
    v === null || v === undefined ? '—' : `${Number(v).toFixed(casas)} ${unidade}`;

  return (
    <Card className="glass-card overflow-hidden hover:shadow-glow-primary transition-all duration-500">
      <CardHeader className="pb-2 border-b border-border/50 bg-secondary/10">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm text-title flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Telemetria da Máquina
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className={ultima ? 'h-2 w-2 rounded-full bg-success' : 'h-2 w-2 rounded-full bg-muted-foreground' } />
            <span className="text-[10px] font-medium text-muted-foreground uppercase">
              {ultima ? `${ROTULO_ORIGEM[ultima.source] ?? ultima.source} · ${formatarHora(ultima.recorded_at)}` : 'Sem leitura'}
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isError ? (
          <p className="p-6 text-xs text-destructive text-center">
            Não foi possível ler a telemetria desta máquina
            {error instanceof Error && error.message ? `: ${error.message}` : '.'}
          </p>
        ) : isLoading ? (
          <p className="p-6 text-xs text-muted-foreground text-center">Carregando leituras…</p>
        ) : !ultima ? (
          <div className="p-6 text-center space-y-1">
            <p className="text-xs font-medium text-foreground">Nenhuma leitura registrada para esta máquina</p>
            <p className="text-[10px] text-muted-foreground">
              Os valores aparecem aqui quando houver registro em <code>maintenance_sensor_readings</code>
              {' '}(sensor, ou leitura anotada pelo operador).
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 border-b border-border/50">
              <div className="p-4 border-r border-border/50 flex flex-col items-center">
                <Activity className="h-4 w-4 text-blue-500 mb-1" />
                <span className="text-[10px] text-muted-foreground uppercase">Vibração</span>
                <span className="text-xl font-bold text-title">{valor(ultima.vibration, 2, 'mm/s')}</span>
              </div>
              <div className="p-4 border-r border-border/50 flex flex-col items-center">
                <Thermometer className="h-4 w-4 text-warning mb-1" />
                <span className="text-[10px] text-muted-foreground uppercase">Temp</span>
                <span className="text-xl font-bold text-title">{valor(ultima.temperature, 1, '°C')}</span>
              </div>
              <div className="p-4 border-r border-border/50 flex flex-col items-center">
                <Zap className="h-4 w-4 text-yellow-500 mb-1" />
                <span className="text-[10px] text-muted-foreground uppercase">Potência</span>
                <span className="text-xl font-bold text-title">{valor(ultima.power_w, 0, 'W')}</span>
              </div>
              <div className="p-4 flex flex-col items-center">
                <Gauge className="h-4 w-4 text-primary mb-1" />
                <span className="text-[10px] text-muted-foreground uppercase">Rotação</span>
                <span className="text-xl font-bold text-title">{valor(ultima.speed_rpm, 0, 'rpm')}</span>
              </div>
            </div>

            {ultima.notes && (
              <p className="px-4 py-2 text-[10px] text-muted-foreground border-b border-border/50">
                Observação da última leitura: {ultima.notes}
              </p>
            )}

            <div className="h-40 w-full pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={serie}>
                  <defs>
                    <linearGradient id="colorVib" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <Tooltip
                    contentStyle={{ backgroundColor: 'hsl(var(--background))', borderColor: 'hsl(var(--border))', fontSize: '10px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="vibration"
                    name="Vibração (mm/s)"
                    stroke="#3b82f6"
                    fillOpacity={1}
                    fill="url(#colorVib)"
                    connectNulls
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="temperature"
                    name="Temperatura (°C)"
                    stroke="#f59e0b"
                    fillOpacity={1}
                    fill="url(#colorTemp)"
                    connectNulls
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
