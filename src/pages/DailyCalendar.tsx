import { useState, useMemo, useRef, useEffect, useCallback, Suspense } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { useSearchParams } from 'react-router-dom';
import { format, isToday, addDays, subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { parseDateOnly, formatDateOnly } from '@/lib/dateUtils';
import { Clock, RefreshCw } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LiveRegion } from '@/components/accessibility';
import { JobDetailsModal } from '@/components/jobs/JobDetailsModal';
import { useHighlightAfterClose } from '@/hooks/use-highlight-after-close';
const AgendaView = lazyWithRetry(() => import('@/components/calendar/AgendaView').then(m => ({ default: m.AgendaView })));
const CalendarHeader = lazyWithRetry(() => import('@/components/calendar/CalendarHeader').then(m => ({ default: m.CalendarHeader })));
import { CalendarFilters } from '@/components/calendar/CalendarFilters';
const CalendarTimeline = lazyWithRetry(() => import('@/components/calendar/CalendarTimeline').then(m => ({ default: m.CalendarTimeline })));
import { CalendarLegend } from '@/components/calendar/CalendarLegend';
import { DensityMinimap } from '@/components/calendar/DensityMinimap';
import { CalendarToolbar } from '@/components/calendar/CalendarToolbar';
import { CalendarOnboarding } from '@/components/calendar/CalendarOnboarding';
import { CalendarEmptyState } from '@/components/calendar/CalendarEmptyState';
import { CalendarSkeleton } from '@/components/calendar/CalendarSkeleton';
import { MobileFAB } from '@/components/calendar/MobileFAB';
import { OptimizationAssistant } from '@/components/calendar/OptimizationAssistant';
import { ConflictResolutionPanel } from '@/components/calendar/ConflictResolutionPanel';
import { QuickJobDrawer } from '@/components/calendar/QuickJobDrawer';
import { PlanningEfficiencyDashboard } from '@/components/planning/PlanningEfficiencyDashboard';
import { useSchedulingData, useJobNavigation, useSmartSequencingWithActions } from '@/features/jobs';
import { useCalendarFilters } from '@/hooks/useCalendarFilters';
import { useCalendarPreferences } from '@/hooks/useCalendarPreferences';
import { useCalendarHotkeys } from '@/hooks/useCalendarHotkeys';
import { useSchedulingConflicts } from '@/features/jobs';
import { useMachineUtilization } from '@/features/production';
import { DbJob } from '@/features/jobs';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { SectionErrorBoundary } from '@/components/ui/section-error-boundary';
import { useDevice } from '@/hooks/use-device';
import { exportElementToPdf, downloadICalFeed } from '@/lib/calendarExports';
import { toast } from 'sonner';
import '@/components/calendar/calendar-print.css';

const START_HOUR = 7;
const END_HOUR = 21;

export default function DailyCalendar() {
  const [searchParams] = useSearchParams();
  const initialDate = useMemo(() => {
    const q = searchParams.get('date');
    if (q) {
      const d = new Date(q);
      if (!isNaN(d.getTime())) return d;
    }
    return new Date();
  }, [searchParams]);

  const [selectedDate, setSelectedDate] = useState<Date>(initialDate);
  const [selectedJob, setSelectedJob] = useState<DbJob | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'timeline' | 'agenda'>('timeline');
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [quickJobOpen, setQuickJobOpen] = useState(false);
  const [quickJobMachineId, setQuickJobMachineId] = useState<string>();
  const [quickJobTime, setQuickJobTime] = useState<{ hour: number; minute: number }>();
  const printAreaRef = useRef<HTMLDivElement>(null);
  const { isMobile } = useDevice();

  const dayKey = format(selectedDate, 'yyyy-MM-dd');
  const { jobs, techniques, machines, getTechniqueById, refetchJobs, error: schedulingError, isLoadingJobs, isLoading: isLoadingScheduling } = useSchedulingData({ start: dayKey, end: dayKey });
  const { conflicts } = useSchedulingConflicts();
  const { prefs, setZoom, setGroupBy, toggleOverlay, completeOnboarding } =
    useCalendarPreferences('daily');
  const {
    filters,
    updateFilter,
    toggleArrayValue,
    clearFilters,
    activeCount,
    applyFilters,
  } = useCalendarFilters('daily-calendar-filters-v1');

  // Show onboarding once
  useEffect(() => {
    // Navegador automatizado (Playwright/e2e): o tour não abre sozinho — o
    // overlay do Dialog intercepta cliques e quebra os testes de agenda.
    if (typeof navigator !== 'undefined' && navigator.webdriver) return;

    if (!prefs.onboardingDone) {
      const t = setTimeout(() => setOnboardingOpen(true), 600);
      return () => clearTimeout(t);
    }
  }, [prefs.onboardingDone]);

  useCalendarHotkeys({ selectedDate, onDateChange: setSelectedDate, scope: 'daily' });

  const effectiveViewMode = isMobile ? 'agenda' : viewMode;

  const dayJobs = useMemo(() => {
    const filtered = applyFilters(jobs);
    return filtered.filter((job) => {
      const jobDate = parseDateOnly(job.scheduled_date);
      return (
        !!jobDate &&
        jobDate.getDate() === selectedDate.getDate() &&
        jobDate.getMonth() === selectedDate.getMonth() &&
        jobDate.getFullYear() === selectedDate.getFullYear()
      );
    });
  }, [jobs, selectedDate, applyFilters]);

  const filteredMachines = useMemo(() => {
    let m = machines;
    if (filters.techniques.length) m = m.filter((x) => filters.techniques.includes(x.technique_id));
    if (filters.machines.length) m = m.filter((x) => filters.machines.includes(x.id));
    return m;
  }, [machines, filters.techniques, filters.machines]);

  // Etapa 283 — `OptimizationAssistant` exibia "Setup Estimado: 142 min" fixo.
  // Passa a receber a media real de `techniques.setup_time` das tecnologias
  // agendadas no dia; sem dado, o card nao aparece.
  const setupTimeByTechnique = useMemo(() => {
    const minutosPorTechnique: Record<string, number> = {};
    dayJobs.forEach((job) => {
      const tech = techniques.find((t) => t.id === job.technique_id);
      const setup = Number(tech?.setup_time ?? NaN);
      if (Number.isFinite(setup) && setup > 0) minutosPorTechnique[job.technique_id] = setup;
    });
    return minutosPorTechnique;
  }, [dayJobs, techniques]);

  const jobsByMachine = useMemo(() => {
    const grouped: Record<string, DbJob[]> = {};
    dayJobs.forEach((job) => {
      if (!job.machine_id) return;
      if (!grouped[job.machine_id]) grouped[job.machine_id] = [];
      grouped[job.machine_id].push(job);
    });
    return grouped;
  }, [dayJobs]);

  const utilizationByMachine = useMachineUtilization(dayJobs, {
    startHour: START_HOUR,
    endHour: END_HOUR,
  });

  const dayConflicts = useMemo(
    () => conflicts.filter((c) => format(c.date, 'yyyy-MM-dd') === dayKey),
    [conflicts, dayKey]
  );
  const conflictJobIds = useMemo(() => {
    const set = new Set<string>();
    dayConflicts.forEach((c) => c.jobs.forEach((j) => set.add(j.id)));
    return set;
  }, [dayConflicts]);

  const currentTimePosition = useMemo(() => {
    if (!isToday(selectedDate)) return null;
    const now = new Date();
    const minutes = (now.getHours() - START_HOUR) * 60 + now.getMinutes();
    const totalMinutes = (END_HOUR - START_HOUR) * 60;
    if (minutes < 0 || minutes > totalMinutes) return null;
    return `${(minutes / totalMinutes) * 100}%`;
  }, [selectedDate]);

  // A.18b.41: o botao "Otimizar Agenda (IA)" da linha do tempo so mostrava um
  // toast. Aqui ele aplica de verdade a sequencia sugerida para as maquinas
  // visiveis no dia: agrupa por cor para cortar troca de cilindro e grava a
  // nova ordem pela RPC transacional do sequenciamento.
  const { suggestions: sequencingSuggestions, applySequencing, isApplying: isOptimizing } = useSmartSequencingWithActions();
  const handleOptimizeDay = useCallback(async () => {
    const machineIds = new Set(filteredMachines.map((m) => m.id));
    const doDia = sequencingSuggestions.filter(
      (s) => machineIds.has(s.machineId) && s.date === formatDateOnly(selectedDate),
    );
    if (doDia.length === 0) {
      toast.info('Nenhuma sequencia a otimizar neste dia', {
        description: 'A IA so sugere troca quando ha duas ou mais ordens na mesma maquina e no mesmo dia.',
      });
      return;
    }
    let aplicadas = 0;
    let falhas = 0;
    let minutos = 0;
    for (const suggestion of doDia) {
      try {
        const result = await applySequencing(suggestion);
        aplicadas += 1;
        minutos += result.estimatedSavings;
      } catch {
        falhas += 1;
      }
    }
    if (aplicadas > 0) {
      await refetchJobs();
      // O proprio sequenciamento ja avisa maquina por maquina; aqui so entra o
      // resumo quando alguma falhou, para o operador nao achar que reordenou tudo.
      if (falhas > 0) {
        toast.error('Otimizacao aplicada em parte', {
          description: `${aplicadas} maquina(s) reordenada(s), ~${minutos} min poupados; ${falhas} falha(s).`,
        });
      }
      return;
    }
    toast.error('Nao foi possivel otimizar a agenda', {
      description: 'A gravacao das novas sequencias falhou. Nada foi alterado: tente de novo.',
    });
  }, [filteredMachines, sequencingSuggestions, applySequencing, selectedDate, refetchJobs]);

  const handleJobClick = useCallback((job: DbJob) => {
    setSelectedJob(job);
    setIsModalOpen(true);
  }, []);

  // A.18.137: anterior/proxima dentro do detalhe, sobre as OS do dia exibido.
  const jobNavigation = useJobNavigation(dayJobs, selectedJob, handleJobClick);
  // A.18.138: ao fechar o detalhe, o cartao da agenda volta a receber foco e destaque.
  useHighlightAfterClose(isModalOpen, selectedJob?.id);

  const handleExportPdf = async () => {
    if (!printAreaRef.current) return;
    try {
      toast.loading('Gerando PDF…', { id: 'pdf' });
      await exportElementToPdf(
        printAreaRef.current,
        `agenda-${format(selectedDate, 'yyyy-MM-dd')}.pdf`
      );
      toast.success('PDF gerado com sucesso', { id: 'pdf' });
    } catch {
      toast.error('Falha ao gerar PDF', { id: 'pdf' });
    }
  };

  const handleExportICal = () => {
    downloadICalFeed(
      dayJobs,
      machines,
      `agenda-${format(selectedDate, 'yyyy-MM-dd')}.ics`,
      `FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO — ${format(selectedDate, 'dd MMM yyyy', { locale: ptBR })}`
    );
    toast.success('Calendário iCal exportado');
  };

  const handleOnboardingClose = () => {
    setOnboardingOpen(false);
    completeOnboarding();
  };

  const handleSlotClick = (machineId: string, hour: number, minute: number) => {
    setQuickJobMachineId(machineId);
    setQuickJobTime({ hour, minute });
    setQuickJobOpen(true);
  };

  // Etapa 262: falha de leitura deixava a tela vazia, indistinguivel de "sem OS no periodo".
  // Etapa 199/215: enquanto as ordens carregam, `jobs` vem vazio e a tela caia
  // no estado vazio — dizia que o periodo nao tem nada quando so nao tinha
  // carregado. O CalendarSkeleton existia no repo sem nenhum consumidor.
  if (isLoadingJobs) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6">
          <CalendarSkeleton title="Calendário Diário" />
        </div>
      </MainLayout>
    );
  }

  if (schedulingError) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6">
          <EmptyState
            variant="error"
            titleAs="h1"
            title="Não foi possível carregar o calendário diário"
            description="A leitura das ordens de serviço, das técnicas ou das máquinas falhou, então a agenda do dia não representa a produção real. Nada foi alterado: tente novamente para recarregar."
            action={{ label: "Tentar novamente", onClick: () => refetchJobs(), icon: <RefreshCw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }

  // Sem este ramo a agenda aparecia vazia durante a leitura, indistinguivel de "sem OS no dia".
  if (isLoadingScheduling) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6" role="status" aria-busy="true" aria-label="Carregando a agenda do dia">
          <CalendarSkeleton title="Calendário Diário" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <JobDetailsModal job={selectedJob} open={isModalOpen} onOpenChange={setIsModalOpen} {...jobNavigation} />
      <QuickJobDrawer
        open={quickJobOpen}
        onOpenChange={setQuickJobOpen}
        selectedDate={selectedDate}
        selectedMachineId={quickJobMachineId}
        selectedTime={quickJobTime}
        machines={machines}
        techniques={techniques}
        onSuccess={refetchJobs}
      />
      <CalendarOnboarding open={onboardingOpen} onClose={handleOnboardingClose} />

      <div ref={printAreaRef} className="p-4 sm:p-6 space-y-4 sm:space-y-6 animate-fade-in-up calendar-print-area">
        <Breadcrumbs />

        <PlanningEfficiencyDashboard />

        {dayConflicts.length > 0 && (
          <ConflictResolutionPanel
            conflicts={dayConflicts}
            onResolved={() => refetchJobs()}
          />
        )}

        <SectionErrorBoundary compact><Suspense fallback={<div className="h-20 bg-muted animate-pulse rounded-lg" />}>
          <CalendarHeader
            title="FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO"
            subtitle="Visualização completa da agenda por máquina | QUALIDADE + VELOCIDADE"
            selectedDate={selectedDate}
            onDateChange={setSelectedDate}
            onPrev={() => setSelectedDate(subDays(selectedDate, 1))}
            onNext={() => setSelectedDate(addDays(selectedDate, 1))}
            onToday={() => setSelectedDate(new Date())}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            showViewToggle={!isMobile}
            conflictCount={dayConflicts.length}
            jobCount={dayJobs.length}
            filtersSlot={
              <CalendarFilters
                filters={filters}
                jobs={jobs}
                techniques={techniques}
                machines={machines}
                activeCount={activeCount}
                onToggle={toggleArrayValue}
                onUpdate={updateFilter}
                onClear={clearFilters}
              />
            }
          />
        </Suspense></SectionErrorBoundary>

        <div className="hidden sm:flex print:hidden">
          <CalendarToolbar
            zoom={prefs.zoom}
            onZoomChange={setZoom}
            groupBy={prefs.groupBy}
            onGroupByChange={setGroupBy}
            overlays={prefs.overlays}
            onToggleOverlay={toggleOverlay}
            onExportPdf={handleExportPdf}
            onExportICal={handleExportICal}
            onShowOnboarding={() => setOnboardingOpen(true)}
            extraSlot={
              <OptimizationAssistant
                utilizationByMachine={utilizationByMachine}
                machineCount={filteredMachines.length}
                setupTimeByTechnique={setupTimeByTechnique}
              />
            }
          />
        </div>

        {dayConflicts.length > 0 && (
          <ConflictResolutionPanel conflicts={dayConflicts} onResolved={() => refetchJobs()} />
        )}

        {dayJobs.length === 0 ? (
          <Card className="bg-card border border-border/40 rounded-xl">
            <CardContent>
              <CalendarEmptyState hasFilters={activeCount > 0} onClearFilters={clearFilters} />
            </CardContent>
          </Card>
        ) : effectiveViewMode === 'agenda' ? (
          <Card className="bg-card border border-border/40 rounded-xl">
            <CardHeader className="border-b border-border/40 pb-3 px-3 sm:px-6">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm sm:text-lg text-title gradient-text flex items-center gap-2">
                  <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                  <span>{format(selectedDate, 'EEEE, dd MMM', { locale: ptBR })}</span>
                  <LiveRegion
                    message={`Agenda de ${format(selectedDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}: ${dayJobs.length} job${dayJobs.length !== 1 ? 's' : ''}`}
                  />
                </CardTitle>
                <Badge variant="outline" className="border-primary/30 text-primary">
                  {dayJobs.length} job{dayJobs.length !== 1 ? 's' : ''}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-3 sm:p-4">
              <SectionErrorBoundary compact><Suspense fallback={<div className="h-80 bg-muted animate-pulse rounded-lg" />}>
                <AgendaView
                  jobs={dayJobs}
                  machines={filteredMachines}
                  techniques={techniques}
                  selectedDate={selectedDate}
                  onJobClick={handleJobClick}
                />
              </Suspense></SectionErrorBoundary>
            </CardContent>
          </Card>
        ) : (
          <Card className="bg-card border border-border/40 rounded-xl overflow-hidden">
            <CardHeader className="border-b border-border/40 pb-3 px-3 sm:px-6">
              <CardTitle className="text-sm sm:text-lg text-title gradient-text flex items-center gap-2">
                <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span className="hidden sm:inline">
                  {format(selectedDate, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                </span>
                <span className="sm:hidden">
                  {format(selectedDate, 'EEEE, dd MMM', { locale: ptBR })}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <DensityMinimap jobs={dayJobs} startHour={START_HOUR} endHour={END_HOUR} />
              <LiveRegion
                message={`${dayJobs.length} agendamentos e ${dayConflicts.length} conflitos nesta data`}
              />
              <SectionErrorBoundary compact><Suspense fallback={<div className="h-80 bg-muted animate-pulse rounded-lg" />}>
                <CalendarTimeline
                  machines={filteredMachines}
                  techniques={techniques}
                  jobsByMachine={jobsByMachine}
                  conflictJobIds={conflictJobIds}
                  startHour={START_HOUR}
                  endHour={END_HOUR}
                  currentTimePosition={currentTimePosition}
                  getTechniqueById={getTechniqueById as (id: string) => ReturnType<typeof getTechniqueById>}
                  onJobClick={handleJobClick}
                  onSlotClick={handleSlotClick}
                  zoom={prefs.zoom}
                  groupBy={prefs.groupBy}
                  overlays={prefs.overlays}
                  utilizationByMachine={utilizationByMachine}
                  onRefresh={refetchJobs}
                  allJobs={jobs}
                  onOptimize={() => { void handleOptimizeDay(); }}
                  optimizing={isOptimizing}
                />
              </Suspense></SectionErrorBoundary>
            </CardContent>
          </Card>
        )}

        <CalendarLegend />
      </div>

      <MobileFAB />
    </MainLayout>
  );
}
