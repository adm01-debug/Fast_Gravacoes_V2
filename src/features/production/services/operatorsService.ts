import { supabase } from '@/integrations/supabase/client';

export const OperatorsService = {
  async getAll() {
    const { data, error } = await supabase.from('profiles').select('id, full_name, avatar_url, phone, created_at, updated_at').order('name');
    if (error) throw error;
    return data;
  },

  async getById(id: string) {
    const { data, error } = await supabase.from('profiles').select('id, full_name, avatar_url, phone, created_at, updated_at').eq('id', id).single();
    if (error) throw error;
    return data;
  },

  async getGoals(operatorId: string) {
    const { data, error } = await supabase
      .from('operator_goals')
      .select('id, operator_id, goal_type, target_value, period_start, period_end, created_by, created_at, updated_at')
      .eq('operator_id', operatorId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

  async getRankings() {
    const { data, error } = await supabase
      .from('operator_rankings')
      .select('id, operator_id, ranking_type, period_start, period_end, position, total_points, total_produced, efficiency_rate, quality_rate, calculated_at')
      .order('rank');
    if (error) throw error;
    return data;
  },
};
