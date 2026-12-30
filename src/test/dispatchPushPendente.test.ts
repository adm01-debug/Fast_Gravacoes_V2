import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// G18: push_notifications 'pending' nunca virava Web Push. A rotina do banco
// chama a edge function em modo dispatch_pending; as duas pontas precisam
// continuar de acordo.
const raiz = path.resolve(__dirname, '../..');
const sql = readFileSync(
  path.join(raiz, 'supabase/migrations/20261209164000_g18_despacha_push_pendente.sql'),
  'utf8',
);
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

  it('só service_role executa a função e o cron roda a cada minuto', () => {
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.dispatch_pending_push\(\) FROM PUBLIC, anon, authenticated/);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.dispatch_pending_push\(\) TO service_role/);
    expect(sql).toMatch(/'dispatch-pending-push-every-minute',\s*'\* \* \* \* \*'/);
  });

  it('a edge só despacha para a service role ou a rotina, e reivindica a linha antes de enviar', () => {
    expect(edge).toMatch(/isRotina = modoDespacho && requireCronSecret\(req, \{ failClosed: true \}\) === null/);
    expect(edge).toMatch(/if \(isServiceRole && modoDespacho\)/);
    expect(edge).toMatch(/\.update\(\{ status: "sending", sent_at: [^}]*\}\)[\s\S]*?\.eq\("status", "pending"\)/);
  });

  it('devolve para a fila a linha presa em sending por execução interrompida', () => {
    expect(edge).toMatch(/PRAZO_RECUPERACAO_MS/);
    expect(edge).toMatch(/\.update\(\{ status: "pending", sent_at: null \}\)[\s\S]*?\.eq\("status", "sending"\)/);
    expect(sql).toMatch(/status = 'sending' AND sent_at < now\(\) - interval '10 minutes'/);
  });

  it('não reenvia marcador de dedupe nem histórico antigo', () => {
    expect(edge).toMatch(/cron_email_sent/);
    expect(edge).toMatch(/JANELA_DESPACHO_MS = 6 \* 60 \* 60 \* 1000/);
    expect(sqlAtual).toMatch(/created_at <= now\(\) - interval '6 hours'/);
    expect(sqlAtual).not.toMatch(/DELETE FROM/i);
  });
});
