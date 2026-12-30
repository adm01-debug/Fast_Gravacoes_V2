import { useMemo, useState } from 'react';
import { useTabParam } from '@/hooks/use-tab-param';
import { EmptyState } from '@/components/ui/empty-state';
import { MainLayout } from '@/components/layout/MainLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useKPIs, formatDuration, KPIPeriod, KPITargets } from '@/features/analytics/hooks/useKPIs';
import { useOperatorProductivity } from '@/features/production';
import { useGoalAlerts } from '@/features/notifications';
import { useBIExport, periodDateRange } from '@/features/admin';
import { useBusinessConfig } from '@/features/admin/hooks/useBusinessConfig';
import { toast } from 'sonner';
import {
  History as HistoryIcon,
  Cpu,
  Settings2,
  Calendar,
  Download, RefreshCw} from 'lucide-react';
import { cn } from '@/lib/utils';
import { VoiceButton } from '@/components/voice/VoiceCommands';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { DrillDownDialog } from '@/features/analytics/components/bi/drilldown/DrillDownDialog';
import { BIJob } from '@/features/analytics/components/bi/types';
import { jobEfficiencyLabel } from '@/features/analytics/lib/biJobEfficiency';
import { useSchedulingData } from '@/features/jobs';
import { KPIOverviewTab } from '@/features/analytics/components/bi/executive/KPIOverviewTab';
import { KPIMachinesTab } from '@/features/analytics/components/bi/executive/KPIMachinesTab';
import { KPIOperatorsTab } from '@/features/analytics/components/bi/executive/KPIOperatorsTab';
import { KPIAlertsTab } from '@/features/analytics/components/bi/executive/KPIAlertsTab';
import {
  AreaChart, Area, 
  XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer} from '@/lib/recharts';

const KPI_TABS = ['overview', 'machines', 'operators', 'alerts'] as const;
type KPITab = (typeof KPI_TABS)[number];

export default function KPIDashboard() {
  // A.18.45: a aba vive na URL (?tab=), para o link abrir direto na aba certa.
  const [activeTab, setActiveTab] = useTabParam<KPITab>('overview', KPI_TABS);
  const [period, setPeriod] = useState<KPIPeriod>('all');
  // A.9.80: as metas ficavam só no estado do componente e voltavam ao padrão a
  // cada reload — agora são gravadas em business_config.
  const { getConfig, updateConfig, isUpdating: isSavingTargets } = useBusinessConfig();
  const metasSalvas = getConfig<unknown>('kpi_targets', null);
  // Derivado no render (sem setState em efeito): o que estiver salvo vence o padrão.
  const metasDoBanco = useMemo<Partial<KPITargets>>(() => {
    if (!metasSalvas || typeof metasSalvas !== 'object') return {};
    const v = metasSalvas as Record<string, unknown>;
    const limpo: Partial<KPITargets> = {};
    (['completionRate', 'occupancyRate', 'lossRate'] as const).forEach((campo) => {
      const valor = v[campo];
      if (typeof valor === 'number' && Number.isFinite(valor)) limpo[campo] = valor;
    });
    return limpo;
  }, [metasSalvas]);
  const [metasEditadas, setMetasEditadas] = useState<Partial<KPITargets>>({});
  const customTargets = useMemo(
    () => ({ ...metasDoBanco, ...metasEditadas }),
    [metasDoBanco, metasEditadas],
  );

  const salvarMetas = async (patch: Partial<KPITargets>) => {
    const proximo = { ...customTargets, ...patch };
    setMetasEditadas(proximo);
    try {
      await updateConfig({ key: 'kpi_targets', value: proximo });
      toast.success('Meta salva');
    } catch {
      // updateConfig já mostra o erro
    }
  };

  const { data: kpis, periodJobs, isLoading: isLoadingKPIs, error: kpisError } = useKPIs(period, customTargets);
  const { operators, isLoading: isLoadingOperators } = useOperatorProductivity('all');
  const { jobs, isLoading: isLoadingJobs, error: schedulingError, refetchAll } = useSchedulingData();

  const { goalAlerts } = useGoalAlerts({ enableNotifications: false });
  const { handleExport } = useBIExport({ periodJobsList: periodJobs });
  const [searchTerm, setSearchTerm] = useState('');
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownTitle, setDrillDownTitle] = useState('');
  const [drillDownJobs, setDrillDownJobs] = useState<BIJob[]>([]);

  const [visibleKPIs, setVisibleKPIs] = useState({
    completion: true,
    occupancy: true,
    loss: true,
    delayed: true
  });

  const [isEditingTargets, setIsEditingTargets] = useState(false);
  const [selectedMachine, setSelectedMachine] = useState<{ machineId: string; machineName: string; jobCount: number; totalPieces: number; lossRate: number } | null>(null);


  const isLoading = isLoadingKPIs || isLoadingOperators || isLoadingJobs;

  const handleDrillDown = (title: string, segment: 'lost' | 'finished' | 'delayed' | 'production' | 'queue') => {
    setDrillDownTitle(title);
    if (jobs) {
      const filtered = jobs.filter((j) => {
        if (segment === 'lost') return (j.lost_pieces || 0) > 0;
        if (segment === 'finished') return j.status === 'finished';
        if (segment === 'delayed') return j.status === 'delayed';
        if (segment === 'production') return j.status === 'production';
        if (segment === 'queue') return j.status === 'scheduled' || j.status === 'queue';
        return true;
      }).map((j) => {
        return {
          ...j,
          order_number: j.order_number || `OS-${j.id.slice(0, 5)}`,
          product: j.product || 'Produto',
          produced_quantity: j.produced_quantity ?? 0,
          lost_pieces: j.lost_pieces ?? 0,
          // Etapa 283 — era `produced_quantity || quantity || 1`: OS sem peca
          // registrada aparecia como 100% de eficiencia. Usa a definicao unica
          // que devolve '--' quando nada foi medido.
          efficiency: jobEfficiencyLabel(j)
        };
      });
      setDrillDownJobs(filtered);
      setDrillDownOpen(true);
    }
  };


  // Etapa 266: falha de leitura caía no mesmo "Nenhum dado disponível" do periodo sem produção.
  if (kpisError || schedulingError) {
    return (
      <MainLayout>
        <div className="p-8">
          <EmptyState
            variant="error"
            title="Não foi possível carregar os indicadores"
            description="A leitura das ordens de serviço ou dos indicadores falhou, então os números não representam a produção real. Nada foi alterado: tente novamente para recarregar."
            action={{ label: "Tentar novamente", onClick: () => refetchAll(), icon: <RefreshCw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }
  if (isLoading) {
    return (
      <MainLayout>
        <div className="p-8 space-y-6">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map(i => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </MainLayout>
    );
  }

  if (!kpis || !operators) {
    return (
      <MainLayout>
        <div className="p-8 flex items-center justify-center h-[50vh]">
          {/* A.18.81: vazio precisa dizer o proximo passo */}
          <EmptyState
            title="Ainda não há dados de produção"
            description="Conclua uma OS no Kanban e os indicadores aparecem aqui automaticamente."
            action={{ label: "Abrir o Kanban", onClick: () => { window.location.href = '/kanban'; } }}
          />
        </div>
      </MainLayout>
    );
  }

  const completionRate = kpis.totalJobs > 0
    ? (kpis.completedJobs / kpis.totalJobs) * 100
    : 0;

  const statusData = [
    { name: 'Finalizados', value: kpis.completedJobs, color: '#10B981' },
    { name: 'Em Produção', value: kpis.inProgressJobs, color: '#06B6D4' },
    { name: 'Atrasados', value: kpis.delayedJobs, color: 'hsl(25, 95%, 53%)' }, // Orange instead of red
    { name: 'Outros', value: kpis.totalJobs - kpis.completedJobs - kpis.inProgressJobs - kpis.delayedJobs, color: '#6B7280' },
  ].filter(d => d.value > 0);

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 animate-fade-in-up">
        {/* Breadcrumbs removed - handled by MainLayout */}

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-display">
              <span className="gradient-text">Dashboard de KPIs</span>
            </h1>
            <p className="text-muted-foreground text-sm sm:text-base">
              Monitoramento estratégico de produtividade e eficiência global
            </p>
          </div>
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 glass-button">
                  <Download className="h-4 w-4" />
                  Exportar
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel>Formato do Relatório</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => handleExport('csv', 'Indicadores_KPI', kpis)}>
                  CSV (.csv)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport('pdf', 'Relatorio_Geral_KPI', kpis)}>
                  PDF (.pdf)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 glass-button">
                  <Calendar className="h-4 w-4" />
                  {period === 'all' ? 'Todo o período' :
                   period === 'day' ? 'Hoje' :
                   period === 'week' ? 'Últimos 7 dias' :
                   period === 'month' ? 'Últimos 30 dias' : 'Último ano'}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setPeriod('day')}>Hoje</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPeriod('week')}>Últimos 7 dias</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPeriod('month')}>Últimos 30 dias</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPeriod('year')}>Último ano</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPeriod('all')}>Todo o período</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="glass-button h-9 w-9" aria-label="Personalizar dashboard">
                  <Settings2 className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>Personalizar Dashboard</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="p-3 space-y-4">
                  <div className="space-y-2">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground">Visibilidade</p>
                    <div className="flex items-center justify-between">
                      <span className="text-xs">Taxa de Conclusão</span>
                      <Switch
                        checked={visibleKPIs.completion}
                        onCheckedChange={(val) => setVisibleKPIs(prev => ({ ...prev, completion: val }))}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs">Ocupação Média</span>
                      <Switch
                        checked={visibleKPIs.occupancy}
                        onCheckedChange={(val) => setVisibleKPIs(prev => ({ ...prev, occupancy: val }))}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs">Índice de Perdas</span>
                      <Switch
                        checked={visibleKPIs.loss}
                        onCheckedChange={(val) => setVisibleKPIs(prev => ({ ...prev, loss: val }))}
                      />
                    </div>
                  </div>

                  <DropdownMenuSeparator />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">Metas (Targets)</p>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => setIsEditingTargets(!isEditingTargets)}
                        disabled={isSavingTargets}
                      >
                        {isEditingTargets ? 'Fechar' : 'Editar'}
                      </Button>
                    </div>

                    {isEditingTargets ? (
                      <div className="space-y-3 pt-2">
                        <div className="space-y-1">
                          <label htmlFor="kpi-target-completion" className="text-[10px]">Meta de Conclusão (%)</label>
                          <Input
                            id="kpi-target-completion"
                            type="number"
                            className="h-7 text-xs"
                            defaultValue={kpis.targets.completionRate}
                            onBlur={(e) => salvarMetas({ completionRate: Number(e.target.value) })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="kpi-target-occupancy" className="text-[10px]">Meta de Ocupação (%)</label>
                          <Input
                            id="kpi-target-occupancy"
                            type="number"
                            className="h-7 text-xs"
                            defaultValue={kpis.targets.occupancyRate}
                            onBlur={(e) => salvarMetas({ occupancyRate: Number(e.target.value) })}
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="kpi-target-loss" className="text-[10px]">Meta de Perda Máx (%)</label>
                          <Input
                            id="kpi-target-loss"
                            type="number"
                            className="h-7 text-xs"
                            defaultValue={kpis.targets.lossRate}
                            onBlur={(e) => salvarMetas({ lossRate: Number(e.target.value) })}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div className="bg-muted/30 p-2 rounded text-center">
                          <p className="text-[10px] text-muted-foreground">Conclusão</p>
                          <p className="text-xs font-bold">{kpis.targets.completionRate}%</p>
                        </div>
                        <div className="bg-muted/30 p-2 rounded text-center">
                          <p className="text-[10px] text-muted-foreground">Ocupação</p>
                          <p className="text-xs font-bold">{kpis.targets.occupancyRate}%</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            <VoiceButton />
          </div>
        </div>

        <div id="kpi-dashboard-content" className="space-y-6">

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2 lg:grid-cols-4 mb-6">
            <TabsTrigger value="overview">Visão Geral</TabsTrigger>
            <TabsTrigger value="machines">Máquinas</TabsTrigger>
            <TabsTrigger value="operators">Operadores</TabsTrigger>
            <TabsTrigger value="alerts">Alertas & Desvios</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <KPIOverviewTab
              kpis={kpis}
              visibleKPIs={visibleKPIs}
              completionRate={completionRate}
              statusData={statusData}
              handleDrillDown={handleDrillDown}
              onTargetsChange={(patch) => { void salvarMetas(patch); }}
            />
          </TabsContent>

          <TabsContent value="machines" className="space-y-6">
            <KPIMachinesTab
              kpis={kpis}
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              setSelectedMachine={setSelectedMachine}
            />
          </TabsContent>

          <TabsContent value="operators" className="space-y-6">
            <KPIOperatorsTab
              operators={operators}
              kpis={kpis}
              formatDuration={formatDuration}
            />
          </TabsContent>

          <TabsContent value="alerts" className="space-y-6">
            <KPIAlertsTab
              goalAlerts={goalAlerts}
              kpis={kpis}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>

    {/* Drill-down Dialog */}
    <Dialog open={!!selectedMachine} onOpenChange={() => setSelectedMachine(null)}>
      <DialogContent className="max-w-2xl glass-card border-border/50">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Cpu className="h-5 w-5 text-primary" />
            </div>
            <div>
              <DialogTitle>{selectedMachine?.machineName}</DialogTitle>
              <DialogDescription>ID: {selectedMachine?.machineId}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
          <div className="p-4 rounded-xl bg-muted/20 border border-border/30">
            <p className="text-xs text-muted-foreground uppercase mb-1">Total de Peças</p>
            <p className="text-2xl font-bold">{selectedMachine?.totalPieces.toLocaleString()}</p>
          </div>
          <div className="p-4 rounded-xl bg-muted/20 border border-border/30">
            <p className="text-xs text-muted-foreground uppercase mb-1">Índice de Perdas</p>
            <p className={cn(
              "text-2xl font-bold",
              (selectedMachine?.lossRate ?? 0) > 5 ? "text-primary" : "text-green-400"
            )}>
              {(selectedMachine?.lossRate ?? 0).toFixed(1)}%
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <HistoryIcon className="h-4 w-4" />
            Performance Recente
          </h2>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={kpis.performanceHistory.slice(-5)}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="date" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis fontSize={10} axisLine={false} tickLine={false} />
                <RechartsTooltip />
                <Area type="monotone" dataKey="efficiency" stroke="#10B981" fill="#10B981" fillOpacity={0.1} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
{/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
          <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
            <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Ver dados em tabela
            </summary>
            <div className="overflow-x-auto px-3 pb-3">
              <table className="w-full text-[10px]">
                <caption className="sr-only">Eficiencia por data</caption>
                <thead>
                  <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Data</th><th scope="col" className="py-1 text-right">Eficiência (%)</th></tr>
                </thead>
                <tbody>
            {(kpis.performanceHistory.slice(-5) || []).map((d, i) => (
              <tr key={`tab-${i}`} className="border-t border-white/5">
                <th scope="row" className="py-1 text-left font-bold">{d.date}</th>
              <td className="py-1 text-right">{Number(d.efficiency).toFixed(1)}</td>
              </tr>
            ))}
                </tbody>
              </table>
            </div>
          </details>
          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={() => setSelectedMachine(null)}>Fechar</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <DrillDownDialog
      open={drillDownOpen}
      onOpenChange={setDrillDownOpen}
      title={drillDownTitle}
      jobs={drillDownJobs as unknown as Parameters<typeof DrillDownDialog>[0]['jobs']}
      onExport={(format) => {
        // QA.193: o botão do drill-down exportava o período inteiro e o PDF se dizia "Últimos 30 dias".
        const recorte = periodDateRange(period);
        return handleExport(format, drillDownTitle.replace(/\s+/g, '_'), {
          drillDownJobs,
          ...(recorte ? { periodStart: recorte.start, periodEnd: recorte.end, periodLabel: recorte.label } : {}),
        });
      }}
    />
    </MainLayout>
  );
}

