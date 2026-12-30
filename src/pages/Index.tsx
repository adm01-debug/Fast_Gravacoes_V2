import { useNavFeedback } from '@/hooks/useNavFeedback';
import { Suspense, useMemo, ComponentType, useState, useCallback, useEffect } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { DateRange } from 'react-day-picker';
import { startOfDay, endOfDay } from 'date-fns';
import { MainLayout } from '@/components/layout/MainLayout';
import { ResponsiveGrid } from '@/components/layout/ResponsiveContainer';
import { StatsCard } from '@/components/dashboard/StatsCard';
import { useOperatorDashboardData } from '@/features/production';
import { useDashboardLayout, WidgetConfig } from '@/hooks/useDashboardLayout';
import { useDeepLinkFlag } from '@/hooks/useDeepLinkFlag';
import { useAuth } from '@/features/auth';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { StatsCardSkeleton, ContentTransition } from '@/components/loading';
import { DraggableWidget } from '@/components/dashboard/DraggableWidget';
import { DashboardEditControls } from '@/components/dashboard/DashboardEditControls';
import { SortableWidgetSection } from '@/components/dashboard/SortableWidgetSection';
import { SectionErrorBoundary } from '@/components/ui/section-error-boundary';
// ... DailySummaryCard lazy loaded below
import { Badge } from '@/components/ui/badge';
import { FavoritesDropdown, FavoriteButton } from '@/components/navigation/FavoritesManager';
import { ActivityLog, useRecentActivity } from '@/components/activity/ActivityLog';
import { OfflineBanner, ConnectionStatus } from '@/components/offline/OfflineBanner';
import { GamificationBanner } from '@/components/dashboard/GamificationBanner';
import { QuickActions } from '@/components/dashboard/QuickActions';
import { usePerformanceMetrics } from '@/features/production';

import { VoiceButton } from '@/components/voice/VoiceCommands';
const ActivityFeedWidget = lazyWithRetry(() => import('@/components/dashboard/ActivityFeedWidget').then(m => ({ default: m.ActivityFeedWidget })));
const InventoryAlertsWidget = lazyWithRetry(() => import('@/components/dashboard/InventoryAlertsWidget').then(m => ({ default: m.InventoryAlertsWidget })));
const BufferPromotionStatus = lazyWithRetry(() => import('@/components/dashboard/BufferPromotionStatus').then(m => ({ default: m.BufferPromotionStatus })));
const LiveMachineStatusPanel = lazyWithRetry(() => import('@/components/dashboard/LiveMachineStatusPanel').then(m => ({ default: m.LiveMachineStatusPanel })));
const AutoShiftSummary = lazyWithRetry(() => import('@/components/shift/AutoShiftSummary').then(m => ({ default: m.AutoShiftSummary })));
const QuickChat = lazyWithRetry(() => import('@/components/chat/QuickChat').then(m => ({ default: m.QuickChat })));
const MaintenanceAlertsWidget = lazyWithRetry(() => import('@/components/dashboard/MaintenanceAlertsWidget').then(m => ({ default: m.MaintenanceAlertsWidget })));
const EnergyWidget = lazyWithRetry(() => import('@/components/dashboard/EnergyWidget').then(m => ({ default: m.EnergyWidget })));
const PredictiveAnalyticsWidget = lazyWithRetry(() => import('@/components/dashboard/PredictiveAnalyticsWidget').then(m => ({ default: m.PredictiveAnalyticsWidget })));
const ShiftHandoverWidget = lazyWithRetry(() => import('@/components/dashboard/ShiftHandoverWidget').then(m => ({ default: m.ShiftHandoverWidget })));
const LeaderboardWidget = lazyWithRetry(() => import('@/components/dashboard/LeaderboardWidget').then(m => ({ default: m.LeaderboardWidget })));
const OperatorGoalsWidget = lazyWithRetry(() => import('@/components/dashboard/OperatorGoalsWidget').then(m => ({ default: m.OperatorGoalsWidget })));
const DailySummaryCard = lazyWithRetry(() => import('@/features/notifications/components/DailySummaryCard').then(m => ({ default: m.DailySummaryCard })));
const DashboardExport = lazyWithRetry(() => import('@/components/dashboard/DashboardExport').then(m => ({ default: m.DashboardExport })));
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';

import { ResumeCard } from '@/components/dashboard/ResumeCard';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useTabParam } from '@/hooks/use-tab-param';
import {
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Printer,
  User,
  Command,
  LayoutDashboard,
  TrendingUp,
  Table2,
  Clock,
  Cpu,
  MessageCircle,
  Brain,
  Users,
  ShieldCheck,
  KeyRound
} from 'lucide-react';


// Type definitions for widget components
interface WidgetComponentConfig {
  component: React.LazyExoticComponent<ComponentType<Record<string, never>>>;
  skeletonHeight: string;
}

// Lazy load heavy dashboard widgets
const OccupancyChart = lazyWithRetry(() => import('@/components/dashboard/OccupancyChart').then(m => ({ default: m.OccupancyChart })));
const RecentJobsTable = lazyWithRetry(() => import('@/components/dashboard/RecentJobsTable').then(m => ({ default: m.RecentJobsTable })));
const CompactTimeline = lazyWithRetry(() => import('@/components/dashboard/CompactTimeline').then(m => ({ default: m.CompactTimeline })));
const AlertsWidget = lazyWithRetry(() => import('@/components/dashboard/AlertsWidget').then(m => ({ default: m.AlertsWidget })));
const BufferStatusWidget = lazyWithRetry(() => import('@/components/dashboard/BufferStatusWidget').then(m => ({ default: m.BufferStatusWidget })));
const ConflictAlertsWidget = lazyWithRetry(() => import('@/components/dashboard/ConflictAlertsWidget').then(m => ({ default: m.ConflictAlertsWidget })));
const SmartSequencingWidget = lazyWithRetry(() => import('@/components/dashboard/SmartSequencingWidget').then(m => ({ default: m.SmartSequencingWidget })));
const LoadBalancingWidget = lazyWithRetry(() => import('@/components/dashboard/LoadBalancingWidget').then(m => ({ default: m.LoadBalancingWidget })));
const BottleneckWidget = lazyWithRetry(() => import('@/components/dashboard/BottleneckWidget').then(m => ({ default: m.BottleneckWidget })));
const OEELoadTrendWidget = lazyWithRetry(() => import('@/components/dashboard/OEELoadTrendWidget').then(m => ({ default: m.OEELoadTrendWidget })));

// Widget skeleton fallback with shimmer
function WidgetSkeleton({ className = "h-64" }: { className?: string }) {
  return (
    <Card className="glass-card overflow-hidden">
      <CardHeader className="pb-2">
        <div className="h-6 w-40 rounded bg-muted animate-pulse" />
      </CardHeader>
      <CardContent>
        <div className={`${className} rounded bg-muted relative overflow-hidden`}>
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-background/30 to-transparent animate-shimmer" />
        </div>
      </CardContent>
    </Card>
  );
}

// Widget component mapping with strict typing
const WIDGET_COMPONENTS: Record<string, WidgetComponentConfig> = {
  occupancy: { component: OccupancyChart, skeletonHeight: 'h-[320px]' },
  buffer: { component: BufferStatusWidget, skeletonHeight: 'h-32' },
  conflicts: { component: ConflictAlertsWidget, skeletonHeight: 'h-32' },
  alerts: { component: AlertsWidget, skeletonHeight: 'h-48' },
  sequencing: { component: SmartSequencingWidget, skeletonHeight: 'h-48' },
  loadbalancing: { component: LoadBalancingWidget, skeletonHeight: 'h-48' },
  bottleneck: { component: BottleneckWidget, skeletonHeight: 'h-48' },
  trends: { component: OEELoadTrendWidget, skeletonHeight: 'h-64' },
  timeline: { component: CompactTimeline, skeletonHeight: 'h-40' },
  jobs: { component: RecentJobsTable, skeletonHeight: 'h-64' },
};

// Widgets that operators should NOT see (coordinator/manager only)
const COORDINATOR_ONLY_WIDGETS = ['sequencing', 'loadbalancing', 'bottleneck', 'conflicts'];

// A.18.46 (onda 2): as abas validas do painel, para validar o ?tab= da URL.
type AbasDoPainel = 'overview' | 'efficiency' | 'timeline' | 'machines' | 'intelligence' | 'team' | 'chat' | 'jobs';
const ABAS_DO_PAINEL: readonly AbasDoPainel[] = ['overview', 'efficiency', 'timeline', 'machines', 'intelligence', 'team', 'chat', 'jobs'];

const Index = () => {
  usePageTitle("Dashboard | FAST GRAVAÇÕES", { "description": "Painel de controle principal do sistema FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO.", "og:title": "FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO", "og:description": "QUALIDADE + VELOCIDADE", "og:type": "website" });
  const { t } = useTranslation();
  // Hook mantido: registra telemetria de performance da tela; o valor nao e exibido aqui.
  usePerformanceMetrics('Dashboard');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfDay(new Date()),
    to: endOfDay(new Date()),
  });
  const { stats, machines, isLoading, isOperator, isCoordinator } = useOperatorDashboardData(dateRange);
  const { profile } = useAuth();
  const {
    widgets,
    isEditMode,
    setIsEditMode,
    reorderWidgets,
    toggleWidgetVisibility,
    resetLayout,
    getWidgetsBySection,
  } = useDashboardLayout();

  // A.18b.16: a paleta tinha "Personalizar Dashboard" e o comando so fechava
  // o menu. Agora o painel aceita endereco que ja abre em modo de edicao
  // (?editar=1), usado pela paleta e por link compartilhado.
  const modoEdicaoPorLink = useDeepLinkFlag('editar');
  useEffect(() => {
    if (modoEdicaoPorLink) setIsEditMode(true);
  }, [modoEdicaoPorLink, setIsEditMode]);

  const handleToggleWidgetVisibility = useCallback((id: string) => {
    toggleWidgetVisibility(id);
  }, [toggleWidgetVisibility]);

  const handleResetLayout = useCallback(() => {
    resetLayout();
  }, [resetLayout]);

  const handleToggleEditMode = useCallback(() => {
    setIsEditMode((prev: boolean) => !prev);
  }, [setIsEditMode]);

  // Centralized filter for role-based widget visibility
  const filterWidgetsForRole = useMemo(() => {
    return (widgetsList: WidgetConfig[]) => {
      if (!isOperator) return widgetsList;
      return widgetsList.filter(w => !COORDINATOR_ONLY_WIDGETS.includes(w.id));
    };
  }, [isOperator]);

  // Filtered widgets for DashboardEditControls (centralized, avoiding repetition)
  const filteredWidgetsForControls = useMemo(() => {
    return filterWidgetsForRole(widgets);
  }, [widgets, filterWidgetsForRole]);

  const mainWidgets = useMemo(() => filterWidgetsForRole(getWidgetsBySection('main')), [getWidgetsBySection, filterWidgetsForRole]);
  const sidebarWidgets = useMemo(() => filterWidgetsForRole(getWidgetsBySection('sidebar')), [getWidgetsBySection, filterWidgetsForRole]);
  const efficiencyWidgets = useMemo(() => filterWidgetsForRole(getWidgetsBySection('efficiency')), [getWidgetsBySection, filterWidgetsForRole]);
  const bottomWidgets = useMemo(() => filterWidgetsForRole(getWidgetsBySection('bottom')), [getWidgetsBySection, filterWidgetsForRole]);

  const renderWidget = useCallback((widgetId: string) => {
    const config = WIDGET_COMPONENTS[widgetId];
    if (!config) return null;

    const Component = config.component;
    return (
      <DraggableWidget
        key={widgetId}
        id={widgetId}
        isEditMode={isEditMode}
        onToggleVisibility={() => handleToggleWidgetVisibility(widgetId)}
      >
        <SectionErrorBoundary compact><Suspense fallback={<WidgetSkeleton className={config.skeletonHeight} />}>
          <Component />
        </Suspense></SectionErrorBoundary>
      </DraggableWidget>
    );
  }, [isEditMode, handleToggleWidgetVisibility]);

  const handleReorder = useCallback((section: WidgetConfig['section'], activeId: string, overId: string) => {
    reorderWidgets(section, activeId, overId);
  }, [reorderWidgets]);

  // #168/#169: a atividade vem da trilha real de auditoria (audit_log), que
  // antes ficava desconectada — o painel nunca saía do estado vazio.
  const { entries: activityEntries } = useRecentActivity();
  const navigate = useNavigate();
  // A.18.73: o toque que troca de tela responde antes da rota montar.
  const { avancar: avancarImediato } = useNavFeedback();

  // State for active tab
  // A.18.46 (onda 2): a aba aberta mora em ?tab=.
  const [activeTab, setActiveTab] = useTabParam<AbasDoPainel>('overview', ABAS_DO_PAINEL);

  return (
    <MainLayout>
      {/* Offline Banner */}
      <OfflineBanner />

      <div className="h-full flex flex-col py-3 lg:py-4">
        {/* Compact Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5 px-1 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-1.5 h-8 rounded-full gradient-primary motion-safe:animate-pulse-glow" />
            <h1 className="text-display-lg tracking-tighter">
              <span className="gradient-text">FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO</span>
            </h1>
            <Badge variant="outline" className="hidden sm:flex gap-1.5 px-2.5 border-primary/30 bg-primary/5 text-primary text-[10px] font-black uppercase shadow-[0_0_15px_rgba(255,90,31,0.1)]">
               <ShieldCheck className="h-3 w-3" /> QUALIDADE + VELOCIDADE
            </Badge>
            <FavoriteButton path="/" name={t('dashboard.title')} />
            {isOperator && (
              <Badge variant="secondary" className="gap-1 text-xs glass">
                <User className="h-3 w-3" />
                {profile?.full_name || t('operators.title')}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <DateRangePicker date={dateRange} setDate={setDateRange} className="mr-1" />
            {/* Reserva a caixa do botao real de exportacao em vez de uma largura
                fixa: mesma borda, padding, icone, espacamento e rotulo (visivel
                so a partir de `sm`), com o texto transparente. Assim o browser
                calcula a largura e a Badge e o VoiceButton ao lado nao se
                deslocam quando o chunk preguicoso resolve. */}
            <Suspense
              fallback={
                <div
                  aria-hidden
                  className="inline-flex h-8 items-center gap-2 rounded-md border-2 border-transparent bg-muted/40 px-3 text-sm font-medium text-transparent animate-pulse no-export"
                >
                  <span className="h-4 w-4" />
                  <span className="hidden sm:inline">Exportar</span>
                </div>
              }
            >
              <DashboardExport />
            </Suspense>
            {/* Added visual indicator for password reset requests to ensure visibility even if Realtime fails */}
            {isCoordinator && stats.delayed > 0 && (
              <Badge 
                variant="destructive" 
                className="cursor-pointer animate-pulse"
                onPointerDown={avancarImediato} onClick={() => navigate('/settings?tab=users')}
              >
                <KeyRound className="h-3.5 w-3.5 mr-1" />
                Resets Pendentes
              </Badge>
            )}
            <ConnectionStatus />
            <VoiceButton className="no-export" />
            <FavoritesDropdown onNavigate={(path) => navigate(path)} className="no-export" />
            <Badge
              variant="outline"
              className="hidden md:flex gap-1.5 cursor-pointer hover:bg-primary/8 hover:border-primary/30 transition-all duration-200 no-export"
              onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }))}
            >
              <Command className="h-3 w-3" />
              <span className="text-xs">⌘K</span>
            </Badge>
            <DashboardEditControls
              isEditMode={isEditMode}
              widgets={filteredWidgetsForControls}
              onToggleEditMode={handleToggleEditMode}
              onResetLayout={handleResetLayout}
              onToggleWidget={handleToggleWidgetVisibility}
              className="no-export"
            />
          </div>
        </div>

        {/* A.18.130: retomada — ultima tela e ordens em andamento. */}
        <SectionErrorBoundary compact>
          <ResumeCard />
        </SectionErrorBoundary>

        <GamificationBanner />
        {/* O cartao "Acoes Rapidas" e renderizado uma vez so, dentro do grid de
            widgets editaveis (mais abaixo). A copia fixa daqui duplicava o
            cartao na tela e quebrava a busca por ele nos testes. */}
        <SectionErrorBoundary compact><Suspense fallback={<div className="h-10 bg-muted animate-pulse rounded-lg mb-4" />}>
          <BufferPromotionStatus />
        </Suspense></SectionErrorBoundary>

        {/* Edit Mode Indicator */}
        {isEditMode && (
          <div className="bg-primary/10 border border-primary/20 rounded-lg p-2 text-center text-sm text-primary mb-3 shrink-0">
            {t('common.edit')} - {t('kanban.dragHint')}
          </div>
        )}

        {/* Compact Stats Row */}
        <ContentTransition
          isLoading={isLoading}
          skeleton={
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 shrink-0">
              {[1, 2, 3, 4].map(i => (
                <StatsCardSkeleton key={i} />
              ))}
            </div>
          }
        >
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5 shrink-0 stagger-children">
            <StatsCard
              title={t('dashboard.jobsQueue')}
              value={stats.todayScheduled.toString()}
              subtitle={`${stats.scheduled} ${t('jobs.statuses.scheduled')}`}
              icon={Calendar}
              variant="primary"
              compact
            />
            <StatsCard
              title={t('dashboard.jobsInProduction')}
              value={stats.inProgress.toString()}
              subtitle={`${machines.length} ${t('machines.title')}`}
              icon={Printer}
              variant="info"
              compact
            />
            <StatsCard
              title={t('dashboard.jobsFinished')}
              value={stats.todayCompleted.toString()}
              subtitle={`${stats.completedPieces.toLocaleString('pt-BR')} pçs`}
              icon={CheckCircle2}
              variant="success"
              compact
            />
            <StatsCard
              title={t('alerts.types.warning')}
              value={stats.delayed.toString()}
              subtitle={stats.delayed > 0 ? t('alerts.types.warning') : t('common.success')}
              icon={AlertTriangle}
              variant="warning"
              compact
            />
          </div>
        </ContentTransition>

        {/* Tabbed Dashboard Content - Takes remaining space */}
        <Tabs defaultValue="overview" value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
          <TabsList className="w-full justify-start glass p-1 h-auto shrink-0 rounded-xl gap-1">
            <TabsTrigger value="overview" className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md transition-all duration-200">
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden sm:inline">{t('dashboard.overview', 'Visão Geral')}</span>
            </TabsTrigger>
            {!isOperator && (
              <TabsTrigger value="efficiency" className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md transition-all duration-200">
                <TrendingUp className="h-4 w-4" />
                <span className="hidden sm:inline">{t('dashboard.efficiency', 'Eficiência')}</span>
              </TabsTrigger>
            )}
            <TabsTrigger value="timeline" className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md transition-all duration-200">
              <Clock className="h-4 w-4" />
              <span className="hidden sm:inline">{t('dashboard.timeline', 'Timeline')}</span>
            </TabsTrigger>
            <TabsTrigger value="machines" className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md transition-all duration-200">
              <Cpu className="h-4 w-4" />
              <span className="hidden sm:inline">{t('machines.title', 'Máquinas')}</span>
            </TabsTrigger>
            <TabsTrigger value="intelligence" className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md transition-all duration-200">
              <Brain className="h-4 w-4" />
              <span className="hidden sm:inline">{t('intelligence.title', 'Inteligência')}</span>
            </TabsTrigger>
            <TabsTrigger value="team" className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md transition-all duration-200">
              <Users className="h-4 w-4" />
              <span className="hidden sm:inline">{t('team.title', 'Equipe')}</span>
            </TabsTrigger>
            <TabsTrigger value="chat" className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md transition-all duration-200">
              <MessageCircle className="h-4 w-4" />
              <span className="hidden sm:inline">{t('common.chat', 'Chat')}</span>
            </TabsTrigger>
            <TabsTrigger value="jobs" className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md transition-all duration-200">
              <Table2 className="h-4 w-4" />
              <span className="hidden sm:inline">{t('jobs.title', 'Jobs')}</span>
            </TabsTrigger>
          </TabsList>


          {/* Overview Tab - Main Dashboard */}
          <TabsContent value="overview" className="flex-1 mt-4 min-h-0">
            <ScrollArea className="h-full">
              <div className="space-y-6 pb-20 pr-2">
                {/* Main Dashboard Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Left Column: Stats & Trends */}
                  <div className="lg:col-span-8 space-y-6">
                    <SortableWidgetSection
                      section="main"
                      widgets={mainWidgets}
                      onReorder={handleReorder}
                      className="space-y-6"
                    >
                      {mainWidgets.map(w => renderWidget(w.id))}
                    </SortableWidgetSection>
                  </div>

                  {/* Right Column: Alerts & Side Widgets */}
                  <div className="lg:col-span-4 space-y-6">
                    <SectionErrorBoundary compact>
                      <QuickActions />
                    </SectionErrorBoundary>

                    <SectionErrorBoundary compact><Suspense fallback={<WidgetSkeleton className="h-40" />}>
                      <AutoShiftSummary />
                      <InventoryAlertsWidget />
                    </Suspense></SectionErrorBoundary>

                    <SortableWidgetSection
                      section="sidebar"
                      widgets={sidebarWidgets}
                      onReorder={handleReorder}
                      className="space-y-6"
                    >
                      {sidebarWidgets.map(w => renderWidget(w.id))}
                    </SortableWidgetSection>

                    <SectionErrorBoundary compact><Suspense fallback={<WidgetSkeleton className="h-40" />}>
                      <ActivityFeedWidget />
                    </Suspense></SectionErrorBoundary>
                  </div>
                </div>

                {/* Bottom Section: Efficiency Widgets (Manager/Coord Only) */}
                {!isOperator && (
                  <div className="space-y-4">
                    <h2 className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground/50 px-1">
                      {t('dashboard.smartLogistics', 'Logística Inteligente')}
                    </h2>
                    <SortableWidgetSection
                      section="efficiency"
                      widgets={efficiencyWidgets}
                      direction="horizontal"
                      onReorder={handleReorder}
                      className="grid grid-cols-1 md:grid-cols-3 gap-6"
                    >
                      {efficiencyWidgets.map(w => renderWidget(w.id))}
                    </SortableWidgetSection>
                  </div>
                )}

                {/* Full Width Footer Widgets */}
                <div className="space-y-6">
                  <SortableWidgetSection
                    section="bottom"
                    widgets={bottomWidgets}
                    onReorder={handleReorder}
                    className="space-y-6"
                  >
                    {bottomWidgets.map(w => renderWidget(w.id))}
                  </SortableWidgetSection>
                </div>
              </div>
            </ScrollArea>
          </TabsContent>
          
          {/* Jobs Tab */}
          <TabsContent value="jobs" className="flex-1 mt-4 min-h-0">
            <ScrollArea className="h-full">
              <div className="pr-2">
                <RecentJobsTable />
              </div>
            </ScrollArea>
          </TabsContent>

          {/* Efficiency Tab - For Coordinators/Managers */}
          {!isOperator && (
            <TabsContent value="efficiency" className="flex-1 mt-4 min-h-0">
              <ScrollArea className="h-full">
                <div className="pr-2 space-y-6">
                   <div className="h-full bg-card/50 rounded-xl border border-dashed border-border flex items-center justify-center p-12 text-center">
                      <div className="max-w-md space-y-4">
                        <TrendingUp className="h-12 w-12 text-primary mx-auto opacity-20" />
                        <h2 className="text-lg font-bold">Módulo de Eficiência Avançada</h2>
                        <p className="text-muted-foreground text-sm">Este módulo está sendo consolidado com o Dashboard principal para uma experiência integrada.</p>
                      </div>
                   </div>
                   
                   {activityEntries.length > 0 && (
                    <div className="mt-6">
                      <ActivityLog
                        entries={activityEntries}
                        title="Atividade Recente"
                        maxHeight="300px"
                      />
                    </div>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>
          )}

          {/* Timeline Tab */}
          <TabsContent value="timeline" className="flex-1 mt-4 min-h-0">
            <ScrollArea className="h-full">
              <div className="pr-2">
                <SectionErrorBoundary compact><Suspense fallback={<WidgetSkeleton className="h-[600px]" />}>
                  <CompactTimeline />
                </Suspense></SectionErrorBoundary>
              </div>
            </ScrollArea>
          </TabsContent>

          {/* Machines Tab - Live Status */}
          <TabsContent value="machines" className="flex-1 mt-4 min-h-0">
            <ScrollArea className="h-full">
              <div className="pr-2">
                <LiveMachineStatusPanel />
              </div>
            </ScrollArea>
          </TabsContent>

          {/* Intelligence & Insights Tab */}
          <TabsContent value="intelligence" className="flex-1 mt-4 min-h-0">
            <ScrollArea className="h-full">
              <ResponsiveGrid variant="dashboard" gap="md" className="pr-2">
                <PredictiveAnalyticsWidget />
                <OEELoadTrendWidget />
                <AlertsWidget />
                <MaintenanceAlertsWidget />
                <EnergyWidget />
              </ResponsiveGrid>
            </ScrollArea>
          </TabsContent>

          {/* Team Tab */}
          <TabsContent value="team" className="flex-1 mt-4 min-h-0">
            <ScrollArea className="h-full">
              <ResponsiveGrid variant="two-column" gap="md" className="pr-2">
                <LeaderboardWidget />
                <ShiftHandoverWidget />
                <OperatorGoalsWidget />
                <DailySummaryCard />
              </ResponsiveGrid>
            </ScrollArea>
          </TabsContent>

          {/* Chat Tab */}
          <TabsContent value="chat" className="flex-1 mt-4 min-h-0">
            <div className="h-full">
              <SectionErrorBoundary compact><Suspense fallback={<div className="h-full bg-muted animate-pulse rounded-lg" />}>
                <QuickChat />
              </Suspense></SectionErrorBoundary>
            </div>
          </TabsContent>

          {/* Jobs Tab */}
          <TabsContent value="jobs" className="flex-1 mt-4 min-h-0">
            <ScrollArea className="h-full">
              <div className="pr-2">
                <RecentJobsTable />
              </div>
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </div>

    </MainLayout>
  );
};

export default Index;
