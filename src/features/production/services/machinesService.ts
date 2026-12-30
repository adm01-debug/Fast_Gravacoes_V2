import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { logger } from '@/lib/logger';

export type Machine = Database['public']['Tables']['machines']['Row'];
export type MachineHealthMetric = Database['public']['Tables']['machine_health_metrics']['Row'];

export type MachineInput = {
  name: string;
  code: string;
  technique_id: string;
  is_active?: boolean;
};

export const machinesService = {
  async getAll(): Promise<Machine[]> {
    const { data, error } = await supabase.from('machines').select('id, code, name, technique_id, is_active, created_at').order('name');
    if (error) {
      // Throw instead of swallowing: a connectivity/RLS failure must not be
      // indistinguishable from "no machines" (see jobsService.getAll).
      logger.error('Failed to fetch machines', error, 'machinesService');
      throw error;
    }
    return data || [];
  },

  async getActive(): Promise<Machine[]> {
    const { data, error } = await supabase.from('machines').select('id, code, name, technique_id, is_active, created_at').eq('is_active', true).order('name');
    if (error) throw error;
    return data || [];
  },

  async getById(id: string): Promise<Machine> {
    const { data, error } = await supabase.from('machines').select('id, code, name, technique_id, is_active, created_at').eq('id', id).single();
    if (error) throw error;
    return data;
  },

  /**
   * A.4.6: o parque de máquinas só existia por SQL/importação — nenhuma tela
   * criava, editava ou desativava um equipamento. A policy
   * "Coordinators can manage machines" sempre permitiu a escrita; faltava a
   * operação no service e o formulário.
   */
  async create(input: MachineInput): Promise<Machine> {
    const { data, error } = await supabase
      .from('machines')
      .insert({
        name: input.name.trim(),
        code: input.code.trim().toUpperCase(),
        technique_id: input.technique_id,
        is_active: input.is_active ?? true,
      })
      .select()
      .single();
    if (error) {
      logger.error('Failed to create machine', error, 'machinesService');
      throw error;
    }
    return data;
  },

  async update(id: string, input: Partial<MachineInput>): Promise<Machine> {
    const patch: Partial<MachineInput> = { ...input };
    if (patch.name !== undefined) patch.name = patch.name.trim();
    if (patch.code !== undefined) patch.code = patch.code.trim().toUpperCase();
    const { data, error } = await supabase
      .from('machines')
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (error) {
      logger.error('Failed to update machine', error, 'machinesService');
      throw error;
    }
    return data;
  },

  /**
   * Delete físico só quando nunca houve vínculo (OS, agenda, operador ou
   * registro de manutenção). Máquina com histórico é DESATIVADA — apagar
   * quebraria as FKs que sustentam o histórico de produção.
   */
  async remove(id: string): Promise<'deleted' | 'deactivated'> {
    const [{ count: jobCount }, { count: scheduleCount }, { count: maintenanceCount }] = await Promise.all([
      supabase.from('jobs').select('id', { count: 'exact', head: true }).eq('machine_id', id),
      supabase.from('maintenance_schedules').select('id', { count: 'exact', head: true }).eq('machine_id', id),
      supabase.from('maintenance_records').select('id', { count: 'exact', head: true }).eq('machine_id', id),
    ]);

    const hasHistory = (jobCount ?? 0) > 0 || (scheduleCount ?? 0) > 0 || (maintenanceCount ?? 0) > 0;
    if (hasHistory) {
      const { error } = await supabase.from('machines').update({ is_active: false }).eq('id', id);
      if (error) {
        logger.error('Failed to deactivate machine', error, 'machinesService');
        throw error;
      }
      return 'deactivated';
    }

    const { error } = await supabase.from('machines').delete().eq('id', id);
    if (error) {
      logger.error('Failed to delete machine', error, 'machinesService');
      throw error;
    }
    return 'deleted';
  },

  async getHealthMetrics(machineId: string): Promise<MachineHealthMetric | null> {
    const { data, error } = await supabase
      .from('machine_health_metrics')
      .select('id, machine_id, period_start, period_end, total_jobs, total_produced, total_losses, total_production_hours, maintenance_count, corrective_maintenance_count, avg_time_between_failures, avg_repair_time, oee_score, calculated_at')
      .eq('machine_id', machineId)
      .order('calculated_at', { ascending: false })
      .limit(1);
    if (error) throw error;
    return data?.[0] ?? null;
  },
};
