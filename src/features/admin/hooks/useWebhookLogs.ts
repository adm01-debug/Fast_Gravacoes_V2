import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { useRBAC } from '@/features/auth';

/**
 * Webhooks recebidos de sistemas externos (@see public.webhook_logs). Cada
 * linha e gravada pela edge function `webhook-handler` depois de validar a
 * assinatura HMAC (supabase/functions/webhook-handler/index.ts:106), com
 * `source`, `event`, `payload` e `created_at`. `status_code` e `error_message`
 * existem na tabela mas nenhum produtor atual os preenche.
 */
export interface WebhookLog {
  id: string;
  source: string;
  event: string;
  payload: Json | null;
  status_code: number | null;
  error_message: string | null;
  created_at: string | null;
}

export interface WebhookLogsFiltro {
  /** Fonte exata (`source`); vazio lista todas. */
  source?: string;
  /** Data inicial no formato AAAA-MM-DD (dia inteiro, fuso do navegador). */
  de?: string;
  /** Data final no formato AAAA-MM-DD (dia inteiro, fuso do navegador). */
  ate?: string;
  /** Pagina base zero. */
  pagina?: number;
  porPagina?: number;
}

export const WEBHOOK_LOGS_POR_PAGINA = 20;

const WEBHOOK_LOGS_SELECT = 'id,source,event,payload,status_code,error_message,created_at';

/** Limite do dia em ISO; `undefined` quando a data esta vazia ou invalida. */
const limiteDoDia = (data: string | undefined, fimDoDia: boolean): string | undefined => {
  const valor = data?.trim();
  if (!valor) return undefined;
  const instante = new Date(`${valor}T${fimDoDia ? '23:59:59.999' : '00:00:00.000'}`);
  return Number.isNaN(instante.getTime()) ? undefined : instante.toISOString();
};

/**
 * Leitura paginada dos webhooks recebidos.
 *
 * A policy `Managers can view webhook logs` exige
 * `app_private.has_role(auth.uid(), 'manager')`, e `has_role` compara o papel
 * exatamente: admin, coordenador e operador recebem SELECT vazio e sem erro.
 * Por isso a consulta so e disparada para manager — sem esse corte a tela
 * diria "nenhum webhook recebido" a quem apenas nao tem permissao. A
 * permissao autoritativa continua sendo a policy.
 */
export const useWebhookLogs = (filtro: WebhookLogsFiltro = {}) => {
  const { isManager, isLoading: carregandoPapel } = useRBAC();
  const podeLer = isManager;

  const source = filtro.source?.trim() ?? '';
  const porPagina = filtro.porPagina ?? WEBHOOK_LOGS_POR_PAGINA;
  const pagina = Math.max(0, filtro.pagina ?? 0);
  const de = limiteDoDia(filtro.de, false);
  const ate = limiteDoDia(filtro.ate, true);

  const logsQuery = useQuery({
    queryKey: ['webhook-logs', { source, de, ate, pagina, porPagina }],
    enabled: podeLer,
    staleTime: 30_000,
    queryFn: async () => {
      let consulta = supabase.from('webhook_logs').select(WEBHOOK_LOGS_SELECT, { count: 'exact' });
      if (source) consulta = consulta.eq('source', source);
      if (de) consulta = consulta.gte('created_at', de);
      if (ate) consulta = consulta.lte('created_at', ate);

      const { data, error, count } = await consulta
        .order('created_at', { ascending: false })
        .range(pagina * porPagina, pagina * porPagina + porPagina - 1);
      if (error) throw new Error(error.message);
      return { linhas: (data ?? []) as WebhookLog[], total: count ?? 0 };
    },
  });

  // `source` e texto livre no contrato do webhook-handler (qualquer sistema
  // pode se identificar), entao as opcoes do filtro vem do que ja chegou.
  const fontesQuery = useQuery({
    queryKey: ['webhook-logs-fontes'],
    enabled: podeLer,
    staleTime: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('webhook_logs')
        .select('source')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw new Error(error.message);
      const fontes = new Set(
        (data ?? []).map((linha) => linha.source?.trim()).filter((valor): valor is string => !!valor),
      );
      return [...fontes].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    },
  });

  const total = logsQuery.data?.total ?? 0;

  return {
    logs: logsQuery.data?.linhas ?? [],
    total,
    fontes: fontesQuery.data ?? [],
    pagina,
    porPagina,
    totalPaginas: Math.max(1, Math.ceil(total / porPagina)),
    isLoading: carregandoPapel || (podeLer && logsQuery.isLoading),
    error: logsQuery.error,
    podeLer,
    refetch: logsQuery.refetch,
  };
};
