/* eslint-disable react-hooks/incompatible-library -- Padrões intencionais: sync com sistemas externos, memoização manual por performance, integração com libs (dnd-kit, framer-motion, supabase realtime). */
import { bulkDeleteBlocker, pendingStatuses, priorityOrder, selectBulkDeleteTargets, selectHiddenDeleteTargets, jobsService, type SortField, type SortDirection } from '@/features/jobs';
import { PendingJobsView } from '@/components/planning/pending-queue/PendingJobsView';
import { SmartSuggestionsSection, type PendingQueueAISelection } from '@/components/planning/pending-queue/SmartSuggestionsSection';

import { useState, useMemo, useRef, useEffect } from 'react';
import { parseDateOnly } from "@/lib/dateUtils";
import { useUrlState } from "@/hooks/useUrlState";
import { useFuseSearch } from "@/hooks/useFuseSearch";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useIsDesktop } from "@/hooks/use-device";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { JobDetailsModal } from "@/components/jobs/JobDetailsModal";
import { Skeleton } from "@/components/ui/skeleton";
import { MainLayout } from "@/components/layout/MainLayout";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Search,
  Filter,
  AlertTriangle,
  Package,
  RotateCcw,
  Download,
  Play,
  Trash2,
  Zap,
  LayoutGrid,
  List} from "lucide-react";
import { useSchedulingData } from "@/features/jobs";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { DbJob } from "@/features/jobs";
import { JobStatus } from "@/types/scheduling";
import { canTransition } from "@/features/jobs";
import { PendingQueueStats } from "@/components/planning/PendingQueueStats";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { useDebounce } from "@/hooks/useDebounce";
import { usePaginatedJobs, useQueueCounts } from "@/features/jobs";
import { AISuggestionDetails } from "@/components/planning/AISuggestionDetails";
import { motion } from "framer-motion";
import { useDataExport } from "@/features/admin";
import { useSmartSequencingWithActions } from "@/features/jobs";
import { useRecordDuplication } from "@/features/jobs";
import type { SequencingSuggestion } from "@/features/jobs";
import { useLoadBalancingWithActions } from "@/features/analytics/hooks/useLoadBalancingWithActions";
import type { LoadBalancingSuggestion } from "@/features/analytics";
import { useAutoBufferPromotion } from "@/features/jobs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { isAfter, subHours } from "date-fns";
import { useJobDeepLink } from '@/hooks/useJobDeepLink';
import { useHighlightAfterClose } from '@/hooks/use-highlight-after-close';

// Campo de ordenacao da tela -> coluna real de `jobs` (`priority` vira
// `priority_rank` dentro do usePaginatedJobs).
const SORT_COLUMNS: Record<SortField, string> = {
  orderNumber: 'order_number',
  client: 'client',
  scheduledDate: 'scheduled_date',
  priority: 'priority',
  quantity: 'quantity',
  created_at: 'created_at',
};

export default function PendingQueue() {
  // A.18.48: filtros e ordenacao na URL — sobrevivem a recarregar e podem ser compartilhados.
  const [searchTerm, setSearchTerm] = useUrlState('q');
  const [selectedTechnique, setSelectedTechnique] = useUrlState('tecnica', 'all');
  const [selectedPriority, setSelectedPriority] = useUrlState('prioridade', 'all');
  const [selectedStatus, setSelectedStatus] = useUrlState('status', 'all');
  const [sortFieldUrl, setSortFieldUrl] = useUrlState('ordem', 'priority');
  const [sortDirectionUrl, setSortDirectionUrl] = useUrlState('direcao', 'asc');
  const sortField = sortFieldUrl as SortField;
  const sortDirection = sortDirectionUrl as SortDirection;
  const setSortField = (next: SortField) => setSortFieldUrl(next);
  const setSortDirection = (next: SortDirection) => setSortDirectionUrl(next);
  const [selectedJob, setSelectedJob] = useState<DbJob | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSmartSectionOpen, setIsSmartSectionOpen] = useState(false);
  const [isAISidePanelOpen, setIsAISidePanelOpen] = useState(false);
  // Valor inicial pelo tamanho da tela, mas acompanha redimensionamento:
  // antes o modo ficava congelado no primeiro render e a tabela aparecia
  // espremida no celular (ou grade solta no desktop) sem correcao.
  const isDesktop = useIsDesktop();
  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() => {
    return isDesktop ? 'table' : 'grid';
  });
  useEffect(() => {
    setViewMode(isDesktop ? 'table' : 'grid');
  }, [isDesktop]);
  const [selectedAISuggestion, setSelectedAISuggestion] = useState<
    | { type: 'setup'; data: SequencingSuggestion }
    | { type: 'balancing'; data: LoadBalancingSuggestion }
    | null
  >(null);
  const [selectedJobs, setSelectedJobs] = useState<Set<string>>(new Set());
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);

  const handleExplainSuggestion = (selection: PendingQueueAISelection) => {
    setSelectedAISuggestion(selection);
    setIsAISidePanelOpen(true);
  };

  const queryClient = useQueryClient();
  const { triggerPromotion, isPromoting, bufferTarget } = useAutoBufferPromotion();

  const { exportData, isExporting } = useDataExport('jobs');
  const { suggestions: seqSuggestions } = useSmartSequencingWithActions();
  const { suggestions: balancingSuggestions } = useLoadBalancingWithActions();

  // Create lookup maps for AI insights
  const jobsInOptimizedSequence = useMemo(() => {
    const set = new Set<string>();
    seqSuggestions.forEach(s => {
      s.optimizedSequence.forEach(j => set.add(j.id));
    });
    return set;
  }, [seqSuggestions]);

  const jobsWithBalancingSuggestion = useMemo(() => {
    const map = new Map<string, string>();
    balancingSuggestions.forEach(s => {
      map.set(s.jobId, s.suggestedMachineName);
    });
    return map;
  }, [balancingSuggestions]);

  // Fetch real data from Supabase
  const {
    jobs,
    techniques,
    isLoading: isLoadingJobs,
    isLoadingTechniques,
    error: schedulingError,
    refetchAll  } = useSchedulingData();
  // A.18.125: `?modal=job&id=` abre o detalhe da OS direto, vindo de qualquer link.
  const { deepLinkJob, openJob, clearDeepLink } = useJobDeepLink<DbJob>(jobs);
  const activeJobDeepLinked = selectedJob ?? deepLinkJob;
  const isJobModalOpen = isModalOpen || deepLinkJob !== null;
  // A.18.138: ao fechar o detalhe, o cartao de origem volta a receber foco e destaque.
  useHighlightAfterClose(isJobModalOpen, activeJobDeepLinked?.id);

  // Pre-filter by status first
  const pendingJobs = useMemo(() => {
    return jobs.filter(job => pendingStatuses.includes(job.status as JobStatus));
  }, [jobs]);

  // Apply Fuse.js fuzzy search
  const fuseSearchedJobs = useFuseSearch(pendingJobs, searchTerm, {
    keys: ['order_number', 'client', 'product'],
    threshold: 0.3,
  });

  const filteredJobs = useMemo(() => {
    return fuseSearchedJobs
      .filter(job => {
        const matchesTechnique = selectedTechnique === "all" || job.technique_id === selectedTechnique;
        const matchesStatus = selectedStatus === "all" || job.status === selectedStatus;
        const matchesPriority = selectedPriority === "all" || job.priority === selectedPriority;

        return matchesTechnique && matchesStatus && matchesPriority;
      })
      .sort((a, b) => {
        let comparison = 0;

        switch (sortField) {
          case 'orderNumber':
            comparison = a.order_number.localeCompare(b.order_number);
            break;
          case 'client':
            comparison = a.client.localeCompare(b.client);
            break;
          case 'scheduledDate': {
            const dateA = parseDateOnly(a.scheduled_date)?.getTime() ?? 0;
            const dateB = parseDateOnly(b.scheduled_date)?.getTime() ?? 0;
            comparison = dateA - dateB;
            break;
          }
          case 'priority':
            comparison = priorityOrder[a.priority as keyof typeof priorityOrder] - priorityOrder[b.priority as keyof typeof priorityOrder];
            break;
          case 'quantity':
            comparison = a.quantity - b.quantity;
            break;
          case 'created_at':
            comparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
            break;
        }

        return sortDirection === 'asc' ? comparison : -comparison;
      });
  }, [fuseSearchedJobs, selectedTechnique, selectedStatus, selectedPriority, sortField, sortDirection]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const resetFilters = () => {
    setSearchTerm("");
    setSelectedTechnique("all");
    setSelectedStatus("all");
    setSelectedPriority("all");
    setSortField('scheduledDate');
    setSortDirection('asc');
  };


  // Etapa 180: a tabela pagina no servidor (range + count exato). A lista
  // completa de `useSchedulingData` tem teto (JOBS_LIST_LIMIT) e cortava a fila
  // sem aviso; aqui cada pagina vem filtrada e ordenada pelo banco.
  // Sequenciamento e acoes em lote continuam sobre a lista carregada.
  const buscaServidor = useDebounce(searchTerm ?? '', 300);
  const filtrosServidor = useMemo(() => {
    const filtros: Record<string, string | string[]> = {
      status: selectedStatus === 'all' ? pendingStatuses : selectedStatus,
    };
    if (selectedTechnique !== 'all') filtros.technique_id = selectedTechnique;
    if (selectedPriority !== 'all') filtros.priority = selectedPriority;
    return filtros;
  }, [selectedStatus, selectedTechnique, selectedPriority]);
  const colunaOrdem = SORT_COLUMNS[sortField] ?? 'priority';
  const paginaServidor = usePaginatedJobs({
    search: buscaServidor,
    filters: filtrosServidor,
    sortBy: colunaOrdem,
    sortOrder: sortDirection,
  });
  const { setSearch: setBuscaPaginada, setFilters: setFiltrosPaginados, setSort: setOrdemPaginada } = paginaServidor;
  useEffect(() => { setBuscaPaginada(buscaServidor); }, [buscaServidor, setBuscaPaginada]);
  useEffect(() => { setFiltrosPaginados(filtrosServidor); }, [filtrosServidor, setFiltrosPaginados]);
  useEffect(() => { setOrdemPaginada(colunaOrdem, sortDirection); }, [colunaOrdem, sortDirection, setOrdemPaginada]);
  const pagedJobs = useMemo(() => (paginaServidor.data ?? []) as unknown as DbJob[], [paginaServidor.data]);

  // Cartões: contados no banco, com o mesmo recorte da tabela. Enquanto a
  // contagem não chega (ou se falhar), valem os números da lista carregada.
  const { data: contagens, refetch: refazerContagens } = useQueueCounts(buscaServidor, filtrosServidor);
  const stats = useMemo(() => {
    const now = new Date();
    const stuckThreshold = subHours(now, 4);

    return {
      total: contagens?.total ?? filteredJobs.length,
      urgent: contagens?.urgent ?? filteredJobs.filter(j => j.priority === 'urgent').length,
      delayed: contagens?.delayed ?? filteredJobs.filter(j => j.status === 'delayed').length,
      rework: filteredJobs.filter(j => j.status === 'rework').length,
      stuck: contagens?.stuck ?? filteredJobs.filter(j => j.status === 'ready' && isAfter(stuckThreshold, new Date(j.updated_at))).length,
      optimizationPotential: seqSuggestions.reduce((acc, s) => acc + s.estimatedSavings, 0),
    };
  }, [filteredJobs, seqSuggestions, contagens]);


  // Virtualization
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: pagedJobs.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => 52,
    overscan: 10,
  });


  // A.18.137: anterior/proxima dentro do detalhe, sobre a mesma lista da tela.
  const jobNavigation = useMemo(() => {
    if (!activeJobDeepLinked) return {};
    const indice = pagedJobs.findIndex((j) => j.id === activeJobDeepLinked.id);
    if (indice < 0) return {};
    const irPara = (alvo: DbJob) => {
      if (deepLinkJob) openJob(alvo.id);
      else {
        setSelectedJob(alvo);
        setIsModalOpen(true);
      }
    };
    return {
      onPrevious: indice > 0 ? () => irPara(pagedJobs[indice - 1]) : undefined,
      onNext: indice < pagedJobs.length - 1 ? () => irPara(pagedJobs[indice + 1]) : undefined,
      positionLabel: `${indice + 1} de ${pagedJobs.length}`,
    };
  }, [activeJobDeepLinked, pagedJobs, deepLinkJob, openJob]);
  const { duplicateRecord, isDuplicating } = useRecordDuplication('jobs');

  const handleDuplicateJob = (dbJob: DbJob) => {
    const { id: _id, created_at: _c, updated_at: _u, ...resto } = dbJob as unknown as Record<string, unknown>;
    duplicateRecord({
      record: resto,
      options: {
        // OS duplicada nasce fechada no fluxo: sem numero, sem apontamento e
        // com status inicial, senao entra na fila ja "em producao".
        overrides: {
          status: 'pending',
          order_number: null,
          is_urgent: false,
          scheduled_date: null,
          completed_at: null,
        },
      },
    });
  };

  const handleJobClick = (dbJob: DbJob) => {
    openJob(dbJob.id);
    setSelectedJob(dbJob);
    setIsModalOpen(true);
  };

  const handleSelectJob = (id: string) => {
    setSelectedJobs(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };



  // "Selecionar todos" vale para a pagina em tela: marcar a fila inteira sem
  // ver (e depois clicar em Excluir) apagava OS que o usuario nunca conferiu.
  const handleSelectAll = () => {
    const allOnPageSelected = pagedJobs.length > 0 && pagedJobs.every(j => selectedJobs.has(j.id));
    setSelectedJobs(prev => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        pagedJobs.forEach(j => next.delete(j.id));
      } else {
        pagedJobs.forEach(j => next.add(j.id));
      }
      return next;
    });
  };

  // Usa a lista carregada inteira, nao a filtrada: a selecao sobrevive a troca de busca.
    const bulkDeleteTargets = useMemo(
      () => selectBulkDeleteTargets(jobs, selectedJobs),
      [jobs, selectedJobs]
  );
  const bulkDeleteBlocked = useMemo(
    () => bulkDeleteTargets
      .map(job => ({ job, reason: bulkDeleteBlocker(job) }))
      .filter((item): item is { job: DbJob; reason: string } => item.reason !== null),
    [bulkDeleteTargets]
  );
  const bulkDeleteAllowed = useMemo(
    () => bulkDeleteTargets.filter(job => bulkDeleteBlocker(job) === null),
    [bulkDeleteTargets]
  );
  // Alvos que a busca/filtro atual esconde: continuam selecionados e serão
  // apagados, então precisam aparecer no aviso antes da confirmação.
  const bulkDeleteHidden = useMemo(
    () => selectHiddenDeleteTargets(bulkDeleteAllowed, filteredJobs),
    [bulkDeleteAllowed, filteredJobs]
  );

  const handleBulkDelete = async (ids: string[]) => {
      setIsBulkDeleteOpen(false);
      if (ids.length === 0) return;

    try {
        const { deleted, refused } = await jobsService.deleteMany(ids);

        if (deleted.length > 0) {
          toast.success(`${deleted.length} OS excluídas`, {
            description: refused.length > 0
              ? `${refused.length} OS foram mantidas: ${refused.map(item => item.reason).join('; ')}.`
              : undefined,
          });
          queryClient.invalidateQueries({ queryKey: ['jobs'] });
          queryClient.invalidateQueries({ queryKey: ['paginated-jobs'] });
        } else if (refused.length > 0) {
          toast.error('Nenhuma OS foi excluída', {
            description: refused.map(item => item.reason).join('; '),
          });
        }

        // Só o que sobrou continua selecionado: o que saiu do banco não pode
        // permanecer marcado na tela.
        setSelectedJobs(new Set(refused.map(item => item.id)));
      } catch {
        toast.error('Erro ao excluir as OS selecionadas');
      }
    };

    const handleBulkAction = async (action: 'production' | 'ready') => {
      if (selectedJobs.size === 0) return;

      try {
        const targetStatus = action as JobStatus;
        const porId = new Map<string, DbJob>();
        [...filteredJobs, ...pagedJobs].forEach(j => porId.set(j.id, j));
        const selectedJobsList = [...porId.values()].filter(j => selectedJobs.has(j.id));
        const invalid = selectedJobsList.filter(j => !canTransition(j.status as JobStatus, targetStatus));
        if (invalid.length > 0) {
          toast.error(`${invalid.length} job(s) não podem ser movidos para "${targetStatus}" a partir do estado atual`);
          return;
        }

        // Etapa 048 (RN-01) + 051: sem escrita direta em jobs. O servico carimba
        // updated_at, valida a transicao do status real e faz o carimbo de inicio
        // da producao do mesmo jeito que o resto do sistema.
        const results = await Promise.allSettled(
          selectedJobsList.map(j =>
            jobsService.updateStatus(j.id, targetStatus, undefined, { expectedUpdatedAt: j.updated_at }))
        );
        const failed = results.filter(r => r.status === 'rejected') as PromiseRejectedResult[];
        if (failed.length > 0) {
          throw failed[0].reason;
        }

        toast.success(`${selectedJobs.size} jobs movidos para "${action === 'production' ? 'Em Produção' : 'No Jeito'}"`);

      setSelectedJobs(new Set());
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['paginated-jobs'] });
    } catch (error) {
      // Conflito de versão pede lista nova; parte do lote pode ter sido gravada.
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['paginated-jobs'] });
      toast.error(error instanceof Error ? error.message : 'Erro ao processar ação em massa');
    }
  };

  if (isLoadingJobs || isLoadingTechniques) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6 space-y-6">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map(i => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-64" />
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
            title="Não foi possível carregar a fila"
            description="A leitura da fila, das técnicas ou das máquinas falhou, então a lista não representa a fila real. Nada foi alterado: tente novamente para recarregar."
            action={{ label: "Tentar novamente", onClick: () => refetchAll(), icon: <RotateCcw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="min-h-screen bg-background p-4 sm:p-6 space-y-4 sm:space-y-6"
      >

        <JobDetailsModal
          job={activeJobDeepLinked}
          {...jobNavigation}
          open={isJobModalOpen}
          onOpenChange={(open) => {
            setIsModalOpen(open);
            if (!open) clearDeepLink();
          }}
        />

                <AlertDialog open={isBulkDeleteOpen} onOpenChange={setIsBulkDeleteOpen}>
                  {/* As listas de impedidas e de ocultas crescem: o limite de altura com
                      rolagem mantem os botoes (inclusive Cancelar) ao alcance em telas baixas. */}
                  <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        {bulkDeleteAllowed.length === 0
                          ? 'Nenhuma OS selecionada pode ser excluída'
                          : `Excluir ${bulkDeleteAllowed.length} OS permanentemente?`}
                      </AlertDialogTitle>
                      <AlertDialogDescription asChild>
                        <div className="space-y-2 text-sm">
                          <p>
                            Esta ação não pode ser desfeita. Junto com a OS são apagados os registros ligados a ela: tarefas de embalagem, histórico de leitura de QR, checklist de pré-produção, custos ABC e a trilha de auditoria de status. Perdas de produção e expedições NÃO são apagadas: a OS com perda ou expedição registrada é recusada pelo banco e aparece na lista de não excluídas abaixo.</p>
                          {bulkDeleteBlocked.length > 0 && (
                            <div className="rounded-md border border-warning/30 bg-warning/10 p-2">
                              <p className="font-medium text-warning">
                                {bulkDeleteBlocked.length} OS selecionada(s) não serão excluídas:
                              </p>
                              <ul className="list-disc pl-4 max-h-40 overflow-y-auto">
                                                              {bulkDeleteBlocked.map(({ job, reason }) => (
                                  <li key={job.id}>
                                    {job.order_number} — {reason}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {bulkDeleteHidden.length > 0 && (
                            <div className="rounded-md border border-border bg-muted/50 p-2">
                              <p className="font-medium">
                                {bulkDeleteHidden.length} OS selecionada(s) estão fora do filtro atual e também serão excluídas:
                              </p>
                              <ul className="list-disc pl-4 max-h-40 overflow-y-auto">
                                {bulkDeleteHidden.map(job => (
                                  <li key={job.id}>{job.order_number}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => handleBulkDelete(bulkDeleteAllowed.map(job => job.id))}
                        disabled={bulkDeleteAllowed.length === 0}
                      >
                        Excluir {bulkDeleteAllowed.length} OS
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>

        <AISuggestionDetails
          isOpen={isAISidePanelOpen}
          onOpenChange={setIsAISidePanelOpen}
          suggestion={selectedAISuggestion}
        />

        {/* Header */}
        <PageHeader
          showBreadcrumbs={false}
          title="Fila de Produção"
          description={`Gestão de backlog e buffer automático (Target: ${bufferTarget} jobs/técnica)`}
          actions={
            <>
              <Badge variant="outline" className="bg-muted/50 text-foreground border-border">
                <Package className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-1" />
                {stats.total} jobs na fila
              </Badge>
              {stats.urgent > 0 && (
                <Badge className="bg-red-500/20 text-red-400 border-red-500/30">
                  <AlertTriangle className="h-3.5 w-3.5 sm:h-4 sm:w-4 mr-1" />
                  {stats.urgent} urgentes
                </Badge>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => triggerPromotion()}
                    disabled={isPromoting}
                    className={`h-8 border-violet-500/30 text-violet-400 hover:bg-violet-500/10 ${isPromoting ? 'animate-pulse' : ''}`}
                  >
                    <Zap className={`h-4 w-4 mr-1 ${isPromoting ? 'animate-spin' : ''}`} />
                    {isPromoting ? 'Promovendo...' : 'Buffer Force'}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Acionar promoção automática manual do Buffer agora</p>
                </TooltipContent>
              </Tooltip>

              <Button
                variant="outline"
                size="sm"
                className="h-8 border-primary/20 hover:bg-primary/5"
                onClick={() => exportData({
                  fileName: `fila_producao_${new Date().toISOString().split('T')[0]}`,
                  filters: {
                    status: pendingStatuses,
                    ...(selectedTechnique !== 'all' && { technique_id: selectedTechnique }),
                    ...(selectedPriority !== 'all' && { priority: selectedPriority })
                  }
                })}
                disabled={isExporting || filteredJobs.length === 0}
              >
                <Download className="h-4 w-4 mr-1" />
                {isExporting ? 'Exportando...' : 'Exportar CSV'}
              </Button>
            </>
          }
        />

        {/* Stats Cards */}
        <PendingQueueStats stats={stats} />


        {/* Filters */}
        <Card className="bg-card/50 backdrop-blur-sm border-border/50">
          <CardHeader className="pb-3 sm:pb-4 px-3 sm:px-6 flex flex-row items-center justify-between">
            <CardTitle className="text-base sm:text-lg flex items-center gap-2">
              <Filter className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
              Filtros
            </CardTitle>
            <div className="flex items-center gap-1 bg-muted/30 p-1 rounded-lg">
              <Button
                variant={viewMode === 'table' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 px-2"
                onClick={() => setViewMode('table')}
              >
                <List className="h-4 w-4 mr-1" />
                <span className="hidden sm:inline">Tabela</span>
              </Button>
              <Button
                variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 px-2"
                onClick={() => setViewMode('grid')}
              >
                <LayoutGrid className="h-4 w-4 mr-1" />
                <span className="hidden sm:inline">Cards</span>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="px-3 sm:px-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 bg-background/50 border-border/50"
                />
              </div>

              <Select value={selectedTechnique} onValueChange={setSelectedTechnique}>
                <SelectTrigger aria-label="Filtrar por técnica" className="bg-background/50 border-border/50">
                  <SelectValue placeholder="Técnica" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {techniques.map(technique => (
                    <SelectItem key={technique.id} value={technique.id}>
                      {technique.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger aria-label="Filtrar por status" className="bg-background/50 border-border/50">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="queue">Na Fila</SelectItem>
                  <SelectItem value="ready">No Jeito</SelectItem>
                  <SelectItem value="scheduled">Agendado</SelectItem>
                  <SelectItem value="delayed">Atrasado</SelectItem>
                  <SelectItem value="rework">Retrabalho</SelectItem>
                </SelectContent>
              </Select>

              <Select value={selectedPriority} onValueChange={setSelectedPriority}>
                <SelectTrigger aria-label="Filtrar por prioridade" className="bg-background/50 border-border/50">
                  <SelectValue placeholder="Prioridade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="urgent">Urgente</SelectItem>
                  <SelectItem value="high">Alta</SelectItem>
                  <SelectItem value="medium">Média</SelectItem>
                  <SelectItem value="low">Baixa</SelectItem>
                </SelectContent>
              </Select>

              <Button
                variant="outline"
                onClick={resetFilters}
                className="border-border/50 hover:bg-muted/50"
              >
                <RotateCcw className="h-4 w-4 mr-2" />
                Limpar
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Smart Recommendations Section */}
        <SmartSuggestionsSection
          open={isSmartSectionOpen}
          onOpenChange={setIsSmartSectionOpen}
          onExplain={handleExplainSuggestion}
        />

        {/* Bulk Actions Bar */}
        {selectedJobs.size > 0 && (
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20 sticky top-2 z-30 backdrop-blur-md shadow-lg animate-in slide-in-from-top-4 duration-300">
            <Badge variant="secondary" className="font-bold">{selectedJobs.size} selecionados</Badge>
            <div className="h-4 w-px bg-border/50 mx-1 hidden sm:block" />
            <Button size="sm" variant="outline" className="h-7 text-[10px] uppercase font-bold tracking-wider gap-1 border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10" onClick={() => handleBulkAction('production')}>
              <Play className="h-3 w-3" /> Iniciar Produção
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-[10px] uppercase font-bold tracking-wider gap-1 border-warning/30 text-warning hover:bg-warning/10" onClick={() => handleBulkAction('ready')}>
              <Package className="h-3 w-3" /> Marcar No Jeito
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-[10px] uppercase font-bold tracking-wider gap-1 border-red-500/30 text-red-400 hover:bg-red-500/10" onClick={() => setIsBulkDeleteOpen(true)}>
              <Trash2 className="h-3 w-3" /> Excluir
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-[10px] uppercase font-bold tracking-wider ml-auto text-muted-foreground" onClick={() => setSelectedJobs(new Set())}>
              Limpar seleção
            </Button>
          </div>
        )}

        {/* Main View Area */}
        <Card className="bg-card/50 backdrop-blur-sm border-border/50 overflow-hidden">
          <CardContent className="p-0">
            {paginaServidor.error ? (
              <div className="p-6">
                <EmptyState
                  variant="error"
                  title="Não foi possível carregar esta página da fila"
                  description="A leitura falhou, então a tabela vazia não significa fila zerada. Nada foi alterado: tente novamente."
                  action={{ label: "Tentar novamente", onClick: () => void Promise.all([paginaServidor.refetch(), refazerContagens()]), icon: <RotateCcw className="h-4 w-4" /> }}
                />
              </div>
            ) : paginaServidor.isLoading && !paginaServidor.data ? (
              <div className="p-4 space-y-2" role="status" aria-busy="true" aria-label="Carregando a fila">
                {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : (
            <PendingJobsView
              viewMode={viewMode}
              filteredJobs={pagedJobs}
              rowVirtualizer={rowVirtualizer}
              tableContainerRef={tableContainerRef}
              selectedJobs={selectedJobs}
              jobsInOptimizedSequence={jobsInOptimizedSequence}
              jobsWithBalancingSuggestion={jobsWithBalancingSuggestion}
              onJobClick={handleJobClick}
              onDuplicateJob={handleDuplicateJob}
              isDuplicating={isDuplicating}
              onSelectJob={handleSelectJob}
              onSelectAll={handleSelectAll}
              onSort={handleSort}
              sortField={sortField}
              sortDirection={sortDirection}
            />
            )}
            <PaginationControls
              totalItems={paginaServidor.totalCount ?? 0}
              page={paginaServidor.options.page}
              pageSize={paginaServidor.options.pageSize}
              onPageChange={paginaServidor.goToPage}
              onPageSizeChange={paginaServidor.setPageSize}
              itemLabel="OS"
            />
          </CardContent>
        </Card>
      </motion.div>
    </MainLayout>
  );
}
