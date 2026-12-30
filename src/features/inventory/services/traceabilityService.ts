import { supabase } from '@/integrations/supabase/client';

export const TraceabilityService = {
  async getLots(jobId?: string) {
    // A.6.5: lote excluido (logico) nao faz parte do dossie de rastreio ativo.
    let query = supabase.from('production_lots').select('id, lot_number, job_id, product_name, quantity, produced_quantity, status, production_date, expiration_date, notes, created_at, updated_at, deleted_at, deleted_by, updated_by').is('deleted_at', null);
    if (jobId) query = query.eq('job_id', jobId);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

  async getLotComponents(lotId: string) {
    const { data, error } = await supabase
      .from('lot_components')
      .select('id, lot_id, component_lot_id, material_id, component_name, quantity_used, unit, supplier, batch_number, notes, created_at, id_origem_fornecedor')
      .eq('lot_id', lotId);
    if (error) throw error;
    return data;
  },

  async getLotMovements(lotId: string) {
    const { data, error } = await supabase
      .from('lot_movements')
      .select('id, lot_id, movement_type, quantity, from_location, to_location, job_id, performed_by, performed_by_name, reason, created_at')
      .eq('lot_id', lotId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

  async getQualityInspections(lotId: string) {
    const { data, error } = await supabase
      .from('lot_quality_inspections')
      .select('id, lot_id, inspection_type, result, inspector_id, inspector_name, sample_size, defects_found, notes, photos, inspected_at, created_at')
      .eq('lot_id', lotId)
      .order('inspected_at', { ascending: false });
    if (error) throw error;
    return data;
  },
};
