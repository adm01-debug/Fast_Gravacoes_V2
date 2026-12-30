import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MIGRACOES = join(process.cwd(), 'supabase', 'migrations');
const ler = (nome: string) => readFileSync(join(MIGRACOES, nome), 'utf8');
const semComentario = (sql: string) => sql.replace(/^\s*--.*$/gm, '');

/**
 * AT.50: o pg_net apaga o pedido (e a URL) de `net.http_request_queue` ao envia-lo, entao a
 * resposta em `net._http_response` fica sem dono e o monitor de rotinas nao ve 401/500. O
 * vinculo "pedido -> funcao" e gravado ao enfileirar, em `app_private.cron_http_pedidos`.
 * O comportamento foi provado em Postgres com pg_net; aqui ficam as travas do texto.
 */
describe('AT.50 - vinculo do pedido das rotinas', () => {
  const at50 = semComentario(
    ler('20261231215000_at50_vinculo_do_pedido_das_rotinas.sql')
  );

  it('o enfileirador recebe os mesmos parametros do net.http_post', () => {
    const inicio = at50.indexOf('FUNCTION app_private.enfileirar_cron(');
    const assinatura = at50.slice(inicio, at50.indexOf('RETURNS', inicio));
    for (const p of [
      'url text',
      'body jsonb',
      'params jsonb',
      'headers jsonb',
      'timeout_milliseconds integer',
    ]) {
      expect(assinatura).toContain(p);
    }
  });

  it('na rotina muda so o nome da chamada: corpo, cabecalho e tempo limite passam intactos', () => {
    expect(at50).toContain(
      "replace(v_job.command, 'net.http_post(', 'app_private.enfileirar_cron(')"
    );
    expect(at50).not.toMatch(/regexp_replace\(\s*v_job\.command/);
    expect(at50).not.toMatch(/cron\.(un)?schedule\(/);
  });

  it('confere cada comando novo antes de gravar', () => {
    expect(at50.indexOf("EXECUTE 'EXPLAIN '")).toBeGreaterThan(-1);
    expect(at50.indexOf("EXECUTE 'EXPLAIN '")).toBeLessThan(
      at50.indexOf('cron.alter_job(')
    );
  });

  it('os dois monitores leem o vinculo e nao dependem da fila', () => {
    expect(
      at50.match(/LEFT JOIN app_private\.cron_http_pedidos/g)
    ).toHaveLength(2);
    expect(at50.match(/(LEFT )?JOIN net\.http_request_queue/g)).toEqual([
      'LEFT JOIN net.http_request_queue',
      'LEFT JOIN net.http_request_queue',
    ]);
    expect(at50.match(/nome_da_funcao_no_comando\(c\.command\)/g)).toHaveLength(
      2
    );
  });

  it('o historico da saude das rotinas continua guardado (20261231210000)', () => {
    expect(at50).not.toMatch(/DELETE FROM public\.cron_health_history/i);
  });

  it('nenhum segredo entra no arquivo', () => {
    expect(at50).not.toMatch(/bearer [a-z0-9]|eyJ[A-Za-z0-9]/i);
  });

  it('a versao antiga nao altera rotina nenhuma', () => {
    expect(
      semComentario(
        ler('20261219220000_at50_rotulo_da_funcao_no_enfileiramento.sql')
      )
    ).not.toMatch(/alter_job|enfileirar_cron/);
  });
});

describe('A.20.97 - exec_sql so para o servico', () => {
  const sql = semComentario(
    ler('20261223210000_a2097_exec_sql_sem_authenticated.sql')
  );

  it('procura a funcao pela assinatura, que nao traz o nome do argumento', () => {
    expect(sql).toContain(
      "to_regprocedure('public.exec_sql(text)') IS NOT NULL"
    );
    expect(sql).not.toContain('pg_get_function_identity_arguments');
  });
});
