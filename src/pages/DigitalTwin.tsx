import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { MainLayout } from '@/components/layout/MainLayout';
import { FactoryFloorMap } from '@/components/digital-twin/FactoryFloorMap';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Cpu, Activity, Zap, TrendingUp, Settings, Play, RotateCcw, Info } from 'lucide-react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { SupplyChainPanel } from '@/components/digital-twin/SupplyChainPanel';
import { MaintenanceAlertsPanel } from '@/components/digital-twin/MaintenanceAlertsPanel';
import { CostSimulationCard } from '@/components/digital-twin/CostSimulationCard';
import { useKPIs } from '@/features/analytics/hooks/useKPIs';
import { useEnergy } from '@/features/analytics/hooks/useEnergy';
import { useRBAC } from '@/features/auth';
import { usePageTitle } from '@/hooks/usePageTitle';
import { ROUTE_LABELS } from '@/lib/routeLabels';

export default function DigitalTwin() {
  usePageTitle(ROUTE_LABELS['/digital-twin']);
  const simulationRef = useRef<HTMLDivElement>(null);
  // Etapa 171: fotografia guardada pelo What-If, para comparar com a leitura ao vivo.
  const [whatIfBaseline, setWhatIfBaseline] = useState<{ oee: number; jobsCount: number | null } | null>(null);
  // A.4.34: enquanto os indicadores carregavam a tela mostrava "Sem leitura de
  // ocupacao", como se a fabrica nao tivesse dado nenhum.
  const { data: kpiData, error: kpiError, isLoading: kpiLoading } = useKPIs('day');
  const { hasPermission } = useRBAC();
  const canReadEnergy = hasPermission('energy:read');
    // Sem energy:read o RLS filtraria a leitura (retorno vazio, indistinguivel
    // de consumo zero); por isso a consulta so roda quando a permissao existe
    // (enabled=false tambem descarta dados de cache). hasError cobre falhas
    // reais de query de consumo - alertas/metas/historico nao escondem o total.
  const { stats: energyStats, hasError: energyError, isLoading: energyLoading } = useEnergy(undefined, { enabled: canReadEnergy });

  // Etapa 068: sem dado a tela afirmava 92,4% e o veredito "Excelente". Agora a
  // ausencia de dado aparece como ausencia; zero tambem seria uma afirmacao.
  const occupancyRate = kpiData?.productivityByTechnique?.[0]?.occupancyRate;
  const oee: number | null = typeof occupancyRate === 'number' && Number.isFinite(occupancyRate) ? occupancyRate : null;
  // Etapa 068: o numero exibido sempre foi a contagem de OS, nao a frota.

  const jobsCount = kpiData?.totalJobs;
  const totalEnergyToday = energyStats?.totalConsumption || 0;
  const energyUnavailable = !canReadEnergy || energyError;
  // Sem leitura porque a consulta esta em curso e diferente de nao existir dado.
  const energyCarregando = canReadEnergy && energyLoading && !energyStats && !energyError;

  // Etapa 169: falha de leitura dos indicadores deixava o gemeo sem OEE e sem
  // contagem de OS, o que a tela desenha como fabrica parada.
  if (kpiError) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6 lg:p-8">
          <EmptyState
            variant="error"
            title="Não foi possível carregar o gêmeo digital"
            description="A leitura dos indicadores de produção falhou, então o mapa e os cartões não representariam o estado real da fábrica. Nada foi alterado: tente novamente para recarregar."
            action={{ label: "Recarregar", onClick: () => window.location.reload(), icon: <RotateCcw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-8 animate-fade-in">
        <Breadcrumbs />

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl text-title font-black tracking-tighter flex items-center gap-3">
              <Cpu className="h-8 w-8 text-primary motion-safe:animate-pulse" />
              Gêmeo Digital
            </h1>
            {/* A.18.12: o titulo passa a ler o mesmo dicionario do menu e da
                aba (routeLabels), entao "Digital Twin" x "Gemeo Digital" nao
                divergem mais. */}
            <p className="text-muted-foreground mt-1 font-medium italic">Simulação de Hiper-Performance e Orquestração Global Autônoma</p>
          </div>
          <div className="flex flex-wrap gap-2">
             <Button
               variant="outline"
               disabled={!whatIfBaseline}
               onClick={() => {
                 window.dispatchEvent(new Event('fast:twin-reset'));
                 setWhatIfBaseline(null);
                 toast.info('Simulação voltou aos números reais do dia');
               }}
               className="gap-2 border-primary/20 hover:bg-primary/5"
             >
               <RotateCcw className="h-4 w-4" />
               Resetar Simulação
             </Button>
             <Button
               onClick={() => {
                 setWhatIfBaseline({ oee: oee as number, jobsCount: jobsCount ?? null });
                 window.dispatchEvent(new Event('fast:twin-whatif'));
                 simulationRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
                 toast.success('Cenário "What-If" aplicado: perdas -35%, receita +10%');
               }}
               className="gap-2 shadow-glow-primary"
             >
               <Play className="h-4 w-4" />
               Iniciar "What-If"
             </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3 space-y-6">
            <FactoryFloorMap />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
               <Card className="glass-card">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                      <Zap className="h-4 w-4 text-yellow-500" />
                      Consumo Energético Real
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {energyCarregando ? (
                      <div aria-busy="true" aria-label="Carregando consumo energetico" className="space-y-2">
                        <Skeleton className="h-9 w-32" />
                        <Skeleton className="h-3 w-40" />
                      </div>
                    ) : energyUnavailable ? (
                      <p className="text-3xl font-black text-muted-foreground">--</p>
                    ) : (
                      <p className="text-3xl font-black">
                        {totalEnergyToday.toFixed(1)}{' '}
                        <span className="text-sm font-bold text-muted-foreground">kW/h</span>
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-1 text-success text-[10px] font-bold">
                      <TrendingUp className="h-3 w-3" />
                      {energyUnavailable ? 'Indisponível (sem acesso à energia)' : 'Sincronizado com Fábrica'}
                    </div>
                  </CardContent>
               </Card>

               <Card className="glass-card">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                      <Activity className="h-4 w-4 text-primary" />
                      Eficiência Global (OEE)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {kpiLoading ? (
                      <div aria-busy="true" aria-label="Carregando eficiencia global" className="space-y-2">
                        <Skeleton className="h-9 w-28" />
                        <Skeleton className="h-3 w-36" />
                      </div>
                    ) : oee === null ? (
                      <p className="text-3xl font-black text-muted-foreground">--</p>
                    ) : (
                      <>
                      <p className="text-3xl font-black text-primary">{oee.toFixed(1)} <span className="text-sm font-bold text-muted-foreground">%</span></p>
                      {whatIfBaseline && Math.abs(whatIfBaseline.oee - oee) >= 0.05 && (
                        <p className="text-[10px] font-medium text-muted-foreground">
                          {whatIfBaseline.oee.toFixed(1)}% no início do What-If
                        </p>
                      )}
                      </>
                    )}
                    <div className="mt-2 flex items-center gap-1 text-success text-[10px] font-bold">
                       <TrendingUp className="h-3 w-3" /> {kpiLoading ? 'Carregando leitura...' : oee === null ? 'Sem leitura de ocupacao' : oee > 90 ? 'Excelente' : 'Abaixo da Meta'}
                    </div>
                  </CardContent>
               </Card>

               <Card className="glass-card">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                      <Settings className="h-4 w-4 text-blue-500" />
                      OS no periodo
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {kpiLoading ? (
                      <div aria-busy="true" aria-label="Carregando OS do periodo" className="space-y-2">
                        <Skeleton className="h-9 w-24" />
                        <Skeleton className="h-3 w-32" />
                      </div>
                    ) : (
                    <>
                    <p className="text-3xl font-black">{jobsCount ?? '--'} <span className="text-sm font-bold text-muted-foreground">OS</span></p>
                    <div className="mt-2 flex items-center gap-1 text-warning text-[10px] font-bold">
                       <Info className="h-3 w-3" /> {kpiData?.inProgressJobs || 0} OPs em execução
                    </div>
                    </>
                    )}
                  </CardContent>
               </Card>
            </div>
          </div>

          <div className="space-y-6">
            <SupplyChainPanel />
            <MaintenanceAlertsPanel />
            <div ref={simulationRef}>
              <CostSimulationCard />
            </div>

            {/* Etapa 069 (UI-11): o card "Insight Espacial IA" (movimentacao de
                Almoxarifado de Tintas com ganho de 12%) era maquete: texto escrito
                no codigo, sem origem no banco. A sugestao de re-alocacao existe de
                verdade no Mapa WMS de /inventory, calculada pelo giro real.
                Etapa 171 (UI-21): "Alertas de Espelhamento" (variacao termica em
                maquina fixa) tambem era maquete e sai; o painel de alertas volta
                em `MaintenanceAlertsPanel`, lendo `maintenance_alerts` de verdade. */}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
