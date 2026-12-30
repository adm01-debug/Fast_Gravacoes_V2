import { useState, useId } from 'react';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Activity, Thermometer, Zap, Gauge, Plus } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, Tooltip } from '@/lib/recharts';
import {
  useSensorReadings,
  useSensorReadingMutations,
  ROTULO_ORIGEM,
  type SensorSource,
} from '../hooks/useSensorReadings';

interface VirtualSensorPanelProps {
  machineId: string;
}

const formatarHora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const FORM_VAZIO = {
  vibration: '',
  temperature: '',
  power_w: '',
  speed_rpm: '',
  source: 'manual' as SensorSource,
  notes: '',
};

const numero = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

/**
 * Formulário de registro manual de leitura (enquanto não existe gateway/MQTT).
 * Fica em componente próprio para a mutação só ser montada com o formulário aberto.
 */
function FormularioLeitura({ machineId, onSaved }: { machineId: string; onSaved: () => void }) {
  const campoUid = useId();
  const { adicionar, isSaving } = useSensorReadingMutations(machineId);
  const [form, setForm] = useState(FORM_VAZIO);

  const valores = [numero(form.vibration), numero(form.temperature), numero(form.power_w), numero(form.speed_rpm)];
  // Número digitado errado (NaN) ou formulário sem nenhum valor não vira linha no banco.
  const invalido = valores.some((v) => v !== null && !Number.isFinite(v)) || valores.every((v) => v === null);

  const registrar = async () => {
    await adicionar.mutateAsync({
      machine_id: machineId,
      vibration: valores[0],
      temperature: valores[1],
      power_w: valores[2],
      speed_rpm: valores[3],
      source: form.source,
      notes: form.notes.trim() === '' ? null : form.notes.trim(),
    });
    setForm(FORM_VAZIO);
    onSaved();
  };

  return (
    <CardContent className="border-b border-border/50 pt-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <div className="space-y-1">
          <Label htmlFor={`${campoUid}-vibracao`} className="text-[11px]">Vibração (mm/s)</Label>
          <Input id={`${campoUid}-vibracao`} className="h-8" inputMode="decimal" value={form.vibration}
            onChange={(e) => setForm((f) => ({ ...f, vibration: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${campoUid}-temperatura`} className="text-[11px]">Temperatura (°C)</Label>
          <Input id={`${campoUid}-temperatura`} className="h-8" inputMode="decimal" value={form.temperature}
            onChange={(e) => setForm((f) => ({ ...f, temperature: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${campoUid}-potencia`} className="text-[11px]">Potência (W)</Label>
          <Input id={`${campoUid}-potencia`} className="h-8" inputMode="decimal" value={form.power_w}
            onChange={(e) => setForm((f) => ({ ...f, power_w: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${campoUid}-velocidade`} className="text-[11px]">Rotação (rpm)</Label>
          <Input id={`${campoUid}-velocidade`} className="h-8" inputMode="decimal" value={form.speed_rpm}
            onChange={(e) => setForm((f) => ({ ...f, speed_rpm: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${campoUid}-origem`} className="text-[11px]">Origem</Label>
          <Select value={form.source} onValueChange={(v) => setForm((f) => ({ ...f, source: v as SensorSource }))}>
            <SelectTrigger id={`${campoUid}-origem`} className="h-8" aria-label="Origem da leitura"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="manual">Manual (operador)</SelectItem>
              <SelectItem value="sensor">Sensor / gateway</SelectItem>
              <SelectItem value="simulado">Simulado (protótipo)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label htmlFor={`${campoUid}-observacao`} className="text-[11px]">Observação</Label>
          <Input id={`${campoUid}-observacao`} className="h-8" value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
        </div>
        <div className="flex items-end">
          <Button size="sm" className="h-8 w-full" onClick={() => void registrar()} disabled={isSaving || invalido}>
            {isSaving ? 'Salvando...' : 'Salvar leitura'}
          </Button>
        </div>
      </div>
    </CardContent>
  );
}

/**
 * G21/A.9.91 — o painel lia Math.random() a cada 2 s e nenhum numero vinha de
 * medicao: toda maquina mostrava a mesma telemetria "ao vivo", e nada ficava
 * gravado. A migration 20261207290000 criou `maintenance_sensor_readings` para
 * isto; este componente le a tabela e o operador registra a leitura a mao
 * enquanto nao existe gateway/MQTT.
 *
 * Regra: nenhum valor e inventado. Sem leitura para a maquina, a tela diz que
 * nao ha leitura — nao desenha numero nem grafico. A origem da ultima leitura
 * (sensor / registro manual / simulado) aparece no cabecalho, porque o proprio
 * COMMENT da tabela manda nunca apresentar `source=simulado` como sensor.
 */
export function VirtualSensorPanel({ machineId }: VirtualSensorPanelProps) {
  const [formAberto, setFormAberto] = useState(false);
  const { data: readings = [], isLoading, isError, error } = useSensorReadings({
    machineId,
    limit: 20,
    enabled: Boolean(machineId),
  });

  const ultima = readings.length > 0 ? readings[readings.length - 1] : null;
  const serie = readings.map((r) => ({
    time: formatarHora(r.recorded_at),
    rotulo: format(new Date(r.recorded_at), 'dd/MM HH:mm'),
    vibration: r.vibration ?? null,
    temperature: r.temperature ?? null,
  }));
  const serieTemSimulada = readings.some((r) => r.source === 'simulado');

  const valor = (v: number | null | undefined, casas: number, unidade: string) =>
    v === null || v === undefined ? '—' : `${Number(v).toFixed(casas)} ${unidade}`;

  return (
    <Card className="glass-card overflow-hidden hover:shadow-glow-primary transition-all duration-500">
      <CardHeader className="pb-2 border-b border-border/50">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm text-title flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Telemetria da Máquina
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className={`h-2 w-2 rounded-full ${ultima ? (ultima.source === 'simulado' ? 'bg-warning' : 'bg-success') : 'bg-muted-foreground'}`} />
            <span className="text-[10px] font-medium text-muted-foreground uppercase">
              {ultima ? `${ROTULO_ORIGEM[ultima.source] ?? ultima.source} · ${formatarHora(ultima.recorded_at)}` : 'Sem leitura'}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-[11px]"
              onClick={() => setFormAberto((v) => !v)}
              disabled={!machineId}
              aria-label="Registrar leitura"
              aria-expanded={formAberto}
            >
              <Plus className="h-3 w-3" />
              Registrar
            </Button>
          </div>
        </div>
      </CardHeader>

      {formAberto && <FormularioLeitura machineId={machineId} onSaved={() => setFormAberto(false)} />}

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
            <p className="text-[11px] text-muted-foreground">
              Os valores aparecem aqui quando houver registro em <code>maintenance_sensor_readings</code>
              {' '}(sensor, ou leitura anotada pelo operador). Não há sensor conectado: use Registrar para
              anotar a leitura medida no equipamento.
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
              <p className="px-4 py-2 text-[11px] text-muted-foreground border-b border-border/50">
                Observação da última leitura: {ultima.notes}
              </p>
            )}

            {serieTemSimulada && ultima.source !== 'simulado' && (
              <p className="px-4 py-2 text-[11px] text-warning border-b border-border/50">
                O gráfico inclui leitura simulada (protótipo).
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
                    labelFormatter={(_v, payload) => payload?.[0]?.payload?.rotulo ?? ''}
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

            {/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
            <details className="m-3 rounded-lg border border-primary/10 bg-background/40">
              <summary className="cursor-pointer px-3 py-2 text-[11px] font-black uppercase tracking-widest text-muted-foreground">
                Ver dados em tabela
              </summary>
              <div className="overflow-x-auto px-3 pb-3">
                <table className="w-full text-[11px]">
                  <caption className="sr-only">Leituras do sensor virtual</caption>
                  <thead>
                    <tr className="text-left text-muted-foreground uppercase">
                      <th scope="col" className="py-1">Leitura</th>
                      <th scope="col" className="py-1 text-right">Vibração</th>
                      <th scope="col" className="py-1 text-right">Temperatura</th>
                    </tr>
                  </thead>
                  <tbody>
                    {serie.map((d, i) => (
                      <tr key={`tab-${i}`} className="border-t border-white/5">
                        <th scope="row" className="py-1 text-left font-bold">{d.rotulo}</th>
                        <td className="py-1 text-right">{d.vibration ?? '-'}</td>
                        <td className="py-1 text-right">{d.temperature ?? '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  );
}
