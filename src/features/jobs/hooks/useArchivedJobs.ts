import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { createAppError } from '@/lib/errorHandling';
import { STALE_TIMES } from '@/lib/queryConfig';
import type { Tables } from '@/integrations/supabase/types';

export type ArchivedJobRow = Tables<'archived_jobs'>;

/** Linha de archived_jobs com o nome da maquina resolvido em memoria. */
export interface ArchivedJob extends ArchivedJobRow {
  machine_name: string | null;
}

export interface ArchivedJobsFilters {
  /** Casa com numero do pedido, cliente ou produto. */
  busca?: string;
  /** Data inicial do arquivamento (AAAA-MM-DD). */
  de?: string;
  /** Data final do arquivamento (AAAA-MM-DD), inclusiva. */
  ate?: string;
}

const LIMITE = 200;
const ERROR_CONTEXT = { entity: 'archived_jobs', operation: 'fetch' };

/**
 * `or()` monta a expressao de filtro do PostgREST por texto: virgula, parentese
 * e curinga digitados pelo usuario mudariam a expressao (ou a derrubariam com
 * 400). Removemos esses caracteres antes de interpolar.
 */
function sanitizarBusca(termo: string): string {
  return termo.replace(/[,()%*\\]/g, '').trim();
}

function inicioDoDia(data: string): string {
  return new Date(`${data}T00:00:00`).toISOString();
}

function fimDoDia(data: string): string {
  return new Date(`${data}T23:59:59.999`).toISOString();
}

/**
 * Historico de OS arquivadas (o que o aviso de "Arquivar OS" promete). A RPC
 * `archive_jobs` move a linha de `jobs` para `archived_jobs`, que so gerente e
 * admin leem (policy "Managers and admins can read archived jobs").
 */
export function useArchivedJobs(
  filtros: ArchivedJobsFilters = {},
  options?: { enabled?: boolean },
) {
  const busca = sanitizarBusca(filtros.busca ?? '');
  const de = filtros.de ?? '';
  const ate = filtros.ate ?? '';

  return useQuery<ArchivedJob[]>({
    queryKey: ['archived-jobs', { busca, de, ate }],
    enabled: options?.enabled !== false,
    staleTime: STALE_TIMES.USER,
    // A mutation de arquivar invalida apenas as chaves de `jobs`, entao a OS
    // recem-arquivada nao apareceria aqui dentro da janela de staleTime (a aba
    // desmonta e remonta a cada troca). Reler no mount fecha essa janela.
    refetchOnMount: 'always',
    queryFn: async () => {
      try {
        let consulta = supabase
          .from('archived_jobs')
          .select('*')
          .order('archived_at', { ascending: false })
          .limit(LIMITE);

        if (busca) {
          consulta = consulta.or(
            `order_number.ilike.%${busca}%,client.ilike.%${busca}%,product.ilike.%${busca}%`,
          );
        }
        if (de) consulta = consulta.gte('archived_at', inicioDoDia(de));
        if (ate) consulta = consulta.lte('archived_at', fimDoDia(ate));

        const { data, error } = await consulta;
        if (error) throw error;
        const linhas = (data ?? []) as ArchivedJobRow[];

        // archived_jobs nao declara FK para machines (Relationships: [] nos types
        // gerados), e sem FK o embed do PostgREST volta PGRST200 e derruba a
        // consulta inteira. O nome da maquina vem de uma leitura separada.
        const idsDeMaquina = [
          ...new Set(linhas.map((l) => l.machine_id).filter((id): id is string => Boolean(id))),
        ];
        let nomes = new Map<string, string>();
        if (idsDeMaquina.length > 0) {
          const { data: maquinas, error: erroMaquinas } = await supabase
            .from('machines')
            .select('id, name')
            .in('id', idsDeMaquina);
          if (erroMaquinas) throw erroMaquinas;
          nomes = new Map((maquinas ?? []).map((m) => [m.id, m.name]));
        }

        return linhas.map((linha) => ({
          ...linha,
          machine_name: linha.machine_id ? nomes.get(linha.machine_id) ?? null : null,
        }));
      } catch (error) {
        throw createAppError(error, ERROR_CONTEXT);
      }
    },
  });
}
