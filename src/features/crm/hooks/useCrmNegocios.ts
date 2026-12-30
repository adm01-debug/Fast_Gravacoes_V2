import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  crmService,
  type EstagioNegocio,
  type NovoCrmNegocio,
} from '../services/crmService';

export const CRM_QUERY_KEYS = {
  negocios: ['crm-negocios'] as const,
  historico: (id: string | null) => ['crm-negocio-historico', id] as const,
};

function mensagemErro(e: unknown, padrao: string): string {
  if (e instanceof Error && e.message) return e.message;
  return padrao;
}

export function useCrmNegocios() {
  return useQuery({
    queryKey: CRM_QUERY_KEYS.negocios,
    queryFn: () => crmService.listar(),
    staleTime: 15_000,
  });
}

export function useCrmHistorico(negocioId: string | null) {
  return useQuery({
    queryKey: CRM_QUERY_KEYS.historico(negocioId),
    queryFn: () => crmService.historico(negocioId as string),
    enabled: Boolean(negocioId),
    staleTime: 5_000,
  });
}

export function useCriarNegocio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entrada: NovoCrmNegocio) => crmService.criar(entrada),
    onSuccess: (negocio) => {
      queryClient.invalidateQueries({ queryKey: CRM_QUERY_KEYS.negocios });
      toast.success(`Negócio ${negocio.numero} criado.`);
    },
    onError: (e: unknown) => toast.error(mensagemErro(e, 'Não foi possível criar o negócio.')),
  });
}

export function useAtualizarNegocio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, mudancas }: { id: string; mudancas: Partial<NovoCrmNegocio> }) =>
      crmService.atualizar(id, mudancas),
    onSuccess: (_n, v) => {
      queryClient.invalidateQueries({ queryKey: CRM_QUERY_KEYS.negocios });
      queryClient.invalidateQueries({ queryKey: CRM_QUERY_KEYS.historico(v.id) });
      toast.success('Negócio atualizado.');
    },
    onError: (e: unknown) => toast.error(mensagemErro(e, 'Não foi possível atualizar o negócio.')),
  });
}

export function useMudarEstagioNegocio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, estagio, motivoPerda }: { id: string; estagio: EstagioNegocio; motivoPerda?: string }) =>
      crmService.mudarEstagio(id, estagio, motivoPerda),
    onSuccess: (_n, v) => {
      queryClient.invalidateQueries({ queryKey: CRM_QUERY_KEYS.negocios });
      queryClient.invalidateQueries({ queryKey: CRM_QUERY_KEYS.historico(v.id) });
      toast.success('Estágio atualizado.');
    },
    onError: (e: unknown) => toast.error(mensagemErro(e, 'Não foi possível mudar o estágio.')),
  });
}

export function useGerarOsDoNegocio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => crmService.gerarOs(id),
    onSuccess: (resultado, id) => {
      queryClient.invalidateQueries({ queryKey: CRM_QUERY_KEYS.negocios });
      queryClient.invalidateQueries({ queryKey: CRM_QUERY_KEYS.historico(id) });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['paginated-jobs'] });
      toast.success(`OS ${resultado.orderNumber} gerada a partir do negócio.`);
    },
    onError: (e: unknown) => toast.error(mensagemErro(e, 'Não foi possível gerar a OS.')),
  });
}

export function useExcluirNegocio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => crmService.excluir(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CRM_QUERY_KEYS.negocios });
      toast.success('Negócio excluído.');
    },
    onError: (e: unknown) => toast.error(mensagemErro(e, 'Não foi possível excluir o negócio.')),
  });
}
