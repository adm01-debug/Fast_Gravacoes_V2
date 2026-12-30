import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { KioskMode } from "@/components/kiosk/KioskMode";
import { useSchedulingData } from "@/features/jobs";
import { notifyStatusChange } from "@/features/notifications";
import { logger } from "@/lib/logger";
import { useAuth } from "@/features/auth";
import { ProductionRegistrationModal } from "@/components/operator/ProductionRegistrationModal";
import { useOfflineSyncContext } from "@/contexts/OfflineSyncContext";
import { useWebSocketContext } from "@/contexts/WebSocketContext";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RefreshCw, CloudOff, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { useKioskClaim } from "@/hooks/useKioskClaim";
import { useOEE } from "@/features/production/hooks/useOEE";
import { useEnergy } from "@/features/analytics/hooks/useEnergy";
import { startOfMonth, endOfMonth } from "date-fns";
import { useIdleTimeout } from "@/hooks/useIdleTimeout";
import { SkipLinks } from "@/components/accessibility";
import { useJobDeepLink } from "@/hooks/useJobDeepLink";
import { PreProductionChecklistModal } from "@/components/operator/PreProductionChecklistModal";
import { KioskExitDialog } from "@/components/kiosk/KioskExitDialog";
import { KioskIdleOverlay } from "@/components/kiosk/KioskIdleOverlay";
import { FlowOnboarding } from "@/components/onboarding/FlowOnboarding";

export default function KioskPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { jobs, machines, refetchAll, isLoading, getTechniqueById, getMachineById, error: erroLeitura } = useSchedulingData();
  const { isOnline, isSyncing, updateJobOffline, cacheData } = useOfflineSyncContext();
  // Com internet boa mas socket de tempo real caído a tela do kiosk congela sem
  // avisar: `isOnline` so reflete navigator.onLine. O status do socket vem do
  // WebSocketProvider (canal heartbeat compartilhado).
  const { status: realtimeStatus } = useWebSocketContext();
  // Enquanto o socket negocia a primeira conexão não é falha ainda.
  const realtimeDown = isOnline && realtimeStatus !== "connected" && realtimeStatus !== "connecting";

  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  // A.18.134/135: inatividade bloqueia a tela (retoma no mesmo ponto) e a
  // saida do quiosque passa por PIN quando VITE_KIOSK_EXIT_PIN esta definido.
  const [saidaAberta, setSaidaAberta] = useState(false);
  // R1.5: iniciar produção no quiosque exige o checklist pré-produção completo.
  const [checklistJobId, setChecklistJobId] = useState<string | null>(null);
  const { isIdle, retomar } = useIdleTimeout({ timeoutMs: 3 * 60 * 1000, onIdle: () => setSaidaAberta(false) });
  const sairDoKiosk = useCallback(() => navigate('/operator'), [navigate]);
  const claim = useKioskClaim(selectedMachineId ?? 'todas', profile?.full_name ?? undefined);
  // A.8.41: os badges do card do kiosk eram decorativos (so o rotulo, sem
  // valor e sem acao). Cada um passa a mostrar o numero real da maquina que o
  // operador esta olhando, no mesmo calculo das telas de OEE e energia --
  // nada e reimplementado aqui.
  const { data: oeeData } = useOEE(30, 30);
  const { stats: energiaStats } = useEnergy({ start: startOfMonth(new Date()), end: endOfMonth(new Date()) });

  const [productionJobId, setProductionJobId] = useState<string | null>(null);
  const [isProductionModalOpen, setIsProductionModalOpen] = useState(false);

  const handleRefresh = useCallback(async () => {
    if (isSyncing || !isOnline) return;
    try {
      await refetchAll();
      await cacheData();
    } catch (err) {
      logger.error("KioskPage refresh failed", err, "KioskPage");
      toast.error("Falha ao atualizar dados do kiosk");
    }
  }, [isSyncing, isOnline, refetchAll, cacheData]);

  const handleRefreshRef = useRef(handleRefresh);
  useEffect(() => {
    handleRefreshRef.current = handleRefresh;
  }, [handleRefresh]);

  useEffect(() => {
    const autoRefresh = setInterval(() => {
      if (isOnline) handleRefreshRef.current();
    }, 120000);
    cacheData();
    return () => clearInterval(autoRefresh);
  }, [isOnline, cacheData]);

  const kioskJobs = useMemo(() => {
    if (!jobs) return [];
    const statusMap: Record<string, "ready" | "production" | "paused" | "completed"> = {
      ready: "ready",
      scheduled: "ready",
      production: "production",
      paused: "paused",
      finished: "completed",
    };
    const priorityMap: Record<string, "normal" | "high" | "urgent"> = {
      low: "normal",
      medium: "normal",
      high: "high",
      urgent: "urgent",
    };
    return jobs
      .filter(job => statusMap[job.status] !== undefined)
      .filter(job => !selectedMachineId || job.machine_id === selectedMachineId)
      .map(job => {
        const technique = getTechniqueById(job.technique_id);
        const machine = getMachineById(job.machine_id);
        return {
          id: job.id,
          client: job.client,
          product: job.product,
          orderNumber: job.order_number,
          quantity: job.quantity,
          produced: job.produced_quantity || undefined,
                    actualStartTime: job.actual_start_time || undefined,
          status: statusMap[job.status],
          priority: priorityMap[job.priority] ?? "normal",
          technique: technique?.name,
          techniqueColor: technique?.color,
          machine: machine?.name,
          machineId: job.machine_id ?? undefined,
          endTime: job.end_time ?? undefined,
        };
      });
  }, [jobs, selectedMachineId, getTechniqueById, getMachineById]);

  /** OEE (30 dias) da maquina do card; sem maquina ou sem dado, indefinido. */
  const oeePorMaquina = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const m of oeeData?.byMachine ?? []) mapa.set(m.machineId, m.oee);
    return mapa;
  }, [oeeData]);

  /** Consumo de energia do mes por maquina, em kWh. */
  const energiaPorMaquina = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const c of energiaStats?.consumptionByMachine ?? []) mapa.set(c.machineId, c.consumption);
    return mapa;
  }, [energiaStats]);

  const selectedMachine = selectedMachineId ? getMachineById(selectedMachineId) : null;

  const handleStartProduction = (jobId: string) => {
    if (claim.isClaimedByOthers) {
      toast.error('Esta máquina está aberta em outra aba. Clique em Assumir aqui.');
      return;
    }
    // Retomar OS pausada não repete o checklist; início de produção exige.
    if (jobs?.find(j => j.id === jobId)?.status === 'paused') {
      void iniciarProducao(jobId);
      return;
    }
    setChecklistJobId(jobId);
  };

  const iniciarProducao = async (jobId: string) => {
    const job = jobs?.find(j => j.id === jobId);
    if (!job) return;
    try {
      const { error: updateError } = await updateJobOffline(jobId, { status: "production", actual_start_time: new Date().toISOString(), operator_id: profile?.id });
      if (updateError) throw updateError; // Etapa 283: nao avisa "iniciada" se o banco recusou
      notifyStatusChange(job.client, job.status, "production");
    } catch (error) {
      logger.error('Falha ao iniciar produção no quiosque', error, 'KioskPage');
      toast.error(error instanceof Error ? error.message : 'Não foi possível iniciar a produção');
    }
  };

  const handlePauseProduction = async (jobId: string) => {
    if (claim.isClaimedByOthers) {
      toast.error('Esta máquina está aberta em outra aba. Clique em Assumir aqui.');
      return;
    }
    const job = jobs?.find(j => j.id === jobId);
    if (!job) return;
    try {
      const { error: updateError } = await updateJobOffline(jobId, { status: "paused", operator_id: profile?.id });
      if (updateError) throw updateError;
      notifyStatusChange(job.client, job.status, "paused");
    } catch (error) {
      logger.error('Falha ao pausar produção no quiosque', error, 'KioskPage');
      toast.error(error instanceof Error ? error.message : 'Não foi possível pausar a produção');
    }
  };

  const handleCompleteProduction = (jobId: string) => {
    if (claim.isClaimedByOthers) {
      toast.error('Esta máquina está aberta em outra aba. Clique em Assumir aqui.');
      return;
    }
    setProductionJobId(jobId);
    setIsProductionModalOpen(true);
  };

  const productionJob = productionJobId ? jobs?.find(j => j.id === productionJobId) : null;

  // A.18.124: o quiosque sempre ficava no estado local; agora `?modal=checklist&id=`
  // (ex.: link do aviso ou do QR) abre o checklist da mesma OS.
  const { deepLinkJob, modalKind, clearDeepLink } = useJobDeepLink(jobs ?? []);

  if (isLoading) {
    // A.18.80: o quiosque ficava num círculo girando no meio do nada. Com o
    // esqueleto o operador já vê onde as máquinas vão aparecer.
    return (
      <div className="min-h-screen bg-background p-4 sm:p-6" role="status" aria-busy="true" aria-label="Carregando fila de produção">
        <div className="h-10 w-64 bg-muted animate-pulse rounded-lg" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border/40 p-4 space-y-3">
              <div className="h-5 w-32 bg-muted animate-pulse rounded" />
              <div className="h-4 w-full bg-muted animate-pulse rounded" />
              <div className="h-4 w-2/3 bg-muted animate-pulse rounded" />
              <div className="h-10 w-full bg-muted animate-pulse rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Etapa 112: quiosque sem tela de erro mostrava "sem OS" quando a leitura
  // falhava, e o operador nao sabia se nao havia trabalho ou se o sistema caiu.
  if (erroLeitura) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 p-6 text-center">
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <div>
          <h1 className="text-xl font-bold">Não foi possível carregar as ordens de serviço</h1>
          <p className="text-muted-foreground mt-1">
            O quiosque perdeu a leitura do quadro. Nenhuma produção foi registrada: tente novamente.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => { void refetchAll(); }}>Tentar novamente</Button>
          <Button variant="outline" onClick={() => setSaidaAberta(true)}>Sair do Kiosk</Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <ProductionRegistrationModal job={productionJob || null} open={isProductionModalOpen} onOpenChange={setIsProductionModalOpen} />
      <div className="fixed top-4 left-4 z-50 flex items-center gap-3">
        {/* A.18.29: botao ghost de 36px e sem contorno sumia no chao de
            fabrica. Alvo de 48px, fundo solido, visivel. A.18.135: a saida
            passa pelo dialogo de PIN em vez de sair direto. */}
        <Button
          variant="outline"
          size="xl"
          className="text-foreground border-2 shadow-lg"
          onClick={() => setSaidaAberta(true)}
        >
          Sair do Kiosk
        </Button>
        {/* A.KioskFilter: selectedMachineId era código morto — o filtro de
            máquina nunca era alterado porque setSelectedMachineId não estava
            na desestruturação do useState. Corrigido: o operador pode filtrar
            os jobs por máquina diretamente no kiosk. */}
        {machines && machines.length > 0 && (
          <Select
            value={selectedMachineId ?? "todas"}
            onValueChange={(v) => setSelectedMachineId(v === "todas" ? null : v)}
          >
            <SelectTrigger className="w-48 border-2 shadow-lg bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as Máquinas</SelectItem>
              {machines.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {claim.isClaimedByOthers && (
        <div className="fixed inset-x-0 top-0 z-[60] bg-amber-500 text-amber-950 px-4 py-2 flex flex-wrap items-center justify-center gap-3 text-sm font-bold shadow-lg">
          <AlertTriangle className="h-4 w-4" />
          <span>
            Esta máquina já está aberta em outra aba{claim.owner?.userName ? ` (por ${claim.owner.userName})` : ""}.
            Registrar produção em duas abas duplica a peça.
          </span>
          <Button size="sm" variant="secondary" className="h-7" onClick={claim.assume}>
            Assumir aqui
          </Button>
        </div>
      )}
      <div
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 items-end pointer-events-none"
        role="status"
        aria-live="assertive"
        aria-atomic="false"
      >
        <AnimatePresence>
          {!isOnline && (
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <Badge variant="destructive" className="gap-2 px-3 py-1.5 shadow-lg border-2 border-white/20 animate-pulse">
                <CloudOff className="h-4 w-4" /> MODO RESILIÊNCIA ATIVO (OFFLINE)
              </Badge>
            </motion.div>
          )}
          {realtimeDown && (
            <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <Badge
                variant="secondary"
                className="gap-2 px-3 py-1.5 shadow-lg border-2 border-amber-500/40 text-amber-600 dark:text-amber-400"
                title="A internet está funcionando, mas a atualização em tempo real caiu. A tela está sendo recarregada a cada 2 minutos."
              >
                <AlertTriangle className="h-4 w-4" /> TEMPO REAL INDISPONÍVEL — ATUALIZANDO A CADA 2 MIN
              </Badge>
            </motion.div>
          )}
          {isSyncing && (
            <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}>
              <div className="bg-primary/90 text-primary-foreground px-3 py-1.5 rounded-full shadow-lg flex items-center gap-2 text-xs font-black">
                <RefreshCw className="h-3 w-3 animate-spin" /> SINCRONIZANDO...
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {isIdle && <KioskIdleOverlay onResume={retomar} />}
      <PreProductionChecklistModal
        jobId={checklistJobId ?? (modalKind === 'checklist' ? deepLinkJob?.id ?? null : null)}
        open={checklistJobId !== null || (modalKind === 'checklist' && deepLinkJob !== null)}
        onOpenChange={(aberto) => { if (!aberto) { setChecklistJobId(null); if (modalKind === 'checklist') clearDeepLink(); } }}
        onComplete={(id) => { void iniciarProducao(id); }}
      />
      <KioskExitDialog open={saidaAberta} onOpenChange={setSaidaAberta} onConfirmed={sairDoKiosk} />
      <SkipLinks links={[{ id: "skip-main", label: "Ir para o quadro de produção", target: "#main-content" }]} />
      <main id="main-content" tabIndex={-1} className="outline-none flex-1">
        <FlowOnboarding flow="kiosk" userId={profile?.id} className="px-4 pt-20 md:px-8" />
        <KioskMode
          oeePorMaquina={oeePorMaquina}
          energiaPorMaquina={energiaPorMaquina}
          jobs={kioskJobs}
          machineName={selectedMachine?.name || "Todas as Máquinas"}
          operatorName={profile?.full_name || undefined}
          onStartProduction={handleStartProduction}
          onPauseProduction={handlePauseProduction}
          onCompleteProduction={handleCompleteProduction}
          onRefresh={handleRefresh}
          isOnline={isOnline}
        />
      </main>
    </>
  );
}
