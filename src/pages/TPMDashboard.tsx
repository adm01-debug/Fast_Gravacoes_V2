import { useState } from 'react';
import { useTabDefault } from '@/hooks/use-tab-default';
import { RefreshCw } from 'lucide-react';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTPM } from '@/features/maintenance/hooks/useTPM';
import { useExecucaoTPM } from '@/features/maintenance/hooks/useExecucaoTPM';
import type { MaintenanceSchedule } from '@/features/maintenance/hooks/types';
import { useTPMNotifications } from '@/features/notifications';
import { useAuth, useRBAC } from '@/features/auth';
import { TPMDashboardHeader } from '@/features/maintenance/components/dashboard/TPMDashboardHeader';
import { TPMKpiCards } from '@/features/maintenance/components/dashboard/TPMKpiCards';
import { TPMTabsList } from '@/features/maintenance/components/dashboard/TPMTabsList';
import { TPMAlertsPanel } from '@/features/maintenance/components/TPMAlertsPanel';
import { TPMParameterAlerts } from '@/features/maintenance/components/TPMParameterAlerts';
import { TPMCalendar } from '@/features/maintenance/components/TPMCalendar';
import { TPMScheduleList } from '@/features/maintenance/components/TPMScheduleList';
import { CreateScheduleModal } from '@/features/maintenance/components/CreateScheduleModal';
import { AutonomousAbnormalitiesPanel } from '@/features/maintenance/components/AutonomousAbnormalitiesPanel';
import { ChecklistManager } from '@/features/maintenance/components/ChecklistManager';
import { MTBFMTTRWidget } from '@/features/maintenance/components/MTBFMTTRWidget';
import { MaintenanceExecutionModal } from '@/features/maintenance/components/MaintenanceExecutionModal';
import { TPMReports } from '@/features/maintenance/components/TPMReports';
import { TPMExecutionHistory } from '@/features/maintenance/components/TPMExecutionHistory';
import { MainLayout } from '@/components/layout/MainLayout';
import { PredictiveHealthCard } from '@/features/maintenance/components/PredictiveHealthCard';
import { MonitoramentoAtivoCard } from '@/features/maintenance/components/MonitoramentoAtivoCard';
import { VirtualSensorPanel } from '@/features/maintenance/components/VirtualSensorPanel';
import { resolverMaquinaPreditiva } from '@/features/maintenance/utils/maquinaPreditiva';
import { AutonomousMaintenancePanel } from '@/features/maintenance/components/AutonomousMaintenancePanel';
import { usePageTitle } from '@/hooks/usePageTitle';

export default function TPMDashboard() {
  // A.18.46 (onda 2): a aba aberta fica em ?tab= para o link abrir direto nela.
  const { propriedadesAbas } = useTabDefault('calendar', ['calendar', 'autonomous', 'predictive', 'reliability', 'list', 'history']);
  usePageTitle("FAST GRAVAÇÕES | TPM - Manutenção");
  const { user } = useAuth();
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

  // Etapas 282/283: o mesmo modal de criacao abre em modo de edicao.
  const [scheduleEmEdicao, setScheduleEmEdicao] = useState<MaintenanceSchedule | null>(null);
  const { isAdmin, isManager, isCoordinator } = useRBAC();
  const podeGerenciarAgendamentos = isAdmin || isManager || isCoordinator;

  // Initialize TPM notifications listener
  useTPMNotifications();

  const {
    executionModalOpen,
    selectedSchedule,
    currentRecordId,
    reopenedRecord,
    correcoesPendentes,
    handleStartMaintenance,
    handleRetomarCorrecao,
    handleCompleteMaintenance,
    handleCancelExecution,
    fecharExecucao,
  } = useExecucaoTPM({ schedules, records, startMaintenance, completeMaintenance, cancelExecution, fetchRecordDetails });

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
        <TPMDashboardHeader
          machines={machines}
          maintenanceTypes={maintenanceTypes}
          checkAndGenerateAlerts={checkAndGenerateAlerts}
          createSchedule={createSchedule}
        />

        {/* KPI Cards */}
        <TPMKpiCards stats={stats} />

        {/* MTBF/MTTR Widget */}

        {/* Main Content */}
        <Tabs {...propriedadesAbas} className="space-y-6">
          <TPMTabsList activeAlerts={stats.activeAlerts} />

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
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
            </div>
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
          onClose={fecharExecucao}
          reopenedRecord={reopenedRecord}
          schedule={selectedSchedule}
          recordId={currentRecordId}
          onComplete={handleCompleteMaintenance}
          isSubmitting={completeMaintenance.isPending}
          isCancelling={cancelExecution.isPending}
          onCancelExecution={handleCancelExecution}
        />
      </div>
    </MainLayout>
  );
}
