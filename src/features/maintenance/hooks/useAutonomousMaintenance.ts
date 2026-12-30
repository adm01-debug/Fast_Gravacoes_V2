import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import type { Json } from '@/integrations/supabase/types';

// A.4.62 — manutenção autônoma: o operador registra o checklist que ele mesmo
// executa na máquina (limpeza, nível, pressão, ruído), separado do TPM do
// técnico. Antes disso não existia tabela, rota nem tela: o termo só aparecia
// como rótulo no gêmeo digital.

export type ItemChecklistAutonomo = {
  id: string;
  label: string;
  obrigatorio?: boolean;
  tipo?: 'ok_nao_ok' | 'medida';
  unidade?: string | null;
  min?: number | null;
  max?: number | null;
};

export type RespostaAutonoma = {
  item_id: string;
  label: string;
  status: 'ok' | 'nao_ok' | 'na';
  valor?: number | null;
  unidade?: string | null;
};

export type StatusRegistroAutonomo = 'concluido' | 'abnormalidade';

export interface RegistroAutonomo {
  id: string;
  template_id: string | null;
  machine_id: string;
  operator_id: string;
  shift: string | null;
  responses: Json;
  status: StatusRegistroAutonomo;
  abnormality_found: boolean;
  notes: string | null;
  photo_urls: string[];
  completed_at: string;
}

export interface NovoRegistroAutonomo {
  machine_id: string;
  template_id: string | null;
  shift: string | null;
  responses: RespostaAutonoma[];
  abnormality_found: boolean;
  notes: string | null;
  photo_urls: string[];
}

export interface ModeloChecklistAutonomo {
  id: string;
  machine_id: string;
  name: string;
  items: ItemChecklistAutonomo[];
  shift: string | null;
  is_active: boolean;
}

export const ITENS_PADRAO_POR_TECNICA: Record<string, ItemChecklistAutonomo[]> = {
  'default': [
    { id: 'limpeza', label: 'Máquina limpa (resíduos removidos)', obrigatorio: true },
    { id: 'lubrificacao', label: 'Nível de lubrificante dentro da marca', obrigatorio: true },
    { id: 'ruido', label: 'Ruído normal (sem vibração estranha)', obrigatorio: true },
    { id: 'seguranca', label: 'Proteções e paradas de emergência íntegras', obrigatorio: true },
  ],
};

/** Converte as respostas em status e abnormalidade; nenhum item não-ok passa batido. */
export function avaliarRespostas(respostas: RespostaAutonoma[]): {
  status: StatusRegistroAutonomo;
  abnormality_found: boolean;
} {
  const achouProblema = respostas.some((r) => r.status === 'nao_ok');
  return {
    status: achouProblema ? 'abnormalidade' : 'concluido',
    abnormality_found: achouProblema,
  };
}

/** Itens obrigatórios sem resposta — trava o envio em vez de gravar checklist vazio. */
export function itensObrigatoriosPendentes(
  itens: ItemChecklistAutonomo[],
  respostas: Record<string, RespostaAutonoma['status'] | undefined>,
): string[] {
  return itens
    .filter((i) => i.obrigatorio !== false && !respostas[i.id])
    .map((i) => i.label);
}

export function useModelosChecklistAutonomo(machineId?: string | null) {
  return useQuery({
    queryKey: ['autonomous-checklist-templates', machineId ?? 'todas'],
    enabled: Boolean(machineId),
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<ModeloChecklistAutonomo[]> => {
      const { data, error } = await supabase
        .from('autonomous_checklist_templates')
        .select('id, machine_id, name, items, shift, is_active')
        .eq('machine_id', machineId as string)
        .eq('is_active', true)
        .order('name');
      if (error) {
        logger.error('Falha ao carregar checklists de manutenção autônoma', error, 'useAutonomousMaintenance');
        throw error;
      }
      return (data ?? []).map((t) => ({ ...t, items: (t.items as unknown as ItemChecklistAutonomo[]) ?? [] }));
    },
  });
}

export function useRegistrosAutonomos(machineId?: string | null, limit = 30) {
  return useQuery({
    queryKey: ['autonomous-maintenance-checks', machineId ?? 'todas', limit],
    staleTime: 60 * 1000,
    queryFn: async (): Promise<RegistroAutonomo[]> => {
      let query = supabase
        .from('autonomous_maintenance_checks')
        .select('id, template_id, machine_id, operator_id, shift, responses, status, abnormality_found, notes, photo_urls, completed_at')
        .order('completed_at', { ascending: false })
        .limit(limit);
      if (machineId) query = query.eq('machine_id', machineId);
      const { data, error } = await query;
      if (error) {
        logger.error('Falha ao listar registros de manutenção autônoma', error, 'useAutonomousMaintenance');
        throw error;
      }
      return (data ?? []) as RegistroAutonomo[];
    },
  });
}

export function useRegistrarManutencaoAutonoma(operatorId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (novo: NovoRegistroAutonomo) => {
      if (!operatorId) throw new Error('Sessão expirada: entre novamente para registrar a manutenção autônoma.');
      const avaliacao = avaliarRespostas(novo.responses);
      const { data, error } = await supabase
        .from('autonomous_maintenance_checks')
        .insert([{
          operator_id: operatorId,
          machine_id: novo.machine_id,
          template_id: novo.template_id,
          shift: novo.shift,
          responses: novo.responses as unknown as Json,
          status: avaliacao.status,
          abnormality_found: avaliacao.abnormality_found,
          notes: novo.notes,
          photo_urls: novo.photo_urls,
        }])
        .select('id')
        .single();
      if (error) {
        logger.error('Falha ao gravar manutenção autônoma', error, 'useAutonomousMaintenance');
        throw error;
      }
      return data?.id ?? null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['autonomous-maintenance-checks'] });
    },
  });
}