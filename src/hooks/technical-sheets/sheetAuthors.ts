import { supabase } from '@/integrations/supabase/client';

export interface SheetAuthor {
  id: string;
  name: string | null;
  avatarUrl: string | null;
}

/**
 * `technical_sheet_audit.user_id` e `technical_sheet_versions.created_by` referenciam
 * `auth.users`, nao `public.profiles`. Sem relacao declarada entre as duas tabelas o
 * PostgREST recusa o embed `profiles:user_id (...)` e a leitura inteira falha, por isso
 * o nome do autor e resolvido numa consulta separada. A coluna real de nome em
 * `public.profiles` e `full_name` (nao existe `display_name`).
 */
export async function fetchSheetAuthors(
  ids: Array<string | null | undefined>,
): Promise<Map<string, SheetAuthor>> {
  const authors = new Map<string, SheetAuthor>();
  const unique = Array.from(new Set(ids.filter((id): id is string => Boolean(id))));
  if (unique.length === 0) return authors;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, avatar_url')
    .in('id', unique);

  // O nome do autor e acessorio: se a leitura de perfis falhar, o historico continua
  // aparecendo com "Sistema" no lugar do nome em vez de sumir da tela.
  if (error) return authors;

  for (const row of data ?? []) {
    authors.set(row.id, { id: row.id, name: row.full_name, avatarUrl: row.avatar_url });
  }
  return authors;
}
