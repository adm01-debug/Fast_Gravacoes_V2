import { supabase } from '@/integrations/supabase/client';
import type { PreProductionChecklistRecord } from '@/features/jobs/hooks/usePreProductionChecklist';

/**
 * A.14.17: a edge `pdf-generator` monta os relatórios de OS (`job-report`) e de
 * qualidade (`quality-report`) desde a A.14.19, mas nenhuma tela chamava os dois
 * — só o TPM usava `maintenance-report`. Este módulo traduz a OS para o formato
 * que a edge espera e dispara o download do texto devolvido.
 */
export interface JobParaRelatorio {
  id: string;
  order_number: string;
  client: string | null;
  product: string;
  status: string;
  quantity: number;
  produced_quantity: number | null;
  lost_pieces: number | null;
  created_at: string;
  machine_name?: string | null;
}

export function dadosRelatorioOs(job: JobParaRelatorio) {
  return {
    id: job.id,
    order_number: job.order_number,
    client: job.client,
    product: job.product,
    status: job.status,
    created_at: job.created_at,
    quantity: job.quantity,
    produced_quantity: job.produced_quantity ?? 0,
    lost_pieces: job.lost_pieces ?? 0,
    machine_name: job.machine_name ?? null,
  };
}

const ITENS_CHECKLIST = [
  { chave: 'material_verified', descricao: 'Material correto verificado' },
  { chave: 'color_verified', descricao: 'Cor/gravura verificada' },
  { chave: 'machine_clean', descricao: 'Máquina limpa e preparada' },
  { chave: 'tools_ready', descricao: 'Ferramentas e insumos prontos' },
] as const;

export function dadosRelatorioQualidade(
  job: JobParaRelatorio,
  checklist: PreProductionChecklistRecord | null
) {
  const produzido = job.produced_quantity ?? 0;
  const perdido = job.lost_pieces ?? 0;
  const total = produzido + perdido;

  return {
    period_start: job.created_at,
    period_end: new Date().toISOString(),
    order_number: job.order_number,
    total_produced: produzido,
    total_lost: perdido,
    // Sem peça contada não existe índice: 0% inventaria uma perda que não houve.
    quality_rate:
      total > 0 ? Number(((produzido / total) * 100).toFixed(1)) : null,
    checklist: checklist
      ? ITENS_CHECKLIST.map((item) => ({
          description: item.descricao,
          approved: checklist[item.chave],
        }))
      : [],
    notes: checklist?.notes ?? '',
  };
}

export type TipoRelatorioOs = 'job-report' | 'quality-report';

export async function baixarRelatorio(
  tipo: TipoRelatorioOs,
  dados: unknown,
  nomeArquivo: string
): Promise<void> {
  const { data, error } = await supabase.functions.invoke('pdf-generator', {
    body: { type: tipo, data: dados },
  });
  if (error) throw error;
  const texto = typeof data === 'string' ? data : '';
  if (!texto) throw new Error('O servidor não devolveu o relatório');

  const url = URL.createObjectURL(
    new Blob([texto], { type: 'text/plain;charset=utf-8' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `${nomeArquivo}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
