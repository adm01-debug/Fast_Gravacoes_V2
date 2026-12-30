import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Wrench, AlertTriangle, CheckCircle, Clock, CalendarCheck, RefreshCw, Settings, Command, BrainCircuit, Activity } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTPM } from '@/features/maintenance/hooks/useTPM';
import type { MaintenanceSchedule, ChecklistSnapshot } from '@/features/maintenance/hooks/types';
import { useTPMNotifications } from '@/features/notifications';
import { useAuth, useRBAC } from '@/features/auth';
import { TPMAlertsPanel } from '@/features/maintenance/components/TPMAlertsPanel';
import { TPMParameterAlerts } from '@/features/maintenance/components/TPMParameterAlerts';
import { TPMCalendar } from '@/features/maintenance/components/TPMCalendar';
import { TPMScheduleList } from '@/features/maintenance/components/TPMScheduleList';
import { CreateScheduleModal } from '@/features/maintenance/components/CreateScheduleModal';
import { TPMNotificationSettings } from '@/features/maintenance/components/TPMNotificationSettings';
import { AutonomousAbnormalitiesPanel } from '@/features/maintenance/components/AutonomousAbnormalitiesPanel';
import { ChecklistManager } from '@/features/maintenance/components/ChecklistManager';
import { MTBFMTTRWidget } from '@/features/maintenance/components/MTBFMTTRWidget';
import { MaintenanceExecutionModal } from '@/features/maintenance/components/MaintenanceExecutionModal';
import { TPMReports } from '@/features/maintenance/components/TPMReports';
import { TPMExecutionHistory } from '@/features/maintenance/components/TPMExecutionHistory';
import { MainLayout } from '@/components/layout/MainLayout';
import { FavoriteButton, FavoritesDropdown } from '@/components/navigation/FavoritesManager';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { VoiceButton } from '@/components/voice/VoiceCommands';
import { PredictiveHealthCard } from '@/features/maintenance/components/PredictiveHealthCard';
import { MonitoramentoAtivoCard } from '@/features/maintenance/components/MonitoramentoAtivoCard';
import { VirtualSensorPanel } from '@/features/maintenance/components/VirtualSensorPanel';
import { resolverMaquinaPreditiva } from '@/features/maintenance/utils/maquinaPreditiva';
import { AutonomousMaintenancePanel } from '@/features/maintenance/components/AutonomousMaintenancePanel';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useModalParam } from '@/hooks/use-modal-param';

export default function TPMDashboard() {
  usePageTitle("FAST GRAVAÇÕES | TPM - Manutenção");
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const {
    maintenanceTypes,
    schedules,
    alerts,
    machines,
    stats,
    isLoading,
    error,
    refetchAll,
    createSchedule,
    updateSchedule,
    deactivateSchedule,
    startMaintenance,
    completeMaintenance,
    cancelExecution,
    checkAndGenerateAlerts,
    resolveAlert,
    fetchRecordDetails,
    records,
  } = useTPM();

  // A.4.83: a aba preditiva passava `machines[0]` fixo, então saúde, monitoramento
  // e sensores só falavam da primeira máquina da lista. O seletor escolhe qual.
  const [maquinaEscolhida, setMaquinaPreditiva] = useState<string>('');
  const maquinaSelecionada = resolverMaquinaPreditiva(machines, maquinaEscolhida);

  // A.4.8: `?modal=execucao&execucao=<id do registro>` abre a execucao por link
  // (o checklist de um operador pode ser mandado no chat em vez de caçar no
  // painel). O registro traz o agendamento dele, entao o modal abre completo.
  const [executionModalOpen, setExecutionModalOpen] = useModalParam('execucao');
  const [searchParams] = useSearchParams();
  const [selectedSchedule, setSelectedSchedule] = useState<MaintenanceSchedule | null>(null);
  // Etapas 282/283: o mesmo modal de criacao abre em modo de edicao.
  const [scheduleEmEdicao, setScheduleEmEdicao] = useState<MaintenanceSchedule | null>(null);
  const { isAdmin, isManager, isCoordinator } = useRBAC();
  const podeGerenciarAgendamentos = isAdmin || isManager || isCoordinator;
  const [currentRecordId, setCurrentRecordId] = useState<string | null>(null);

  // Initialize TPM notifications listener
  useTPMNotifications();

  const handleStartMaintenance = (scheduleId: string) => {
    if (!user || !profile) {
      toast.error('Você precisa estar logado para iniciar uma manutenção');
      return;
    }

    const schedule = schedules.find((s) => s.id === scheduleId);
    setSelectedSchedule(schedule ?? null);

    startMaintenance.mutate({
      schedule_id: scheduleId,
      performed_by: user.id,
      performed_by_name: profile.full_name || 'Usuário',
    }, {
      onSuccess: (record) => {
        setCurrentRecordId(record.id);
        setExecutionModalOpen(true, { execucao: record.id });
      }
    });
  };

  // A.4.93/A.4.94: execucao reaberta de uma correcao — reenviada por cima do
  // mesmo registro em vez de abrir uma execucao nova.
  const [reopenedRecord, setReopenedRecord] = useState<{ id: string; checklist_snapshot?: ChecklistSnapshot | null; technical_sheet_id?: string | null } | null>(null);
  // A.4.83: maquina escolhida na aba preditiva; cai na primeira da planta
  // enquanto o operador nao trocar (mantendo o comportamento anterior).
  const [maquinaPreditivaEscolhida, setMaquinaPreditivaEscolhida] = useState<string | null>(null);
  const maquinaPreditivaId = maquinaPreditivaEscolhida ?? machines[0]?.id ?? null;
  const setMaquinaPreditivaId = setMaquinaPreditivaEscolhida;

  // Deep-link `?modal=execucao&execucao=<registro>`: sem este efeito o modal
  // abria vazio, porque schedule/record vivem no estado do painel.
  const registroDoLink = searchParams.get('execucao');
  useEffect(() => {
    if (!executionModalOpen || !registroDoLink || currentRecordId === registroDoLink) return;
    let cancelado = false;
    fetchRecordDetails(registroDoLink)
      .then((detalhes) => {
        if (cancelado) return;
        const agendamento = schedules.find((s) => s.id === detalhes?.schedule_id) ?? null;
        if (!agendamento) {
          toast.error('Execução não encontrada neste agendamento.');
          setExecutionModalOpen(false);
          return;
        }
        setSelectedSchedule(agendamento);
        setCurrentRecordId(registroDoLink);
        setReopenedRecord({
          id: registroDoLink,
          checklist_snapshot: (detalhes?.checklist_snapshot as ChecklistSnapshot | null) ?? null,
          technical_sheet_id: detalhes?.technical_sheet_id ?? null,
        });
      })
      .catch(() => {
        if (!cancelado) toast.error('Não foi possível abrir a execução do link.');
      });
    return () => {
      cancelado = true;
    };
  }, [executionModalOpen, registroDoLink, currentRecordId, schedules, fetchRecordDetails, setExecutionModalOpen]);

  // Um agendamento pode ter varias execucoes devolvidas; vale a mais recente.
  const correcoesPendentes = useMemo(() => {
    const mapa: Record<string, { id: string; notes: string | null; deadline: string | null }> = {};
    for (const registro of records) {
      if (registro.status !== 'correction_requested') continue;
      if (mapa[registro.schedule_id]) continue;
      mapa[registro.schedule_id] = {
        id: registro.id,
        notes: registro.correction_notes ?? null,
        deadline: registro.correction_deadline ?? null,
      };
    }
    return mapa;
  }, [records]);

  const handleRetomarCorrecao = async (recordId: string) => {
    try {
      const detalhes = await fetchRecordDetails(recordId);
      if (!detalhes?.schedule_id) {
        toast.error('Registro sem agendamento vinculado — abra os detalhes para corrigir.');
        return;
      }
      const agendamento = schedules.find((s) => s.id === detalhes.schedule_id) ?? null;
      if (!agendamento) {
        toast.error('Agendamento do registro não está mais ativo.');
        return;
      }
      setSelectedSchedule(agendamento);
      setCurrentRecordId(recordId);
      setReopenedRecord({
        id: recordId,
        checklist_snapshot: (detalhes.checklist_snapshot as ChecklistSnapshot | null) ?? null,
        technical_sheet_id: detalhes.technical_sheet_id ?? null,
      });
      setExecutionModalOpen(true, { execucao: recordId });
    } catch {
      toast.error('Não foi possível carregar o registro para correção.');
    }
  };

  const handleCompleteMaintenance: NonNullable<React.ComponentProps<typeof MaintenanceExecutionModal>['onComplete']> = (data) => {
    if (!currentRecordId) return;

    completeMaintenance.mutate({
      record_id: currentRecordId,
      ...data
    }, {
      onSuccess: () => {
        setExecutionModalOpen(false);
        setSelectedSchedule(null);
        setCurrentRecordId(null);
      }
    });
  };

  if (isLoading) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6 lg:p-8 space-y-6 animate-pulse">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {[...Array(5)].map((_, i: number) => <Skeleton key={i} className="h-28" />)}
          </div>
          <Skeleton className="h-[400px]" />
        </div>
      </MainLayout>
    );
  }

  // Etapa 295: sem este bloco, falha de leitura deixava o painel com zero em
  // todos os cartoes de manutencao, e maquina parada nao aparecia em lugar
  // nenhum — o gestor concluia que a planta estava em dia.
  if (error) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6 lg:p-8">
          <EmptyState
            variant="error"
            title="Não foi possível carregar a manutenção"
            description="A leitura dos agendamentos, alertas e registros falhou, então os números desta tela não representam a planta. Nada foi alterado: tente novamente para recarregar."
            action={{ label: 'Tentar novamente', onClick: () => void refetchAll(), icon: <RefreshCw className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 lg:space-y-8">
        <Breadcrumbs />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 animate-fade-in">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl text-title font-black tracking-tighter uppercase">
                <span className="gradient-text motion-safe:animate-pulse-glow">FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO</span>
              </h1>
              <FavoriteButton
                path="/tpm"
                name="TPM"
              />
            </div>
            <p className="text-muted-foreground font-black uppercase tracking-widest text-xs opacity-70">
              QUALIDADE + VELOCIDADE
            </p>
          </div>
          <div className="flex items-center gap-3">
            <VoiceButton />
            <FavoritesDropdown onNavigate={(url) => navigate(url)} />
            <Badge variant="outline" className="gap-1 text-xs hidden sm:flex">
              <Command className="h-3 w-3" />K para buscar
            </Badge>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="hover:shadow-glow-primary hover:border-primary/50 transition-all duration-300">
                  <Settings className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
                <TPMNotificationSettings />
              </SheetContent>
            </Sheet>
            <Button
              variant="outline"
              onClick={() => checkAndGenerateAlerts.mutate()}
              disabled={checkAndGenerateAlerts.isPending}
              className="hover:shadow-glow-primary hover:border-primary/50 transition-all duration-300"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${checkAndGenerateAlerts.isPending ? 'animate-spin' : ''}`} />
              Verificar Alertas
            </Button>
            <CreateScheduleModal
              machines={machines}
              maintenanceTypes={maintenanceTypes}
              onSubmit={(data) => createSchedule.mutate(data)}
              isSubmitting={createSchedule.isPending}
            />
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="glass-card hover-lift stagger-1 hover:shadow-glow-primary hover:border-primary/30 transition-all duration-300 group">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-primary/10 group-hover:bg-primary/20 group-hover:shadow-glow-primary transition-all duration-300">
                  <CalendarCheck className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Agendadas</p>
                  <p className="text-2xl font-bold text-title gradient-text">{stats.totalScheduled}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card hover-lift stagger-2 hover:shadow-[0_0_20px_hsl(210_90%_50%/0.3)] hover:border-blue-500/30 transition-all duration-300 group">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-blue-500/10 group-hover:bg-blue-500/20 group-hover:shadow-[0_0_15px_hsl(210_90%_50%/0.4)] transition-all duration-300">
                  <Wrench className="h-6 w-6 text-blue-500" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Vence Hoje</p>
                  <p className="text-2xl font-bold text-title text-blue-500">{stats.dueToday}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card hover-lift stagger-3 hover:shadow-[0_0_20px_hsl(38_92%_50%/0.3)] hover:border-warning/30 transition-all duration-300 group">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-warning/10 group-hover:bg-warning/20 group-hover:shadow-[0_0_15px_hsl(38_92%_50%/0.4)] transition-all duration-300">
                  <Clock className="h-6 w-6 text-warning" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Próximos 7 dias</p>
                  <p className="text-2xl font-bold text-title text-warning">{stats.upcoming7Days}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card hover-lift stagger-4 hover:shadow-glow-primary hover:border-primary/30 transition-all duration-300 group">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-primary/10 group-hover:bg-primary/20 group-hover:shadow-glow-primary transition-all duration-300">
                  <AlertTriangle className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Atrasadas</p>
                  <p className="text-2xl font-bold text-title text-primary">{stats.overdue}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-card hover-lift stagger-5 hover:shadow-glow-success hover:border-success/30 transition-all duration-300 group">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-success/10 group-hover:bg-success/20 group-hover:shadow-glow-success transition-all duration-300">
                  <CheckCircle className="h-6 w-6 text-success" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Concluídas/Mês</p>
                  <p className="text-2xl font-bold text-title text-success">{stats.completedThisMonth}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* MTBF/MTTR Widget */}

        {/* Main Content */}
        <Tabs defaultValue="calendar" className="space-y-6">
          <TabsList className="glass-card p-1 flex-wrap h-auto">
            <TabsTrigger value="calendar" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              Calendário
            </TabsTrigger>
            <TabsTrigger value="autonomous" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              <CheckCircle className="h-4 w-4 mr-2" />
              Autônoma
            </TabsTrigger>
            <TabsTrigger value="predictive" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              <BrainCircuit className="h-4 w-4 mr-2" />
              Preditiva IA
            </TabsTrigger>
            <TabsTrigger value="reliability" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              <Activity className="h-4 w-4 mr-2" />
              Confiabilidade
            </TabsTrigger>
            <TabsTrigger value="list" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              Lista
            </TabsTrigger>
            <TabsTrigger value="history" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              Histórico
            </TabsTrigger>
            <TabsTrigger value="alerts" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              Alertas
              {stats.activeAlerts > 0 && (
                <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-destructive text-destructive-foreground animate-pulse">
                  {stats.activeAlerts}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="autonoma" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              Autônoma
            </TabsTrigger>
            <TabsTrigger value="reports" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              Relatórios
            </TabsTrigger>
            <TabsTrigger value="config" className="data-[state=active]:shadow-glow-primary data-[state=active]:bg-primary/10 transition-all duration-300">
              Configurações
            </TabsTrigger>
          </TabsList>

          <TabsContent value="autonomous" className="space-y-6">
            <AutonomousMaintenancePanel machines={machines} operatorId={user?.id} />
          </TabsContent>

          <TabsContent value="reliability" className="space-y-6 animate-fade-in">
             <MTBFMTTRWidget />
          </TabsContent>

          <TabsContent value="calendar" className="space-y-6 animate-fade-in">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <TPMCalendar
                  schedules={schedules}
                  onSelectSchedule={(schedule: MaintenanceSchedule) => handleStartMaintenance(schedule.id)}
                />
              </div>
              <div className="space-y-6">
                <TPMAlertsPanel
                  alerts={alerts}
                  onResolve={(id) => resolveAlert.mutate(id)}
                  onStartMaintenance={handleStartMaintenance}
                />
                <TPMParameterAlerts />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="predictive" className="space-y-6 animate-fade-in">
<<<<<<< HEAD
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">Saúde preditiva</h2>
                <p className="text-sm text-muted-foreground">
                  Escolha a máquina para ver a previsão de falha, o monitoramento ativo e as leituras de sensores dela.
                </p>
              </div>
              <Select value={maquinaSelecionada} onValueChange={setMaquinaPreditiva}>
                <SelectTrigger aria-label="Máquina da análise preditiva" className="w-[260px]" data-testid="predictive-machine-select">
                  <SelectValue placeholder="Selecione a máquina" />
                </SelectTrigger>
                <SelectContent>
                  {machines.map((machine) => (
                    <SelectItem key={machine.id} value={machine.id}>
                      {machine.code ? `${machine.code} — ` : ''}{machine.name}
=======
            {/* A.4.83: a aba mostrava sempre `machines[0]`; sem seletor, a
                saude, o monitoramento e o sensor das outras maquinas eram
                inacessiveis. A escolha vale para os tres cartoes. */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <Label htmlFor="tpm-maquina-preditiva" className="text-sm font-medium">
                Máquina
              </Label>
              <Select
                value={maquinaPreditivaId ?? ''}
                onValueChange={setMaquinaPreditivaId}
              >
                <SelectTrigger id="tpm-maquina-preditiva" className="w-full sm:w-72">
                  <SelectValue placeholder="Selecione a máquina" />
                </SelectTrigger>
                <SelectContent>
                  {machines.map((maquina) => (
                    <SelectItem key={maquina.id} value={maquina.id}>
                      {maquina.name}
>>>>>>> 0e5b6c8bab (fix(tpm): aba preditiva ganha seletor de maquina e deixa de fixar machines[0] (A.4.83))
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
<<<<<<< HEAD
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              <div className="lg:col-span-1 space-y-6">
                {maquinaSelecionada ? (
                  <>
                    <PredictiveHealthCard machineId={maquinaSelecionada} />
                    <MonitoramentoAtivoCard machineId={maquinaSelecionada} />
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Nenhuma máquina cadastrada para analisar.
                  </p>
                )}
              </div>
              <div className="lg:col-span-3">
                {maquinaSelecionada && <VirtualSensorPanel machineId={maquinaSelecionada} />}
              </div>
=======
>>>>>>> 0e5b6c8bab (fix(tpm): aba preditiva ganha seletor de maquina e deixa de fixar machines[0] (A.4.83))
            </div>
            {!maquinaPreditivaId ? (
              <EmptyState
                title="Nenhuma máquina para analisar"
                description="O monitoramento preditivo usa a leitura de sensores e o histórico de cada máquina. Cadastre uma máquina ativa para ver a saúde prevista, as leituras e as anomalias."
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                <div className="lg:col-span-1 space-y-6">
                  <PredictiveHealthCard machineId={maquinaPreditivaId} />
                  <MonitoramentoAtivoCard machineId={maquinaPreditivaId} />
                </div>
                <div className="lg:col-span-3">
                  <VirtualSensorPanel machineId={maquinaPreditivaId} />
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="list" className="animate-fade-in">
            <TPMScheduleList
              schedules={schedules}
              onStartMaintenance={handleStartMaintenance}
              correcoesPendentes={correcoesPendentes}
              onRetomarCorrecao={handleRetomarCorrecao}
              canManageSchedules={podeGerenciarAgendamentos}
              onEditSchedule={setScheduleEmEdicao}
              onDeactivateSchedule={(schedule) => deactivateSchedule.mutate(schedule.id)}
              isDeactivating={deactivateSchedule.isPending}
            />
          </TabsContent>

          <TabsContent value="history" className="animate-fade-in">
            <TPMExecutionHistory />
          </TabsContent>

          <TabsContent value="alerts" className="animate-fade-in">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <TPMAlertsPanel
                alerts={alerts}
                onResolve={(id) => resolveAlert.mutate(id)}
                onStartMaintenance={handleStartMaintenance}
              />
              <TPMParameterAlerts />
            </div>
          </TabsContent>

          {/* A.4.62: abnormalidades que o operador registra na manutencao autonoma.
              A tabela e a RPC existiam em producao sem nenhuma tela que as lesse;
              o registro em si fica em /manutencao-autonoma, que aceita operador. */}
          <TabsContent value="autonoma" className="animate-fade-in">
            <AutonomousAbnormalitiesPanel />
          </TabsContent>

          <TabsContent value="reports" className="animate-fade-in">
            <TPMReports />
          </TabsContent>

          <TabsContent value="config" className="animate-fade-in">
            <ChecklistManager />
          </TabsContent>
        </Tabs>

        {/* Etapas 282/283: edicao reaproveita o modal de criacao. Montado so
            com um agendamento escolhido, para os campos virem preenchidos. */}
        {scheduleEmEdicao && (
          <CreateScheduleModal
            machines={machines}
            maintenanceTypes={maintenanceTypes}
            schedule={scheduleEmEdicao}
            isOpen
            onOpenChange={(aberto) => { if (!aberto) setScheduleEmEdicao(null); }}
            onSubmit={(data) => {
              updateSchedule.mutate({ id: scheduleEmEdicao.id, ...data });
              setScheduleEmEdicao(null);
            }}
            isSubmitting={updateSchedule.isPending}
          />
        )}

        <MaintenanceExecutionModal
          isOpen={executionModalOpen}
          onClose={() => { setExecutionModalOpen(false); setReopenedRecord(null); }}
          reopenedRecord={reopenedRecord}
          schedule={selectedSchedule}
          recordId={currentRecordId}
          onComplete={handleCompleteMaintenance}
          isSubmitting={completeMaintenance.isPending}
          isCancelling={cancelExecution.isPending}
          onCancelExecution={(reason) => {
            if (!currentRecordId) return;
            // F-6: execucao iniciada por engano era presa no modal.
            cancelExecution.mutate({ record_id: currentRecordId, reason }, {
              onSuccess: () => {
                setExecutionModalOpen(false);
                setSelectedSchedule(null);
                setCurrentRecordId(null);
              },
            });
          }}
        />
      </div>
    </MainLayout>
  );
}
