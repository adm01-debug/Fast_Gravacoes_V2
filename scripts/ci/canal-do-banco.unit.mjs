import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  PROJETO_OFICIAL,
  aplicar,
  montar,
  partesDoNome,
  projetoDoConfig,
  travas,
} from './canal-do-banco.mjs';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
const ARQUIVO = '20990101000000_exemplo.sql';
const REGISTRO =
  "insert into supabase_migrations.schema_migrations (version, name) values ('20990101000000', 'exemplo');";
const FUNCAO =
  'create function f() returns void language plpgsql as $function$\nbegin\n  perform 1;\nend;\n$function$';

/** O que fica entre a trava da versão e o registro. */
const miolo = (sql) =>
  montar(sql, ARQUIVO).split('end $canal_do_banco$;\n')[1].split(`\n;\n${REGISTRO}`)[0];

test('fecha o último comando: $function$ sem ";", ";" e comentário no fim', () => {
  for (const sql of [FUNCAO, 'select 1;', 'select 1 -- sem ponto e vírgula']) {
    const montado = montar(sql, ARQUIVO);
    assert.ok(montado.startsWith('begin;\n'));
    assert.ok(montado.endsWith(`${sql}\n;\n${REGISTRO}\ncommit;\n`), montado);
  }
});

test('tira o par de fora, em maiúsculas e minúsculas, e preserva o resto', () => {
  assert.equal(miolo('-- a\nBEGIN;\nselect 1;\nCOMMIT;\n-- b'), '-- a\n\nselect 1;\n\n-- b');
  assert.equal(miolo('begin transaction;\nselect 1;\ncommit;'), 'select 1;');
  assert.equal(miolo('start transaction;\nselect 1;\nend;'), 'select 1;');
});

test('BEGIN dentro de corpo de função, texto ou comentário não conta', () => {
  const sql = `${FUNCAO};\ndo $$ begin null; end $$;\n/* commit; */\nselect 'rollback;';`;
  assert.equal(miolo(sql), sql);
});

test('controle de transação fora do par é recusado', () => {
  for (const sql of [
    'select 1;\ncommit;',
    'begin;\nselect 1;',
    'begin;\nselect 1;\ncommit;\nselect 2;',
    'begin;\nselect 1;\ncommit;\nbegin;\nselect 2;\ncommit;',
    'select 1;\nrollback;\nselect 2;',
    'begin isolation level serializable;\nselect 1;\ncommit;',
    "select 'sem fim",
    '/* sem fim',
  ]) {
    assert.throws(() => montar(sql, ARQUIVO), undefined, sql);
  }
});

test('recusa o que apaga tabela, schema, coluna ou dados, fora de comentário', () => {
  for (const sql of [
    'drop table public.a;',
    'DROP FOREIGN TABLE a;',
    'drop schema x cascade;',
    'alter table a drop column b;',
    'alter table if exists public.a drop b;',
    'truncate public.a;',
    'select 1; TRUNCATE TABLE a;',
    'do $$ begin truncate a; end $$;',
    "do $$ begin execute format('drop table %I', 'a'); end $$;",
    "do $$ begin execute 'TRUNCATE ' || 'a'; end $$;",
  ]) {
    assert.throws(() => montar(sql, ARQUIVO), /recusado/, sql);
  }
});

test('permissão, gatilho, comentário e outros DROP passam', () => {
  for (const sql of [
    'revoke insert, truncate, trigger on public.a from anon;',
    'revoke truncate on table public.a from anon;',
    "select unnest(array['INSERT', 'TRUNCATE']);",
    'create trigger t before truncate on a for each statement execute function f();',
    '-- drop table a\n/* truncate a */\nselect 1;',
    'do $$ begin\n  -- drop column b\n  null;\nend $$;',
    'alter table a drop constraint c, alter column d drop not null, alter column e drop default;',
    'drop trigger if exists t on a; drop function if exists f(); drop policy p on a;',
  ]) {
    assert.doesNotThrow(() => montar(sql, ARQUIVO), sql);
  }
});

test('nome, sha256 e projeto', () => {
  for (const nome of ['../20990101000000_a.sql', '2099_a.sql', '20990101000000_A.sql', "20990101000000_a'.sql"]) {
    assert.throws(() => partesDoNome(nome), /formato/);
  }
  const arquivo = '20270101090000_e469_tecnicas_e_formula_de_tinta.sql';
  const sha = createHash('sha256').update(readFileSync(`${RAIZ}/supabase/migrations/${arquivo}`)).digest('hex');
  assert.ok(travas(arquivo, sha, RAIZ).includes("values ('20270101090000'"));
  assert.throws(() => travas(arquivo, '0'.repeat(64), RAIZ), /sha256 não confere/);
  assert.equal(projetoDoConfig(readFileSync(`${RAIZ}/supabase/config.toml`, 'utf8')), PROJETO_OFICIAL);
  assert.throws(() => projetoDoConfig('project_id = "outro"'), /oficial/);
});

test('versão já registrada não envia nada; resposta perdida não vira sucesso', async () => {
  const enviados = [];
  const banco = (linha, falha) => ({
    ref: 'x',
    token: 't',
    fetch: async (_url, { body }) => {
      const { query } = JSON.parse(body);
      enviados.push(query);
      if (falha && query === 'SQL') return { ok: false, status: 544, json: async () => null };
      return { ok: true, status: 201, json: async () => [linha] };
    },
  });
  await assert.rejects(aplicar(ARQUIVO, 'SQL', banco({ total: 2, ja: 1 })), /já está registrada/);
  assert.ok(!enviados.includes('SQL'));
  await assert.rejects(aplicar(ARQUIVO, 'SQL', banco({ total: 2, ja: 0 }, true)), /nada foi gravado/);
  await assert.rejects(aplicar(ARQUIVO, 'SQL', banco({ total: 2, ja: 0 })), /não aparece no registro/);
});

test('as 18 pendentes de 01/01/2027 passam pelo montador, em ordem', () => {
  const versoes = [
    '20261230150000', '20261230200000', '20261231100000', '20261231100500', '20261231140000',
    '20261231230000', '20261231234500', '20261231235600', '20261231235700', '20261231240000',
    '20261231241000', '20261231242000', '20261231248000', '20261231249000', '20261231250000',
    '20261231251000', '20261231270000', '20270101090000',
  ];
  const todos = readdirSync(`${RAIZ}/supabase/migrations`).sort();
  for (const versao of versoes) {
    const arquivo = todos.find((f) => f.startsWith(`${versao}_`));
    assert.doesNotThrow(() => montar(readFileSync(`${RAIZ}/supabase/migrations/${arquivo}`, 'utf8'), arquivo), arquivo);
  }
});
