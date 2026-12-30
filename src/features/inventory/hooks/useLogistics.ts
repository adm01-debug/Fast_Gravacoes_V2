import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { useRealtimeChannel } from '@/lib/realtimeChannel';

export interface DbShippingProvider {
  id: string;
  name: string;
  contact_info: string | null;
  is_active: boolean;
  created_at: string;
  /** Ligação com a empresa no Singu V2 (espelho `cadastros_espelho`). */
  id_origem?: string | null;
}

export interface DbShipment {
  id: string;
  job_id: string | null;
  provider_id: string | null;
  tracking_code: string | null;
  status: 'pending' | 'in_transit' | 'delivered' | 'returned' | 'cancelled';
  // F-159: envio arquivado sai da lista operacional sem apagar historico.
  archived_at?: string | null;
  origin: string | null;
  destination: string | null;
  estimated_delivery: string | null;
  actual_delivery: string | null;
  notes: string | null;
  freight_cost: number | null;
  insurance_cost: number | null;
  tax_cost: number | null;
  cost_currency: string | null;
  created_at: string;
  updated_at: string;
  provider?: DbShippingProvider;
  job?: { id: string; order_number: string; client: string; product?: string } | null;
}

export function useLogistics() {
  const queryClient = useQueryClient();

  // Etapa 298: despacho/status e cadastro de transportadora feitos por outra
  // pessoa aparecem sem recarregar a tela. As duas tabelas sao publicadas em
  // `supabase_realtime` pela migration 20261208040000_a298.
  useRealtimeChannel('shipments-changes', [{ table: 'shipments' }], () => {
    queryClient.invalidateQueries({ queryKey: ['shipments'] });
    queryClient.invalidateQueries({ queryKey: ['jobs'] });
  });
  useRealtimeChannel('shipping-providers-changes', [{ table: 'shipping_providers' }], () => {
    queryClient.invalidateQueries({ queryKey: ['shipping-providers'] });
  });

  const providers = useQuery({
    queryKey: ['shipping-providers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('shipping_providers')
        // F-169: a lista completa alimenta a aba de gestao; o seletor de
        // envio filtra por is_active na UI.
        .select('*')
        .order('name');

      if (error) throw error;
      return data as DbShippingProvider[];
    }
  });

  const shipments = useQuery({
    queryKey: ['shipments'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('shipments')
        .select('*, provider:shipping_providers(*), job:jobs(id, order_number, client, product)')
        .order('created_at', { ascending: false })
        // F-123: a tela soma custos e monta cartoes com a lista inteira. Sem
        // teto, cada envio novo engorda a resposta ate a tela travar.
        .limit(500);

      if (error) throw error;
      return data as DbShipment[];
    }
  });

  const createShipment = useMutation({
    mutationFn: async (input: Partial<DbShipment>) => {
      // Strip joined relation fields — they are not columns on `shipments`.
      const { provider, job, ...data } = input;
      void provider;
      void job;
      // AT.47: o INSERT do envio e o vinculo do job eram duas chamadas. Com o
      // envio ja gravado, a falha da segunda nao podia virar erro (a nova
      // tentativa inseriria outro envio), entao virava "sucesso parcial" com
      // a OS sem shipment_id. A RPC faz as duas escritas na mesma transacao:
      // ou as duas valem, ou nenhuma, e o erro pode ser erro.
      const { data: shipment, error } = await supabase.rpc('criar_envio', {
        p_dados: data as unknown as Json,
      });

      if (error) throw error;

      return { shipment: shipment as unknown as DbShipment };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      toast.success('Envio criado com sucesso');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao criar envio');
    }
  });

  const updateShipment = useMutation({
    mutationFn: async ({ id, data: input, reason }: { id: string; data: Partial<DbShipment>; reason?: string }) => {
      // Strip joined relation fields — they are not columns on `shipments`.
      const { provider, job, ...data } = input;
      void provider;
      void job;

      // Mudança de status passa pela RPC update_shipment_status (F-010):
      // ela aplica o bloqueio de despacho quando o job tem packaging_task em
      // on_hold (defeito crítico/cancelamento) e retorna 'blocked' sem
      // alterar nada. Retorna flag para o chamador decidir como informar.
      const blocked = false;
      const shipment = shipments.data?.find((s) => s.id === id);
      if (data.status) {
        const { data: result, error } = await supabase.rpc('update_shipment_status', {
          p_shipment_id: id,
          p_status: data.status,
          // F-123: cancelar/devolver exige motivo; a RPC recusa sem ele.
          p_reason: reason ?? null,
        });
        if (error) throw error;
        if (result === 'blocked') {
          // Envio retido: encerra a mutação sem gravar os demais campos —
          // metadados não podem ser persistidos "por cima" de um despacho
          // barrado (o usuário veria a edição parcialmente aplicada).
          return { blocked: true };
        }
        // Reabrir uma expedição cancelada esbarra na unicidade parcial
        // `shipments_job_id_ativa_key` (etapa 106): a OS já tem outra
        // expedição ativa. Melhor recusar com mensagem do que deixar o
        // Postgres devolver violação de índice única ao operador.
        if (data.status !== 'cancelled' && shipment?.status === 'cancelled' && shipment.job_id) {
          const { data: ativas, error: erroAtivas } = await supabase
            .from('shipments')
            .select('id')
            .eq('job_id', shipment.job_id)
            .neq('status', 'cancelled');
          if (erroAtivas) throw erroAtivas;
          if (ativas && ativas.length > 0) {
            throw new Error(
              'Esta OS já tem uma expedição ativa. Cancele a outra antes de reabrir esta.',
            );
          }
        }
      }

      // Atualiza os demais campos (exceto status, tratado pela RPC acima).
      const patch = { ...data };
      delete patch.status;
      if (Object.keys(patch).length > 0) {
        const { error } = await supabase
          .from('shipments')
          .update(patch)
          .eq('id', id);
        if (error) throw error;
      }

      // Sync with job if status changed — idem: erro propagado em vez
      // de divergência silenciosa.
      if (data.status) {
        const { data: shipment, error: fetchError } = await supabase.from('shipments').select('job_id').eq('id', id).single();
        if (fetchError) throw fetchError;
        if (shipment?.job_id) {
          const { error: jobError } = await supabase
            .from('jobs')
            .update({ shipping_status: data.status })
            .eq('id', shipment.job_id);
          if (jobError) {
            throw new Error(`Envio atualizado, mas falha ao sincronizar o job ${shipment.job_id}: ${jobError.message}`);
          }
        }
      }
      return { blocked };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      if (result?.blocked) {
        toast.warning('Envio bloqueado: a embalagem deste pedido está em espera.');
      } else {
        toast.success('Envio atualizado com sucesso');
      }
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      showErrorToast(error, 'Erro ao atualizar envio');
    }
  });

  // F-159: tira o envio da lista operacional sem apagar historico (o DELETE
  // levava junto tracking events por CASCADE e a trilha de auditoria).
  const archiveShipment = useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase.rpc('archive_shipment', {
        p_shipment_id: id,
        p_archived: archived,
      });
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      toast.success(vars.archived ? 'Envio arquivado' : 'Envio restaurado');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao arquivar envio');
    }
  });

  // F-169: cadastro de transportadoras era somente leitura na UI.
  const saveProvider = useMutation({
    mutationFn: async ({ id, name, contact_info, is_active, id_origem }: { id?: string; name: string; contact_info?: string | null; is_active?: boolean; id_origem?: string | null }) => {
      const payload = { name: name.trim(), contact_info: contact_info?.trim() || null, ...(is_active === undefined ? {} : { is_active }), ...(id_origem === undefined ? {} : { id_origem }) };
      const query = id
        ? supabase.from('shipping_providers').update(payload).eq('id', id)
        : supabase.from('shipping_providers').insert(payload);
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      queryClient.invalidateQueries({ queryKey: ['shipping-providers'] });
      toast.success(v.id ? 'Transportadora atualizada' : 'Transportadora cadastrada');
    },
    onError: (e: Error) => showErrorToast(e, 'Erro ao salvar transportadora'),
  });

  return {
    providers,
    shipments,
    createShipment,
    updateShipment,
    archiveShipment,
    saveProvider
  };
}
