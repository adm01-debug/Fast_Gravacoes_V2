import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = process.cwd();
const MIGRACOES = join(RAIZ, 'supabase', 'migrations');
const R8 = join(MIGRACOES, '20261205141000_r8_cron_http_failure.sql');
const ROTULO = join(MIGRACOES, '20261219220000_at50_rotulo_da_funcao_no_enfileiramento.sql');

/**
 * AT.50: o pg_net apaga o pedido de `net.http_request_queue` ao processa-lo,
 * entao a resposta em `net._http_response` fica sem URL e o monitor de cron
 * volta a ficar cego a 401/500 das edge functions. A garantia aqui e que a
 * funcao seja identificada pelo rotulo gravado no corpo do pedido, com a fila
 * apenas como caminho antigo.
 */
describe('AT.50 - rotulo da funcao no pedido do cron', () => {
  const r8 = readFileSync(R8, 'utf8');
  const rotulo = readFileSync(ROTULO, 'utf8');

  it('identifica a funcao pelo corpo antes de olhar a fila', () => {
    expect(r8).toContain('app_private.funcao_rotulada_no_corpo');
    // Nenhum dos dois corpos de monitoracao pode voltar a casar so pela fila.
    const porFila = r8.match(/GROUP BY app_private\.nome_da_funcao_na_url\(q\.url\)/g) ?? [];
    expect(porFila).toHaveLength(0);
    const leituras = r8.match(/COALESCE\(app_private\.funcao_rotulada_no_corpo\(r\.content\)/g) ?? [];
    expect(leituras.length).toBeGreaterThanOrEqual(2); // get_ e snapshot_cron_health
  });

  it('nao faz INNER JOIN com a fila que o pg_net apaga', () => {
    const joins = r8.match(/(LEFT )?JOIN net\.http_request_queue/g) ?? [];
    expect(joins.length).toBeGreaterThanOrEqual(2);
    expect(joins.every((j) => j.startsWith('LEFT JOIN'))).toBe(true);
  });

  it('rotula o pedido no unico caminho de enfileiramento', () => {
    expect(r8).toContain('create or replace function app_private.enfileirar_cron(url text, headers jsonb)');
    expect(r8).toContain("'_cron_funcao', app_private.nome_da_funcao_na_url(enfileirar_cron.url)");
    // Parametros nomeados iguais aos de net.http_post: os comandos de cron ja
    // gravados chamam `url := ...`/`headers := ...` e sao reescritos so no nome.
    expect(r8).toContain('url := enfileirar_cron.url');
  });

  it('o corpo estranho nao derruba a monitoracao', () => {
    expect(r8).toContain("left(btrim(p_corpo), 1) = '{'");
    expect(r8).toContain("jsonb_typeof(p_corpo::jsonb) = 'object'");
  });

  it('troca o comando das rotinas existentes sem apagar nada', () => {
    expect(rotulo).toContain('cron.alter_job');
    expect(rotulo).toContain('app_private.enfileirar_cron(url :=');
    expect(rotulo).not.toMatch(/cron\.unschedule|cron\.schedule/);
    expect(rotulo).not.toMatch(/DELETE\s+FROM/i);
    // Falha de seguranca: nunca gravar segredo literal no comando.
    expect(rotulo).not.toMatch(/service_role|bearer [a-z0-9]/i);
  });
});
