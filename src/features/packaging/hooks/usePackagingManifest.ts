import { supabase } from '@/integrations/supabase/client';

// A.7.16: a RPC get_packaging_manifest (SECURITY DEFINER, manifesta dados de
// pedido que o operador de embalagem nao le direto) estava publicada e sem
// chamador. Aqui ela alimenta o manifesto de carga.
export interface PackagingManifestRow {
  order_number: string;
  client_name: string;
  package_type: string | null;
  packages_count: number | null;
  total_weight: number | null;
  shipping_address: string;
}

export async function fetchPackagingManifest(taskIds: string[]): Promise<PackagingManifestRow[]> {
  if (taskIds.length === 0) return [];
  const { data, error } = await supabase.rpc('get_packaging_manifest', { p_task_ids: taskIds });
  if (error) throw error;
  return (data ?? []) as PackagingManifestRow[];
}
