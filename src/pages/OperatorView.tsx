/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useNavFeedback } from '@/hooks/useNavFeedback';
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { MobilePullToRefresh } from '@/components/mobile/PullToRefresh';
import { DesktopOnly, MobileOnly } from '@/components/layout/ResponsiveContainer';
import { MainLayout } from '@/components/layout/MainLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { KioskModeButton } from '@/components/kiosk/KioskMode';
import { useOperatorDashboardData } from '@/features/production';
import { useJobNavigation } from '@/features/jobs';
import { useHighlightAfterClose } from '@/hooks/use-highlight-after-close';
import { useUpdateJobStatus, DbJob } from '@/features/jobs';
import { notifyStatusChange } from '@/features/notifications';
import { useOfflineSyncContext } from '@/contexts/OfflineSyncContext';
import { useAuth } from '@/features/auth';
import { useBreadcrumbLabel } from '@/contexts/BreadcrumbContext';
import { JobDetailsModal } from '@/components/jobs/JobDetailsModal';
import { useJobDeepLink } from '@/hooks/useJobDeepLink';
import { ProductionRegistrationModal } from '@/components/operator/ProductionRegistrationModal';
import { PreProductionChecklistModal } from '@/components/operator/PreProductionChecklistModal';
import { ShiftSummaryCard } from '@/components/operator/ShiftSummaryCard';
import { OperatorQuickHistory } from '@/components/operator/OperatorQuickHistory';
import { OperatorProductionCard } from '@/components/operator/OperatorProductionCard';
import { OperatorReadyJobCard } from '@/components/operator/OperatorReadyJobCard';
import { OfflineSyncIndicator } from '@/components/offline/OfflineSyncIndicator';
import { SwipeActions } from '@/components/mobile/SwipeActions';
import { ResponsiveContainer } from '@/components/layout/ResponsiveContainer';
import { EmptyState } from '@/components/ui/empty-state';
import { SoundFeedback } from '@/lib/soundFeedback';
import { User, Play, Pause, Package, Eye, EyeOff, Timer, ArrowRightLeft, Gauge, RotateCcw } from 'lucide-react';
import { VoiceButton } from '@/components/voice/VoiceCommands';
import { Card, CardContent } from '@/components/ui/card';
import { AnimatePresence, motion } from 'framer-motion';
import { tecladoDeAcao } from '@/lib/tecladoDeAcao';
import { toSpoken } from '@/lib/a11y';

export default function OperatorView() {
  const navigate = useNavigate();
  // A.18.73: o toque que troca de tela responde antes da rota montar.
  const { avancar: avancarImediato } = useNavFeedback();
  const { user } = useAuth();
  const [selectedMachine, setSelectedMachine] = useState<string>('_default');
  const [selectedJob, setSelectedJob] = useState<DbJob | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [productionJob, setProductionJob] = useState<DbJob | null>(null);
  const [isProductionModalOpen, setIsProductionModalOpen] = useState(false);
  const [checklistJobId, setChecklistJobId] = useState<string | null>(null);
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  const { jobs, machines, isLoading, error: dashboardError, refetchAll, getTechniqueById, getMachineById, assignedMachineIds, jobsUpdatedAt, isFetchingJobs } = useOperatorDashboardData();
  const updateStatus = useUpdateJobStatus();
  const { isOnline, cacheData } = useOfflineSyncContext();
  // A.18.34: o breadcrumb passa a mostrar de quem é o painel em vez de só
  // "Visão Operador".
  useBreadcrumbLabel(
    user?.user_metadata?.full_name || user?.email
      ? `Painel de ${user.user_metadata?.full_name || user.email}`
      : null
  );

  useEffect(() => {
    if (selectedMachine === '_default' && assignedMachineIds && assignedMachineIds.length > 0) {
      setSelectedMachine(assignedMachineIds[0]);
    } else if (selectedMachine === '_default') {
      setSelectedMachine('all');
    }
  }, [assignedMachineIds, selectedMachine]);

  useEffect(() => { cacheData(); }, [cacheData]);

  // refetchAll troca de identidade a cada render; o ref mantem o handler do
  // "puxe para atualizar" estavel, senao os listeners de touch se reinscrevem
  // em todo render.
  const refetchAllRef = useRef(refetchAll);
  useEffect(() => { refetchAllRef.current = refetchAll; }, [refetchAll]);
  const handlePullRefresh = useCallback(async () => { await refetchAllRef.current(); }, []);

  const effectiveMachineFilter = selectedMachine === '_default' ? 'all' : selectedMachine;

  const filteredJobs = useMemo(() => {
    if (!jobs) return [];
    let filtered = jobs.filter(job => ['ready', 'scheduled', 'production', 'paused'].includes(job.status));
    if (effectiveMachineFilter !== 'all') filtered = filtered.filter(job => job.machine_id === effectiveMachineFilter);
    return filtered;
  }, [jobs, effectiveMachineFilter]);

  const handleStartProduction = useCallback((job: DbJob) => { setChecklistJobId(job.id); setIsChecklistOpen(true); }, []);

  const handleChecklistComplete = useCallback(async (jobId: string) => {
    setChecklistJobId(null); setIsChecklistOpen(false);
    const job = jobs?.find(j => j.id === jobId);
    if (!job) return;
    try { await updateStatus.mutateAsync({ jobId: job.id, status: 'production' }); SoundFeedback.success(); notifyStatusChange(job.client, job.status, 'production'); }
    catch { SoundFeedback.error(); }
  }, [jobs, updateStatus]);

  const handlePauseProduction = useCallback(async (job: DbJob) => {
    try { await updateStatus.mutateAsync({ jobId: job.id, status: 'paused' }); SoundFeedback.warning(); notifyStatusChange(job.client, job.status, 'paused'); }
    catch { SoundFeedback.error(); }
  }, [updateStatus]);

  const handleFinishProduction = useCallback((job: DbJob) => { setProductionJob(job); setIsProductionModalOpen(true); }, []);
  const handleJobClick = useCallback((job: DbJob) => { setSelectedJob(job); setIsModalOpen(true); }, []);

  // A.18.124: `?modal=job&id=` e `?modal=checklist&id=` reabrem o modal do
  // operador a partir de um link (aviso, notificacao, QR).
  const { deepLinkJob, modalKind, clearDeepLink } = useJobDeepLink<DbJob>(jobs ?? []);
  // A.18.137: anterior/proxima dentro do detalhe, sobre as OS da maquina filtrada.
  const jobNavigation = useJobNavigation(filteredJobs, selectedJob, handleJobClick);
  // A.18.138: fechar o detalhe devolve foco e destaque ao cartao da OS.
  useHighlightAfterClose(isModalOpen || deepLinkJob !== null, (selectedJob ?? deepLinkJob)?.id);

  if (isLoading || selectedMachine === '_default') {
    return (<MainLayout><div className="p-8 space-y-6"><Skeleton className="h-10 w-64" /><Skeleton className="h-24 w-full" /><div className="grid grid-cols-1 md:grid-cols-2 gap-4">{[1,2,3,4].map(i => <Skeleton key={i} className="h-48" />)}</div></div></MainLayout>);
  }

  // Etapa 261: falha de leitura deixava o operador sem tela, indistinguivel de "sem trabalho".
  if (dashboardError) {
    return (
      <MainLayout>
        <div className="p-8">
          <EmptyState
            variant="error"
            title="Não foi possível carregar o seu painel"
            description="A leitura das ordens de serviço, das máquinas ou do seu vínculo de operador falhou. Nenhuma produção foi alterada: tente novamente para recarregar."
            action={{ label: "Tentar novamente", onClick: () => refetchAll(), icon: <RotateCcw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }
  const inProductionJobs = filteredJobs.filter(j => j.status === 'production');
  const readyJobs = filteredJobs.filter(j => ['ready', 'scheduled'].includes(j.status));
  const pausedJobs = filteredJobs.filter(j => j.status === 'paused');

  return (
    <MainLayout>
      <JobDetailsModal
        job={selectedJob ?? (modalKind === 'job' ? deepLinkJob : null)}
        open={isModalOpen || (modalKind === 'job' && deepLinkJob !== null)}
        onOpenChange={(aberto) => { setIsModalOpen(aberto); if (!aberto && modalKind === 'job') clearDeepLink(); }}
        {...jobNavigation}
      />
      <ProductionRegistrationModal job={productionJob} open={isProductionModalOpen} onOpenChange={setIsProductionModalOpen} />
      <PreProductionChecklistModal
        jobId={checklistJobId ?? (modalKind === 'checklist' ? deepLinkJob?.id ?? null : null)}
        open={isChecklistOpen || (modalKind === 'checklist' && deepLinkJob !== null)}
        onOpenChange={(aberto) => { setIsChecklistOpen(aberto); if (!aberto && modalKind === 'checklist') clearDeepLink(); }}
        onComplete={handleChecklistComplete}
      />

      {/* Sem altura: `h-full` sobre o `overflow-y-auto` do PullToRefresh criava
          um segundo contêiner de rolagem dentro do scroll da página. Quem rola
          é o `main#main-content-scroll` do MainLayout — e é nele que o gate do
          gesto olha o scrollTop (ver `resolveScroller` em use-pull-to-refresh). */}
      <MobilePullToRefresh onRefresh={handlePullRefresh}>
      <ResponsiveContainer maxWidth="2xl" className="py-4 sm:py-6 lg:py-8 space-y-4 sm:space-y-6 animate-fade-in-up">
        {/* Breadcrumbs e BackButton agora centralizados no MainLayout */}
        <OfflineSyncIndicator variant="full" />

        <div className="flex flex-col gap-4">
          <div>
            <h1 className="text-display"><span className="gradient-text">Visão do Operador</span></h1>
                        <p className="text-muted-foreground text-sm">Gerencie suas produções
                          {/* A.18.82: operador no chao de fabrica precisa saber ha quanto tempo o dado nao atualiza */}
                          {jobsUpdatedAt ? (
                            <span className="ml-2 text-xs text-muted-foreground/80">
                              • Atualizado às {new Date(jobsUpdatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              {isFetchingJobs ? ' (atualizando...)' : ''}
                            </span>
                          ) : null}
                        </p>
            <DesktopOnly>
              <p className="text-xs text-muted-foreground mt-1">Dica: puxe a tela para baixo para atualizar os dados.</p>
            </DesktopOnly>
            {!isOnline && <MobileOnly><p className="text-xs text-warning mt-1">Modo Offline</p></MobileOnly>}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Select value={effectiveMachineFilter} onValueChange={setSelectedMachine}>
              <SelectTrigger aria-label="Selecionar máquina" className="w-full sm:w-[220px] bg-card/50 border-border/50"><User className="h-4 w-4 mr-2" /><SelectValue placeholder="Selecionar máquina" /></SelectTrigger>
              <SelectContent className="bg-card border-border"><SelectItem value="all">Todas as máquinas</SelectItem>{machines?.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
            </Select>
            <Tooltip><TooltipTrigger asChild><Button variant={focusMode ? 'default' : 'outline'} size="icon" aria-label={focusMode ? 'Sair do modo foco' : 'Ativar modo foco'} onClick={() => setFocusMode(!focusMode)} className="shrink-0 transition-all active:scale-95">{focusMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button></TooltipTrigger><TooltipContent>{focusMode ? 'Sair do modo foco' : 'Modo foco'}</TooltipContent></Tooltip>
            <VoiceButton onCommand={(cmd) => { if (cmd.startsWith('navigate:') && cmd.includes('kiosk')) navigate('/kiosk'); }} />
            {/* Etapa 067: a entrada do modo quiosque vive no KioskModeButton. */}
            <KioskModeButton />
            <Button variant="outline" size="sm" onPointerDown={avancarImediato} onClick={() => navigate('/shift-handover')} className="gap-2 shadow-sm hover:shadow-md transition-all active:scale-95 border-warning/30"><ArrowRightLeft className="h-4 w-4 text-warning" /><span className="hidden sm:inline">Passagem de Turno</span></Button>
            <Button variant="outline" size="sm" onPointerDown={avancarImediato} onClick={() => navigate('/oee')} className="gap-2 shadow-sm hover:shadow-md transition-all active:scale-95 border-success/30"><Gauge className="h-4 w-4 text-success" /><span className="hidden sm:inline">Meu OEE</span></Button>
          </div>
        </div>

        {!focusMode && jobs && <ShiftSummaryCard jobs={jobs} />}

        {inProductionJobs.length > 0 && (
          <div className="space-y-3 sm:space-y-4">
            <h2 className="text-lg sm:text-xl font-semibold flex items-center gap-2"><Play className="h-5 w-5 text-status-production" />Em Produção<Badge variant="secondary" className="ml-1">{inProductionJobs.length}</Badge></h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              <AnimatePresence>
                {inProductionJobs.map(job => (
                  <OperatorProductionCard key={job.id} job={job} technique={getTechniqueById(job.technique_id)} machine={getMachineById(job.machine_id)} onPause={handlePauseProduction} onFinish={handleFinishProduction} onClick={handleJobClick} />
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}

        {!focusMode && pausedJobs.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2"><Pause className="h-5 w-5 text-warning" />Pausados<Badge variant="secondary" className="ml-1">{pausedJobs.length}</Badge></h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <AnimatePresence>
                {pausedJobs.map(job => {
                                    return (
                    <motion.div key={job.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                      <SwipeActions rightActions={[{ id: 'resume', icon: <Play className="h-5 w-5" />, label: 'Retomar', color: 'hsl(0, 0%, 100%)', bgColor: 'hsl(var(--primary))', onAction: () => handleStartProduction(job) }]}>
                        <Card data-focus-id={job.id} className="glass-card border-warning/30 cursor-pointer hover:border-warning/50 transition-colors" onClick={() => handleJobClick(job)} {...tecladoDeAcao(() => handleJobClick(job))} aria-label={`Abrir detalhes do trabalho ${toSpoken(job.client)} - ${toSpoken(job.product)}`}>
                          <CardContent className="pt-4">
                            <div className="flex items-center justify-between mb-2"><p className="font-medium">{job.client}</p><Badge variant="outline" className="border-warning/50 text-warning">Pausado</Badge></div>
                            <p className="text-sm text-muted-foreground mb-1">{job.product}</p>
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-3"><Timer className="h-3 w-3" />Estimado: {job.estimated_duration}min • {job.quantity.toLocaleString()} pçs</div>
                            <Button size="sm" className="w-full" onClick={(e) => { e.stopPropagation(); handleStartProduction(job); }}><Play className="h-4 w-4 mr-1" />Retomar Produção</Button>
                          </CardContent>
                        </Card>
                      </SwipeActions>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        )}

        {!focusMode && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2"><Package className="h-5 w-5 text-status-ready" />Próximos Jobs<Badge variant="secondary" className="ml-1">{readyJobs.length}</Badge></h2>
            {readyJobs.length === 0 ? (
              <EmptyState variant="no-events" title="Nenhum job aguardando" description="Não há jobs prontos para produção no momento." size="sm" />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <AnimatePresence>
                  {readyJobs.map((job, index) => (
                    <OperatorReadyJobCard key={job.id} job={job} index={index} technique={getTechniqueById(job.technique_id)} machine={getMachineById(job.machine_id)} onStart={handleStartProduction} onClick={handleJobClick} />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        )}

        {!focusMode && jobs && <OperatorQuickHistory jobs={jobs} getTechniqueName={(id) => getTechniqueById(id)?.name} />}
      </ResponsiveContainer>
      </MobilePullToRefresh>
    </MainLayout>
  );
}
