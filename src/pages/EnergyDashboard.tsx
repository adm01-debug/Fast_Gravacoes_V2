import { useState, useId } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FavoriteButton, FavoritesDropdown } from '@/components/navigation/FavoritesManager';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { useEnergy } from '@/features/analytics/hooks/useEnergy';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { BatteryCharging, Zap, TrendingUp, TrendingDown, DollarSign, Gauge, Plus, Command, Leaf, Factory, Pencil, Trash2, Target } from 'lucide-react';
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { useConfirmation } from '@/contexts/ConfirmationContext';
import { AIEnergyAdvisor } from '@/features/analytics/components/energy/AIEnergyAdvisor';
import { EnergyChartTabs } from '@/features/analytics/components/energy/EnergyChartTabs';
import { formatarMoeda } from "@/lib/format";
import { formatarNumero } from '@/lib/format';


export default function EnergyDashboard() {
  const campoUid = useId();
  const navigate = useNavigate();
  // A.18.41: saiu do `window.confirm` — mesmo diálogo do restante do sistema.
  const { confirm } = useConfirmation();
  const [dateRange, setDateRange] = useState({ start: startOfMonth(new Date()), end: endOfMonth(new Date()) });
  const [isAddingConsumption, setIsAddingConsumption] = useState(false);
  const [newConsumption, setNewConsumption] = useState({ machine_id: '', consumption_kwh: '', power_factor: '', peak_demand_kw: '' });

  const { consumption, targets, stats, isLoading, hasError, addConsumption, updateConsumption, deleteConsumption, createTarget, updateTarget, deleteTarget, alerts, resolveAlert } = useEnergy(dateRange);
  // A.9.10/A.9.57: leitura e meta agora são editáveis pela tela.
  const [leituraEmEdicao, setLeituraEmEdicao] = useState<{ id: string; consumption_kwh: string; power_factor: string; peak_demand_kw: string; notes: string } | null>(null);
  const [isMetaAberta, setIsMetaAberta] = useState(false);
  // A.9.10: meta errada so podia ser convivida?; agora abre o mesmo dialogo em
  // modo edicao (id preenchido) e pode ser excluida.
  const [metaEmEdicao, setMetaEmEdicao] = useState<{ id: string; machine_id: string; target_type: string; target_value: string; period_start: string; period_end: string } | null>(null);
  const [novaMeta, setNovaMeta] = useState({ machine_id: 'all', target_type: 'consumption', target_value: '', period_start: format(startOfMonth(new Date()), 'yyyy-MM-dd'), period_end: format(endOfMonth(new Date()), 'yyyy-MM-dd') });

  const { data: machines } = useQuery({
    queryKey: ['machines-active'],
    queryFn: async () => { const { data } = await supabase.from('machines').select('id, name, code').eq('is_active', true); return data || []; },
  });

  const handleAddConsumption = async () => {
    if (!newConsumption.machine_id || !newConsumption.consumption_kwh) { toast.error('Preencha os campos obrigatórios'); return; }
    await addConsumption.mutateAsync({
      machine_id: newConsumption.machine_id, consumption_kwh: parseFloat(newConsumption.consumption_kwh),
      power_factor: newConsumption.power_factor ? parseFloat(newConsumption.power_factor) : undefined,
      peak_demand_kw: newConsumption.peak_demand_kw ? parseFloat(newConsumption.peak_demand_kw) : undefined,
      reading_type: 'manual',
    });
    toast.success('Leitura registrada com sucesso');
    setIsAddingConsumption(false);
    setNewConsumption({ machine_id: '', consumption_kwh: '', power_factor: '', peak_demand_kw: '' });
  };

  const abrirEdicao = (c: typeof consumption[number]) => setLeituraEmEdicao({
    id: c.id,
    consumption_kwh: String(c.consumption_kwh ?? ''),
    power_factor: c.power_factor != null ? String(c.power_factor) : '',
    peak_demand_kw: c.peak_demand_kw != null ? String(c.peak_demand_kw) : '',
    notes: c.notes ?? '',
  });

  const salvarEdicao = async () => {
    if (!leituraEmEdicao) return;
    const consumo = parseFloat(leituraEmEdicao.consumption_kwh);
    if (!Number.isFinite(consumo) || consumo <= 0) { toast.error('Informe um consumo em kWh maior que zero'); return; }
    await updateConsumption.mutateAsync({
      id: leituraEmEdicao.id,
      consumption_kwh: consumo,
      power_factor: leituraEmEdicao.power_factor ? parseFloat(leituraEmEdicao.power_factor) : null,
      peak_demand_kw: leituraEmEdicao.peak_demand_kw ? parseFloat(leituraEmEdicao.peak_demand_kw) : null,
      notes: leituraEmEdicao.notes.trim() || null,
    });
    toast.success('Leitura corrigida');
    setLeituraEmEdicao(null);
  };

  const excluirLeitura = async (id: string) => {
    const ok = await confirm({
      title: 'Excluir esta leitura de energia?',
      description: 'Ela sai do consumo e do custo do mês.',
      confirmLabel: 'Excluir',
      variant: 'destructive',
    });
    if (!ok) return;
    await deleteConsumption.mutateAsync(id);
    toast.success('Leitura excluída');
  };

  const salvarMeta = async () => {
    const valor = parseFloat(novaMeta.target_value);
    if (!Number.isFinite(valor) || valor <= 0) { toast.error('Informe o valor da meta'); return; }
    if (novaMeta.period_end < novaMeta.period_start) { toast.error('O fim do periodo nao pode ser antes do inicio'); return; }
    if (metaEmEdicao) {
      await updateTarget.mutateAsync({
        id: metaEmEdicao.id,
        machine_id: novaMeta.machine_id === 'all' ? null : novaMeta.machine_id,
        target_type: novaMeta.target_type,
        target_value: valor,
        period_start: novaMeta.period_start,
        period_end: novaMeta.period_end,
      });
      toast.success('Meta de energia atualizada');
      setMetaEmEdicao(null);
      setIsMetaAberta(false);
      return;
    }
    await createTarget.mutateAsync({
      machine_id: novaMeta.machine_id === 'all' ? null : novaMeta.machine_id,
      technique_id: null,
      target_type: novaMeta.target_type,
      target_value: valor,
      period_start: novaMeta.period_start,
      period_end: novaMeta.period_end,
      is_active: true,
    });
    toast.success('Meta de energia cadastrada');
    setIsMetaAberta(false);
    setNovaMeta((prev) => ({ ...prev, target_value: '' }));
  };

  const abrirMeta = (machine_id: string, target_type: string, target_value: string, period_start: string, period_end: string) => {
    setMetaEmEdicao(null);
    setNovaMeta({ machine_id, target_type, target_value, period_start, period_end });
    setIsMetaAberta(true);
  };

  const editarMeta = (t: typeof targets[number]) => {
    setMetaEmEdicao({ id: t.id, machine_id: t.machine_id ?? 'all', target_type: t.target_type, target_value: String(t.target_value ?? ''), period_start: t.period_start, period_end: t.period_end });
    setNovaMeta({
      machine_id: t.machine_id ?? 'all',
      target_type: t.target_type,
      target_value: String(t.target_value ?? ''),
      period_start: t.period_start,
      period_end: t.period_end,
    });
    setIsMetaAberta(true);
  };

  const excluirMeta = async (id: string) => {
    const ok = await confirm({
      title: 'Excluir esta meta de energia?',
      description: 'O periodo deixa de ter meta e deixa de gerar alerta de estouro.',
      confirmLabel: 'Excluir',
      variant: 'destructive',
    });
    if (!ok) return;
    await deleteTarget.mutateAsync(id);
    toast.success('Meta de energia excluida');
  };

  if (isLoading) {
    return (<MainLayout><div className="p-6 space-y-6"><Skeleton className="h-10 w-64" /><div className="grid grid-cols-1 md:grid-cols-4 gap-4">{[1,2,3,4].map(i => <Skeleton key={i} className="h-32" />)}</div><Skeleton className="h-96" /></div></MainLayout>);
  }

  // A1167: falha de leitura de consumo/energia aparecia como "zero kWh", que o
  // gestor leria como economia. O proprio hook expoe hasError para isso.
  if (hasError) {
    return (
      <MainLayout>
        <div className="p-8">
          <EmptyState
            variant="error"
            title="Não foi possível carregar os indicadores de energia"
            description="A leitura do consumo falhou, então os números não representam o consumo real. Nada foi alterado: tente novamente para recarregar."
            action={{ label: 'Tentar novamente', onClick: () => window.location.reload() }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in-up">
        <Breadcrumbs />
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl text-title font-black tracking-tighter">
                <span className="gradient-text animate-pulse-glow">Energia</span>
              </h1>
              <FavoriteButton path="/energy" name="Energia" />
            </div>
            <p className="text-muted-foreground mt-1">Gestão energética avançada e monitoramento de pegada de carbono</p>
            <p className="text-muted-foreground">{format(dateRange.start, "MMMM 'de' yyyy", { locale: ptBR })}</p>
          </div>
          <div className="flex items-center gap-2">
            <FavoritesDropdown onNavigate={(url) => navigate(url)} />
            <Badge variant="outline" className="gap-1 text-xs hidden sm:flex"><Command className="h-3 w-3" />K para buscar</Badge>
            <Button variant="outline" onClick={() => setDateRange({ start: startOfMonth(subMonths(dateRange.start, 1)), end: endOfMonth(subMonths(dateRange.start, 1)) })}>Mês Anterior</Button>
            <Dialog open={isMetaAberta} onOpenChange={(open) => { setIsMetaAberta(open); if (!open) setMetaEmEdicao(null); }}>
              <DialogTrigger asChild>
                <Button variant="outline" onClick={() => abrirMeta('all', 'consumption', '', format(startOfMonth(new Date()), 'yyyy-MM-dd'), format(endOfMonth(new Date()), 'yyyy-MM-dd'))}>
                  <Target className="h-4 w-4 mr-2" />Meta
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>{metaEmEdicao ? 'Editar Meta de Energia' : 'Cadastrar Meta de Energia'}</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor={`${campoUid}-1`}>Máquina</Label>
                    <Select value={novaMeta.machine_id} onValueChange={(v) => setNovaMeta(prev => ({ ...prev, machine_id: v }))}>
                      <SelectTrigger id={`${campoUid}-1`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Fábrica inteira</SelectItem>
                        {machines?.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor={`${campoUid}-2`}>Tipo de meta</Label>
                      <Select value={novaMeta.target_type} onValueChange={(v) => setNovaMeta(prev => ({ ...prev, target_type: v }))}>
                        <SelectTrigger id={`${campoUid}-2`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="consumption">Consumo (kWh)</SelectItem>
                          <SelectItem value="cost">Custo (R$)</SelectItem>
                          <SelectItem value="power_factor">Fator de potência</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`${campoUid}-3`}>Valor da meta *</Label>
                      <Input id={`${campoUid}-3`} type="number" step="0.01" value={novaMeta.target_value} onChange={(e) => setNovaMeta(prev => ({ ...prev, target_value: e.target.value }))} placeholder="Ex: 8500" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2"><Label htmlFor={`${campoUid}-4`}>Início</Label><Input id={`${campoUid}-4`} type="date" value={novaMeta.period_start} onChange={(e) => setNovaMeta(prev => ({ ...prev, period_start: e.target.value }))} /></div>
                    <div className="space-y-2"><Label htmlFor={`${campoUid}-5`}>Fim</Label><Input id={`${campoUid}-5`} type="date" value={novaMeta.period_end} onChange={(e) => setNovaMeta(prev => ({ ...prev, period_end: e.target.value }))} /></div>
                  </div>
                  <Button onClick={salvarMeta} className="w-full gradient-primary" disabled={createTarget.isPending || updateTarget.isPending}>
                    {metaEmEdicao
                      ? (updateTarget.isPending ? 'Salvando...' : 'Salvar Alteracoes')
                      : (createTarget.isPending ? 'Salvando...' : 'Cadastrar Meta')}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={isAddingConsumption} onOpenChange={setIsAddingConsumption}>
              <DialogTrigger asChild><Button className="gradient-primary"><Plus className="h-4 w-4 mr-2" />Nova Leitura</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Registrar Leitura de Energia</DialogTitle></DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor={`${campoUid}-6`}>Máquina *</Label>
                    <Select value={newConsumption.machine_id} onValueChange={(v) => setNewConsumption(prev => ({ ...prev, machine_id: v }))}>
                      <SelectTrigger id={`${campoUid}-6`}><SelectValue placeholder="Selecione a máquina" /></SelectTrigger>
                      <SelectContent>{machines?.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2"><Label htmlFor={`${campoUid}-7`}>Consumo (kWh) *</Label><Input id={`${campoUid}-7`} type="number" step="0.01" value={newConsumption.consumption_kwh} onChange={(e) => setNewConsumption(prev => ({ ...prev, consumption_kwh: e.target.value }))} placeholder="Ex: 125.50" /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2"><Label htmlFor={`${campoUid}-8`}>Fator de Potência</Label><Input id={`${campoUid}-8`} type="number" step="0.01" max="1" value={newConsumption.power_factor} onChange={(e) => setNewConsumption(prev => ({ ...prev, power_factor: e.target.value }))} placeholder="Ex: 0.92" /></div>
                    <div className="space-y-2"><Label htmlFor={`${campoUid}-9`}>Demanda de Pico (kW)</Label><Input id={`${campoUid}-9`} type="number" step="0.1" value={newConsumption.peak_demand_kw} onChange={(e) => setNewConsumption(prev => ({ ...prev, peak_demand_kw: e.target.value }))} placeholder="Ex: 45.5" /></div>
                  </div>
                  <Button onClick={handleAddConsumption} className="w-full gradient-primary" disabled={addConsumption.isPending}>{addConsumption.isPending ? 'Salvando...' : 'Registrar Leitura'}</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <Card className="glass-card"><CardContent className="pt-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Consumo Total</p><p className="text-2xl font-bold">{stats.totalConsumption.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} kWh</p><p className="text-xs text-muted-foreground">Média: {stats.avgDailyConsumption.toFixed(1)} kWh/dia</p></div><div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center"><Zap className="h-6 w-6 text-primary" /></div></div></CardContent></Card>
          <Card className="glass-card"><CardContent className="pt-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Custo Total</p><p className="text-2xl font-bold">{formatarMoeda(stats.totalCost)}</p><div className="flex items-center gap-1 mt-1">{stats.costTrend >= 0 ? <TrendingUp className="h-3 w-3 text-destructive" /> : <TrendingDown className="h-3 w-3 text-success" />}<span className={`text-xs ${stats.costTrend >= 0 ? 'text-destructive' : 'text-success'}`}>{Math.abs(stats.costTrend).toFixed(1)}% vs mês anterior</span></div></div><div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center"><DollarSign className="h-6 w-6 text-green-500" /></div></div></CardContent></Card>
          <Card className="glass-card"><CardContent className="pt-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Demanda de Pico</p><p className="text-2xl font-bold">{stats.peakDemand.toFixed(1)} kW</p><p className="text-xs text-muted-foreground">Maior demanda registrada</p><p className={`text-xs mt-1 ${stats.peakExceeded ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>{stats.peakExceeded ? `Acima do limite de ${stats.peakThresholdKw} kW` : `Limite configurado: ${stats.peakThresholdKw} kW`}{stats.peakDemandAt?.machineName ? ` · ${stats.peakDemandAt.machineName}` : ''}</p></div><div className="w-12 h-12 rounded-xl bg-orange-500/10 flex items-center justify-center"><BatteryCharging className="h-6 w-6 text-orange-500" /></div></div></CardContent></Card>
          <Card className="glass-card"><CardContent className="pt-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Fator de Potência</p><p className="text-2xl font-bold">{formatarNumero(stats.avgPowerFactor, 2)}</p><Badge variant={stats.avgPowerFactor >= 0.92 ? 'default' : 'destructive'} className="mt-1">{stats.avgPowerFactor >= 0.92 ? 'Adequado' : 'Baixo'}</Badge></div><div className="w-12 h-12 rounded-xl bg-cyan-500/10 flex items-center justify-center"><Gauge className="h-6 w-6 text-cyan-500" /></div></div></CardContent></Card>
          <Card className="glass-card border-success/20 bg-success/5"><CardContent className="pt-6"><div className="flex items-center justify-between"><div><p className="text-sm text-success font-bold uppercase tracking-widest text-[10px]">Pegada de Carbono</p><p className="text-2xl font-bold text-success">{stats.carbonFootprintKg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg CO₂</p><div className="flex items-center gap-1 mt-1 text-[10px] text-success font-medium"><Leaf className="h-3 w-3" /> Fator {stats.carbonFactor?.toFixed(3) ?? '0,088'} kg CO₂/kWh · Equivalente a {Math.round(stats.carbonFootprintKg / 15)} árvores/mês</div></div><div className="w-12 h-12 rounded-xl bg-success/20 flex items-center justify-center"><Leaf className="h-6 w-6 text-success" /></div></div></CardContent></Card>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
           <Card className="glass-card md:col-span-1">
             <CardHeader className="pb-2">
               <CardTitle className="text-xs font-black uppercase tracking-widest flex items-center gap-2">
                 <Factory className="h-4 w-4 text-primary" />
                 Eficiência Sustentável
               </CardTitle>
             </CardHeader>
             <CardContent>
                <div className="flex flex-col items-center justify-center py-4">
                  <div className="relative w-32 h-32 flex items-center justify-center">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="8" fill="transparent" className="text-muted/20" />
                      <circle cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="8" fill="transparent" strokeDasharray={364} strokeDashoffset={364 - (364 * stats.energyScore) / 100} className="text-success transition-all duration-1000 ease-out" />
                    </svg>
                    <div className="absolute flex flex-col items-center">
                      <span className="text-3xl font-black text-success">{stats.energyScore}</span>
                      <span className="text-[11px] font-bold uppercase text-muted-foreground">SCORE ESG</span>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-4 w-full">
                    <div className="text-center">
                      <p className="text-[10px] text-muted-foreground font-bold uppercase">Meta de Redução</p>
                      <p className="text-sm font-black text-primary">-5.0%</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[10px] text-muted-foreground font-bold uppercase">Status Atual</p>
                      <p className={`text-sm font-black ${stats.costTrend <= 0 ? 'text-success' : 'text-destructive'}`}>
                        {stats.costTrend > 0 ? '+' : ''}{stats.costTrend.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </div>
             </CardContent>
           </Card>

           <div className="md:col-span-2">
             <AIEnergyAdvisor />
           </div>
        </div>

        {/* Graficos detalhados: consumo diario, por maquina, padrao horario e alertas */}
        <EnergyChartTabs
          stats={stats}
          alerts={alerts}
          onResolveAlert={(id) => resolveAlert.mutate(id)}
          isResolving={resolveAlert.isPending}
        />

        {/* Recent Readings */}
        <Card className="glass-card">
          <CardHeader><CardTitle>Últimas Leituras</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Ultimas leituras de energia</caption>
                <thead><tr className="border-b border-border"><th className="text-left py-3 px-2">Data/Hora</th><th className="text-left py-3 px-2">Máquina</th><th className="text-right py-3 px-2">Consumo (kWh)</th><th className="text-right py-3 px-2">FP</th><th className="text-right py-3 px-2">Demanda (kW)</th><th className="text-right py-3 px-2">Custo</th><th className="text-center py-3 px-2">Tipo</th><th className="text-right py-3 px-2">Ações</th></tr></thead>
                <tbody>
                  {consumption.slice(0, 15).map((c) => (
                    <tr key={c.id} className="border-b border-border/50 hover:bg-muted/30">
                      <td className="py-2 px-2">{format(new Date(c.recorded_at), 'dd/MM/yyyy HH:mm')}</td>
                      <td className="py-2 px-2">{c.machine?.name || '-'}</td>
                      <td className="py-2 px-2 text-right font-medium">{formatarNumero(Number(c.consumption_kwh), 2)}</td>
                      <td className="py-2 px-2 text-right">{c.power_factor ? formatarNumero(Number(c.power_factor), 2) : '-'}</td>
                      <td className="py-2 px-2 text-right">{c.peak_demand_kw ? Number(c.peak_demand_kw).toFixed(1) : '-'}</td>
                      <td className="py-2 px-2 text-right text-success">{formatarMoeda(Number(c.total_cost))}</td>
                      <td className="py-2 px-2 text-center"><Badge variant={c.reading_type === 'automatic' ? 'default' : 'secondary'}>{c.reading_type === 'automatic' ? 'Auto' : 'Manual'}</Badge></td>
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Corrigir leitura de ${format(new Date(c.recorded_at), 'dd/MM HH:mm')}`} onClick={() => abrirEdicao(c)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" aria-label={`Excluir leitura de ${format(new Date(c.recorded_at), 'dd/MM HH:mm')}`} onClick={() => excluirLeitura(c.id)} disabled={deleteConsumption.isPending}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {/* Etapas 110/272 (UI-23): sem leitura a tabela mostrava so o
                      cabecalho, sem dizer se faltava cadastro ou periodo. */}
                  {consumption.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 px-2 text-center text-muted-foreground">
                        Nenhuma leitura registrada neste período.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {targets.length > 0 && (
          <Card className="glass-card">
            <CardHeader><CardTitle className="flex items-center gap-2"><Target className="h-5 w-5" />Metas Vigentes</CardTitle></CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Metas de energia por escopo</caption>
                  <thead><tr className="border-b border-border"><th className="text-left py-3 px-2">Escopo</th><th className="text-left py-3 px-2">Tipo</th><th className="text-right py-3 px-2">Meta</th><th className="text-left py-3 px-2">Período</th><th className="text-center py-3 px-2">Situação</th><th className="text-right py-3 px-2">A??es</th></tr></thead>
                  <tbody>
                    {targets.map((t) => (
                      <tr key={t.id} className="border-b border-border/50">
                        <td className="py-2 px-2">{t.machine_id ? (machines?.find(m => m.id === t.machine_id)?.name ?? 'Máquina') : 'Fábrica inteira'}</td>
                        <td className="py-2 px-2">{t.target_type === 'cost' ? 'Custo (R$)' : t.target_type === 'power_factor' ? 'Fator de potência' : 'Consumo (kWh)'}</td>
                        <td className="py-2 px-2 text-right font-medium">{Number(t.target_value).toLocaleString('pt-BR')}</td>
                        <td className="py-2 px-2">{format(new Date(t.period_start), 'dd/MM/yy')} — {format(new Date(t.period_end), 'dd/MM/yy')}</td>
                        <td className="py-2 px-2 text-center"><Badge variant={t.is_active ? 'default' : 'secondary'}>{t.is_active ? 'Ativa' : 'Inativa'}</Badge></td>
                        <td className="py-2 px-2">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="icon" title="Editar meta" aria-label="Editar meta" onClick={() => editarMeta(t)} disabled={updateTarget.isPending}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon" title="Excluir meta" aria-label="Excluir meta" onClick={() => excluirMeta(t.id)} disabled={deleteTarget.isPending}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        <Dialog open={leituraEmEdicao !== null} onOpenChange={(open) => { if (!open) setLeituraEmEdicao(null); }}>
          <DialogContent>
            <DialogHeader><DialogTitle>Corrigir Leitura de Energia</DialogTitle></DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2"><Label htmlFor={`${campoUid}-10`}>Consumo (kWh) *</Label><Input id={`${campoUid}-10`} type="number" step="0.01" value={leituraEmEdicao?.consumption_kwh ?? ''} onChange={(e) => setLeituraEmEdicao(prev => prev ? { ...prev, consumption_kwh: e.target.value } : prev)} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label htmlFor={`${campoUid}-11`}>Fator de Potência</Label><Input id={`${campoUid}-11`} type="number" step="0.01" max="1" value={leituraEmEdicao?.power_factor ?? ''} onChange={(e) => setLeituraEmEdicao(prev => prev ? { ...prev, power_factor: e.target.value } : prev)} /></div>
                <div className="space-y-2"><Label htmlFor={`${campoUid}-12`}>Demanda de Pico (kW)</Label><Input id={`${campoUid}-12`} type="number" step="0.1" value={leituraEmEdicao?.peak_demand_kw ?? ''} onChange={(e) => setLeituraEmEdicao(prev => prev ? { ...prev, peak_demand_kw: e.target.value } : prev)} /></div>
              </div>
              <div className="space-y-2"><Label htmlFor={`${campoUid}-13`}>Motivo / observação</Label><Input id={`${campoUid}-13`} value={leituraEmEdicao?.notes ?? ''} onChange={(e) => setLeituraEmEdicao(prev => prev ? { ...prev, notes: e.target.value } : prev)} placeholder="Ex: corrigido por leitura do medidor" /></div>
              <p className="text-xs text-muted-foreground">Corrigir o consumo zera o custo calculado da linha; o custo é recalculado com o preço do kWh do período.</p>
              <Button onClick={salvarEdicao} className="w-full gradient-primary" disabled={updateConsumption.isPending}>{updateConsumption.isPending ? 'Salvando...' : 'Salvar Correção'}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
