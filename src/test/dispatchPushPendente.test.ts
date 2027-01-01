// G18 — despacho de push pendente (dispatch_pending_push).
// O teste foi reancorado na main: o dispatch_pending_push de producao hoje e o da
// 20261231230000_push_pendente_com_segredo_das_rotinas.sql (parte 2 de 5 da #1431,
// #1435) e a edge da parte 1 (#1434) le o segredo das rotinas e respeita
// mexido_pelo_app. As assercoes que existiam aqui antes (migration antiga
// 20261209164000, janela de 2 dias, so service role) foram cobertas pelo
// desenho novo: a rotina se identifica por x-cron-secret e a janela e de 6 h.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(__dirname, '../..');
const sqlAtual = readFileSync(
  path.join(raiz, 'supabase/migrations/20261231230000_push_pendente_com_segredo_das_rotinas.sql'),
  'utf8',
);
const edge = readFileSync(path.join(raiz, 'supabase/functions/send-push-notification/index.ts'), 'utf8');

describe('G18 — despacho de push pendente', () => {
  it('o banco chama a edge em mode=dispatch_pending com o segredo das rotinas', () => {
    expect(sqlAtual).toMatch(/\/send-push-notification\?mode=dispatch_pending/);
    expect(sqlAtual).toMatch(/'x-cron-secret', v_cron_secret/);
    // Pelo enfileirador, e com a função no comando da rotina: é assim que o monitor vê a recusa.
    expect(sqlAtual).toMatch(/PERFORM app_private\.enfileirar_cron\(/);
    expect(sqlAtual).not.toMatch(/PERFORM net\.http_post/);
    expect(sqlAtual).toContain("dispatch_pending_push() /* functions_base_url() || '/send-push-notification' */");
    expect(sqlAtual).toMatch(/'Authorization', 'Bearer ' \|\| v_service_key/);
  });

  it('só a rotina certa executa a função e o cron fica no agendamento de cada minuto', () => {
    expect(sqlAtual).toMatch(/REVOKE ALL ON FUNCTION public\.dispatch_pending_push\(\) FROM PUBLIC, anon, authenticated/);
    expect(sqlAtual).toMatch(/GRANT EXECUTE ON FUNCTION public\.dispatch_pending_push\(\) TO service_role/);
    expect(sqlAtual).toMatch(/j\.jobname = 'dispatch-pending-push-every-minute'/);
  });

  it('a edge só despacha para a service role ou a rotina, e reivindica a linha antes de enviar', () => {
    expect(edge).toMatch(/isRotina = modoDespacho && requireCronSecret\(req, \{ failClosed: true \}\) === null/);
    expect(edge).toMatch(/if \(isServiceRole && modoDespacho\)/);
    expect(edge).toMatch(/\.update\(\{ status: "sending", sent_at: [^}]*\}\)[\s\S]*?\.eq\("status", "pending"\)/);
  });

  it('a edge usa a chave de serviço só para o despacho e não abre exceção para outros modos', () => {
    expect(edge).toMatch(/const modoDespacho = new URL\(req\.url\)\.searchParams\.get\("mode"\) === "dispatch_pending"/);
    expect(edge).toMatch(/const isServiceRole = isRotina \|\| providedKey === supabaseServiceKey/);
    expect(edge).toMatch(/getOrCreateRequestId|checkRateLimit/);
  });

  it('não reenvia marcador de dedupe nem histórico antigo', () => {
    expect(edge).toMatch(/cron_email_sent/);
    expect(edge).toMatch(/JANELA_DESPACHO_MS = 6 \* 60 \* 60 \* 1000/);
    expect(sqlAtual).toMatch(/created_at <= now\(\) - interval '6 hours'/);
    expect(sqlAtual).not.toMatch(/DELETE FROM/i);
    expect(edge).toMatch(/mexido_pelo_app/);
  });
});
