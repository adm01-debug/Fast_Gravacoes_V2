import { useState, useId } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Activity, Thermometer, Zap, Gauge, Plus } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, Tooltip } from '@/lib/recharts';
import {
  ultimaLeitura,
  useSensorReadings,
  useSensorReadingMutations,
  type SensorSource,
} from '../hooks/useSensorReadings';
import { format } from 'date-fns';

interface VirtualSensorPanelProps {
  machineId: string;
}

// G21/A.9.91 — antes este painel desenhava Math.random() a cada 2 s e nada era
// gravado: nenhuma leitura, nenhum historico. Agora ele le
// maintenance_sensor_readings e o operador registra a leitura a mao enquanto
// nao existe gateway/MQTT. O que e simulacao aparece dito como simulacao.
export function VirtualSensorPanel({ machineId }: VirtualSensorPanelProps) {
  const campoUid = useId();
  const { data: leituras = [], isLoading } = useSensorReadings(machineId);
  const { adicionar, isSaving } = useSensorReadingMutations(machineId);
  const [formAberto, setFormAberto] = useState(false);
  const [form, setForm] = useState({
    vibration: '',
    temperature: '',
    power_w: '',
    speed_rpm: '',
    source: 'manual' as SensorSource,
    notes: '',
  });

  const atual = ultimaLeitura(leituras);
  const serie = leituras.map((l, i) => ({
    time: i,
    rotulo: format(new Date(l.recorded_at), 'dd/MM HH:mm'),
    vibration: l.vibration ?? undefined,
    temperature: l.temperature ?? undefined,
  }));
  const temSimulacao = leituras.some((l) => l.source === 'simulado');

  const numero = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

  const registrar = async () => {
    await adicionar.mutateAsync({
      machine_id: machineId,
      vibration: numero(form.vibration),
      temperature: numero(form.temperature),
      power_w: numero(form.power_w),
      speed_rpm: numero(form.speed_rpm),
      source: form.source,
      notes: form.notes.trim() === '' ? null : form.notes.trim(),
    });
    setForm({ vibration: '', temperature: '', power_w: '', speed_rpm: '', source: 'manual', notes: '' });
    setFormAberto(false);
  };

  const cartao = (rotulo: string, valor: string, Icone: typeof Activity, cor: string) => (
    <div className="p-4 flex flex-col items-center border-r border-border/50 last:border-r-0">
      <Icone className={`h-4 w-4 mb-1 ${cor}`} />
      <span className="text-[10px] text-muted-foreground uppercase">{rotulo}</span>
      <span className="text-xl font-bold text-title">{valor}</span>
    </div>
  );

  return (
    <Card className="glass-card overflow-hidden hover:shadow-glow-primary transition-all duration-500">
      <CardHeader className="pb-2 border-b border-border/50 bg-secondary/10">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm text-title flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Telemetria da Máquina
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className={`h-2 w-2 rounded-full ${temSimulacao ? 'bg-warning' : leituras.length > 0 ? 'bg-success' : 'bg-muted-foreground'}`} />
            <span className="text-[10px] font-medium text-muted-foreground uppercase">
              {temSimulacao ? 'Inclui leitura simulada' : leituras.length > 0 ? 'Leitura registrada' : 'Sem leitura'}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-[11px]"
              onClick={() => setFormAberto((v) => !v)}
              disabled={!machineId}
              aria-label="Registrar leitura"
            >
              <Plus className="h-3 w-3" />
              Registrar
            </Button>
          </div>
        </div>
      </CardHeader>

      {formAberto && (
        <CardContent className="border-b border-border/50 pt-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <div className="space-y-1">
              <Label htmlFor="leitura-vibracao" className="text-[10px]">Vibração (mm/s)</Label>
              <Input id="leitura-vibracao" className="h-8" inputMode="decimal" value={form.vibration}
                onChange={(e) => setForm((f) => ({ ...f, vibration: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="leitura-temperatura" className="text-[10px]">Temperatura (°C)</Label>
              <Input id="leitura-temperatura" className="h-8" inputMode="decimal" value={form.temperature}
                onChange={(e) => setForm((f) => ({ ...f, temperature: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="leitura-potencia" className="text-[10px]">Potência (W)</Label>
              <Input id="leitura-potencia" className="h-8" inputMode="decimal" value={form.power_w}
                onChange={(e) => setForm((f) => ({ ...f, power_w: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="leitura-velocidade" className="text-[10px]">Velocidade (rpm)</Label>
              <Input id="leitura-velocidade" className="h-8" inputMode="decimal" value={form.speed_rpm}
                onChange={(e) => setForm((f) => ({ ...f, speed_rpm: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${campoUid}-1`} className="text-[10px]">Origem</Label>
              <Select value={form.source} onValueChange={(v) => setForm((f) => ({ ...f, source: v as SensorSource }))}>
                <SelectTrigger id={`${campoUid}-1`} className="h-8" aria-label="Origem da leitura"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Manual (operador)</SelectItem>
                  <SelectItem value="sensor">Sensor / gateway</SelectItem>
                  <SelectItem value="simulado">Simulado (protótipo)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label htmlFor="leitura-observacao" className="text-[10px]">Observação</Label>
              <Input id="leitura-observacao" className="h-8" value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
            <div className="flex items-end">
              <Button size="sm" className="h-8 w-full" onClick={() => void registrar()} disabled={isSaving}>
                {isSaving ? 'Salvando...' : 'Salvar leitura'}
              </Button>
            </div>
          </div>
        </CardContent>
      )}

      <CardContent className="p-0">
        <div className="grid grid-cols-2 md:grid-cols-4 border-b border-border/50">
          {cartao('Vibração', atual.vibration === null ? '—' : `${atual.vibration.toFixed(2)} mm/s`, Activity, 'text-blue-500')}
          {cartao('Temp', atual.temperature === null ? '—' : `${atual.temperature.toFixed(1)}°C`, Thermometer, 'text-warning')}
          {cartao('Potência', atual.power_w === null ? '—' : `${atual.power_w.toFixed(0)} W`, Zap, 'text-yellow-500')}
          {cartao('Velocidade', atual.speed_rpm === null ? '—' : `${atual.speed_rpm.toFixed(0)} rpm`, Gauge, 'text-primary')}
        </div>

        <div className="h-40 w-full pt-4">
          {leituras.length < 2 ? (
            <div className="h-full flex items-center justify-center px-6 text-center">
              <p className="text-[11px] text-muted-foreground">
                {isLoading
                  ? 'Carregando leituras...'
                  : 'Sem leituras desta máquina. Não há sensor conectado — registre a leitura medida no equipamento.'}
              </p>
            </div>
          ) : (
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
                <Area type="monotone" dataKey="vibration" name="Vibração" stroke="#3b82f6" fillOpacity={1} fill="url(#colorVib)" isAnimationActive={false} connectNulls />
                <Area type="monotone" dataKey="temperature" name="Temperatura" stroke="#f59e0b" fillOpacity={1} fill="url(#colorTemp)" isAnimationActive={false} connectNulls />
              </AreaChart>
            </ResponsiveContainer>
          )}
        {/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
        <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
          <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Ver dados em tabela
          </summary>
          <div className="overflow-x-auto px-3 pb-3">
            <table className="w-full text-[10px]">
              <thead>
                <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Leitura</th><th scope="col" className="py-1 text-right">Vibração</th><th scope="col" className="py-1 text-right">Temperatura</th></tr>
              </thead>
              <tbody>
            {(serie || []).map((d, i) => (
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
        </div>
      </CardContent>
    </Card>
  );
}