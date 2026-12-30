import { useState, useMemo } from 'react';
import { useTabDefault } from '@/hooks/use-tab-default';
import { useSearchParams } from 'react-router-dom';
import { DbMachine } from '@/features/jobs';
import type { MaintenanceSchedule } from '@/features/maintenance/hooks/types';


import { MainLayout } from '@/components/layout/MainLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import {
  Map as MapIcon, Search, FileDown, Plus
} from 'lucide-react';
import { TargetArrowIcon } from '@/components/icons/TargetArrowIcon';
import { useSchedulingData } from '@/features/jobs';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
// Breadcrumbs removed - handled by MainLayout
import { VoiceButton } from '@/components/voice/VoiceCommands';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AnimatePresence } from 'framer-motion';
import { useTPM } from '@/features/maintenance/hooks/useTPM';
import { MaintenanceExecutionModal } from '@/features/maintenance/components/MaintenanceExecutionModal';
import { CreateScheduleModal } from '@/features/maintenance/components/CreateScheduleModal';
import { useAuth } from '@/features/auth';
import { toast } from 'sonner';
import { useMTBFMTTR } from '@/features/production';
import { useDataExport } from '@/features/admin';
import { Input } from '@/components/ui/input';
import { MachineStatsCards } from '@/components/machines/MachineStatsCards';
import { MachinesByTechniqueList } from '@/components/machines/MachinesByTechniqueList';
import { MachineQRDialog } from '@/components/machines/MachineQRDialog';
import { MachineProfileDialog } from '@/components/machines/MachineProfileDialog';
import { MachineDetailsModal } from '@/components/machines/MachineDetailsModal';
import { FactoryHeatmap } from '@/components/machines/FactoryHeatmap';
import { MachineBulkActions } from '@/components/machines/MachineBulkActions';
import { MachineFormDialog } from '@/components/machines/MachineFormDialog';
import { MachineFiltersBar } from '@/components/machines/MachineFiltersBar';
import { useBulkActions } from '@/hooks/useBulkActions';
import { useOEE } from '@/features/production';
import { useMachineMutations } from '@/features/production/hooks/useMachineMutations';
import type { MachineInput } from '@/features/production/services/machinesService';
import { useConfirmation } from '@/contexts/ConfirmationContext';

export default function MachinesPage() {
  // A.18.46 (onda 2): a aba aberta fica em ?tab= para o link abrir direto nela.
  const { propriedadesAbas } = useTabDefault('list', ['list', 'heatmap']);
  const { confirm } = useConfirmation();
  const { machines, techniques, isLoadingMachines, getTechniqueById, error: erroMaquinas, refetchAll } = useSchedulingData();
    const { user, profile, isCoordinator, isManager, isAdmin } = useAuth();
  // A policy "Coordinators can manage machines" libera a escrita de `machines`
  // so' para coordinator e admin. `manager` ficava de fora e o botao aparecia
  // mesmo assim, levando a um erro de RLS no clique.
  const podeGerenciarMaquinas = isCoordinator || isAdmin;
  const {
    schedules,
    maintenanceTypes,
    startMaintenance,
    cancelExecution,
    completeMaintenance,
    createSchedule
  } = useTPM();
  const { summary: reliabilitySummary, isLoading: isLoadingReliability } = useMTBFMTTR();
  const { exportData } = useDataExport('machines');
  const { data: oeeData } = useOEE(30);

  const [selectedMachine, setSelectedMachine] = useState<DbMachine | null>(null);
  const [machineForQR, setMachineForQR] = useState<DbMachine | null>(null);
  const [machineForDetails, setMachineForDetails] = useState<DbMachine | null>(null);
  const [executionModalOpen, setExecutionModalOpen] = useState(false);
  const [createScheduleModalOpen, setCreateScheduleModalOpen] = useState(false);
  const [selectedSchedule, setSelectedSchedule] = useState<MaintenanceSchedule | null>(null);
  const [currentRecordId, setCurrentRecordId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [maquinaEmEdicao, setMaquinaEmEdicao] = useState<DbMachine | null>(null);
  const { create: createMachine, update: updateMachine, remove: removeMachine } = useMachineMutations();

  // Lote de maquinas via useBulkActions: o hook fatia em blocos de 50, relata
  // quantas falharam (antes o catch engolia a causa) e invalida a lista.
  const {
    selectedIds: selectedMachines,
    toggleSelection,
    deselectAll,
    bulkUpdate,
  } = useBulkActions<DbMachine>('machines');
  // A.11.5: /machines?maquina=<nome> chega do chat do assistente tecnico e abre
  // a lista ja filtrada pela maquina citada.
  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('maquina') ?? "");

  // A.18.144: `?focus=<id>` vindo da busca abre a ficha da maquina (o
  // destaque do cartao fica por conta do useDeepLinkFocus do MainLayout).
  const focusMachineId = searchParams.get('focus');
  const maquinaFocada = focusMachineId ? machines.find((m: DbMachine) => m.id === focusMachineId) ?? null : null;
  const [maquinaAbertaPorLink, setMaquinaAbertaPorLink] = useState<string | null>(null);
  if (maquinaFocada && maquinaFocada.id !== maquinaAbertaPorLink) {
    setMaquinaAbertaPorLink(maquinaFocada.id);
    setSelectedMachine(maquinaFocada);
  }
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const handleStartMaintenance = (scheduleId: string) => {
    if (!user || !profile) {
      toast.error('Você precisa estar logado para iniciar uma manutenção');
      return;
    }

    const schedule = schedules.find((s: MaintenanceSchedule) => s.id === scheduleId);
    setSelectedSchedule(schedule ?? null);

    startMaintenance.mutate({
      schedule_id: scheduleId,
      performed_by: user.id,
      performed_by_name: profile.full_name || 'Usuário',
    }, {
      onSuccess: (record: { id: string }) => {
        setCurrentRecordId(record.id);
        setExecutionModalOpen(true);
      }
    });

  };

  const handleCompleteMaintenance = (data: Parameters<NonNullable<React.ComponentProps<typeof MaintenanceExecutionModal>['onComplete']>>[0]) => {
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

  const handleAbrirNovaMaquina = () => {
    setMaquinaEmEdicao(null);
    setFormOpen(true);
  };

  const handleSubmitMaquina = (input: MachineInput) => {
    if (maquinaEmEdicao) {
      updateMachine.mutate({ id: maquinaEmEdicao.id, ...input }, {
        onSuccess: () => setFormOpen(false),
      });
      return;
    }
    createMachine.mutate(input, { onSuccess: () => setFormOpen(false) });
  };

  const handleRemoverMaquina = async () => {
    if (!maquinaEmEdicao) return;
    // Sem confirmacao, um clique errado em "Remover" apagava a maquina e todo o
    // historico dela sem volta. O resto da tela ja pergunta antes de apagar.
    const confirmado = await confirm({
      title: 'Remover máquina',
      description: `Remover "${maquinaEmEdicao.name}"? Se ela já tiver histórico de produção, será desativada em vez de apagada.`,
      confirmLabel: 'Remover',
      cancelLabel: 'Cancelar',
      variant: 'destructive',
    });
    if (!confirmado) return;
    removeMachine.mutate(maquinaEmEdicao.id, {
      onSuccess: (resultado) => {
        toast[resultado === 'deleted' ? 'success' : 'info'](
          resultado === 'deleted'
            ? 'Máquina removida'
            : 'Máquina desativada — já tem histórico de produção e foi preservado',
        );
        setFormOpen(false);
      },
    });
  };

  const handleToggleBulk = (active: boolean) => {
    if (selectedMachines.size === 0) return;
    bulkUpdate({ is_active: active });
    deselectAll();
  };

  const filteredMachines = useMemo(() => {
    return machines.filter((m: DbMachine) => {
      const matchesSearch = m.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           m.name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === 'all' ||
                           (statusFilter === 'active' && m.is_active) ||
                           (statusFilter === 'inactive' && !m.is_active);
      return matchesSearch && matchesStatus;
    });
  }, [machines, searchTerm, statusFilter]);

  const machinesByTechnique = useMemo(() => {
    return filteredMachines.reduce<Record<string, DbMachine[]>>((acc, machine) => {
      const techniqueId = machine.technique_id;
      if (!acc[techniqueId]) {
        acc[techniqueId] = [];
      }
      acc[techniqueId].push(machine);
      return acc;
    }, {});
  }, [filteredMachines]);


  // A1167: a falha de leitura virava lista vazia ("nenhuma maquina"), que o
  // gestor lia como parque inteiro parado.
  if (erroMaquinas) {
    return (
      <MainLayout>
        <div className="p-8">
          <EmptyState
            variant="error"
            title="Não foi possível carregar as máquinas"
            description="A leitura das máquinas falhou, então a lista não representa o parque real. Nada foi alterado: tente novamente para recarregar."
            action={{ label: 'Tentar novamente', onClick: () => refetchAll() }}
          />
        </div>
      </MainLayout>
    );
  }

  if (isLoadingMachines) {
    return (
      <MainLayout>
        <div className="space-y-6">
          <Skeleton className="h-10 w-48" />
          <div className="grid gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 w-full" />
            ))}
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6 pb-20">
        {/* Breadcrumbs removed - handled by MainLayout */}

        <MachineBulkActions
          selectedCount={selectedMachines.size}
          onToggle={handleToggleBulk}
          onCancel={deselectAll}
        />

        {/* A.18.36: titulo e acao primaria no mesmo lugar (PageHeader). */}
        <PageHeader
          showBreadcrumbs={false}
          title="Máquinas"
          description="Orquestração e monitoramento de equipamentos industriais"
          actions={
            <>
              {podeGerenciarMaquinas && (
                <Button size="sm" className="gap-2" onClick={handleAbrirNovaMaquina}>
                  <Plus className="h-4 w-4" />
                  Nova máquina
                </Button>
              )}
              <Button variant="outline" size="sm" className="gap-2" onClick={() => exportData()}>
                <FileDown className="h-4 w-4" />
                Exportar
              </Button>
              <VoiceButton />
            </>
          }
        />

        <MachineStatsCards machines={machines} isLoadingReliability={isLoadingReliability} reliabilitySummary={reliabilitySummary} />
        <Tabs {...propriedadesAbas} className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <TabsList className="bg-muted/50 p-1 w-fit">
              <TabsTrigger value="list" className="gap-2">
                <TargetArrowIcon className="h-4 w-4" />
                Lista
              </TabsTrigger>
              <TabsTrigger value="heatmap" className="gap-2">
                <MapIcon className="h-4 w-4" />
                Heatmap
              </TabsTrigger>
            </TabsList>

            <div className="flex items-center gap-2 flex-1 md:max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Filtrar por código ou nome..."
                  className="pl-9 bg-muted/30 border-none"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <MachineFiltersBar
                filters={{ searchTerm, statusFilter }}
                onApply={({ searchTerm: busca, statusFilter: status }) => {
                  setSearchTerm(busca);
                  setStatusFilter(status);
                }}
              />
              <Button
                variant={statusFilter === 'all' ? 'outline' : 'secondary'}
                size="sm"
                onClick={() => setStatusFilter(prev => prev === 'all' ? 'active' : prev === 'active' ? 'inactive' : 'all')}
              >
                {statusFilter === 'all' ? 'Status: Todos' : statusFilter === 'active' ? 'Ativas' : 'Inativas'}
              </Button>
            </div>
          </div>

          <TabsContent value="list" className="space-y-6 outline-none">
            <AnimatePresence mode="popLayout">
              <MachinesByTechniqueList
                machinesByTechnique={machinesByTechnique}
                getTechniqueById={getTechniqueById}
                selectedMachines={selectedMachines}
                onToggleSelect={toggleSelection}
                onToggleGroup={(group, allSelected) => {
                  group.forEach((m) => {
                    const selected = selectedMachines.has(m.id);
                    if (allSelected ? selected : !selected) toggleSelection(m.id);
                  });
                }}
                oeeData={oeeData}
                onOpenSettings={setSelectedMachine}
                onShowQR={setMachineForQR}
                onShowDetails={setMachineForDetails}
              />
            </AnimatePresence>
          </TabsContent>

          <TabsContent value="heatmap" className="outline-none">
             <FactoryHeatmap machines={machines} techniques={techniques} />
          </TabsContent>
        </Tabs>

        <MachineQRDialog
          machine={machineForQR}
          onClose={() => setMachineForQR(null)}
        />
        {/* Machine Details (specs, OEE real, confiabilidade, histórico) */}
        <MachineDetailsModal
          onRestaurarVersao={(maquina, snapshot) => {
            setMachineForDetails(null);
            setMaquinaEmEdicao({ ...maquina, ...(snapshot as Partial<DbMachine>) } as DbMachine);
            setFormOpen(true);
          }}
          machine={machineForDetails}
          open={!!machineForDetails}
          onOpenChange={(open) => {
            if (!open) setMachineForDetails(null);
          }}
        />
        {/* Cadastro/edição de máquina (A.4.6). O modal só monta com o formulário
            ja preenchido — evita sincronizar estado por efeito. */}
        {formOpen && (
        <MachineFormDialog
          open
          onOpenChange={setFormOpen}
          machine={maquinaEmEdicao}
          techniques={techniques}
          isSubmitting={createMachine.isPending || updateMachine.isPending}
          onSubmit={handleSubmitMaquina}
          onDelete={handleRemoverMaquina}
          isDeleting={removeMachine.isPending}
        />
        )}
        {/* Machine Profile / TPM Dialog */}
        <MachineProfileDialog
          machine={selectedMachine}
          onClose={() => setSelectedMachine(null)}
          getTechniqueById={getTechniqueById}
          onStartMaintenance={handleStartMaintenance}
          onOpenCreateSchedule={() => setCreateScheduleModalOpen(true)}
          onEdit={podeGerenciarMaquinas ? (maquina) => {
            // O perfil montava o botao "Editar" apenas quando `onEdit` existia,
            // e a pagina nao o passava: editar a maquina so era possivel pelo
            // "restaurar versao". O perfil fecha e o formulario (que carrega o
            // "Remover") abre ja preenchido.
            setSelectedMachine(null);
            setMaquinaEmEdicao(maquina);
            setFormOpen(true);
          } : undefined}
        />
        {/* Execution Modal */}
        <MaintenanceExecutionModal
          isOpen={executionModalOpen}
          onClose={() => setExecutionModalOpen(false)}
          schedule={selectedSchedule}
          recordId={currentRecordId}
          onComplete={handleCompleteMaintenance}
          isSubmitting={completeMaintenance.isPending}
          isCancelling={cancelExecution.isPending}
          onCancelExecution={(reason) => {
            if (!currentRecordId) return;
            // F-6: execucao iniciada por engano era presa no modal — so restava concluir.
            cancelExecution.mutate({ record_id: currentRecordId, reason }, {
              onSuccess: () => {
                setExecutionModalOpen(false);
                setSelectedSchedule(null);
                setCurrentRecordId(null);
              },
            });
          }}
        />

        {/* Create Schedule Modal */}
        {selectedMachine && (
          <CreateScheduleModal
            machines={machines}
            maintenanceTypes={maintenanceTypes}
            initialMachineId={selectedMachine.id}
            isOpen={createScheduleModalOpen}
            onOpenChange={setCreateScheduleModalOpen}
            onSubmit={(data) => createSchedule.mutate(data)}
            isSubmitting={createSchedule.isPending}
          />
        )}
      </div>
    </MainLayout>
  );
}
