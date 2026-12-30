// Só cron: chamada servidor a servidor (pg_cron, com o CRON_SECRET). Não há
// navegador, logo não há preflight nem cabeçalho CORS a devolver.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { requireCronSecret } from "../_shared/cronAuth.ts";
import { montarLinhaDeLog } from "./linhaDeLog.ts";

const PAGE_SIZE = 5000;
const MAX_PAGES = 20; // hard cap: 100k rows per table

async function fetchAllRows(
  supabase: any,  // ReturnType<typeof createClient> gera generics incompativeis com o client instanciado via env
  table: string,
): Promise<{ rows: Record<string, unknown>[]; truncated: boolean }> {
  const rows: Record<string, unknown>[] = [];
  let page = 0;

  while (page < MAX_PAGES) {
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await supabase.from(table).select("*").range(from, to);

    if (error) throw error;
    if (!data || data.length === 0) break;

    rows.push(...(data as Record<string, unknown>[]));
    if (data.length < PAGE_SIZE) break; // last page
    page++;
  }

  const truncated = page >= MAX_PAGES;
  if (truncated) {
    console.warn(`backup-scheduler: table '${table}' hit ${MAX_PAGES}-page cap (${rows.length} rows); data may be incomplete`);
  }
  return { rows, truncated };
}

serve(async (req) => {
  // Reads/exports full tables — fail closed if CRON_SECRET is not configured.
  // This one guard is enough: the second lock this function used to require
  // (BACKUP_API_KEY) was never provisioned, so every invocation — including
  // cron's — died with 401 before touching storage.
  const unauthorized = requireCronSecret(req, { failClosed: true });
  if (unauthorized) return unauthorized;

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Real table names. This list used to say "quality_checks" and
    // "maintenance_logs", which never existed in the database — every run
    // silently skipped them.
    // `maintenance_records` is append-only history, so it backs up with data;
    // the others hold current state and would overwrite themselves.
    const tables = [
      "jobs",
      "profiles",
      "machines",
      "lot_quality_inspections",
      "maintenance_records",
    ];
    const backupId = `backup-${Date.now()}`;
    const results: Record<string, number> = {};
    const truncatedTables: string[] = [];
    const failedTables: string[] = [];

    for (const table of tables) {
      let rows: Record<string, unknown>[];
      let truncated = false;
      try {
        ({ rows, truncated } = await fetchAllRows(supabase, table));
      } catch (err) {
        console.error(`Error backing up ${table}:`, err instanceof Error ? err.message : String(err));
        failedTables.push(table);
        continue;
      }
      if (truncated) truncatedTables.push(table);

      const backupData = JSON.stringify(rows);
      const { error: uploadError } = await supabase.storage
        .from("backups")
        .upload(`${backupId}/${table}.json`, backupData, {
          contentType: "application/json",
        });

      if (uploadError) {
        console.error(`Failed to upload backup for ${table}:`, uploadError.message);
        failedTables.push(table);
      } else {
        results[table] = rows.length;
      }
    }

    // A backup that silently dropped tables is worse than a loud failure:
    // make it visible in the log row and in the HTTP status.
    const incomplete = failedTables.length > 0;

    // Log backup — failure here is non-fatal but should be visible.
    const { error: logError } = await supabase.from("backup_logs").insert(
      montarLinhaDeLog({
        backupId,
        results,
        truncatedTables,
        failedTables,
        criadoEm: new Date().toISOString(),
      }),
    );
    if (logError) {
      console.error("backup-scheduler: failed to write backup_logs entry:", logError.message);
    }

    return new Response(
      JSON.stringify({
        success: !incomplete,
        backupId,
        results,
        truncated: truncatedTables,
        failed: failedTables,
      }),
      {
        status: incomplete ? 500 : 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  } catch (error: unknown) {
    console.error('Backup scheduler error:', error instanceof Error ? error.message : String(error));
    return new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500 });
  }
});
