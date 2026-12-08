import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * BD-12 — as seis trilhas de auditoria só podem aceitar escrita do servidor.
 *
 * O lockdown já foi feito duas vezes e voltou atrás: uma migration gerada a
 * partir de um dump antigo recriou a policy `Users can insert own log entries`
 * em todas as tabelas, permitindo que qualquer usuário logado forjasse linha
 * de auditoria (inclusive com user_id NULL). O banco só mostra o estado final;
 * este gate evita que a regressão volte por um dump desatualizado.
 *
 * Reprova quando o estado FINAL (replay das migrations em ordem de nome) deixa
 * uma policy INSERT/ALL para usuário final em qualquer uma das trilhas.
 */
export const TRILHAS = [
  'security_events',
  'login_audit',
  'geo_blocking_logs',
  'query_telemetry',
  'rate_limit_logs',
  'tpm_notification_logs',
];

export const POLITICAS_DE_ESCRITA = [
  'Users can insert own log entries',
  'Users can insert own security events',
];

const MIGRATIONS_REL = 'supabase/migrations';

const LITERAL = /\b(CREATE|DROP)\s+POLICY\s+(?:IF\s+EXISTS\s+)?["']([^"']+)["']\s+ON\s+(?:public\.)?["']?(\w+)["']?/i;

/** Nomes listados em `x text[] := ARRAY[...]` do bloco DO. */
function tabelasDoArray(texto) {
  const bloco = /tabelas\s+text\[\]\s*:=\s*ARRAY\[([\s\S]*?)\]/i.exec(texto);
  if (!bloco) return [];
  return [...bloco[1].matchAll(/["'](\w+)["']/g)].map((m) => m[1]);
}

/**
 * Aplica as migrations em ordem e devolve a policy de escrita que sobrou em
 * cada trilha. Só considera as policies conhecidas de escrita (as listadas em
 * POLITICAS_DE_ESCRITA) — as demais são assunto de outra auditoria.
 */
export function verificarTrilhas(raiz = process.cwd()) {
  const dir = path.join(raiz, MIGRATIONS_REL);
  const arquivos = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
    : [];

  /** tabela -> política -> { acao, arquivo, linha } */
  const estado = new Map();
  const registrar = (tabela, politica, acao, arquivo, linha) => {
    if (!TRILHAS.includes(tabela)) return;
    if (!estado.has(tabela)) estado.set(tabela, new Map());
    estado.get(tabela).set(politica, { acao, arquivo, linha });
  };

  for (const arquivo of arquivos) {
    const texto = fs.readFileSync(path.join(dir, arquivo), 'utf8');
    const linhas = texto.split('\n');

    linhas.forEach((conteudo, indice) => {
      const achado = LITERAL.exec(conteudo);
      if (!achado) return;
      const [, acao, politica, tabela] = achado;
      if (!POLITICAS_DE_ESCRITA.includes(politica)) return;
      if (acao.toUpperCase() === 'CREATE') {
        // CREATE sem FOR explícito vale para todos os comandos, INSERT incluso.
        const comando = /\bFOR\s+(INSERT|ALL|SELECT|UPDATE|DELETE)\b/i.exec(conteudo)?.[1] ?? 'ALL';
        if (!/^(INSERT|ALL)$/i.test(comando)) return;
        registrar(tabela, politica, 'create', arquivo, indice + 1);
      } else {
        registrar(tabela, politica, 'drop', arquivo, indice + 1);
      }
    });

    // DROP dinâmico dentro de um DO que percorre a lista. O nome da policy pode
    // vir como parâmetro (`%L`) ou literal — as duas formas valem para todas as
    // trilhas listadas no array.
    const dropDinamico = /EXECUTE\s+format\(\s*'DROP\s+POLICY\s+IF\s+EXISTS\s+(%L|["'][^"']+["'])\s+ON\s+public\.%I'/i.exec(texto);
    if (dropDinamico) {
      const alvo = dropDinamico[1];
      const politicas = alvo === '%L'
        ? POLITICAS_DE_ESCRITA
        : POLITICAS_DE_ESCRITA.filter((nome) => nome === alvo.slice(1, -1));
      for (const tabela of tabelasDoArray(texto)) {
        for (const politica of politicas) {
          registrar(tabela, politica, 'drop', arquivo, 0);
        }
      }
    }
  }

  const violacoes = [];
  for (const tabela of TRILHAS) {
    for (const [politica, { acao, arquivo, linha }] of estado.get(tabela) ?? []) {
      if (acao === 'create') violacoes.push({ tabela, politica, arquivo, linha });
    }
  }

  return { migrations: arquivos.length, trilhas: TRILHAS, violacoes };
}

const executadoDiretamente =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoDiretamente) {
  const { migrations, trilhas, violacoes } = verificarTrilhas();

  if (violacoes.length === 0) {
    console.log(`# Trilhas OK: ${trilhas.length} tabelas de auditoria, ${migrations} migrations, escrita so do servidor.`);
    process.exit(0);
  }

  console.error('\n# Trilha de auditoria aceitando escrita de usuario final:');
  for (const v of violacoes) {
    console.error(`  ${v.tabela} -> "${v.politica}" recriada em ${v.arquivo}:${v.linha}`);
  }
  console.error('# Feche com DROP POLICY em migration nova (ver 20261208040000_bd12_relock_trilhas.sql).');
  process.exit(1);
}
