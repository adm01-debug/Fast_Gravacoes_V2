import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

/**
 * A.6.28/A.6.29: o operador registrava a producao da OS em `jobs`, mas o lote de
 * rastreio (`production_lots.produced_quantity`) continuava em zero ? o
 * progresso do rastreio mentia e o operador tinha de digitar a quantidade outra
 * vez em `LotDetailsModal`.
 *
 * Chamado depois de a OS ser finalizada. Nao lanca: a producao ja foi gravada e
 * nao pode "falhar" por causa do lote.
 *
 * Regra: so sincroniza quando a OS tem exatamente um lote. Com dois ou mais nao
 * ha como saber quanto caberia a cada um sem inventar dado, entao fica o
 * apontamento manual do encarregado.
 */
export async function atualizarLotesDaOS(
  jobId: string,
  producedQuantity: number | null | undefined,
): Promise<boolean> {
  const alvo = Number(producedQuantity);
  if (!jobId || !Number.isFinite(alvo) || alvo <= 0) return false;

  try {
    const { data, error } = await supabase
      .from('production_lots')
      .select('id, quantity')
      .eq('job_id', jobId)
      .is('deleted_at', null);

    if (error) throw error;
    const lotes = data ?? [];
    if (lotes.length !== 1) return false;

    const [lote] = lotes;
    const capacidade = lote.quantity ?? 0;
    if (capacidade <= 0) return false;

    // Teto no tamanho do lote: nunca aponta producao acima do planejado.
    const quantidade = Math.min(capacidade, Math.round(alvo));
    const { error: erroUpdate } = await supabase
      .from('production_lots')
      .update({ produced_quantity: quantidade })
      .eq('id', lote.id);

    if (erroUpdate) throw erroUpdate;
    return true;
  } catch (erro) {
    logger.warn(
      'Nao foi possivel sincronizar a producao da OS com o lote',
      { jobId, motivo: erro instanceof Error ? erro.message : String(erro) },
      'productionLotProgress',
    );
    return false;
  }
}
