#!/usr/bin/env node
// Monta o SQL de UMA migration para o canal do banco (aplicar-banco.yml).
//
// A Management API executa o SQL que recebe; o registro em schema_migrations
// precisa entrar na MESMA transação do arquivo, senão o banco e o histórico
// divergem. Este módulo tira o par BEGIN;/COMMIT; do próprio arquivo e devolve
// um único texto já embrulhado. O fechamento de um corpo de função
// ($$ ... $$) não conta como "COMMIT;" — só o que está fora de dólar-quote,
// string e comentário.
//
// Uso:   node scripts/ci/canal-do-banco.mjs <arquivo.sql> <versao> <nome>
// Saída: o SQL pronto em stdout; diagnóstico em stderr; código 2 quando recusa.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

/** Tokens SQL fora de comentário e string; devolve os marcadores de interesse. */
export function mapTopLevel(sql) {
  const tokens = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    // comentário de linha
    if (c === '-' && sql[i + 1] === '-') {
      const fim = sql.indexOf('\n', i);
      i = fim === -1 ? n : fim + 1;
      continue;
    }
    // comentário de bloco (aninhado, como o Postgres aceita)
    if (c === '/' && sql[i + 1] === '*') {
      let nivel = 0;
      while (i < n) {
        if (sql[i] === '/' && sql[i + 1] === '*') {
          nivel++;
          i += 2;
          continue;
        }
        if (sql[i] === '*' && sql[i + 1] === '/') {
          nivel--;
          i += 2;
          if (nivel === 0) break;
          continue;
        }
        i++;
      }
      continue;
    }
    // string simples com escape por duplicação ('') ou E'...\'
    if (c === "'" || ((c === 'e' || c === 'E') && sql[i + 1] === "'")) {
      const comEscape = c !== "'";
      i += comEscape ? 2 : 1;
      while (i < n) {
        if (comEscape && sql[i] === '\\') {
          i += 2;
          continue;
        }
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    // aspa dupla: identificador
    if (c === '"') {
      i++;
      while (i < n) {
        if (sql[i] === '"' && sql[i + 1] === '"') {
          i += 2;
          continue;
        }
        if (sql[i] === '"') {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    // dólar-quote: $tag$ ... $tag$
    if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i));
      if (m) {
        const tag = m[0];
        const fim = sql.indexOf(tag, i + tag.length);
        i = fim === -1 ? n : fim + tag.length;
        continue;
      }
    }
    // palavra: guarda posição para as travas
    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(sql[j])) j++;
      const palavra = sql.slice(i, j).toUpperCase();
      tokens.push({ palavra, inicio: i, fim: j });
      i = j;
      continue;
    }
    if (c === ';') tokens.push({ palavra: ';', inicio: i, fim: i + 1 });
    i++;
  }
  return tokens;
}

/** Versão e nome do registro em schema_migrations a partir do nome do arquivo. */
export function versaoDoArquivo(arquivo) {
  const m = /^(\d{14})_[a-z0-9_]+\.sql$/.exec(arquivo);
  return m ? { versao: m[1], nome: arquivo.slice(15, -4) } : null;
}

function escapar(texto) {
  return texto.replace(/'/g, "''");
}

/**
 * Devolve o SQL pronto para a Management API. Recusa (throw) o que não é
 * migration aplicável por este canal.
 */
export function montar(sqlOriginal, { arquivo, versao, nome }) {
  const info = versaoDoArquivo(arquivo);
  if (!info) throw new Error(`arquivo fora do padrão AAAAAMMDDHHMMSS_nome.sql: ${arquivo}`);
  if (info.versao !== String(versao)) throw new Error(`versão ${versao} não bate com ${info.versao}`);
  if (nome && nome !== info.nome) throw new Error(`nome ${nome} não bate com ${info.nome}`);

  let sql = sqlOriginal;
  const tokens = mapTopLevel(sql);
  if (sql.charCodeAt(0) === 0xfeff) sql = sql.slice(1);

  const ehAbertura = (t) =>
    (t.palavra === 'BEGIN' || t.palavra === 'START') && sql.slice(0, t.inicio).trim() === '';
  const abertura = tokens.find(ehAbertura);
  if (abertura) {
    // o BEGIN/START de abertura precisa fechar no primeiro ';' do arquivo
    const pontoEVirgula = tokens.find((t) => t.palavra === ';' && t.inicio > abertura.inicio);
    if (!pontoEVirgula) throw new Error('BEGIN sem ; de fechamento');
    const entre = tokens.filter(
      (t) => t.inicio > abertura.inicio && t.inicio < pontoEVirgula.inicio && t.palavra !== ';'
    );
    if (entre.length > 0) throw new Error('BEGIN com coisa antes do ; — arquivo ambíguo');
    const depois = tokens.filter((t) => t.inicio >= pontoEVirgula.fim && t.palavra !== ';');
    const ultimo = [...depois].reverse().find((t) => t.palavra === 'COMMIT' || t.palavra === 'END');
    if (!ultimo) throw new Error('BEGIN sem COMMIT/END correspondente');
    const semiesDepois = tokens.filter((t) => t.palavra === ';' && t.inicio > ultimo.inicio);
    if (depois.some((t) => t.inicio > ultimo.inicio) || semiesDepois.length > 1) {
      throw new Error('COMMIT/END não é a última instrução do arquivo — tirar o par à mão');
    }
    const fimDoFecho = semiesDepois.length === 1 ? semiesDepois[0].fim : ultimo.fim;
    const meio = sql.slice(pontoEVirgula.fim, ultimo.inicio);
    sql = (meio.trim() + sql.slice(fimDoFecho)).trim();
  }
  // travas de segurança: o canal não é lugar de destruição
  const corpo = sql.length + 1;
  const travas = [
    { re: /\bDROP\s+TABLE\b/i, motivo: 'DROP TABLE' },
    { re: /\bTRUNCATE\b/i, motivo: 'TRUNCATE' },
  ];
  for (const t of travas) {
    // procura só fora de comentário/string, usando os tokens
    if (t.re.source.includes('TABLE')) {
      const p = mapTopLevel(sql).filter((x) => x.palavra !== ';').map((x) => x.palavra);
      for (let k = 0; k < p.length - 1; k++) if (p[k] === 'DROP' && p[k + 1] === 'TABLE') throw new Error(`recusado: ${t.motivo}`);
      for (const x of p) if (x === 'TRUNCATE') throw new Error('recusado: TRUNCATE');
    }
  }
  if (/\bDROP\s+SCHEMA\b/i.test(sql)) {
    const p = mapTopLevel(sql).filter((x) => x.palavra !== ';').map((x) => x.palavra);
    for (let k = 0; k < p.length - 1; k++) if (p[k] === 'DROP' && p[k + 1] === 'SCHEMA') throw new Error('recusado: DROP SCHEMA');
  }

  const registro = `insert into supabase_migrations.schema_migrations (version, name) values ('${escapar(String(versao))}', '${escapar(info.nome)}') on conflict (version) do nothing;`;
  return `begin;\n${sql.trim()}\n${registro}\ncommit;\n`;
}

/** sha256 do arquivo como está na main, para a trava do workflow. */
export function sha256(texto) {
  return createHash('sha256').update(Buffer.from(texto, 'utf8')).digest('hex');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [arquivo, versao, nome] = process.argv.slice(2);
  if (!arquivo) {
    console.error('uso: node scripts/ci/canal-do-banco.mjs <arquivo.sql> <versao> [nome]');
    process.exit(64);
  }
  try {
    const texto = readFileSync(arquivo, 'utf8');
    process.stdout.write(montar(texto, { arquivo: arquivo.split('/').pop(), versao, nome }));
  } catch (erro) {
    console.error(`recusado: ${erro.message}`);
    process.exit(2);
  }
}