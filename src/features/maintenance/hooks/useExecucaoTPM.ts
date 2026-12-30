import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth';
import { useModalParam } from '@/hooks/use-modal-param';
import type { MaintenanceExecutionModal } from '../components/MaintenanceExecutionModal';
import type { MaintenanceSchedule, ChecklistSnapshot } from './types';
import type { useTPM } from './useTPM';

type ExecucaoTPMDeps = Pick<
  ReturnType<typeof useTPM>,
  'schedules' | 'records' | 'startMaintenance' | 'completeMaintenance' | 'cancelExecution' | 'fetchRecordDetails'
>;

/** Estado e ações da execução de manutenção aberta no painel TPM. */
export function useExecucaoTPM({
  schedules, records, startMaintenance, completeMaintenance, cancelExecution, fetchRecordDetails,
}: ExecucaoTPMDeps) {
  const { user, profile } = useAuth();

  // A.4.8: `?modal=execucao&execucao=<id do registro>` abre a execucao por link
  // (o checklist de um operador pode ser mandado no chat em vez de caçar no
  // painel). O registro traz o agendamento dele, entao o modal abre completo.
  const [executionModalOpen, setExecutionModalOpen] = useModalParam('execucao');
  const [searchParams] = useSearchParams();
  const [selectedSchedule, setSelectedSchedule] = useState<MaintenanceSchedule | null>(null);
  const [currentRecordId, setCurrentRecordId] = useState<string | null>(null);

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

  const handleCompleteMaintenance: NonNullable<ComponentProps<typeof MaintenanceExecutionModal>['onComplete']> = (data) => {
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

  const handleCancelExecution = (reason: string) => {
    if (!currentRecordId) return;
    // F-6: execucao iniciada por engano era presa no modal.
    cancelExecution.mutate({ record_id: currentRecordId, reason }, {
      onSuccess: () => {
        setExecutionModalOpen(false);
        setSelectedSchedule(null);
        setCurrentRecordId(null);
      },
    });
  };

  const fecharExecucao = () => {
    setExecutionModalOpen(false);
    setReopenedRecord(null);
  };

  return {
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
  };
}
