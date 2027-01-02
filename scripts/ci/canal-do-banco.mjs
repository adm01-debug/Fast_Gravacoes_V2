#!/usr/bin/env node
/**
 * Canal do banco (`.github/workflows/aplicar-banco.yml`): aplica UMA migration por vez.
 *
 * O arquivo e o registro em `schema_migrations` vão num único envio à Management API, dentro da
 * mesma transação: erro em qualquer ponto não aplica nem registra nada.
 *
 * Uso:
 *   node scripts/ci/canal-do-banco.mjs travas   <arquivo.sql> <sha256> <saida.sql>
 *   node scripts/ci/canal-do-banco.mjs conferir <arquivo.sql>               (só leitura)
 *   node scripts/ci/canal-do-banco.mjs aplicar  <arquivo.sql> <saida.sql>
 */

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Produção oficial (AGENTS.md). O endereço usado sai do config.toml e precisa bater com este. */
export const PROJETO_OFICIAL = 'uoujzvpecohinketylud';

const NOME_VALIDO = /^(\d{14})_([a-z0-9_]+)\.sql$/;

export function partesDoNome(arquivo) {
  const m = NOME_VALIDO.exec(arquivo);
  if (!m) throw new Error(`nome fora do formato AAAAMMDDHHMMSS_nome.sql: ${arquivo}`);
  return { versao: m[1], nome: m[2] };
}

/** Quebra o SQL em lexemas, sem os comentários. Texto ou comentário sem fim é recusado. */
export function lexemas(sql) {
  const saida = [];
  const n = sql.length;
  let i = 0;
  const empurrar = (tipo, fim, miolo) => {
    saida.push({ tipo, inicio: i, fim, texto: sql.slice(i, fim), miolo });
    i = fim;
  };
  while (i < n) {
    const c = sql[i];
    const resto = () => sql.slice(i);
    if (/\s/.test(c)) {
      i++;
    } else if (c === '-' && sql[i + 1] === '-') {
      const fim = sql.indexOf('\n', i);
      i = fim === -1 ? n : fim + 1;
    } else if (c === '/' && sql[i + 1] === '*') {
      let nivel = 0;
      do {
        if (i >= n) throw new Error('comentário /* sem fim');
        if (sql.startsWith('/*', i)) { nivel++; i += 2; }
        else if (sql.startsWith('*/', i)) { nivel--; i += 2; }
        else i++;
      } while (nivel > 0);
    } else if (c === "'" || c === '"' || ((c === 'e' || c === 'E') && sql[i + 1] === "'")) {
      const comBarra = c === 'e' || c === 'E';
      const aspa = comBarra ? "'" : c;
      const abre = comBarra ? i + 2 : i + 1;
      let j = abre;
      for (;;) {
        if (j >= n) throw new Error('texto entre aspas sem fim');
        if (comBarra && sql[j] === '\\') j += 2;
        else if (sql[j] === aspa && sql[j + 1] === aspa) j += 2;
        else if (sql[j] === aspa) break;
        else j++;
      }
      empurrar(aspa === '"' ? 'nome' : 'texto', j + 1, sql.slice(abre, j).replaceAll(aspa + aspa, aspa));
    } else if (c === '$' && /^\$([\p{L}_][\p{L}\p{N}_]*)?\$/u.test(resto())) {
      const marca = /^\$[\p{L}\p{N}_]*\$/u.exec(resto())[0];
      const fecha = sql.indexOf(marca, i + marca.length);
      if (fecha === -1) throw new Error(`bloco ${marca} sem fim`);
      empurrar('texto', fecha + marca.length, sql.slice(i + marca.length, fecha));
    } else if (/[\p{L}_]/u.test(c)) {
      empurrar('palavra', i + /^[\p{L}_][\p{L}\p{N}_$]*/u.exec(resto())[0].length);
    } else {
      empurrar('sinal', i + 1);
    }
  }
  return saida;
}

const palavra = (l) => (l?.tipo === 'palavra' ? l.texto.toUpperCase() : l?.texto ?? '');

/** Comandos do nível de cima do arquivo (corpo de função é um lexema só, não se divide). */
function comandos(lista) {
  const saida = [[]];
  for (const l of lista) {
    saida.at(-1).push(l);
    if (l.texto === ';') saida.push([]);
  }
  return saida.filter((c) => c.some((l) => l.texto !== ';'));
}

const INICIO_DE_COMANDO = new Set(['', ';', 'BEGIN', 'THEN', 'ELSE', 'LOOP', 'ATOMIC']);

/**
 * Recusa o que apaga dado, em qualquer lugar fora de comentário — inclusive dentro de corpo de
 * função e de SQL montado em texto. `TRUNCATE` como nome de permissão ou evento de gatilho passa.
 */
function recusarDestrutivo(lista) {
  let emAlterTable = false;
  for (let k = 0; k < lista.length; k++) {
    const atual = palavra(lista[k]);
    const proximo = palavra(lista[k + 1]);
    if (atual === ';') emAlterTable = false;
    if (atual === 'ALTER' && (proximo === 'TABLE' || palavra(lista[k + 2]) === 'TABLE')) emAlterTable = true;
    if (atual === 'DROP') {
      const alvo = proximo === 'FOREIGN' ? palavra(lista[k + 2]) : proximo;
      if (['TABLE', 'SCHEMA', 'COLUMN'].includes(alvo)) throw new Error(`recusado: DROP ${alvo}`);
      // Em ALTER TABLE a palavra COLUMN é opcional.
      if (emAlterTable && !['CONSTRAINT', 'DEFAULT', 'NOT', 'EXPRESSION', 'IDENTITY'].includes(proximo)) {
        throw new Error('recusado: DROP COLUMN');
      }
    }
    if (atual === 'TRUNCATE' && INICIO_DE_COMANDO.has(palavra(lista[k - 1]))) {
      throw new Error('recusado: TRUNCATE');
    }
    const l = lista[k];
    if (l.tipo === 'texto' && !/^truncate$/i.test(l.miolo)) {
      let dentro;
      try {
        dentro = lexemas(l.miolo);
      } catch {
        // Prosa (apóstrofo solto): examina o texto cru, em vez de deixar passar.
        dentro = lexemas(l.miolo.replace(/['"$]/g, ' ').replace(/\/\*/g, ' '));
      }
      recusarDestrutivo(dentro);
    }
  }
}

function controleDeTransacao(comando) {
  const [a, b] = [palavra(comando[0]), palavra(comando[1])];
  if (['BEGIN', 'COMMIT', 'END', 'ROLLBACK', 'ABORT', 'SAVEPOINT', 'RELEASE'].includes(a)) return a;
  if ((a === 'START' || a === 'PREPARE') && b === 'TRANSACTION') return `${a} ${b}`;
  return null;
}

const parSimples = (comando) =>
  comando.slice(1).every((l) => l.texto === ';' || ['TRANSACTION', 'WORK'].includes(palavra(l)));

/** O texto único que vai ao banco: trava da versão, arquivo e registro, numa transação só. */
export function montar(original, arquivo) {
  const { versao, nome } = partesDoNome(arquivo);
  let sql = original.replace(/^\uFEFF/, '');
  const lista = lexemas(sql);
  recusarDestrutivo(lista);

  const todos = comandos(lista);
  if (todos.length === 0) throw new Error('arquivo sem comando');
  const primeiro = controleDeTransacao(todos[0]);
  const ultimo = controleDeTransacao(todos.at(-1));
  const abre = primeiro === 'BEGIN' || primeiro === 'START TRANSACTION';
  const fecha = ultimo === 'COMMIT' || ultimo === 'END';
  let miolo = todos;
  if (abre || fecha) {
    if (!(abre && fecha && todos.length > 2)) throw new Error('recusado: BEGIN/COMMIT sem o par de fora');
    const [ini, fim] = [todos[0], todos.at(-1)];
    const aberturaSimples = primeiro === 'BEGIN' ? parSimples(ini) : parSimples(ini.slice(1));
    if (!aberturaSimples || !parSimples(fim)) throw new Error('recusado: BEGIN/COMMIT com opções');
    sql =
      sql.slice(0, ini[0].inicio) +
      sql.slice(ini.at(-1).fim, fim[0].inicio) +
      sql.slice(fim.at(-1).fim);
    miolo = todos.slice(1, -1);
  }
  for (const comando of miolo) {
    const controle = controleDeTransacao(comando);
    // Um COMMIT no meio gravaria metade do arquivo.
    if (controle) throw new Error(`recusado: ${controle} no meio do arquivo`);
  }

  return [
    'begin;',
    `do $canal_do_banco$ begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '${versao}') then
    raise exception 'canal do banco: a versao ${versao} ja esta registrada';
  end if;
end $canal_do_banco$;`,
    sql.trim(),
    // Fecha o último comando: numa linha própria, para não cair dentro de um comentário "--".
    ';',
    `insert into supabase_migrations.schema_migrations (version, name) values ('${versao}', '${nome}');`,
    'commit;',
    '',
  ].join('\n');
}

export function projetoDoConfig(toml) {
  const ref = /^project_id\s*=\s*"([a-z0-9]+)"/m.exec(toml)?.[1];
  if (ref !== PROJETO_OFICIAL) {
    throw new Error(`project_id do supabase/config.toml (${ref ?? 'ausente'}) não é o projeto oficial`);
  }
  return ref;
}

/** Travas que não tocam no banco. Devolve o SQL montado. */
export function travas(arquivo, sha256, raiz = '.') {
  const { versao } = partesDoNome(arquivo);
  const pasta = join(raiz, 'supabase', 'migrations');
  const bytes = readFileSync(join(pasta, arquivo));
  const real = createHash('sha256').update(bytes).digest('hex');
  if (real !== sha256) throw new Error(`sha256 não confere: o arquivo tem ${real}`);
  const mesmos = readdirSync(pasta).filter((f) => f.startsWith(`${versao}_`));
  if (mesmos.length !== 1) throw new Error(`versão ${versao} repetida: ${mesmos.join(', ')}`);
  projetoDoConfig(readFileSync(join(raiz, 'supabase', 'config.toml'), 'utf8'));
  return montar(bytes.toString('utf8'), arquivo);
}

/** Um envio à Management API. O log é público: só a primeira linha do erro, sem DETAIL. */
export async function consultar(query, { ref, token, fetch: enviar = fetch }) {
  const resposta = await enviar(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const corpo = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const motivo = String(corpo?.message ?? '').split(/\n|DETAIL:/)[0].slice(0, 300);
    throw new Error(`Management API HTTP ${resposta.status}: ${motivo}`);
  }
  if (!Array.isArray(corpo)) throw new Error(`Management API HTTP ${resposta.status}: resposta ilegível`);
  return corpo;
}

export async function lerRegistro(arquivo, acesso) {
  const { versao } = partesDoNome(arquivo);
  const [linha] = await consultar(
    `select count(*)::int as total, count(*) filter (where version = '${versao}')::int as ja from supabase_migrations.schema_migrations`,
    acesso,
  );
  if (!Number.isInteger(linha?.total) || !Number.isInteger(linha?.ja)) {
    throw new Error('não consegui ler o registro');
  }
  return { versao, total: linha.total, registrada: linha.ja > 0 };
}

export async function conferir(arquivo, acesso) {
  const registro = await lerRegistro(arquivo, acesso);
  if (registro.registrada) {
    throw new Error(`a versão ${registro.versao} já está registrada no banco; não reaplique`);
  }
  return registro;
}

export async function aplicar(arquivo, sqlMontado, acesso) {
  await conferir(arquivo, acesso);
  try {
    await consultar(sqlMontado, acesso);
  } catch (erro) {
    // Resposta perdida não prova nada: quem diz o que aconteceu é o registro.
    const estado = await lerRegistro(arquivo, acesso).then(
      (r) =>
        r.registrada
          ? 'a versão ESTÁ registrada: o arquivo entrou'
          : 'a versão não está registrada: nada foi gravado até agora (rode "conferir" antes de repetir)',
      () => 'não consegui ler o registro: resultado DESCONHECIDO, rode "conferir"',
    );
    throw new Error(`${erro.message} — ${estado}`);
  }
  const depois = await lerRegistro(arquivo, acesso);
  if (!depois.registrada) throw new Error('o banco respondeu sucesso, mas a versão não aparece no registro');
  return depois;
}

async function principal([comando, arquivo, a, b]) {
  if (comando === 'travas') {
    writeFileSync(b, travas(arquivo, a));
    console.log(`travas do arquivo OK: ${arquivo}`);
    return;
  }
  if (comando !== 'conferir' && comando !== 'aplicar') throw new Error(`comando desconhecido: ${comando}`);
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw new Error('SUPABASE_ACCESS_TOKEN ausente');
  const acesso = { ref: projetoDoConfig(readFileSync('supabase/config.toml', 'utf8')), token };
  const r =
    comando === 'conferir'
      ? await conferir(arquivo, acesso)
      : await aplicar(arquivo, readFileSync(a, 'utf8'), acesso);
  console.log(
    comando === 'conferir'
      ? `versão ${r.versao} livre; ${r.total} versões registradas. Nada foi escrito.`
      : `versão ${r.versao} aplicada e registrada; ${r.total} versões registradas.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal(process.argv.slice(2)).catch((erro) => {
    console.error(`::error::${erro.message}`);
    process.exit(1);
  });
}
