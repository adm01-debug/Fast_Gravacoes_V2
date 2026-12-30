import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { QUERY_KEYS, AUTO_REFRESH_INTERVAL_MS, intervaloAuto } from '@/lib/queryConfig';
import { toast } from 'sonner';

/**
 * FAST[17]: primeira peça de cada OS.
 *
 * O operador registra a peça com foto; a coordenação aprova ou reprova. Sem a
 * peça aprovada o banco recusa fechar a OS (`trg_fp_exigir_aprovacao_para_concluir`),
 * e o lote só roda dentro da produção — a aprovação é o portão de entrada dele.
 */
export interface PrimeiraPeca {
  id: string;
  job_id: string;
  fotos: string[];
  observacao: string | null;
  status: 'pendente' | 'aprovada' | 'reprovada';
  registrado_por: string | null;
  registrado_em: string;
  decidido_por: string | null;
  decidido_em: string | null;
  motivo_reprovacao: string | null;
}

const CAMPOS =
  'id, job_id, fotos, observacao, status, registrado_por, registrado_em, decidido_por, decidido_em, motivo_reprovacao';

/** Histórico da primeira peça da OS; a mais recente primeiro. */
export function usePrimeiraPeca(jobId: string | null | undefined) {
  const query = useQuery({
    queryKey: [...QUERY_KEYS.FIRST_PIECE, 'job', jobId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('first_piece_approvals')
        .select(CAMPOS)
        .eq('job_id', jobId as string)
        .order('registrado_em', { ascending: false });
      if (error) throw error;
      return (data ?? []) as PrimeiraPeca[];
    },
    enabled: !!jobId,
    staleTime: 15_000,
  });

  const registros = query.data ?? [];
  // Regra do banco: no máximo uma peça pendente ou aprovada por OS.
  const vigente = registros.find((p) => p.status === 'pendente' || p.status === 'aprovada') ?? null;

  return { ...query, registros, vigente, aprovada: vigente?.status === 'aprovada' };
}

/** Tudo o que está esperando decisão da coordenação. */
export function useFilaPrimeiraPeca() {
  return useQuery({
    queryKey: [...QUERY_KEYS.FIRST_PIECE, 'fila'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('first_piece_approvals')
        // O embed so carrega dado: o tipo gerado ja reconhece a FK do job_id.
        .select('id, job_id, fotos, observacao, registrado_em, jobs(order_number, product, client, status)')
        .eq('status', 'pendente')
        .order('registrado_em', { ascending: true });
      if (error) throw error;
      return (data ?? []) as (PrimeiraPeca & {
        jobs: { order_number: string | null; product: string | null; client: string | null; status: string } | null;
      })[];
    },
    staleTime: 15_000,
    refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS),
  });
}

export function useRegistrarPrimeiraPeca() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (entrada: { jobId: string; fotos: string[]; observacao?: string }) => {
      if (entrada.fotos.length === 0) {
        throw new Error('A primeira peça exige pelo menos uma foto.');
      }
      const { data: sessao } = await supabase.auth.getUser();
      const { error } = await supabase.from('first_piece_approvals').insert({
        job_id: entrada.jobId,
        fotos: entrada.fotos,
        observacao: entrada.observacao?.trim() || null,
        registrado_por: sessao.user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.FIRST_PIECE });
      toast.success('Primeira peça registrada. Aguardando aprovação da coordenação.');
    },
    onError: (e: unknown) => {
      toast.error(e instanceof Error ? e.message : 'Não foi possível registrar a primeira peça.');
    },
  });
}

export function useDecidirPrimeiraPeca() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (entrada: { id: string; aprovada: boolean; motivo?: string }) => {
      const motivo = entrada.motivo?.trim() ?? '';
      if (!entrada.aprovada && motivo.length === 0) {
        throw new Error('Para reprovar, explique o que precisa ser corrigido.');
      }
      const { error } = await supabase
        .from('first_piece_approvals')
        .update({
          status: entrada.aprovada ? 'aprovada' : 'reprovada',
          motivo_reprovacao: entrada.aprovada ? null : motivo,
        })
        .eq('id', entrada.id);
      if (error) throw error;
    },
    onSuccess: (_d, entrada) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.FIRST_PIECE });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
      toast.success(entrada.aprovada ? 'Primeira peça aprovada.' : 'Primeira peça reprovada — o operador precisa registrar outra.');
    },
    onError: (e: unknown) => {
      toast.error(e instanceof Error ? e.message : 'Não foi possível registrar a decisão.');
    },
  });
}
