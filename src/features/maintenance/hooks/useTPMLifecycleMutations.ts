import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Json } from '@/integrations/supabase/types';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { formatarMoeda } from '@/lib/format';
import { TPM_ERROR_CONTEXT } from './types';
import type {
  MaintenanceSchedule,
  MaintenanceAlert,
  ChecklistSnapshot,
  AdjustmentParameters,
  QualityChecklistResult
} from './types';

interface UseTPMMutationsProps {
  schedules: MaintenanceSchedule[];
  alerts: MaintenanceAlert[];
}

export function useTPMLifecycleMutations(_props: UseTPMMutationsProps) {
  const queryClient = useQueryClient();
  const createSchedule = useMutation({
    mutationFn: async (data: {
      machine_id: string;
      maintenance_type_id: string;
      name: string;
      description?: string;
      interval_days: number;
      next_due_at: string;
      estimated_duration_minutes: number;
    }) => {
      const { error } = await supabase.from('maintenance_schedules').insert(data);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-schedules'] });
      toast.success('Manutenção agendada com sucesso');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao agendar manutenção', TPM_ERROR_CONTEXT.schedules);
    },
  });

  // Start maintenance mutation
  const startMaintenance = useMutation({
    mutationFn: async (data: {
      schedule_id: string;
      performed_by: string;
      performed_by_name: string;
    }) => {
      const { data: scheduleData, error: scheduleError } = await supabase
        .from('maintenance_schedules')
        .select('*')
        .eq('id', data.schedule_id)
        .maybeSingle();

      if (scheduleError || !scheduleData) {
        throw new Error('Agendamento não encontrado');
      }

      const { data: record, error } = await supabase
        .from('maintenance_records')
        .insert({
          schedule_id: data.schedule_id,
          machine_id: scheduleData.machine_id,
          maintenance_type_id: scheduleData.maintenance_type_id,
          performed_by: data.performed_by,
          performed_by_name: data.performed_by_name,
          status: 'in_progress',
        })
        .select()
        .single();
      if (error) throw error;
      return record;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-records'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-schedules'] });
      toast.success('Manutenção iniciada');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao iniciar manutenção', TPM_ERROR_CONTEXT.records);
    },
  });

  // Complete maintenance mutation
  const completeMaintenance = useMutation({
    mutationFn: async (data: {
      record_id: string;
      notes?: string;
      total_cost?: number;
      downtime_minutes?: number;
      checklist_version?: number;
      checklist_snapshot?: ChecklistSnapshot;
      technical_sheet_id?: string;
      technical_sheet_version?: number;
      adjustment_parameters?: AdjustmentParameters;
      quality_checklist_results?: QualityChecklistResult[];
      // A.4.114: checklist de qualidade efetivamente gravado (antes: campo do
      // modal ausente do tipo do hook, validado e descartado no submit).
      quality_responses?: Array<{
        item: string;
        status: 'pass' | 'fail' | 'na';
        notes?: string;
      }>;
      failure_risk_detected?: boolean;
      responses?: Array<{
        checklist_item_id: string;
        is_checked: boolean;
        measurement_value?: number;
        notes?: string;
        photo_url?: string;
      }>;
      parts?: Array<{
        name: string;
        code?: string;
        quantity: number;
        cost?: number;
      }>;
      supplies_used?: Array<{
        name: string;
        quantity: string;
        alternative_used?: boolean;
        original_recommended_id?: string;
      }>;
      execution_alerts?: Array<{
        alert_type: string;
        parameter_name?: string;
        expected_range?: string;
        actual_value?: string;
        severity?: string;
        description?: string;
        evidence_urls?: string[];
      }>;
      signature?: string;
    }) => {
      const { data: recordData, error: recordFetchError } = await supabase
        .from('maintenance_records')
        .select('*')
        .eq('id', data.record_id)
        .maybeSingle();

      if (recordFetchError || !recordData) {
        throw new Error('Registro de manutenção não encontrado no sistema.');
      }

      // Validar Snapshot do Checklist
      if (data.checklist_snapshot) {
        if (!data.checklist_snapshot.id || !data.checklist_snapshot.items || data.checklist_snapshot.items.length === 0) {
          throw new Error('Snapshot do checklist inválido: estrutura de dados corrompida ou incompleta.');
        }
      }

      // Validar Parâmetros de Ajuste
      if (data.adjustment_parameters) {
        const params = data.adjustment_parameters;
        if (typeof params !== 'object') {
          throw new Error('Parâmetros de ajuste inválidos: formato incorreto.');
        }
        
        // Se houver ficha técnica, os parâmetros devem estar dentro dos limites aceitáveis
        if (params.ranges) {
          const criticalAlerts = (data.execution_alerts || []).filter(a => a.alert_type === 'out_of_range' && a.severity === 'critical');
          const hasEvidence = criticalAlerts.every(a => a.evidence_urls && a.evidence_urls.length > 0);
          
          if (criticalAlerts.length > 0 && !hasEvidence) {
            throw new Error(`Existem ${criticalAlerts.length} parâmetros fora do range crítico sem evidências fotográficas anexadas.`);
          }
        }
      }

      // Validar Requisitos de Qualidade
      if (data.quality_checklist_results && Array.isArray(data.quality_checklist_results)) {
        const failures = data.quality_checklist_results.filter(r => r.status === 'fail' && (!r.notes || r.notes.length < 5));
        if (failures.length > 0) {
          throw new Error(`Reprovação em ${failures.length} itens de qualidade exige justificativa técnica detalhada.`);
        }
      }

      // Validar Tempos e Custos
      if (data.downtime_minutes && data.downtime_minutes > 480) {
         toast.warning("Tempo de parada muito alto (>8h) detectado. Certifique-se de que o valor está correto.", {
           action: { label: 'Revisar', onClick: () => {} }
         });
      }

      if (data.total_cost && data.total_cost > 10000) {
         toast.warning("Custo de manutenção elevado detectado. Verifique se o valor está em centavos ou reais.", {
           description: formatarMoeda(data.total_cost),
           duration: 6000
         });
      }

      // Alertas de parâmetros fora do range (tabela legada tpm_parameter_alerts)
      // são calculados aqui e enviados junto ao payload da RPC.
      const parameterAlerts: Array<{
        parameter_name: string;
        recorded_value: string;
        recommended_range: string;
        severity: string;
      }> = [];

      if (data.adjustment_parameters?.ranges) {
        const params = data.adjustment_parameters;
        const ranges = data.adjustment_parameters.ranges;

        const checkRange = (name: string, value: string | undefined, range: { min?: string; max?: string } | undefined) => {
          if (!value || !range || (!range.min && !range.max)) return;
          const val = parseFloat(value.replace(/[^0-9.]/g, ''));
          const min = range.min ? parseFloat(range.min.replace(/[^0-9.]/g, '')) : -Infinity;
          const max = range.max ? parseFloat(range.max.replace(/[^0-9.]/g, '')) : Infinity;

          if (!isNaN(val)) {
            if (val < min || val > max) {
              parameterAlerts.push({
                parameter_name: name,
                recorded_value: value,
                recommended_range: `Mín: ${range.min || '-'} / Máx: ${range.max || '-'}`,
                severity: 'warning'
              });
            }
          }
        };

        checkRange('Passadas de Rodo', params.squeegee_passes, ranges.squeegee_passes);
        checkRange('Pressão', params.pressure, ranges.pressure);
        checkRange('Velocidade', params.speed, ranges.speed);
        checkRange('Temperatura', params.temperature, ranges.temperature);
      }

      // Escrita atômica: a RPC complete_maintenance_record roda UPDATE +
      // INSERTs auxiliares em uma única transação (antes eram 6 chamadas
      // sequenciais que deixavam o registro parcialmente gravado se uma
      // falhasse). RPC não presente nos tipos gerados; cast via `never`.
      const { error: rpcError } = await supabase.rpc('complete_maintenance_record' as never, {
        payload: {
          record_id: data.record_id,
          update: {
            notes: data.notes,
            total_cost: data.total_cost || 0,
            downtime_minutes: data.downtime_minutes || 0,
            signature: data.signature,
            checklist_version: data.checklist_version,
            checklist_snapshot: data.checklist_snapshot as unknown as Json,
            technical_sheet_id: data.technical_sheet_id,
            technical_sheet_version: data.technical_sheet_version,
            adjustment_parameters: data.adjustment_parameters as unknown as Json,
            // A.4.114: o checklist de qualidade era validado e descartado; agora
            // segue no mesmo UPDATE atomico da RPC. Chave ausente nao zera a
            // coluna (a RPC so grava quando `v_update ? 'quality_responses'`).
            ...(data.quality_responses
              ? { quality_responses: data.quality_responses as unknown as Json }
              : {}),
          },
          execution_alerts: data.execution_alerts ?? [],
          supplies: data.supplies_used ?? [],
          parameter_alerts: parameterAlerts,
          responses: data.responses ?? [],
          parts: (data.parts ?? []).map(part => ({
            part_name: part.name,
            part_code: part.code,
            quantity: part.quantity,
            cost: part.cost,
          })),
        },
      } as never);

      if (rpcError) throw rpcError;

      // Scheduling recalculation moved to approveMaintenance
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-records'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-schedules'] });
      toast.success('Execução concluída e enviada para revisão');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao concluir manutenção', TPM_ERROR_CONTEXT.records);
    },
  });

  /**
   * Etapa 282 — nao havia como corrigir data nem periodicidade: um agendamento
   * criado errado ficava para sempre gerando alerta.
   *
   * Reagendar para o futuro encerra os alertas pendentes do agendamento, como
   * a geracao de alertas ja faz ao substituir alerta de severidade menor
   * (`useTPMAlertMutations`): sem isso o aviso de "vencida" continuaria na tela
   * com a data nova no banco. Alerta preditivo nao e tocado — ele nao vem da
   * data e sim do risco da maquina.
   */
  const updateSchedule = useMutation({
    mutationFn: async ({ id, ...data }: {
      id: string;
      machine_id: string;
      maintenance_type_id: string;
      name: string;
      description?: string;
      interval_days: number;
      next_due_at: string;
      estimated_duration_minutes: number;
    }) => {
      // O update numa linha escondida pela policy volta sem erro e sem linha:
      // sem exigir o id de volta a tela confirmaria uma edicao que nao houve.
      const { data: atualizado, error } = await supabase
        .from('maintenance_schedules')
        .update(data)
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!atualizado) {
        throw new Error('Nenhum agendamento foi alterado. Verifique sua permissão (admin, gestor ou coordenador).');
      }

      if (new Date(data.next_due_at).getTime() > Date.now()) {
        const { error: alertError } = await supabase
          .from('maintenance_alerts')
          .update({ is_resolved: true, resolved_at: new Date().toISOString() })
          .eq('schedule_id', id)
          .eq('is_resolved', false)
          .neq('alert_type', 'predictive');
        if (alertError) throw alertError;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-alerts'] });
      toast.success('Agendamento atualizado');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao atualizar agendamento', TPM_ERROR_CONTEXT.schedules);
    },
  });

  /**
   * Etapa 283 — desativa em vez de apagar: as execucoes
   * (`maintenance_records.schedule_id`) apontam para o agendamento, e excluir
   * perderia o historico. Os alertas pendentes dele sao encerrados no mesmo
   * passo, senao o agendamento desativado seguiria avisando "vencida".
   */
  const deactivateSchedule = useMutation({
    mutationFn: async (id: string) => {
      const { data: atualizado, error } = await supabase
        .from('maintenance_schedules')
        .update({ is_active: false })
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!atualizado) {
        throw new Error('Nenhum agendamento foi desativado. Verifique sua permissão (admin, gestor ou coordenador).');
      }

      const { error: alertError } = await supabase
        .from('maintenance_alerts')
        .update({ is_resolved: true, resolved_at: new Date().toISOString() })
        .eq('schedule_id', id)
        .eq('is_resolved', false);
      if (alertError) throw alertError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-alerts'] });
      toast.success('Agendamento desativado. O histórico de execuções foi preservado.');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao desativar agendamento', TPM_ERROR_CONTEXT.schedules);
    },
  });

  // Approve maintenance mutation
  /**
   * F-6: execucao iniciada por engano nao tinha saida — so dava para
   * concluir e "inventar" uma manutencao. Cancela com motivo obrigatorio
   * (guardado em justification, coluna ja existente) e libera o agendamento
   * para nova tentativa. O historico fica com status 'cancelled'.
   */
  const cancelExecution = useMutation({
    mutationFn: async (data: { record_id: string; reason: string }) => {
      const reason = data.reason?.trim();
      if (!reason) throw new Error('Informe o motivo do cancelamento.');

      const { data: updatedRows, error } = await supabase
        .from('maintenance_records')
        .update({
          status: 'cancelled',
          justification: reason,
          completed_at: new Date().toISOString(),
        } as never)
        .eq('id', data.record_id)
        .eq('status', 'in_progress')
        .select('id');
      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Execução não está em andamento — talvez já tenha sido concluída ou cancelada.');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-records'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-alerts'] });
      toast.success('Execução cancelada. O agendamento segue disponível.');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao cancelar execução', TPM_ERROR_CONTEXT.records);
    },
  });

  /**
   * A.4.93/A.4.94: um registro com `correction_requested` exibia o motivo mas
   * ficava preso — o tecnico nao tinha como reabrir e reenviar a execucao.
   * Reabre para 'in_progress': a RPC de conclusao aceita esse status e o
   * modal de execucao passa a ser reaproveitado (com o checklist e os
   * parametros do registro carregados).
   */
  const reopenExecution = useMutation({
    mutationFn: async (recordId: string) => {
      const { data: updatedRows, error } = await supabase
        .from('maintenance_records')
        .update({ status: 'in_progress' } as never)
        .eq('id', recordId)
        .eq('status', 'correction_requested')
        .select('id');
      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Registro não está aguardando correção — talvez já tenha sido reenviado.');
      }
      return recordId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-records'] });
      toast.success('Execução reaberta. Ajuste o que foi apontado e conclua novamente.');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao reabrir execução', TPM_ERROR_CONTEXT.records);
    },
  });

  /**
   * E496: a tela so sabia DESATIVAR a agenda, que e "paro de vez, sem motivo".
   * Cancelar um servico pontual exigia falsificar uma execucao para o
   * vencimento andar - o que suja o MTBF/MTTR e o historico da maquina.
   * A RPC guarda autor, motivo, hora, reagenda o vencimento e resolve o aviso
   * pendente; o historico nao se apaga.
   */
  const cancelSchedule = useMutation({
    mutationFn: async ({ id, motivo }: { id: string; motivo: string }) => {
      const { data, error } = await supabase.rpc('cancelar_servico_manutencao' as never, {
        p_schedule_id: id,
        p_motivo: motivo,
      } as never);
      if (error) throw error;
      return data as unknown as { schedule_id: string; proximo_vencimento: string }[];
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-alerts'] });
      toast.success('Servi?o cancelado e reagendado. O motivo fica no hist?rico da m?quina.');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao cancelar servi?o', TPM_ERROR_CONTEXT.schedules);
    },
  });

  /** E496: desfaz um cancelamento (engano ou o servi?o voltou). */
  const reactivateSchedule = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc('reativar_servico_manutencao' as never, {
        p_schedule_id: id,
      } as never);
      if (error) throw error;
      return data as unknown as { schedule_id: string; proximo_vencimento: string }[];
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-schedules'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-alerts'] });
      toast.success('Servi?o reativado e de volta ao ciclo normal.');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao reativar servi?o', TPM_ERROR_CONTEXT.schedules);
    },
  });

  return {
    createSchedule,
    updateSchedule,
    deactivateSchedule,
    cancelSchedule,
    reactivateSchedule,
    startMaintenance,
    completeMaintenance,
    cancelExecution,
    reopenExecution
  };
}
