import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { createAppError } from '@/lib/errorHandling';
import {
  lerItensDoTemplate,
  statusDoRegistro,
  type ItemChecklist,
  type RespostaItem,
} from '@/lib/manutencaoAutonoma';

/**
 * Manutenção autônoma (A.4.62 / g18): leitura dos modelos de checklist,
 * gravação do registro do operador e a listagem de abnormalidades do gestor.
 *
 * A camada de dados existe desde 20261207170000 e nenhuma linha do aplicativo
 * a chamava — nem as duas tabelas, nem `listar_abnormalidades_autonomas`.
 * Toda a RLS é a da migration: o operador só vê e grava os próprios registros,
 * a gestão lê todos, e só gestão escreve modelo de checklist.
 */

export interface MaquinaAtiva {
  id: string;
  name: string;
  code: string | null;
}

export interface TemplateChecklist {
  id: string;
  machine_id: string;
  name: string;
  shift: string | null;
  itens: ItemChecklist[];
}

export interface RegistroAutonomo {
  id: string;
  machine_id: string;
  template_id: string | null;
  shift: string | null;
  status: string;
  abnormality_found: boolean;
  notes: string | null;
  completed_at: string;
  responses: RespostaItem[];
}

export interface AbnormalidadeAutonoma {
  check_id: string;
  machine_id: string;
  machine_name: string;
  operator_id: string;
  completed_at: string;
  notes: string | null;
}

/** Teto de linhas lidas. Acima disso a tela pagina, em vez de somar uma fatia. */
const LIMITE_REGISTROS = 50;

export const useMaquinasAtivas = () =>
  useQuery({
    queryKey: ['maquinas-ativas-autonoma'],
    queryFn: async (): Promise<MaquinaAtiva[]> => {
      const { data, error } = await supabase
        .from('machines')
        .select('id, name, code')
        .eq('is_active', true)
        .order('name');
      if (error) throw error;
      return data ?? [];
    },
  });

/** Modelos ativos da máquina escolhida. Sem máquina não há consulta. */
export const useChecklistsAutonomos = (machineId: string | null) =>
  useQuery({
    queryKey: ['checklists-autonomos', machineId],
    enabled: Boolean(machineId),
    queryFn: async (): Promise<TemplateChecklist[]> => {
      const { data, error } = await supabase
        .from('autonomous_checklist_templates')
        .select('id, machine_id, name, shift, items')
        .eq('machine_id', machineId as string)
        .eq('is_active', true)
        .order('name');
      if (error) throw error;

      return (data ?? []).map((linha) => ({
        id: linha.id,
        machine_id: linha.machine_id,
        name: linha.name,
        shift: linha.shift,
        itens: lerItensDoTemplate(linha.items),
      }));
    },
  });

/**
 * Os registros que o usuário logado pode ver. Para o operador a RLS devolve
 * apenas os próprios; para a gestão, todos — a mesma consulta serve aos dois,
 * sem filtro no cliente que possa discordar da policy.
 */
export const useRegistrosAutonomos = (machineId?: string | null) =>
  useQuery({
    queryKey: ['registros-autonomos', machineId ?? 'todas'],
    queryFn: async (): Promise<RegistroAutonomo[]> => {
      let consulta = supabase
        .from('autonomous_maintenance_checks')
        .select('id, machine_id, template_id, shift, status, abnormality_found, notes, completed_at, responses')
        .order('completed_at', { ascending: false })
        .limit(LIMITE_REGISTROS);

      if (machineId) consulta = consulta.eq('machine_id', machineId);

      const { data, error } = await consulta;
      if (error) throw error;

      return (data ?? []).map((linha) => ({
        ...linha,
        responses: Array.isArray(linha.responses) ? (linha.responses as unknown as RespostaItem[]) : [],
      }));
    },
  });

export interface NovoRegistroAutonomo {
  machine_id: string;
  template_id: string | null;
  shift: string | null;
  responses: RespostaItem[];
  notes: string | null;
}

export const useRegistrarManutencaoAutonoma = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (registro: NovoRegistroAutonomo) => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      const operadorId = userData.user?.id;
      // operator_id é NOT NULL e a policy de INSERT exige que seja o próprio
      // usuário: sem sessão não há registro a gravar.
      if (!operadorId) throw new Error('Sessão expirada: entre novamente para registrar a rotina.');

      const { status, abnormality_found } = statusDoRegistro(registro.responses);

      const { data, error } = await supabase
        .from('autonomous_maintenance_checks')
        .insert({
          machine_id: registro.machine_id,
          template_id: registro.template_id,
          operator_id: operadorId,
          shift: registro.shift,
          responses: registro.responses as unknown as never,
          status,
          abnormality_found,
          notes: registro.notes,
        })
        .select('id, abnormality_found')
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['registros-autonomos'] });
      queryClient.invalidateQueries({ queryKey: ['abnormalidades-autonomas'] });
      toast(
        data.abnormality_found
          ? {
              title: 'Rotina registrada com abnormalidade',
              description: 'A ocorrência entrou no painel de manutenção para a equipe tratar.',
            }
          : { title: 'Rotina registrada', description: 'Checklist concluído sem abnormalidades.' },
      );
    },
    onError: (error: Error) => {
      toast({
        title: 'Não foi possível registrar a rotina',
        description: createAppError(error).message,
        variant: 'destructive',
      });
    },
  });
};

/**
 * Abnormalidades dos últimos N dias, pela RPC da própria migration. A função
 * é SECURITY INVOKER: a RLS de `autonomous_maintenance_checks` continua
 * valendo, então o operador vê as suas e a gestão vê todas.
 */
export const useAbnormalidadesAutonomas = (dias: number) =>
  useQuery({
    queryKey: ['abnormalidades-autonomas', dias],
    queryFn: async (): Promise<AbnormalidadeAutonoma[]> => {
      const { data, error } = await supabase.rpc('listar_abnormalidades_autonomas', { p_dias: dias });
      if (error) throw error;
      return (data ?? []) as AbnormalidadeAutonoma[];
    },
  });

/** Modelo como a coordenação o vê: inclui os inativos, que ela precisa reativar. */
export interface ModeloChecklistGestao extends TemplateChecklist {
  is_active: boolean;
}

/**
 * Todos os modelos da máquina, ativos e inativos. `useChecklistsAutonomos`
 * filtra por `is_active` porque é a consulta do operador; a coordenação não
 * pode perder de vista o modelo que ela mesma desativou.
 */
export const useModelosChecklistGestao = (machineId: string | null) =>
  useQuery({
    queryKey: ['modelos-checklist-gestao', machineId],
    enabled: Boolean(machineId),
    queryFn: async (): Promise<ModeloChecklistGestao[]> => {
      const { data, error } = await supabase
        .from('autonomous_checklist_templates')
        .select('id, machine_id, name, shift, is_active, items')
        .eq('machine_id', machineId as string)
        .order('name');
      if (error) throw error;

      return (data ?? []).map((linha) => ({
        id: linha.id,
        machine_id: linha.machine_id,
        name: linha.name,
        shift: linha.shift,
        is_active: linha.is_active,
        itens: lerItensDoTemplate(linha.items),
      }));
    },
  });

export interface ModeloChecklistSalvar {
  /** Ausente = modelo novo. */
  id?: string | null;
  machine_id: string;
  name: string;
  shift: string | null;
  is_active: boolean;
  itens: ItemChecklist[];
}

/**
 * INSERT/UPDATE barrado pela policy de coordenador volta sem erro e sem linha:
 * sem conferir o retorno a tela confirmaria uma gravação que não houve.
 */
const SEM_LINHA =
  'Nada foi gravado. Manter modelo de checklist exige o papel de coordenador, gestor ou administrador.';

const invalidarModelos = (queryClient: ReturnType<typeof useQueryClient>) => {
  queryClient.invalidateQueries({ queryKey: ['modelos-checklist-gestao'] });
  queryClient.invalidateQueries({ queryKey: ['checklists-autonomos'] });
};

/** Cria ou atualiza o modelo de checklist da máquina. */
export const useSalvarModeloChecklist = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (modelo: ModeloChecklistSalvar) => {
      const campos = {
        machine_id: modelo.machine_id,
        name: modelo.name.trim(),
        shift: modelo.shift,
        is_active: modelo.is_active,
        items: modelo.itens as unknown as never,
      };

      if (modelo.id) {
        const { data, error } = await supabase
          .from('autonomous_checklist_templates')
          .update(campos)
          .eq('id', modelo.id)
          .select('id');
        if (error) throw error;
        if (!data || data.length === 0) throw new Error(SEM_LINHA);
        return data[0].id;
      }

      // created_by mantém a trilha de quem definiu a rotina; a coluna aceita
      // nulo, então sessão sem usuário não impede o cadastro.
      const { data: userData } = await supabase.auth.getUser();

      const { data, error } = await supabase
        .from('autonomous_checklist_templates')
        .insert({ ...campos, created_by: userData?.user?.id ?? null })
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) throw new Error(SEM_LINHA);
      return data[0].id;
    },
    onSuccess: (_id, modelo) => {
      invalidarModelos(queryClient);
      toast({
        title: modelo.id ? 'Modelo atualizado' : 'Modelo criado',
        description: `“${modelo.name.trim()}” agora vale para quem registrar a rotina desta máquina.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Não foi possível salvar o modelo',
        description: createAppError(error).message,
        variant: 'destructive',
      });
    },
  });
};

/** Liga/desliga o modelo sem apagá-lo: o histórico de registros continua ligado a ele. */
export const useAlternarModeloChecklist = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { data, error } = await supabase
        .from('autonomous_checklist_templates')
        .update({ is_active })
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) throw new Error(SEM_LINHA);
      return data[0].id;
    },
    onSuccess: (_id, { is_active }) => {
      invalidarModelos(queryClient);
      toast({
        title: is_active ? 'Modelo ativado' : 'Modelo desativado',
        description: is_active
          ? 'O operador já encontra este checklist ao registrar a rotina.'
          : 'O operador deixa de ver este checklist; os registros antigos continuam no histórico.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Não foi possível mudar o modelo',
        description: createAppError(error).message,
        variant: 'destructive',
      });
    },
  });
};
