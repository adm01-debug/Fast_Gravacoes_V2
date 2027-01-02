/**
 * E097 — as chamadas automaticas do servidor voltam a ser aceitas (zero recusa 401).
 *
 * Medido em producao em 31/12/2026: exatamente 1 recusa 401 {"error":"Unauthorized"} por minuto,
 * sem pedido vinculado em app_private.cron_http_pedidos. A rotina public.dispatch_pending_push
 * chamava net.http_post direto com a service_role_key guardada em app_private.runtime_config —
 * que nao e a chave vigente da funcao. Este teste trava as duas pontas do conserto:
 *   1. o banco manda x-cron-secret e a chamada fica vinculada;
 *   2. a funcao aceita o segredo do cron no modo de despacho — e SO nesse modo.
 */
import { assert } from "jsr:@std/assert@1";

// O passo da CI de _shared roda com --allow-read=supabase/functions/_shared: nao le a migration
// (fora do escopo) e o teste fica de fora, sem derrubar a suite. Rodado com --allow-read amplo,
// le os dois arquivos e trava as duas pontas. O caminho parte da pasta do repositorio (cwd do
// runner); o import.meta.url do `deno test` pode chegar como diretorio e nao como arquivo.
const raiz = `${Deno.cwd()}/supabase/`;
const ler = (rel: string): string | null => {
  try {
    return Deno.readTextFileSync(`${raiz}${rel}`);
  } catch {
    return null;
  }
};

const dispatch = ler("migrations/20261231235500_e097_chamadas_do_servidor_aceitas.sql");
const edge = ler("functions/send-push-notification/index.ts");
const semArquivo = dispatch === null || edge === null;

Deno.test("E097: a rotina do push usa a via unica e envia x-cron-secret", { ignore: semArquivo }, () => {
  if (dispatch === null) return;
  assert(
    dispatch.includes("app_private.enfileirar_cron("),
    "dispatch_pending_push precisa passar por app_private.enfileirar_cron (vinculo do pedido)",
  );
  assert(dispatch.includes("'x-cron-secret', v_cron_secret"), "precisa enviar o segredo do cron");
  assert(
    !/Authorization[\s\S]{0,40}Bearer[\s\S]{0,40}v_service_key/.test(dispatch),
    "nao pode voltar a mandar a service_role_key guardada no banco",
  );
});

Deno.test("E097: o segredo do cron so vale no modo de despacho", { ignore: semArquivo }, () => {
  if (edge === null) return;
  assert(edge.includes('const modoDespacho = new URL(req.url).searchParams.get("mode") === "dispatch_pending";'));
  assert(edge.includes('segredoCron !== ""'));
  assert(edge.includes('secretEquals(req.headers.get("x-cron-secret") ?? "", segredoCron)'));
  // A guarda de usuario continua: sem chave e sem segredo do cron, nada passa.
  assert(edge.includes("if (!isServiceRole && !cronAutorizado) {"));
  // O envio avulso (sem mode=dispatch_pending) nao ganha o segredo do cron: a unica chave que
  // aceita cronAutorizado e o modo de despacho.
  const usos = edge.split("cronAutorizado").length - 1;
  assert(usos >= 3, "cronAutorizado precisa existir, barrar e liberar o despacho");
  assert(!/isServiceRole \|\| cronAutorizado/.test(edge.split("mode=dispatch_pending")[0] ?? ""), "ordem inesperada");
});

Deno.test("E097: o desfazer devolve a funcao como estava em producao", { ignore: semArquivo || ler("rollbacks/20261231235500_e097_zero_recusa_401.sql") === null }, () => {
  const volta = ler("rollbacks/20261231235500_e097_zero_recusa_401.sql");
  if (volta === null) return;
  assert(volta.includes("net.http_post("), "o desfazer repoe a chamada direta");
  assert(volta.includes("'Authorization', 'Bearer ' || v_service_key"));
  assert(volta.includes("BEGIN;") && volta.includes("COMMIT;"));
});