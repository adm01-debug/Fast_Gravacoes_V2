import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { createAppError } from '@/lib/errorHandling';
import { logger } from '@/lib/logger';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';
import {
  TechnicalSheet,
  TechnicalSheetStep,
  TechnicalSheetMaterial,
  TechnicalSheetTip,
  ProductCategory,
  Material,
  SHEETS_ERROR_CONTEXT,
} from './technicalSheetsTypes';
import { queryKeys } from '@/lib/queryKeys';

export const useTechnicalSheets = () => {
  const queryClient = useQueryClient();

  const sheetsQuery = useQuery({
    queryKey: queryKeys.technicalSheets.all,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from('technical_sheets')
          .select(`
            *,
            techniques (id, name, color, short_name),
            product_categories (id, name),
            materials (id, name),
            machines (id, name, code)
          `)
          .eq('is_active', true)
          .order('technique_id', { ascending: true });

        if (error) throw error;
        return data as unknown as TechnicalSheet[];
      } catch (error) {
        const appError = createAppError(error, SHEETS_ERROR_CONTEXT.sheets);
        throw appError;
      }
    },
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

  useRealtimeChannel('technical-sheets-changes', [{ table: 'technical_sheets' }], () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.all });
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.technicalSheets.catalog('product-categories'),
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from('product_categories')
          .select('id, name, description, created_at, updated_at')
          .order('name');

        if (error) throw error;
        return data as ProductCategory[];
      } catch (error) {
        const appError = createAppError(error, SHEETS_ERROR_CONTEXT.categories);
        throw appError;
      }
    },
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

  const materialsQuery = useQuery({
    queryKey: queryKeys.technicalSheets.catalog('materials'),
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from('materials')
          .select('id, name, description, created_at, updated_at')
          .order('name');

        if (error) throw error;
        return data as Material[];
      } catch (error) {
        const appError = createAppError(error, SHEETS_ERROR_CONTEXT.materials);
        throw appError;
      }
    },
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

  return {
    sheets: sheetsQuery.data || [],
    isLoadingSheets: sheetsQuery.isLoading,
    // Etapa 295: sem o erro aqui, a base de conhecimento mostrava a lista vazia
    // quando a leitura falhava — igual a "nenhuma ficha cadastrada".
    sheetsError: sheetsQuery.error,
    categories: categoriesQuery.data || [],
    materials: materialsQuery.data || [],
    refetchSheets: sheetsQuery.refetch
  };
};

export const useTechnicalSheetDetails = (sheetId: string | null) => {
  const sheetQuery = useQuery({
    queryKey: queryKeys.technicalSheets.detail(sheetId),
    queryFn: async () => {
      if (!sheetId) return null;
      try {
        const { data, error } = await supabase
          .from('technical_sheets')
          .select(`
            *,
            techniques (id, name, color, short_name),
            product_categories (id, name),
            materials (id, name),
            machines (id, name, code)
          `)
          .eq('id', sheetId)
          .maybeSingle();

        if (error) throw error;
        if (!data) return null;
        return data as unknown as TechnicalSheet;
      } catch (error) {
        const appError = createAppError(error, SHEETS_ERROR_CONTEXT.sheetDetails);
        throw appError;
      }
    },
    enabled: !!sheetId,
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });

  const stepsQuery = useQuery({
    queryKey: queryKeys.technicalSheets.stepsOf(sheetId),
    queryFn: async () => {
      if (!sheetId) return [];
      try {
        const { data, error } = await supabase
          .from('technical_sheet_steps')
          .select('id, technical_sheet_id, step_number, title, description, tips, warnings, created_at')
          .eq('technical_sheet_id', sheetId)
          .order('step_number');

        if (error) throw error;
        return data as TechnicalSheetStep[];
      } catch (error) {
        const appError = createAppError(error, SHEETS_ERROR_CONTEXT.steps);
        throw appError;
      }
    },
    enabled: !!sheetId,
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });

  const materialsQuery = useQuery({
    queryKey: queryKeys.technicalSheets.materialsOf(sheetId),
    queryFn: async () => {
      if (!sheetId) return [];
      try {
        const { data, error } = await supabase
          .from('technical_sheet_materials')
          .select('id, technical_sheet_id, name, specification, quantity, notes, created_at, inventory_item_id')
          .eq('technical_sheet_id', sheetId);

        if (error) throw error;
        return data as TechnicalSheetMaterial[];
      } catch (error) {
        const appError = createAppError(error, { entity: 'technical_sheet_materials', operation: 'fetch' });
        throw appError;
      }
    },
    enabled: !!sheetId,
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });

  const tipsQuery = useQuery({
    queryKey: queryKeys.technicalSheets.tipsOf(sheetId),
    queryFn: async () => {
      if (!sheetId) return [];
      try {
        const { data, error } = await supabase
          .from('technical_sheet_tips')
          .select('id, technical_sheet_id, tip_type, content, created_at')
          .eq('technical_sheet_id', sheetId);

        if (error) throw error;
        return data as TechnicalSheetTip[];
      } catch (error) {
        const appError = createAppError(error, SHEETS_ERROR_CONTEXT.tips);
        throw appError;
      }
    },
    enabled: !!sheetId,
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });

  return {
    sheet: sheetQuery.data,
    steps: stepsQuery.data || [],
    sheetMaterials: materialsQuery.data || [],
    tips: tipsQuery.data || [],
    isLoading: sheetQuery.isLoading || stepsQuery.isLoading
  };
};

export const useTechnicalSheetAudit = (sheetId: string | null) => {
  return useQuery({
    queryKey: queryKeys.technicalSheets.auditOf(sheetId),
    queryFn: async () => {
      if (!sheetId) return [];
      const { data, error } = await supabase
        .from('technical_sheet_audit')
        .select('id, technical_sheet_id, user_id, action, previous_data, new_data, change_summary, created_at')
        .eq('technical_sheet_id', sheetId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const rows = data ?? [];
      const userIds = [...new Set(rows.map((log) => log.user_id).filter((id): id is string => !!id))];
      let profileMap = new Map<string, { id: string; full_name: string | null; avatar_url: string | null }>();
      if (userIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url')
          .in('id', userIds);
        // Nome de quem alterou é secundário: o histórico aparece mesmo sem ele.
        if (profilesError) logger.warn('Falha ao buscar autores da auditoria', profilesError, 'useTechnicalSheetAudit');
        profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);
      }

      return rows.map((log) => ({
        ...log,
        profiles: log.user_id ? profileMap.get(log.user_id) ?? null : null,
      }));
    },
    enabled: !!sheetId,
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });
};

export const useTechnicalSheetFavorites = () => {
  return useQuery({
    queryKey: queryKeys.technicalSheets.favorites,
    queryFn: async () => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) logger.warn('Falha ao identificar o usuário dos favoritos', userError, 'useTechnicalSheetFavorites');
      if (!userData.user) return [];

      const { data, error } = await supabase
        .from('technical_sheet_favorites')
        .select('technical_sheet_id')
        .eq('user_id', userData.user.id);

      if (error) throw error;
      return data.map(f => f.technical_sheet_id);
    },
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });
};
