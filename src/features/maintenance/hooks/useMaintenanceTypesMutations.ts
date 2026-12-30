import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { showErrorToast } from '@/lib/errorHandling';

export interface MaintenanceTypeFormData {
  name: string;
  description: string;
  default_interval_days: number;
  color: string;
}

/**
 * `maintenance_types.id` e `text` sem default nem identity, logo o id do tipo
 * novo tem de sair daqui. Vira slug do nome e a colisao de chave primaria
 * ganha mensagem propria no lugar do erro cru do Postgres.
 */
export function slugTipoManutencao(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

// Insert/update/delete escondido pela policy de coordenador volta sem erro e
// sem linha: sem esta checagem a tela confirmaria uma gravacao que nao houve.
const SEM_LINHA =
  'Nenhuma linha foi gravada. Cadastrar tipo de manutencao exige o papel de coordenador.';

export function useMaintenanceTypesMutations() {
  const queryClient = useQueryClient();
  const invalidarLista = () =>
    queryClient.invalidateQueries({ queryKey: ['maintenance-types'] });

  const createType = useMutation({
    mutationFn: async (form: MaintenanceTypeFormData) => {
      const id = slugTipoManutencao(form.name);
      if (!id) {
        throw new Error('Informe um nome com letras ou numeros para o tipo.');
      }
      const { data, error } = await supabase
        .from('maintenance_types')
        .insert({
          id,
          name: form.name.trim(),
          description: form.description.trim() || null,
          default_interval_days: form.default_interval_days,
          color: form.color,
        })
        .select('id')
        .maybeSingle();
      if (error) {
        if (error.code === '23505') {
          throw new Error(`Ja existe um tipo com o identificador "${id}". Escolha outro nome.`);
        }
        throw error;
      }
      if (!data) throw new Error(SEM_LINHA);
      return data.id;
    },
    onSuccess: () => {
      invalidarLista();
      toast.success('Tipo de manutencao criado.');
    },
    onError: (error: unknown) =>
      showErrorToast(
        error instanceof Error ? error : new Error(String(error)),
        'Erro ao criar tipo de manutencao',
      ),
  });

  // O id e chave primaria referenciada por agendamentos, checklists e
  // registros: a edicao mexe no resto, nunca no id.
  const updateType = useMutation({
    mutationFn: async ({ id, form }: { id: string; form: MaintenanceTypeFormData }) => {
      const { data, error } = await supabase
        .from('maintenance_types')
        .update({
          name: form.name.trim(),
          description: form.description.trim() || null,
          default_interval_days: form.default_interval_days,
          color: form.color,
        })
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(SEM_LINHA);
      return data.id;
    },
    onSuccess: () => {
      invalidarLista();
      toast.success('Tipo de manutencao atualizado.');
    },
    onError: (error: unknown) =>
      showErrorToast(
        error instanceof Error ? error : new Error(String(error)),
        'Erro ao atualizar tipo de manutencao',
      ),
  });

  const deleteType = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('maintenance_types')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) {
        if (error.code === '23503') {
          throw new Error(
            'Este tipo esta em uso por agendamentos, checklists ou registros de manutencao e nao pode ser excluido.',
          );
        }
        throw error;
      }
      if (!data) throw new Error(SEM_LINHA);
      return data.id;
    },
    onSuccess: () => {
      invalidarLista();
      toast.success('Tipo de manutencao excluido.');
    },
    onError: (error: unknown) =>
      showErrorToast(
        error instanceof Error ? error : new Error(String(error)),
        'Erro ao excluir tipo de manutencao',
      ),
  });

  return { createType, updateType, deleteType };
}
