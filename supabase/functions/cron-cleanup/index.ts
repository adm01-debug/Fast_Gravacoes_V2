import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { requireCronSecret } from "../_shared/cronAuth.ts";
import {
  createLogger,
  getOrCreateRequestId,
  withRequestId,
} from "../_shared/logger.ts";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";

interface PurgeResult {
  table_name: string;
  deleted_count: number;
}

serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: "cron-cleanup", requestId });
  const jsonHeaders = withRequestId({
    ...getCorsHeaders(req),
    "Content-Type": "application/json",
  }, requestId);

  const unauthorized = requireCronSecret(req, { failClosed: true });
  if (unauthorized) return unauthorized;

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // 1) Purge de logs conforme política de retenção centralizada em SQL.
    const { data: purgeRows, error: purgeError } = await supabase.rpc(
      "purge_old_logs",
    );
    if (purgeError) {
      log.error("purge_old_logs.failed", purgeError);
    }

    const purge = (purgeRows ?? []) as PurgeResult[];
    const purgeSummary: Record<string, number> = {};
    for (const row of purge) {
      purgeSummary[row.table_name] = Number(row.deleted_count);
    }

    // 2) Arquivamento de jobs finalizados (> 180 dias) — RPC
    // transacional: copia o job e os filhos (QR scans, perdas,
    // histórico) para archived_jobs.children antes de deletar.
    let archivedJobs = 0;
    const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000)
      .toISOString();
    const { data: archiveResult, error: archiveError } = await supabase
      .rpc("archive_finished_jobs", { p_older_than: sixMonthsAgo });

    if (archiveError) {
      log.error("jobs.archive_rpc_failed", archiveError);
    } else {
      const r = archiveResult as { archived?: number; skipped?: number } | null;
      archivedJobs = Number(r?.archived ?? 0);
      if (Number(r?.skipped ?? 0) > 0) {
        log.warn("jobs.archive_skipped", { skipped: r?.skipped });
      }
    }

    const totalPurged = purge.reduce(
      (acc, r) => acc + Number(r.deleted_count),
      0,
    );
    log.info("cleanup.completed", {
      totalPurged,
      archivedJobs,
      byTable: purgeSummary,
    });

    // 3) Poda do balde `backups` — tem de ser aqui, e não em SQL: desde a
    //    lockdown do schema, `storage.objects` recusa DELETE direto ("Direct
    //    deletion from storage tables is not allowed"). O cron
    //    `backup-retention-weekly` fazia exatamente isso e falhava desde a
    //    criação, então o balde crescia sem limite (5 tabelas/dia).
    //    `backups` só é escrito por `backup-scheduler`, cujo prefixo é
    //    `<backupId>/<tabela>.json`; a data de corte casa com a retenção de
    //    30 dias já aplicada a `backup_logs` na migration G17.
    let backupFilesRemoved = 0;
    const backupRetentionDays = 30;
    const cutoff = new Date(
      Date.now() - backupRetentionDays * 24 * 60 * 60 * 1000,
    );
    try {
      const { data: folders, error: listError } = await supabase.storage
        .from("backups")
        .list("", { limit: 1000, sortBy: { column: "name", order: "asc" } });

      if (listError) {
        log.error("backups.list_failed", listError);
      } else {
        const expired: string[] = [];
        for (const folder of folders ?? []) {
          // Pasta = um backup inteiro. `updated_at` ausente cai em `created_at`;
          // se os dois faltarem, preserva — apagar backup por engano é pior que
          // guardar um dia a mais.
          const stamp = folder.updated_at ?? folder.created_at;
          if (!stamp) continue;
          if (new Date(stamp) >= cutoff) continue;
          expired.push(folder.name);
        }

        for (const folder of expired) {
          const { data: files, error: filesError } = await supabase.storage
            .from("backups")
            .list(folder, { limit: 1000 });
          if (filesError) {
            log.error("backups.list_folder_failed", {
              folder,
              error: filesError.message,
            });
            continue;
          }
          const paths = (files ?? []).map((f) => `${folder}/${f.name}`);
          if (paths.length === 0) continue;

          const { error: removeError } = await supabase.storage.from("backups")
            .remove(paths);
          if (removeError) {
            log.error("backups.remove_failed", {
              folder,
              error: removeError.message,
            });
          } else {
            backupFilesRemoved += paths.length;
          }
        }

        if (expired.length > 0) {
          log.info("backups.pruned", {
            backupsRemoved: expired.length,
            files: backupFilesRemoved,
          });
        }
      }
    } catch (backupPruneError) {
      // Poda é higiene, não pode derrubar o purge de logs que já rodou.
      log.error("backups.prune_threw", backupPruneError);
    }

    return new Response(
      JSON.stringify({
        success: true,
        requestId,
        purged: purgeSummary,
        archivedJobs,
        totalPurged,
        backupsRemoved: backupFilesRemoved,
      }),
      { headers: jsonHeaders },
    );
  } catch (error) {
    log.error("unhandled_error", error);
    return new Response(
      JSON.stringify({ error: "Internal server error", requestId }),
      {
        status: 500,
        headers: jsonHeaders,
      },
    );
  }
});
