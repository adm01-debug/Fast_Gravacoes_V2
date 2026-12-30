import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verificarTrilhas, TRILHAS } from './check-trail-writes.mjs';

/**
 * BD-12 — o gate precisa reprovar exatamente a regressão que aconteceu em
 * produção (dump antigo recriando a policy INSERT das trilhas) e aprovar o
 * estado fechado. Roda em `npm run test:scripts`.
 */
let raiz;

const LOCKDOWN = `
DO $$
DECLARE t text; tabelas text[] := ARRAY['security_events', 'tpm_notification_logs'];
BEGIN
  FOREACH t IN ARRAY tabelas LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Users can insert own log entries" ON public.%I', t);
  END LOOP;
END $$;`;

const DUMP_ANTIGO = (tabela) => `
-- public.${tabela} | Users can insert own log entries
DROP POLICY IF EXISTS "Users can insert own log entries" ON public.${tabela};
CREATE POLICY "Users can insert own log entries" ON public.${tabela} AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = (SELECT auth.uid())) OR (user_id IS NULL));`;

function escrever(arquivos) {
  fs.mkdirSync(path.join(raiz, 'supabase/migrations'), { recursive: true });
  for (const [nome, conteudo] of arquivos) {
    fs.writeFileSync(path.join(raiz, 'supabase/migrations', nome), conteudo);
  }
}

beforeEach(() => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'trilhas-'));
});

afterEach(() => {
  fs.rmSync(raiz, { recursive: true, force: true });
});

describe('check-trail-writes', () => {
  it('reprova quando um dump antigo recria a policy INSERT da trilha', () => {
    escrever([
      ['20261204080000_lockdown.sql', LOCKDOWN],
      ['20261204100000_dump.sql', DUMP_ANTIGO('security_events')],
    ]);

    const { violacoes } = verificarTrilhas(raiz);

    assert.equal(violacoes.length, 1);
    assert.equal(violacoes[0].tabela, 'security_events');
    assert.match(violacoes[0].arquivo, /dump\.sql$/);
  });

  it('aprova quando o lockdown e a ultima palavra', () => {
    escrever([
      ['20261204100000_dump.sql', DUMP_ANTIGO('security_events')],
      ['20261208040000_relock.sql', LOCKDOWN],
    ]);

    assert.deepEqual(verificarTrilhas(raiz).violacoes, []);
  });

  it('ignora policy de escrita em tabela que nao e trilha', () => {
    escrever([
      ['20261204100000_outra.sql', DUMP_ANTIGO('tpm_executions')],
    ]);

    assert.deepEqual(verificarTrilhas(raiz).violacoes, []);
  });

  it('nao confunde DELETE/SELECT com escrita liberada', () => {
    escrever([
      ['20261204100000_leitura.sql', `
-- public.security_events | leitura
DROP POLICY IF EXISTS "Users can insert own log entries" ON public.security_events;
CREATE POLICY "Users can insert own log entries" ON public.security_events AS PERMISSIVE FOR SELECT TO authenticated USING (true);`],
    ]);

    assert.deepEqual(verificarTrilhas(raiz).violacoes, []);
  });

  it('cobre as seis trilhas de auditoria', () => {
    assert.equal(TRILHAS.length, 6);
  });
});
