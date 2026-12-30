import { supabase } from '@/integrations/supabase/client';

export const gamificationService = {
  getRankings: async () => supabase.from('operator_rankings').select('*').order('position', { ascending: true }),
  getAchievements: async (operatorId: string) => supabase.from('operator_achievements').select('*').eq('operator_id', operatorId),
  getGoals: async (operatorId: string) => supabase.from('operator_goals').select('*').eq('operator_id', operatorId),
  getSettings: async () => supabase.from('gamification_settings').select('*').eq('is_active', true),
};
