import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';

export const MaintenanceService = {
  async getSchedules(machineId?: string) {
    let query = supabase.from('maintenance_schedules').select('*, machines(name, code)');
    if (machineId) query = query.eq('machine_id', machineId);
    const { data, error } = await query.order('next_due_date');
    if (error) throw error;
    return data;
  },

  async getRecords(machineId?: string) {
    let query = supabase.from('maintenance_records').select('*, machines(name, code)');
    if (machineId) query = query.eq('machine_id', machineId);
    const ordered = query.order('started_at', { ascending: false }).order('id');
    return fetchAllRows(async (offset, limit) => {
      const page = await ordered.range(offset, offset + limit - 1);
      if (page.error) throw page.error;
      return page;
    });
  },

  async getAlerts(unreadOnly = false) {
    let query = supabase.from('maintenance_alerts').select('*, machines(name, code)');
    if (unreadOnly) query = query.eq('is_read', false);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },
};
