import { useState, useMemo, useCallback, useEffect } from 'react';
import { useFuseSearch } from '@/hooks/useFuseSearch';
import { useDeepLinkFlag } from '@/hooks/useDeepLinkFlag';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  DndContext, DragOverlay, closestCorners,
  KeyboardSensor, PointerSensor, useSensor, useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { FlowOnboarding } from '@/components/onboarding/FlowOnboarding';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { JobDetailsModal } from '@/components/jobs/JobDetailsModal';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { DroppableColumn } from '@/components/kanban/DroppableColumn';
import { DragOverlayCard } from '@/components/kanban/DragOverlayCard';
import { KanbanMetricsBar } from '@/components/kanban/KanbanMetricsBar';
import { KanbanFiltersBar, ViewMode, SwimlanesMode } from '@/components/kanban/KanbanFiltersBar';
import { KanbanAIAdvisor } from '@/components/kanban/KanbanAIAdvisor';
import { SmartSequencingPanel } from '@/components/planning/SmartSequencingPanel';
import { LoadBalancingPanel } from '@/components/planning/LoadBalancingPanel';
import { PlanningEfficiencyDashboard } from '@/components/planning/PlanningEfficiencyDashboard';
import { StuckJobsPanel } from '@/components/scheduling/StuckJobsPanel';
import { CapacityHealthPanel } from '@/components/scheduling/CapacityHealthPanel';
import { useKanbanDragDrop } from '@/features/jobs';
import { FavoriteButton, FavoritesDropdown } from '@/components/navigation/FavoritesManager';
// Breadcrumbs removed - handled by MainLayout
import {
  Clock, Package, Calendar, Play, CheckCircle2,
  AlertTriangle, RotateCcw, Pause, Command, Trash2, Palette, PackageSearch} from 'lucide-react';
import { useSchedulingData } from '@/features/jobs';
// Etapa 180: a leitura em conjunto para em JOBS_LIST_LIMIT. Sem este aviso o
// Kanban escondia OS excedentes como se fossem todas.
import { JobsTruncationAlert } from '@/features/jobs/components/JobsTruncationAlert';
import { DbJob } from '@/features/jobs';
import { JobStatus, assertTransition, canTransition, jobsService } from '@/features/jobs';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useConfirmation } from '@/contexts/ConfirmationContext';
import { motion } from 'framer-motion';
import { useJobDeepLink } from '@/hooks/useJobDeepLink';
import { useHighlightAfterClose } from '@/hooks/use-highlight-after-close';
import { FirstPieceQueue } from '@/components/jobs/FirstPieceQueue';

const statusColumns: { status: JobStatus; label: string; icon: React.ElementType; color: string }[] = [
  { status: 'queue', label: 'Na Fila', icon: Clock, color: 'text-indicator-info' },
  { status: 'ready', label: 'No Jeito', icon: Package, color: 'text-indicator-warning' },
  { status: 'scheduled', label: 'Agendado', icon: Calendar, color: 'text-accent-purple' },
  { status: 'production', label: 'Em Produção', icon: Play, color: 'text-accent-cyan' },
  { status: 'finished', label: 'Finalizado', icon: CheckCircle2, color: 'text-indicator-success' },
];

const exceptionStatuses: { status: JobStatus; label: string; icon: React.ElementType; color: string }[] = [
  { status: 'paused', label: 'Pausado', icon: Pause, color: 'text-indicator-warning' },
  { status: 'delayed', label: 'Atrasado', icon: AlertTriangle, color: 'text-indicator-danger' },
  { status: 'rework', label: 'Retrabalho', icon: RotateCcw, color: 'text-accent-pink' },
  // Esperas: a OS não pode começar; sai daqui de volta para a fila.
  { status: 'waiting_art', label: 'Aguardando arte', icon: Palette, color: 'text-indicator-warning' },
  { status: 'waiting_material', label: 'Aguardando material', icon: PackageSearch, color: 'text-indicator-warning' },
];

// A.3.4: colunas de destino do menu "Mover para…" — cada cartão só oferece
// o que a máquina de estados aceita (canTransition).
const ALL_KANBAN_COLUMNS: { status: JobStatus; label: string }[] = [
  ...statusColumns.map(c => ({ status: c.status, label: c.label })),
  ...exceptionStatuses.map(c => ({ status: c.status, label: c.label })),
];

const quickActionMap: Record<string, { status: JobStatus; label: string }> = {
  'start': { status: 'production', label: 'Em Produção' },
  'pause': { status: 'paused', label: 'Pausado' },
  'finish': { status: 'finished', label: 'Finalizado' },
  'resume': { status: 'production', label: 'Em Produção' },
};

export default function KanbanBoard() {
  const navigate = useNavigate();
  // A.18.41: `window.confirm` bloqueia a thread e não respeita o tema nem o
  // leitor de tela. Este é o mesmo diálogo usado pelo resto do sistema.
  const { confirm } = useConfirmation();
  const queryClient = useQueryClient();

  // Deep link: /kanban?os=OS-123 abre o quadro ja filtrado pela OS lida no
  // QR. Sem isso o operador que escaneia a etiqueta tinha que redigitar o
  // numero no campo de busca para achar a mesma OS.
  const [searchParams] = useSearchParams();
  // A.18b.16: "Recolher Todas as Colunas" na paleta so fechava o menu. O
  // endereco /kanban?editar=1 liga o modo de edicao, que recolhe tudo de uma
  // vez (e expande quando o usuario desliga).
  const modoEdicaoKanban = useDeepLinkFlag('editar');
  const [colunasRecolhidas, setColunasRecolhidas] = useState<Record<string, boolean>>({});
  const colunaRecolhida = (status: string) => colunasRecolhidas[status] ?? modoEdicaoKanban;
  const alternarColuna = (status: string, collapsed: boolean) =>
    setColunasRecolhidas((prev) => ({ ...prev, [status]: collapsed }));
  const orderFromUrl = searchParams.get('os') ?? '';
  // N63: a paleta de comandos ("Abrir Filtros") aplica filtros pela URL, para
  // valer tambem quando o Kanban ja esta montado em outra aba.
  const filtroDaUrl = searchParams.get('filtros');
  const paramsDeFiltro = `${searchParams.get('tecnica') ?? ''}|${searchParams.get('prioridade') ?? ''}|${searchParams.get('maquina') ?? ''}|${filtroDaUrl ?? ''}`;

  // Filters (initialized from localStorage)
  const [searchTerm, setSearchTerm] = useState(orderFromUrl);

  // O parametro pode chegar depois de o componente montar (navegacao interna):
  // ajusta no render, sem efeito, para nao piscar a lista inteira antes.
  const [orderAplicada, setOrderAplicada] = useState(orderFromUrl);
  if (orderFromUrl && orderFromUrl !== orderAplicada) {
    setOrderAplicada(orderFromUrl);
    setSearchTerm(orderFromUrl);
  }
  const safeGetItem = (key: string, fallback: string): string => {
    try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
  };
  // A.18.48: filtros na URL (tecnica/prioridade/maquina), com a preferencia
  // salva como ponto de partida quando a URL nao traz nada.
  const [selectedTechnique, setSelectedTechniqueState] = useState(() => searchParams.get('tecnica') || safeGetItem('kanban-filter-technique', 'all'));
  const [selectedPriority, setSelectedPriorityState] = useState(() => searchParams.get('prioridade') || safeGetItem('kanban-filter-priority', 'all'));
  const [selectedMachine, setSelectedMachineState] = useState(() => searchParams.get('maquina') || safeGetItem('kanban-filter-machine', 'all'));
  const [, setSearchParamsUrl] = useSearchParams();
  const escreverFiltro = (chave: string, valor: string) => {
    const next = new URLSearchParams(searchParams);
    if (!valor || valor === 'all') next.delete(chave);
    else next.set(chave, valor);
    setSearchParamsUrl(next, { replace: true });
  };
  const setSelectedTechnique = (next: string) => { setSelectedTechniqueState(next); escreverFiltro('tecnica', next); };
  const setSelectedPriority = (next: string) => { setSelectedPriorityState(next); escreverFiltro('prioridade', next); };
  const setSelectedMachine = (next: string) => { setSelectedMachineState(next); escreverFiltro('maquina', next); };
  const [viewMode, setViewMode] = useState<ViewMode>(() => safeGetItem('kanban-view-mode', 'expanded') as ViewMode);
  const [swimlanesMode, setSwimlanesMode] = useState<SwimlanesMode>(() => safeGetItem('kanban-swimlanes-mode', 'none') as SwimlanesMode);

  // Aplicar no render (sem efeito) quando a URL muda com o Kanban ja montado.
  const [filtrosAplicados, setFiltrosAplicados] = useState(paramsDeFiltro);
  if (paramsDeFiltro !== filtrosAplicados) {
    setFiltrosAplicados(paramsDeFiltro);
    if (searchParams.get('tecnica')) setSelectedTechniqueState(searchParams.get('tecnica') as string);
    if (searchParams.get('prioridade')) setSelectedPriorityState(searchParams.get('prioridade') as string);
    if (searchParams.get('maquina')) setSelectedMachineState(searchParams.get('maquina') as string);
  }

  // Persist filters on change
  useEffect(() => {
    try {
      localStorage.setItem('kanban-filter-technique', selectedTechnique);
      localStorage.setItem('kanban-filter-priority', selectedPriority);
      localStorage.setItem('kanban-filter-machine', selectedMachine);
      localStorage.setItem('kanban-view-mode', viewMode);
      localStorage.setItem('kanban-swimlanes-mode', swimlanesMode);
    } catch { /* quota exceeded or private browsing */ }
  }, [selectedTechnique, selectedPriority, selectedMachine, viewMode, swimlanesMode]);

  // Selection
  const [selectedJobs, setSelectedJobs] = useState<Set<string>>(new Set());

  // Modal
  const [selectedJob, setSelectedJob] = useState<DbJob | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const {
    jobs, techniques, machines,
    isLoading: isLoadingJobs, isLoadingTechniques,
    error: schedulingError, refetchAll,
    getTechniqueById, getMachineById,
    jobsUpdatedAt, isFetchingJobs,
  } = useSchedulingData();
  // A.18.125: `?modal=job&id=` abre o detalhe da OS direto, vindo de qualquer link.
  const { deepLinkJob, openJob, clearDeepLink } = useJobDeepLink<DbJob>(jobs);
  // A URL manda: outra OS no link (fila, setas, aviso) substitui a que ficou guardada do ultimo clique.
  if (deepLinkJob && deepLinkJob.id !== selectedJob?.id) setSelectedJob(deepLinkJob);
  const activeJobDeepLinked = selectedJob ?? deepLinkJob;
  const isJobModalOpen = isModalOpen || deepLinkJob !== null;
  // A.18.138: ao fechar o detalhe, o cartao de origem volta a receber foco e destaque.
  useHighlightAfterClose(isJobModalOpen, activeJobDeepLinked?.id);

  const handleJobsUpdate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['jobs'] });
  }, [queryClient]);

  const { activeJob, isUpdating, handleDragStart, handleDragOver, handleDragEnd, handleDragCancel } =
    useKanbanDragDrop({ jobs, onJobsUpdate: handleJobsUpdate });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Fuzzy search
  const fuseSearchedJobs = useFuseSearch(jobs, searchTerm, {
    keys: ['client', 'product', 'order_number'],
    threshold: 0.3,
  });

  // Apply all filters
  const filteredJobs = useMemo(() => {
    return fuseSearchedJobs.filter(job => {
      if (selectedTechnique !== 'all' && job.technique_id !== selectedTechnique) return false;
      if (selectedPriority !== 'all' && job.priority !== selectedPriority) return false;
      if (selectedMachine !== 'all' && job.machine_id !== selectedMachine) return false;
      return true;
    });
  }, [fuseSearchedJobs, selectedTechnique, selectedPriority, selectedMachine]);

  const activeFiltersCount = [selectedTechnique, selectedPriority, selectedMachine]
    .filter(v => v !== 'all').length;


  // A.18.137: anterior/proxima dentro do detalhe, sobre a mesma lista da tela.
  const jobNavigation = useMemo(() => {
    if (!activeJobDeepLinked) return {};
    const indice = filteredJobs.findIndex((j) => j.id === activeJobDeepLinked.id);
    if (indice < 0) return {};
    const irPara = (alvo: DbJob) => {
      if (deepLinkJob) openJob(alvo.id);
      else {
        setSelectedJob(alvo);
        setIsModalOpen(true);
      }
    };
    return {
      onPrevious: indice > 0 ? () => irPara(filteredJobs[indice - 1]) : undefined,
      onNext: indice < filteredJobs.length - 1 ? () => irPara(filteredJobs[indice + 1]) : undefined,
      positionLabel: `${indice + 1} de ${filteredJobs.length}`,
    };
  }, [activeJobDeepLinked, filteredJobs, deepLinkJob, openJob]);
  const getJobsByStatus = useCallback((status: JobStatus) => {
    return filteredJobs.filter(job => job.status === status);
  }, [filteredJobs]);

  const handleJobClick = (dbJob: DbJob) => {
    openJob(dbJob.id);
    setSelectedJob(dbJob);
    setIsModalOpen(true);
  };

  const handleSelectJob = useCallback((id: string) => {
    setSelectedJobs(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleClearFilters = () => {
    setSelectedTechniqueState('all');
    setSelectedPriorityState('all');
    setSelectedMachineState('all');
    const semFiltros = new URLSearchParams(searchParams);
    semFiltros.delete('tecnica');
    semFiltros.delete('prioridade');
    semFiltros.delete('maquina');
    setSearchParamsUrl(semFiltros, { replace: true });
    setSearchTerm('');
  };

  // Quick actions
  const handleQuickAction = useCallback(async (jobId: string, action: string) => {
    // A.3.4: acao move:<status> vem do menu Mover para — teclado e acessibilidade,
    // sem precisar arrastar o cartao entre colunas.
    const mapping = action.startsWith('move:')
      ? {
          status: action.slice(5) as JobStatus,
          label: ALL_KANBAN_COLUMNS.find(c => c.status === action.slice(5))?.label ?? action.slice(5),
        }
      : quickActionMap[action];
    if (!mapping) return;

    const job = jobs.find(j => j.id === jobId);
    if (!job) return;

    try {
      assertTransition(job.status as JobStatus, mapping.status);
    } catch (err) {
      toast.error('Transição não permitida', {
        description: err instanceof Error ? err.message : 'Estado inválido'
      });
      return;
    }

    // Etapa 051: inicio, fim, operador e validacao de transicao sao
    // carimbados por jobsService.updateStatus - as copias locais nao
    // respeitavam a retomada nem atribuiam o operador.

    // A.18.75: a linha devolvida traz o updated_at que o banco gravou. Usar o
    // updated_at antigo do array aqui faria o Desfazer falhar sempre em
    // JobConflictError, porque a marca ja teria mudado.
    let movido: DbJob | null = null;
    try {
      movido = await jobsService.updateStatus(jobId, mapping.status, undefined, {
        expectedUpdatedAt: jobs.find((j) => j.id === jobId)?.updated_at ?? undefined,
      });
    } catch {
      toast.error('Erro ao atualizar status');
      return;
    }
    toast.success(`Job movido para "${mapping.label}"`, {
      action: {
        label: 'Desfazer',
        onClick: async () => {
          if (!job) return;
          try {
            await jobsService.updateStatus(jobId, job.status as JobStatus, undefined, {
              expectedUpdatedAt: movido?.updated_at ?? null,
              // A.18.75: devolve tambem inicio/fim/operador — sem isso o job
              // voltava para "Agendado" com o cronometro rodando.
              restore: {
                actual_start_time: job.actual_start_time ?? null,
                actual_end_time: job.actual_end_time ?? null,
                operator_id: job.operator_id ?? null,
              },
            });
          } catch {
            toast.error('Nao foi possivel desfazer: o job ja avancou');
            return;
          }
          handleJobsUpdate();
        }
      }
    });
    handleJobsUpdate();
  }, [jobs, handleJobsUpdate]);

  // Bulk actions
  const handleBulkAction = useCallback(async (action: 'delete' | 'move' | 'rework' | 'pause', targetStatus?: JobStatus) => {
    if (selectedJobs.size === 0) return;

    const selectedJobsList = jobs.filter(j => selectedJobs.has(j.id));

    if (action === 'move' && targetStatus) {
      // Validate all transitions before updating any
      const invalid = selectedJobsList.filter(j => !canTransition(j.status as JobStatus, targetStatus as JobStatus));
      if (invalid.length > 0) {
        toast.error(`${invalid.length} job(s) não podem ser movidos para "${targetStatus}" a partir do estado atual`);
        return;
      }

      // Etapa 051: uma unica implementacao de carimbo (updateStatus).

      const results = await Promise.allSettled(selectedJobsList.map(j =>
        jobsService.updateStatus(j.id, targetStatus as JobStatus, undefined, { expectedUpdatedAt: j.updated_at })));
      const errors = results.filter(r => r.status === 'rejected').map(r => r.reason);
      if (errors.length > 0) {
        toast.error(`Erro ao mover jobs: ${errors.map((e) => (e && typeof e === 'object' && 'message' in e ? e.message : String(e))).join('; ')}`);
        return;
      }
      const allColumns = [...statusColumns, ...exceptionStatuses];
      const statusLabel = allColumns.find(c => c.status === targetStatus)?.label ?? targetStatus;
      toast.success(`${selectedJobs.size} jobs movidos para "${statusLabel}"`);
      setSelectedJobs(new Set());
      handleJobsUpdate();
    } else if (action === 'rework') {
      const invalid = selectedJobsList.filter(j => !canTransition(j.status as JobStatus, 'rework' as JobStatus));
      if (invalid.length > 0) {
        toast.error(`${invalid.length} job(s) não podem ser enviados para Retrabalho a partir do estado atual`);
        return;
      }
      const results = await Promise.allSettled(selectedJobsList.map(j =>
        jobsService.updateStatus(j.id, 'rework' as JobStatus, undefined, { expectedUpdatedAt: j.updated_at })));
      const errors = results.filter(r => r.status === 'rejected').map(r => r.reason);
      if (errors.length > 0) {
        toast.error(`Erro ao marcar retrabalho: ${errors.map((e) => (e && typeof e === 'object' && 'message' in e ? e.message : String(e))).join('; ')}`);
        return;
      }
      toast.success(`${selectedJobs.size} jobs marcados como Retrabalho`);
      setSelectedJobs(new Set());
      handleJobsUpdate();
    } else if (action === 'delete') {
      const ids = Array.from(selectedJobs);
      try {
        // Uma unica operacao para o lote: o banco revalida status/contadores no
        // proprio DELETE e devolve as linhas que realmente sairam, entao a tela
        // nao anuncia exclusao que a policy ou a promocao automatica impediram.
        const { deleted, refused } = await jobsService.deleteMany(ids);

        if (deleted.length > 0) {
          toast.success(`${deleted.length} jobs excluídos permanentemente`);
          setSelectedJobs(new Set(refused.map(item => item.id)));
          handleJobsUpdate();
        }
        if (refused.length > 0) {
          toast.error(
            `${refused.length} job(s) não foram excluídos: ` +
              refused.map(item => `${item.id.slice(0, 8)} — ${item.reason}`).join('; ')
          );
        }
      } catch (error) {
        // A recusa do banco chega em `refused`; este catch cobre a falha da API
        // (rede/edge), que antes sumia como promessa rejeitada sem nenhum aviso.
        toast.error(`Erro ao excluir jobs: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }, [selectedJobs, jobs, handleJobsUpdate]);

  // Swimlane grouping
  const swimlaneGroups = useMemo(() => {
    if (swimlanesMode === 'none') return null;

    if (swimlanesMode === 'technique') {
      const groups = new Map<string, { label: string; color: string; jobs: DbJob[] }>();
      techniques.forEach(t => groups.set(t.id, { label: t.name, color: t.color, jobs: [] }));
      groups.set('unknown', { label: 'Sem técnica', color: '#888', jobs: [] });

      filteredJobs.forEach(job => {
        const group = groups.get(job.technique_id) || (groups.get('unknown') ?? { label: '', color: '', jobs: [] });
        group.jobs.push(job);
      });

      return Array.from(groups.entries())
        .filter(([_, g]) => g.jobs.length > 0)
        .map(([id, g]) => ({ id, ...g }));
    }

    if (swimlanesMode === 'machine') {
      const groups = new Map<string, { label: string; color: string; jobs: DbJob[] }>();
      (machines || []).forEach(m => groups.set(m.id, { label: m.name, color: '#888', jobs: [] }));
      groups.set('unassigned', { label: 'Sem máquina', color: '#888', jobs: [] });

      filteredJobs.forEach(job => {
        const key = job.machine_id || 'unassigned';
        const group = groups.get(key) || (groups.get('unassigned') ?? { label: '', color: '', jobs: [] });
        group.jobs.push(job);
      });

      return Array.from(groups.entries())
        .filter(([_, g]) => g.jobs.length > 0)
        .map(([id, g]) => ({ id, ...g }));
    }

    return null;
  }, [swimlanesMode, filteredJobs, techniques, machines]);

  if (isLoadingJobs || isLoadingTechniques) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6 lg:p-8 space-y-4">
          <Skeleton className="h-10 w-48" />
          <div className="grid grid-cols-6 gap-2">
            {[1,2,3,4,5,6].map(i => <Skeleton key={i} className="h-16" />)}
          </div>
          <div className="flex gap-4">
            {[1,2,3,4,5].map(i => <Skeleton key={i} className="h-[400px] w-[280px]" />)}
          </div>
        </div>
      </MainLayout>
    );
  }

  // Etapa 259: falha de leitura deixava o quadro vazio, indistinguivel de "nenhuma OS".
  if (schedulingError) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6 lg:p-8">
          <EmptyState
            variant="error"
            title="Não foi possível carregar o quadro"
            description="A leitura das ordens de serviço, das técnicas ou das máquinas falhou, então o quadro não representa a produção real. Nada foi alterado: tente novamente para recarregar."
            action={{ label: "Tentar novamente", onClick: () => refetchAll(), icon: <RotateCcw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }

  const renderColumns = (jobsForColumns: DbJob[], getJobsByStatusFn: (s: JobStatus) => DbJob[]) => (
    <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-thin">
      {[...statusColumns, ...exceptionStatuses].map((column) => (
        <DroppableColumn
          key={column.status}
          {...column}
          moveTargets={ALL_KANBAN_COLUMNS}
          jobs={getJobsByStatusFn(column.status)}
          getTechniqueById={getTechniqueById}
          getMachineById={getMachineById}
          onJobClick={handleJobClick}
          viewMode={viewMode}
          selectedJobs={selectedJobs}
          onSelectJob={handleSelectJob}
          onQuickAction={handleQuickAction}
        />
      ))}
    </div>
  );

  return (
    <MainLayout>
      <JobDetailsModal
        job={activeJobDeepLinked}
        {...jobNavigation}
        open={isJobModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
          if (!open) clearDeepLink();
        }}
      />

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="p-4 sm:p-6 lg:p-8 space-y-4 animate-fade-in-up">
          <FlowOnboarding flow="kanban" />
          {/* Breadcrumbs removed - handled by MainLayout */}

          {/* A.18.71: a acao primaria fica sempre no mesmo lugar do titulo
              (a direita), em vez de espalhada pelo corpo da pagina.
              A.18.36: titulo e acoes no PageHeader. A barra de acoes em massa
              (selecao de cards) continua sendo barra contextual abaixo. */}
          <PageHeader
            showBreadcrumbs={false}
            title="Kanban"
            description={`Arraste cards para alterar status${isUpdating ? ' • Atualizando...' : ''}`}
            actions={
              <>
                <FavoriteButton path="/kanban" name="Kanban" />
                <FavoritesDropdown onNavigate={(path) => navigate(path)} />
                <Badge variant="outline" className="hidden md:flex gap-1.5 cursor-pointer hover:bg-muted transition-colors">
                  <Command className="h-3 w-3" /><span className="text-xs">⌘K</span>
                </Badge>
              </>
            }
          />
          {/* A.18.82: operador precisa saber se esta vendo dado velho */}
          {jobsUpdatedAt ? (
            <p className="-mt-2 text-xs text-muted-foreground/80">
              • Atualizado às {new Date(jobsUpdatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              {isFetchingJobs ? ' (atualizando...)' : ''}
            </p>
          ) : null}

          <FirstPieceQueue />

          <JobsTruncationAlert filters={{ recentOnly: true }} />

          {/* Planning Efficiency Dashboard */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <PlanningEfficiencyDashboard />
          </motion.div>

          <CapacityHealthPanel />

          {/* Smart Panels */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SmartSequencingPanel />
            <LoadBalancingPanel />
            <StuckJobsPanel />
          </div>

          {/* AI Advisor */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <KanbanAIAdvisor />
          </motion.div>

          {/* Metrics Bar */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4 }}
          >
            <KanbanMetricsBar jobs={jobs} />
          </motion.div>

          {/* Filters Bar */}
          <KanbanFiltersBar
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            selectedTechnique={selectedTechnique}
            onTechniqueChange={setSelectedTechnique}
            selectedPriority={selectedPriority}
            onPriorityChange={setSelectedPriority}
            selectedMachine={selectedMachine}
            onMachineChange={setSelectedMachine}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            swimlanesMode={swimlanesMode}
            onSwimlanesChange={setSwimlanesMode}
            techniques={techniques}
            machines={machines || []}
            activeFiltersCount={activeFiltersCount}
            onClearFilters={handleClearFilters}
          />

          {/* Bulk actions bar */}
          {selectedJobs.size > 0 && (
            <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20 sticky top-2 z-30 backdrop-blur-md shadow-lg animate-in slide-in-from-top-4 duration-300">
              <Badge variant="secondary" className="font-bold">{selectedJobs.size} selecionados</Badge>
              <div className="h-4 w-px bg-border/50 mx-1 hidden sm:block" />
              <Button size="sm" variant="outline" className="h-7 text-[10px] uppercase font-bold tracking-wider gap-1 border-indicator-info/30 text-indicator-info hover:bg-indicator-info/10" onClick={() => handleBulkAction('move', 'production')}>
                <Play className="h-3 w-3" /> Iniciar Produção
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-[10px] uppercase font-bold tracking-wider gap-1 border-indicator-success/30 text-indicator-success hover:bg-indicator-success/10" onClick={() => handleBulkAction('move', 'finished')}>
                <CheckCircle2 className="h-3 w-3" /> Finalizar
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-[10px] uppercase font-bold tracking-wider gap-1 border-accent-pink/30 text-accent-pink hover:bg-accent-pink/10" onClick={() => handleBulkAction('rework')}>
                <RotateCcw className="h-3 w-3" /> Retrabalho
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-[10px] uppercase font-bold tracking-wider gap-1 border-indicator-danger/30 text-indicator-danger hover:bg-indicator-danger/10" onClick={async () => {
                // A.18.126: "estes jobs" não dizia nada — quem apaga em lote
                // precisa ver na confirmação o que e quanto está apagando.
                const selecionados = filteredJobs.filter(j => selectedJobs.has(j.id));
                const nomes = selecionados.slice(0, 3).map(j => `${j.client} · ${j.product}`);
                const restantes = selecionados.length - nomes.length;
                const ok = await confirm({
                  title: selecionados.length === 1
                    ? 'Excluir permanentemente este job?'
                    : `Excluir permanentemente ${selecionados.length} jobs?`,
                  description: [
                    nomes.length ? `${nomes.join('; ')}${restantes > 0 ? ` e mais ${restantes}` : ''}.` : '',
                    'A exclusão não tem desfazer.',
                  ].filter(Boolean).join(' '),
                  confirmLabel: 'Excluir',
                  variant: 'destructive',
                });
                if (ok) handleBulkAction('delete');
              }}>
                <Trash2 className="h-3 w-3" /> Excluir
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-[10px] uppercase font-bold tracking-wider ml-auto text-muted-foreground" onClick={() => setSelectedJobs(new Set())}>
                Limpar seleção
              </Button>
            </div>
          )}

          {/* Main Kanban Board */}
          {swimlanesMode !== 'none' && swimlaneGroups ? (
            // Swimlanes view
            <div className="space-y-4">
              {swimlaneGroups.map(group => (
                <Card key={group.id} className="glass-card">
                  <CardHeader className="pb-3 pt-4 px-4">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: group.color }} />
                      {group.label}
                      <Badge variant="secondary" className="text-xs ml-1">{group.jobs.length}</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 pb-4">
                    <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin">
                      {statusColumns.map((column) => {
                        const columnJobs = group.jobs.filter(j => j.status === column.status);
                        return (
                          <DroppableColumn
                            key={`${group.id}-${column.status}`}
                            {...column}
                            moveTargets={ALL_KANBAN_COLUMNS}
                            jobs={columnJobs}
                            getTechniqueById={getTechniqueById}
                            getMachineById={getMachineById}
                            onJobClick={handleJobClick}
                            viewMode={viewMode}
                            selectedJobs={selectedJobs}
                            onSelectJob={handleSelectJob}
                            onQuickAction={handleQuickAction}
                            isCollapsed={colunaRecolhida(column.status)}
                            onCollapsedChange={(c) => alternarColuna(column.status, c)}
                          />
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            // Standard view
            <Card className="glass-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  Fluxo Principal
                </CardTitle>
              </CardHeader>
              <CardContent>
                {renderColumns(filteredJobs, getJobsByStatus)}
              </CardContent>
            </Card>
          )}

          {/* Exception Statuses */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <Card className="glass-card border-orange-500/20">
              <CardHeader className="pb-3 px-4 sm:px-6">
                <CardTitle className="text-base flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-orange-400" />
                    Status de Exceção
                  </div>
                  <Badge variant="outline" className="text-[10px] font-black uppercase tracking-widest text-orange-400 border-orange-500/30">
                    Ação Requerida
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 sm:px-6 pb-6">
                <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin">
                  {exceptionStatuses.map((column) => (
                    <DroppableColumn
                      key={column.status}
                      {...column}
                      moveTargets={ALL_KANBAN_COLUMNS}
                      jobs={getJobsByStatus(column.status)}
                      getTechniqueById={getTechniqueById}
                      getMachineById={getMachineById}
                      onJobClick={handleJobClick}
                      viewMode={viewMode}
                      selectedJobs={selectedJobs}
                      onSelectJob={handleSelectJob}
                      onQuickAction={handleQuickAction}
                      isCollapsed={colunaRecolhida(column.status)}
                      onCollapsedChange={(c) => alternarColuna(column.status, c)}
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        <DragOverlay>
          {activeJob ? (
            <DragOverlayCard
              job={activeJob}
              technique={getTechniqueById(activeJob.technique_id)}
              machine={activeJob.machine_id ? getMachineById(activeJob.machine_id) ?? null : null}
            />
          ) : null}
        </DragOverlay>
      </DndContext>
    </MainLayout>
  );
}
