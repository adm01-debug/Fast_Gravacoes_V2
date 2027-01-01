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
const edge = readFileSync(path.join(raiz, 'supabase/functions/send-push-notification/index.ts'), 'utf8');

describe('G18 — despacho de push pendente', () => {
  it('o banco chama a edge em mode=dispatch_pending com a service role', () => {
    expect(sql).toMatch(/\/send-push-notification\?mode=dispatch_pending/);
    expect(sql).toMatch(/'Authorization', 'Bearer ' \|\| v_service_key/);
  });

  it('só service_role executa a função e o cron roda a cada minuto', () => {
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.dispatch_pending_push\(\) FROM PUBLIC, anon, authenticated/);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.dispatch_pending_push\(\) TO service_role/);
    expect(sql).toMatch(/'dispatch-pending-push-every-minute',\s*'\* \* \* \* \*'/);
  });

  it('a edge só despacha para a service role e reivindica a linha antes de enviar', () => {
    expect(edge).toMatch(/isServiceRole && new URL\(req\.url\)\.searchParams\.get\("mode"\) === "dispatch_pending"/);
    expect(edge).toMatch(/\.update\(\{ status: "sending", sent_at: [^}]*\}\)[\s\S]*?\.eq\("status", "pending"\)/);
  });

  it('devolve para a fila a linha presa em sending por execução interrompida', () => {
    expect(edge).toMatch(/PRAZO_RECUPERACAO_MS/);
    expect(edge).toMatch(/\.update\(\{ status: "pending", sent_at: null \}\)[\s\S]*?\.eq\("status", "sending"\)/);
    expect(sql).toMatch(/status = 'sending' AND sent_at < now\(\) - interval '10 minutes'/);
  });

  it('não reenvia marcador de dedupe nem histórico antigo', () => {
    expect(edge).toMatch(/cron_email_sent/);
    expect(edge).toMatch(/JANELA_DESPACHO_MS = 2 \* 24/);
  });
});

// E417: o aviso de fim de periodo do ranking (calculate-rankings) e' gravado
// como broadcast (`user_id: null`). O despacho filtrava `user_id IS NOT NULL`
// e jogava fora justamente essas linhas: o aviso nunca chegava a ninguem.
describe('E417 - aviso de ranking (broadcast sem dono) e despachado', () => {
  const rankings = readFileSync(path.join(raiz, 'supabase/functions/calculate-rankings/index.ts'), 'utf8');

  it('o calculo grava o aviso sem dono, e a edge nao descarta linha sem dono', () => {
    expect(rankings).toMatch(/user_id: null,[\s\S]{0,400}status: "pending"/);
    expect(edge).not.toMatch(/\.not\("user_id", "is", null\)/);
  });

  it('a rotina do banco mantem o filtro por dono (producao inalterada) e a edge aceita a linha sem dono', () => {
    // O filtro do banco (user_id IS NOT NULL) segue igual em producao; o aviso
    // de ranking e despachado pela edge, que passou a aceitar user_id nulo.
    expect(sql).toMatch(/WHERE user_id IS NOT NULL/);
    expect(edge).toMatch(/let consultaInscricoes = supabase\.from\("push_subscriptions"\)\.select\("\*"\);/);
  });

  it('a linha sem dono vai para todos os inscritos e a linha com dono so para o dele', () => {
    expect(edge).toMatch(/n\.user_id === null\s*\n\s*\? \[\.\.\.porUsuario\.values\(\)\]\.flat\(\)\s*\n\s*: \(porUsuario\.get\(n\.user_id\) \?\? \[\]\)/);
    expect(edge).toMatch(/const emailsZapp = n\.user_id === null\s*\n\s*\? \[\.\.\.contatoPorUsuario\.values\(\)\]/);
  });

  it('aviso de ranking nao e marcador de dedupe nem fica fora da janela', () => {
    expect(rankings).toMatch(/type: "ranking_fechado"/);
    expect(rankings).not.toMatch(/cron_email_sent/);
  });
});
