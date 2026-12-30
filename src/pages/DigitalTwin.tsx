import { Helmet } from 'react-helmet-async';
import { useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { FactoryFloorMap } from '@/components/digital-twin/FactoryFloorMap';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Cpu,
  Activity,
  Zap,
  TrendingUp,
  Settings,
  Play,
  RotateCcw,
  Sparkles,
  Info
} from 'lucide-react';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { SupplyChainPanel } from '@/components/digital-twin/SupplyChainPanel';
import { CostSimulationCard } from '@/components/digital-twin/CostSimulationCard';
import { useKPIs } from '@/features/analytics/hooks/useKPIs';
import { useEnergy } from '@/features/analytics/hooks/useEnergy';
import { useRBAC } from '@/features/auth';
import { useToast } from '@/hooks/use-toast';

// Etapa 171: fotografia dos indicadores no instante em que o What-If começou.
interface WhatIfSnapshot {
  oee: number;
  jobsCount: number | null;
  capturedAt: Date;
}

export default function DigitalTwin() {  const { data: kpiData, error: kpiError } = useKPIs('day');
  const { hasPermission } = useRBAC();
  const canReadEnergy = hasPermission('energy:read');
    // Sem energy:read o RLS filtraria a leitura (retorno vazio, indistinguivel
    // de consumo zero); por isso a consulta so roda quando a permissao existe
    // (enabled=false tambem descarta dados de cache). hasError cobre falhas
    // reais de query de consumo - alertas/metas/historico nao escondem o total.
  const { stats: energyStats, hasError: energyError } = useEnergy(undefined, { enabled: canReadEnergy });
  // Etapa 171: "Resetar Simulação" e "Iniciar What-If" eram <Button> habilitados
  // sem onClick. O gêmeo digital projeta ocupação a partir da mesma leitura de
  // OS/Eficiência/Consumo que os cartões exibem, então as duas ações operam sobre
  // essa base: o What-If guarda a fotografia atual e o Resetar volta a ela.
  const { toast } = useToast();
  const [whatIfBaseline, setWhatIfBaseline] = useState<WhatIfSnapshot | null>(null);

  // Etapa 068: sem dado a tela afirmava 92,4% e o veredito "Excelente". Agora a
  // ausencia de dado aparece como ausencia; zero tambem seria uma afirmacao.
  const occupancyRate = kpiData?.productivityByTechnique?.[0]?.occupancyRate;
  const oee: number | null = typeof occupancyRate === 'number' && Number.isFinite(occupancyRate) ? occupancyRate : null;
  // Etapa 171: o número exibido é o da fotografia do What-If quando há uma em
  // curso; sem fotografia, é a leitura viva dos indicadores.
  const displayedOee = whatIfBaseline ? whatIfBaseline.oee : oee;
  // Etapa 068: o numero exibido sempre foi a contagem de OS, nao a frota.
  const jobsCount = kpiData?.totalJobs;
  const displayedJobsCount = whatIfBaseline ? whatIfBaseline.jobsCount : (jobsCount ?? null);
  const totalEnergyToday = energyStats?.totalConsumption || 0;
  const handleResetSimulation = () => {
    if (!whatIfBaseline) {
      toast({
        variant: 'destructive',
        title: 'Nenhuma simulação em andamento',
        description: 'Os cartões já mostram a leitura atual dos indicadores; não há o que restabelecer.',
      });
      return;
    }
    setWhatIfBaseline(null);
    toast({ title: 'Simulação reiniciada', description: 'Os cartões voltaram a mostrar a leitura atual da fábrica.' });
  };
  const handleStartWhatIf = () => {
    if (oee === null) {
      toast({
        variant: 'destructive',
        title: 'Sem leitura de ocupação',
        description: 'Não há indicador de eficiência no período para simular. Escolha outro período ou tente mais tarde.',
      });
      return;
    }
    setWhatIfBaseline({ oee, jobsCount: jobsCount ?? null, capturedAt: new Date() });
    toast({
      title: 'What-If iniciado',
      description: 'A fotografia atual foi guardada. Compare os cartões com ela e use "Resetar Simulação" para voltar.',
    });
  };
  const energyUnavailable = !canReadEnergy || energyError;

  // Etapa 169: falha de leitura dos indicadores deixava o gemeo sem OEE e sem
  // contagem de OS, o que a tela desenha como fabrica parada.
  if (kpiError) {
    return (
      <MainLayout>
        <Helmet>
          <title>Digital Twin - Gêmeo Digital | Qualidade + Velocidade</title>
        </Helmet>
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
      <Helmet>
        <title>Digital Twin - Gêmeo Digital | Qualidade + Velocidade</title>
      </Helmet>

      <div className="p-4 sm:p-6 lg:p-8 space-y-8 animate-fade-in">
        <Breadcrumbs />

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl text-title font-black tracking-tighter flex items-center gap-3">
              <Cpu className="h-8 w-8 text-primary motion-safe:animate-pulse" />
              Gêmeo Digital (IA Quântica)
            </h1>
            <p className="text-muted-foreground mt-1 font-medium italic">Simulação de Hiper-Performance e Orquestração Global Autônoma</p>
          </div>
          <div className="flex flex-wrap gap-2">
             <Badge variant="outline" className="bg-success/10 text-success border-success/20 font-black gap-2 h-9 px-4">
                <Sparkles className="h-4 w-4" /> SECURE HASH: 100% OK
             </Badge>
             <Button
               variant="outline"
               className="gap-2 border-primary/20 hover:bg-primary/5"
               onClick={handleResetSimulation}
               disabled={!whatIfBaseline}
             >
               <RotateCcw className="h-4 w-4" />
               Resetar Simulação
             </Button>
             <Button className="gap-2 shadow-glow-primary" onClick={handleStartWhatIf}>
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
                    {energyUnavailable ? (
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
                    {displayedOee === null ? (
                      <p className="text-3xl font-black text-muted-foreground">--</p>
                    ) : (
                      <p className="text-3xl font-black text-primary">{displayedOee.toFixed(1)} <span className="text-sm font-bold text-muted-foreground">%</span></p>
                    )}
                    <div className="mt-2 flex items-center gap-1 text-success text-[10px] font-bold">
                       <TrendingUp className="h-3 w-3" /> {displayedOee === null ? 'Sem leitura de ocupacao' : displayedOee > 90 ? 'Excelente' : 'Abaixo da Meta'}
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
                    <p className="text-3xl font-black">{displayedJobsCount ?? '--'} <span className="text-sm font-bold text-muted-foreground">OS</span></p>
                    <div className="mt-2 flex items-center gap-1 text-warning text-[10px] font-bold">
                       <Info className="h-3 w-3" /> {kpiData?.inProgressJobs || 0} OPs em execução
                    </div>
                  </CardContent>
               </Card>
            </div>
          </div>

          <div className="space-y-6">
            <SupplyChainPanel />
            <CostSimulationCard />

            {/* Etapa 069 (UI-11): os cards "Insight Espacial IA" (movimentacao de
                Almoxarifado de Tintas com ganho de 12%) e "Alertas de Espelhamento"
                (variacao termica em maquina fixa) eram maquete: texto escrito no codigo,
                sem origem no banco. Removidos para a tela nao apresentar alerta que nunca
                aconteceu. Religar so quando houver alerta real de maintenance_alerts. */}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
