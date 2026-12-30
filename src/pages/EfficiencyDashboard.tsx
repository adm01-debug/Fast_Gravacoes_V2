import { useState } from 'react';
import { useTabParam } from '@/hooks/use-tab-param';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FavoriteButton, FavoritesDropdown } from '@/components/navigation/FavoritesManager';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { KPITooltip } from '@/components/ui/kpi-tooltip';
import { EmptyState } from '@/components/ui/empty-state';
import { Layers, Scale, AlertTriangle, TrendingUp, Timer, BarChart3, History, Command, Users, RefreshCw, Loader2 } from 'lucide-react';
import { useSmartSequencingWithActions } from '@/features/jobs';
import { useLoadBalancing } from '@/features/analytics/hooks/useLoadBalancing';
import { useBottleneckPrediction } from '@/features/analytics/hooks/useBottleneckPrediction';
import { useEfficiencyAlertHistory } from '@/features/analytics/hooks/useEfficiencyAlertHistory';
import { SequencingTab } from '@/features/analytics/components/efficiency/SequencingTab';
import { BalancingTab } from '@/features/analytics/components/efficiency/BalancingTab';
import { BottlenecksTab } from '@/features/analytics/components/efficiency/BottlenecksTab';
import { HistoryTab } from '@/features/analytics/components/efficiency/HistoryTab';
import { EfficiencyAlertHistoryWidget } from '@/components/dashboard/EfficiencyAlertHistoryWidget';
import { OEELoadTrendWidget } from '@/components/dashboard/OEELoadTrendWidget';
import { LeaderboardWidget } from '@/components/dashboard/LeaderboardWidget';
import { EfficiencyAlertTrendChart } from '@/components/dashboard/EfficiencyAlertTrendChart';
import { useOEE } from '@/features/production';
import { OperatorGoalsWidget } from '@/components/dashboard/OperatorGoalsWidget';
import { VoiceButton } from '@/components/voice/VoiceCommands';

const EFFICIENCY_TABS = ['sequencing', 'balancing', 'bottlenecks', 'performance', 'history'] as const;
type EfficiencyTab = (typeof EFFICIENCY_TABS)[number];

export default function EfficiencyDashboard() {
  const navigate = useNavigate();
  const { suggestions: sequencingSuggestions, totalSavings, applySequencing, isApplying: isApplyingSequencing } = useSmartSequencingWithActions();
  const { byTechnique, suggestions: balancingSuggestions } = useLoadBalancing();
  const { alerts, capacityByDate, criticalCount } = useBottleneckPrediction();
  const { alerts: allAlertHistory, resolvedAlerts, isLoading: historyLoading, error: historyError, refetch: refetchHistory } = useEfficiencyAlertHistory();
  const { data: oeeData, error: oeeError } = useOEE(30);
  // A.18.45: a aba vai para a URL - link enviado por outra pessoa abre direto nela.
  const [activeTab, setActiveTab] = useTabParam<EfficiencyTab>('sequencing', EFFICIENCY_TABS);
  const [isOptimizing, setIsOptimizing] = useState(false);

  /**
   * "Otimizar" aplica, de uma vez, todas as sugestoes de sequenciamento que a
   * tela ja calcula — antes ele era um botao sem acao. Aplica em serie: cada
   * sugestao e um RPC transacional por maquina.
   */
  const handleOptimizeAll = async () => {
    if (sequencingSuggestions.length === 0) {
      toast.info('Nenhuma sugestão de sequenciamento para aplicar agora.');
      setActiveTab('sequencing');
      return;
    }
    setIsOptimizing(true);
    let aplicadas = 0;
    try {
      for (const sugestao of sequencingSuggestions) {
        await applySequencing(sugestao);
        aplicadas += 1;
      }
      toast.success(
        aplicadas === 1
          ? 'Sequenciamento otimizado em 1 máquina'
          : `Sequenciamento otimizado em ${aplicadas} máquinas`,
      );
    } catch {
      toast.error(
        aplicadas > 0
          ? `Otimização parou depois de ${aplicadas} máquina(s) — as seguintes não foram alteradas.`
          : 'Não foi possível otimizar o sequenciamento.',
      );
    } finally {
      setIsOptimizing(false);
    }
  };

  const overallOEE = oeeData?.overallOEE ?? 0;
  const hasOEEData = oeeData?.hasOEEData ?? false;

  const totalSetupSaved = totalSavings;
  const allMachineLoads = byTechnique.flatMap(t => t.machines);
  const balancedMachines = allMachineLoads.filter(m => m.occupancyRate >= 30 && m.occupancyRate <= 80).length;
  const totalMachines = allMachineLoads.length;
  const criticalBottlenecks = criticalCount || 0;
  const avgOccupancy = totalMachines > 0 ? Math.round(allMachineLoads.reduce((acc, m) => acc + m.occupancyRate, 0) / totalMachines) : 0;

  // Etapa 167: falha de leitura zerava ocupacao, gargalo e economia de setup sem avisar.
  if (oeeError || historyError) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6">
          <EmptyState
            variant="error"
            titleAs="h1"
            title="Não foi possível carregar a eficiência"
            description="A leitura das ordens de serviço, das máquinas ou do histórico de alerta falhou, então ocupação, gargalos e economia de setup mostrariam zero sem representar a produção real. Nada foi alterado: tente novamente."
            action={{
              label: "Tentar novamente",
              onClick: () => { if (historyError) { void refetchHistory(); } if (oeeError) { window.location.reload(); } },
              icon: <RefreshCw className="h-4 w-4" />,
            }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 space-y-4 sm:space-y-6 animate-fade-in">
        <Breadcrumbs />
        <div className="flex flex-col sm:flex-row justify-between gap-3 sm:gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl sm:text-2xl text-title font-bold text-foreground">Eficiência Operacional</h1>
              <FavoriteButton path="/efficiency" name="Eficiência Operacional" />
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">Análises e otimizações para maximizar produtividade</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <FavoritesDropdown onNavigate={(url) => navigate(url)} />
            <Badge
              variant="outline"
              className="gap-1 text-xs hidden sm:flex cursor-pointer hover:bg-accent"
              onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }))}
            >
              <Command className="h-3 w-3" />K para buscar
            </Badge>
            <Button variant="outline" size="sm" onClick={() => setActiveTab('history')} className="gap-1.5 sm:gap-2 text-xs sm:text-sm"><History className="h-3.5 w-3.5 sm:h-4 sm:w-4" />Histórico</Button>
            <VoiceButton className="no-export" />
            <Button
              size="sm"
              onClick={() => { void handleOptimizeAll(); }}
              disabled={isOptimizing || isApplyingSequencing}
              className="gap-1.5 sm:gap-2 gradient-primary text-xs sm:text-sm"
            >
              {isOptimizing ? <Loader2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 animate-spin" /> : <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
              Otimizar
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <KPITooltip title="Setup Economizado" description="Tempo total economizado através de sequenciamento inteligente de jobs por cor." formula="Soma de (tempo setup normal - tempo setup otimizado)" target="Maximizar" trend={totalSetupSaved > 0 ? 'up' : 'stable'} trendValue={`${totalSetupSaved}min`}>
            <Card className="glass-card border-border/50"><CardContent className="p-3 sm:p-4"><div className="flex items-center gap-2 sm:gap-3"><div className="p-2 sm:p-2.5 rounded-xl bg-primary/10"><Timer className="h-4 w-4 sm:h-5 sm:w-5 text-primary" /></div><div className="min-w-0"><p className="text-lg sm:text-2xl font-bold text-foreground truncate">{totalSetupSaved}min</p><p className="text-[10px] sm:text-xs text-muted-foreground">Setup Economizado</p></div></div></CardContent></Card>
          </KPITooltip>
          <KPITooltip title="Máquinas Balanceadas" description="Máquinas com ocupação entre 30% e 80%." formula="Máquinas (30% ≤ ocupação ≤ 80%) / Total" target="100%" benchmark="Ideal: 80%+">
            <Card className="glass-card border-border/50"><CardContent className="p-3 sm:p-4"><div className="flex items-center gap-2 sm:gap-3"><div className="p-2 sm:p-2.5 rounded-xl bg-success/10"><Scale className="h-4 w-4 sm:h-5 sm:w-5 text-success" /></div><div className="min-w-0"><p className="text-lg sm:text-2xl font-bold text-foreground">{balancedMachines}/{totalMachines}</p><p className="text-[10px] sm:text-xs text-muted-foreground">Balanceadas</p></div></div></CardContent></Card>
          </KPITooltip>
          <KPITooltip title="Gargalos Críticos" description="Técnicas ou máquinas operando acima de 90%." formula="Count(ocupação > 90%)" target="0" trend={criticalBottlenecks > 0 ? 'down' : 'stable'} trendValue={criticalBottlenecks > 0 ? 'Atenção necessária' : 'OK'}>
          <KPITooltip title="Ocupação média" description="Média de ocupação de todas as máquinas no período." formula="Média(ocupação das máquinas)" target="30-80%" trend={avgOccupancy >= 30 && avgOccupancy <= 80 ? 'stable' : 'down'} trendValue={`${avgOccupancy}%`}>
            <Card className="glass-card border-border/50"><CardContent className="p-3 sm:p-4"><div className="flex items-center gap-2 sm:gap-3"><div className="p-2 sm:p-2.5 rounded-xl bg-primary/10"><TrendingUp className="h-4 w-4 sm:h-5 sm:w-5 text-primary" /></div><div className="min-w-0"><p className="text-lg sm:text-2xl font-bold text-foreground">{avgOccupancy}%</p><p className="text-[10px] sm:text-xs text-muted-foreground">Ocupação média</p></div></div></CardContent></Card>
          </KPITooltip>
            <Card className="glass-card border-border/50"><CardContent className="p-3 sm:p-4"><div className="flex items-center gap-2 sm:gap-3"><div className="p-2 sm:p-2.5 rounded-xl bg-warning/10"><AlertTriangle className="h-4 w-4 sm:h-5 sm:w-5 text-warning" /></div><div className="min-w-0"><p className="text-lg sm:text-2xl font-bold text-foreground">{criticalBottlenecks}</p><p className="text-[10px] sm:text-xs text-muted-foreground">Gargalos</p></div></div></CardContent></Card>
          </KPITooltip>
          <KPITooltip title="OEE Global" description="Eficácia Geral do Equipamento considerando Disponibilidade, Performance e Qualidade." formula="Disponibilidade x Performance x Qualidade" target="85%" trend={!hasOEEData ? 'stable' : overallOEE >= 85 ? 'up' : overallOEE >= 65 ? 'stable' : 'down'} trendValue={hasOEEData ? `${overallOEE}%` : '—'}>
            <Card className="glass-card border-border/50"><CardContent className="p-3 sm:p-4"><div className="flex items-center gap-2 sm:gap-3"><div className="p-2 sm:p-2.5 rounded-xl bg-accent/10"><BarChart3 className="h-4 w-4 sm:h-5 sm:w-5 text-accent" /></div><div className="min-w-0"><p className="text-lg sm:text-2xl font-bold text-foreground">{hasOEEData ? `${overallOEE}%` : '—'}</p><p className="text-[10px] sm:text-xs text-muted-foreground">OEE Global</p></div></div></CardContent></Card>
          </KPITooltip>
        </div>

        {/* Historical Trends & Top Performance */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <OEELoadTrendWidget />
          <LeaderboardWidget />
        </div>

        {/* Main Content Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <TabsList className="glass-card p-1 inline-flex w-auto min-w-full sm:min-w-0">
              <TabsTrigger value="sequencing" className="gap-1.5 sm:gap-2 text-xs sm:text-sm px-2 sm:px-3"><Layers className="h-3.5 w-3.5 sm:h-4 sm:w-4" /><span className="hidden xs:inline">Sequenc.</span></TabsTrigger>
              <TabsTrigger value="balancing" className="gap-1.5 sm:gap-2 text-xs sm:text-sm px-2 sm:px-3"><Scale className="h-3.5 w-3.5 sm:h-4 sm:w-4" /><span className="hidden xs:inline">Balanc.</span></TabsTrigger>
              <TabsTrigger value="bottlenecks" className="gap-1.5 sm:gap-2 text-xs sm:text-sm px-2 sm:px-3"><AlertTriangle className="h-3.5 w-3.5 sm:h-4 sm:w-4" /><span className="hidden xs:inline">Gargalos</span></TabsTrigger>
              <TabsTrigger value="performance" className="gap-1.5 sm:gap-2 text-xs sm:text-sm px-2 sm:px-3"><Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" /><span className="hidden xs:inline">Operadores</span></TabsTrigger>
              <TabsTrigger value="history" className="gap-1.5 sm:gap-2 text-xs sm:text-sm px-2 sm:px-3"><History className="h-3.5 w-3.5 sm:h-4 sm:w-4" /><span className="hidden xs:inline">Histórico</span></TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="sequencing" className="space-y-4"><SequencingTab suggestions={sequencingSuggestions} onApply={(s) => applySequencing(s).catch(() => undefined)} isApplying={isApplyingSequencing} /></TabsContent>
          <TabsContent value="balancing" className="space-y-4"><BalancingTab machineLoads={allMachineLoads} suggestions={balancingSuggestions} /></TabsContent>
          <TabsContent value="bottlenecks" className="space-y-4"><BottlenecksTab alerts={alerts} capacityByDate={capacityByDate} /></TabsContent>
          <TabsContent value="performance" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <LeaderboardWidget />
              <OperatorGoalsWidget />
            </div>
          </TabsContent>
          <TabsContent value="history" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <Card className="glass-card border-border/50">
                  <CardHeader>
                    <CardTitle className="text-sm text-title flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-primary" />
                      Tendência de Alertas
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <EfficiencyAlertTrendChart alerts={allAlertHistory} />
                  </CardContent>
                </Card>
              </div>
              <EfficiencyAlertHistoryWidget />
            </div>
            <HistoryTab resolvedAlerts={resolvedAlerts} isLoading={historyLoading} />
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
