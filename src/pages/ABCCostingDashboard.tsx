import { useState } from 'react';
import { useTabDefault } from '@/hooks/use-tab-default';
import { Calculator, DollarSign, TrendingUp, Package, RotateCcw, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { DashboardSkeleton } from '@/components/ui/DashboardSkeleton';
import { useABCCosts } from '@/hooks/useABCCosts';
import { ABCCostPoolsCard } from '@/components/abc/ABCCostPoolsCard';
import { ABCTechniqueChart } from '@/components/abc/ABCTechniqueChart';
import { ABCCostBreakdownChart } from '@/components/abc/ABCCostBreakdownChart';
import { ABCJobCostsTable } from '@/components/abc/ABCJobCostsTable';
import { ABCActivityRatesCard } from '@/components/abc/ABCActivityRatesCard';
// Conflito aditivo: o diálogo de catálogo (atividades + pools) vem da #540 e o
// card de atividades na aba Configuração, da #568. Os dois ficam — só o diálogo
// gerencia pool de custo, e o card é o que o teste da #568 exige na aba.
import { ABCCatalogManagerDialog } from '@/components/abc/ABCCatalogManagerDialog';
import { ABCParametersCard } from '@/components/abc/ABCParametersCard';
import { ABCActivitiesCard } from '@/components/abc/ABCActivitiesCard';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { AIFinancialAdvisor } from '@/components/abc/AIFinancialAdvisor';
import { MainLayout } from '@/components/layout/MainLayout';
import { EmptyState } from '@/components/ui/empty-state';
import { usePageTitle } from '@/hooks/usePageTitle';


export default function ABCCostingDashboard() {
  // A.18.46 (onda 2): a aba aberta fica em ?tab= para o link abrir direto nela.
  const { propriedadesAbas } = useTabDefault('overview', ['overview', 'jobs', 'config']);
  usePageTitle("Custeio ABC");
  const {
    activities,
    costPools,
    activityRates,
    jobCosts,
    jobs,
    techniques,
    isLoading,
    error,
    refetchAll,
    getJobCostSummary,
    getTechniqueCostSummary,
    totalBudget,
    totalAllocatedCost,
    averageUnitCost,
    calculateJobCost,
    calculateAllJobsCosts,
    updateActivityRate,
    updateCostPoolBudget,
    podeGerenciarCatalogo,
    isSavingCatalog,
    createActivity,
    updateActivity,
    deactivateActivity,
    createCostPool,
    updateCostPool,
    deactivateCostPool,
    abcSettings,
    updateABCSettings,
  } = useABCCosts();

  const [catalogoAberto, setCatalogoAberto] = useState(false);

  const jobSummaries = jobs
    .map(job => getJobCostSummary(job.id))
    .filter((s): s is NonNullable<typeof s> => s !== null && s.total_cost > 0);

  const techniqueSummaries = getTechniqueCostSummary();

  if (isLoading) {
    return (
      <MainLayout>
        <div className="space-y-6 p-6">
          <div className="flex flex-col gap-2 mb-8">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-4 w-96" />
          </div>
          <DashboardSkeleton rows={6} columns={4} />
        </div>
      </MainLayout>
    );
  }

  // Etapa 166: falha de leitura zerava os custos e a tela dizia "sem custo apurado".
  if (error) {
    return (
      <MainLayout>
        <div className="space-y-6 p-6">
          <EmptyState
            variant="error"
            title="Não foi possível carregar os custos"
            description="A leitura das atividades, dos centros de custo ou das ordens de serviço falhou, então os valores desta tela não representam o custo real. Nada foi alterado: tente novamente para recarregar."
            action={{ label: "Tentar novamente", onClick: () => refetchAll(), icon: <RotateCcw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <Breadcrumbs />

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3">
                <h1 className="text-3xl text-title font-black tracking-tighter uppercase">
                  <span className="gradient-text animate-pulse-glow">Custeio ABC</span>
                </h1>
            </div>
            <p className="text-muted-foreground font-black uppercase tracking-widest text-xs opacity-70">
              Custo por atividade de cada OS
            </p>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="card-glass hover-lift">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-primary/10">
                  <DollarSign className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Orçamento Mensal</p>
                  <p className="text-2xl font-bold text-title">
                    {totalBudget.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="card-glass hover-lift">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-success/10">
                  <Calculator className="h-6 w-6 text-success" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Custo Alocado</p>
                  <p className="text-2xl font-bold text-title text-success">
                    {totalAllocatedCost.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="card-glass hover-lift">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-warning/10">
                  <TrendingUp className="h-6 w-6 text-warning" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Custo Unitário Médio</p>
                  <p className="text-2xl font-bold text-title text-warning">
                    {averageUnitCost.toLocaleString('pt-BR', {
                      style: 'currency',
                      currency: 'BRL',
                      minimumFractionDigits: 4
                    })}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="card-glass hover-lift">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-purple-500/10">
                  <Package className="h-6 w-6 text-purple-500" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Jobs Custeados</p>
                  <p className="text-2xl font-bold text-title text-purple-500">
                    {jobSummaries.length}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Main Content */}
        <Tabs {...propriedadesAbas} className="space-y-6">
          <TabsList className="bg-muted/50">
            <TabsTrigger value="overview">Visão Geral</TabsTrigger>
            <TabsTrigger value="jobs">Custos por Job</TabsTrigger>
            <TabsTrigger value="config">Configuração</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <div className="grid grid-cols-1 gap-6">
                  <ABCTechniqueChart data={techniqueSummaries} />
                  <ABCCostBreakdownChart costPools={costPools} jobCosts={jobCosts} />
                </div>
              </div>
              <div className="lg:col-span-1">
                <AIFinancialAdvisor />
              </div>
            </div>

            <ABCCostPoolsCard
              costPools={costPools}
              totalAllocated={totalAllocatedCost}
              onUpdateBudget={(id, budget) => updateCostPoolBudget.mutate({ id, monthly_budget: budget })}
            />
          </TabsContent>

          <TabsContent value="jobs">
            <ABCJobCostsTable
              jobSummaries={jobSummaries}
              onRecalculate={(jobId) => calculateJobCost.mutate(jobId)}
              onRecalculateAll={() => calculateAllJobsCosts.mutate()}
              isRecalculating={calculateJobCost.isPending || calculateAllJobsCosts.isPending}
            />
          </TabsContent>

          <TabsContent value="config" className="space-y-6">
            <div className="flex items-center justify-end">
              <Button variant="outline" onClick={() => setCatalogoAberto(true)}>
                <Settings2 className="h-4 w-4 mr-2" />
                Gerenciar catálogo
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ABCActivitiesCard
                activities={activities}
                techniques={techniques}
                onCreate={(input) => createActivity.mutate(input)}
                onUpdate={(input) => updateActivity.mutate(input)}
                onDeactivate={(id) => deactivateActivity.mutate(id)}
                isSaving={createActivity.isPending || updateActivity.isPending}
              />
              <ABCActivityRatesCard
                activities={activities}
                costPools={costPools}
                activityRates={activityRates}
                onUpdateRate={(data) => updateActivityRate.mutate(data)}
              />
              <ABCCostPoolsCard
                costPools={costPools}
                totalAllocated={totalAllocatedCost}
                onUpdateBudget={(id, budget) => updateCostPoolBudget.mutate({ id, monthly_budget: budget })}
                onNewPool={podeGerenciarCatalogo ? () => setCatalogoAberto(true) : undefined}
                onDeactivatePool={podeGerenciarCatalogo ? (id) => deactivateCostPool.mutate(id) : undefined}
                isSaving={isSavingCatalog}
              />
            </div>

              <ABCParametersCard
                laborHoursFactor={abcSettings?.labor_hours_factor ?? 0}
                onUpdateFactor={(factor) => updateABCSettings.mutate({ labor_hours_factor: factor })}
                canManage={podeGerenciarCatalogo}
                isSaving={updateABCSettings.isPending}
              />

            <ABCCatalogManagerDialog
              open={catalogoAberto}
              onOpenChange={setCatalogoAberto}
              activities={activities}
              costPools={costPools}
              techniques={techniques}
              canManage={podeGerenciarCatalogo}
              isSaving={isSavingCatalog}
              onCreateActivity={(input) => createActivity.mutate(input)}
              onUpdateActivity={(input) => updateActivity.mutate(input)}
              onDeactivateActivity={(id) => deactivateActivity.mutate(id)}
              onCreateCostPool={(input) => createCostPool.mutate(input)}
              onUpdateCostPool={(input) => updateCostPool.mutate(input)}
              onDeactivateCostPool={(id) => deactivateCostPool.mutate(id)}
            />
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
