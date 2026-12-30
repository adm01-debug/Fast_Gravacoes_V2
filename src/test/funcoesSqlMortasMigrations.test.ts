/**
 * Trava a remocao das rotinas SQL mortas expostas a visitante sem login
 * (supabase/migrations/20261206110100_remover_funcoes_sql_mortas.sql).
 *
 * O defeito: em Postgres, CREATE FUNCTION concede EXECUTE a PUBLIC por padrao,
 * e PUBLIC inclui `anon`. Quatro funcoes de public nasceram antes de
 * 20260905120000_revoke_exec_sql_public_access.sql (que so fechou o padrao para
 * funcoes FUTURAS) e ficaram chamaveis por /rest/v1/rpc/<nome> com a anon key.
 * Tres delas tem corpo vazio e nenhum chamador — foram apagadas; a quarta
 * (packaging_task_sla_status) tem calculo de SLA real e sem chamador, e por isso
 * so teve o acesso revogado, sem apagar a logica.
 *
 * "Ultima definicao por ordem de nome de arquivo" NAO serve de trava:
 * .github/workflows/deploy.yml usa `supabase db push --include-all` porque este
 * repo tem migration mergeada fora de ordem cronologica. Uma migration com
 * timestamp ANTERIOR ao deste fix, adicionada depois, e aplicada em producao
 * depois dele. Por isso a trava e sobre TODOS os arquivos: nenhuma migration,
 * em lugar nenhum, pode recriar as funcoes removidas nem conceder EXECUTE
 * dessas quatro a PUBLIC/anon/authenticated. A unica isencao e o trecho
 * historico ja aplicado em producao, fixado por hash — e esses arquivos nunca
 * rodam de novo, porque `db push` so aplica migration ainda nao aplicada.
 */
import { describe, it, expect } from 'vitest';
import { createHash } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

/** Corpo vazio, zero chamadores: apagadas. Assinatura completa, como no DROP. */
const FUNCOES_REMOVIDAS: ReadonlyArray<{ nome: string; assinatura: string }> = [
  { nome: 'check_tpm_schedules_notifications', assinatura: '' },
  { nome: 'process_tpm_notifications_cron', assinatura: '' },
  { nome: 'refresh_operator_rankings', assinatura: 'text' },
];

/** Tem corpo util e nenhum chamador: fica no banco, mas sem acesso de fora. */
const FUNCAO_SO_REVOGADA = 'packaging_task_sla_status';

/** Roles de API que nao podem executar nenhuma das quatro. */
const ROLES_PROIBIDOS = ['public', 'anon', 'authenticated'];

const NOMES_VIGIADOS = [...FUNCOES_REMOVIDAS.map((f) => f.nome), FUNCAO_SO_REVOGADA];

/**
 * Trechos historicos aceitos: ja aplicados em producao e revertidos por este
 * fix (forward-only). A isencao e do TRECHO, nao do arquivo — vale so para
 * este nome, neste arquivo, com exatamente este texto (sha256). Acrescentar um
 * CREATE/GRANT novo ao fim de um desses arquivos nao herda a isencao.
 */
const CRIACOES_HISTORICAS = new Map<string, string>([
  [
    '20260508122318_797edf3a-9df1-4d89-8f4c-810e58064bdc.sql:check_tpm_schedules_notifications',
    '4ba1f30a5bacdd00d413d2042f58c09fe4b22218eefa76a1d89d43543f3bcf62',
  ],
  [
    '20260508124651_5ec6ef68-3737-4ae7-96d1-9d246f5fc9d6.sql:process_tpm_notifications_cron',
    '0765057167b4ae0f57716fd85f0a1ccf6e82f64fc136d28c2a807a9a7196935e',
  ],
  [
    '20260512174926_9fee57af-9530-4437-9d86-70fd070cc87e.sql:refresh_operator_rankings',
    '4ba1f30a5bacdd00d413d2042f58c09fe4b22218eefa76a1d89d43543f3bcf62',
  ],
]);

/**
 * Reimplementacao POSTERIOR ao fix, aceita de proposito.
 *
 * `refresh_operator_rankings(text)` estava morta quando 20261206110100 a
 * apagou (corpo `BEGIN END;`), mas a etapa N36
 * (20261206180000_n36_ranking_operador_de_verdade.sql) a implementou de
 * verdade depois: calcula producao/qualidade/eficiencia e e agendada em tres
 * jobs de pg_cron. O Ranking do operador depende dela — proibir a recriacao
 * deixaria `operator_rankings` vazio para sempre.
 *
 * A exposicao que motivou o DROP continua fechada, por dois motivos
 * independentes: (1) o DROP de 20261206110100 mata o grant herdado a PUBLIC
 * (vindo do CREATE de 2026-05, anterior ao hardening) e a recriacao de
 * 20261206180000 nasce sob o `ALTER DEFAULT PRIVILEGES ... REVOKE EXECUTE ON
 * FUNCTIONS FROM PUBLIC/anon/authenticated` de 20260905120000; (2) o nome
 * segue em NOMES_VIGIADOS, entao a trava de GRANT abaixo continua valendo —
 * nenhuma migration pode conceder EXECUTE dela a PUBLIC/anon/authenticated.
 *
 * Isencao do TRECHO, fixada por hash do corpo normalizado: se alguem trocar a
 * implementacao por um placeholder vazio de novo, a chave deixa de casar e o
 * teste volta a acusar.
 */
const REIMPLEMENTACOES_POSTERIORES = new Map<string, string>([
  [
    '20261206180000_n36_ranking_operador_de_verdade.sql:refresh_operator_rankings',
    '73f28e245f91942de364310ca52d9c4ec15e4b7e911838e2e0bb3e4026d9a76a',
  ],
]);

/** Mesma regra para os GRANT explicitos que o fix reverte. */
const GRANTS_HISTORICOS = new Map<string, string>([
  [
    '20260512213230_3372d43f-d27b-4c27-97eb-766465a5b053.sql:refresh_operator_rankings',
    '08d6fee9eaffa1c262dfc2960013e71666530799e1462cc425c8e80d56cb6322',
  ],
  [
    '20260723150259_923812ba-b026-4f9e-b063-588d1a82aac0.sql:packaging_task_sla_status',
    '0e7c4e6ef2d65d1559e16883699d16d5ea54d8c1942a2883148365b9c37b55dd',
  ],
]);

function read(file: string): string {
  return (
    readFileSync(path.join(migrationsDir, file), 'utf8')
      // Comentario fora: um `-- GRANT EXECUTE` em texto explicativo nao e codigo.
      .replace(/--[^\n]*/g, '')
      // Em Postgres literal e aspa simples, logo aspa dupla so cerca
      // identificador: sem isso `public."refresh_operator_rankings"` escaparia.
      .replace(/"([a-z_][a-z0-9_]*)"/gi, '$1')
  );
}

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/** Espacos colapsados: a trava e sobre o codigo, nao sobre a indentacao. */
function normaliza(statement: string): string {
  return statement.replace(/\s+/g, ' ').trim();
}

interface Trecho {
  nome: string;
  file: string;
  texto: string;
}

function trechoKey(t: Trecho): string {
  return `${t.file}:${t.nome}`;
}

function isHistorico(t: Trecho, pinos: Map<string, string>): boolean {
  const fixado = pinos.get(trechoKey(t));
  return fixado !== undefined && fixado === sha256(t.texto);
}

/** Todo CREATE [OR REPLACE] FUNCTION de um dos nomes vigiados, em todo arquivo. */
function criacoes(): Trecho[] {
  const achados: Trecho[] = [];
  for (const file of files) {
    const sql = read(file);
    const re = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?([a-z0-9_]+)\s*\(/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(sql)) !== null) {
      const nome = match[1].toLowerCase();
      if (!NOMES_VIGIADOS.includes(nome)) continue;
      achados.push({ nome, file, texto: normaliza(corpoEm(sql, match.index + match[0].length) ?? '') });
    }
  }
  return achados;
}

/** Corpo da funcao a partir do dollar-quote que abre depois da assinatura. */
function corpoEm(sql: string, fromIndex: number): string | null {
  const tag = /\$([A-Za-z_]*)\$/.exec(sql.slice(fromIndex));
  if (!tag) return null;
  const bodyStart = fromIndex + tag.index + tag[0].length;
  const bodyEnd = sql.indexOf(tag[0], bodyStart);
  return bodyEnd === -1 ? null : sql.slice(bodyStart, bodyEnd);
}

/** Todo GRANT EXECUTE sobre um nome vigiado que alcance role proibido. */
function grantsProibidos(): Trecho[] {
  const achados: Trecho[] = [];
  for (const file of files) {
    const sql = read(file);
    const re = /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+(?:public\.)?([a-z0-9_]+)\s*\(([^)]*)\)\s*TO\s+([^;]+);/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(sql)) !== null) {
      const nome = match[1].toLowerCase();
      if (!NOMES_VIGIADOS.includes(nome)) continue;
      const roles = match[3].toLowerCase().split(',').map((r) => r.trim());
      if (!roles.some((r) => ROLES_PROIBIDOS.includes(r))) continue;
      achados.push({ nome, file, texto: normaliza(match[0]) });
    }
  }
  return achados;
}

/** Texto de todas as migrations, ja sem comentario, para procurar o fix. */
const sqlDeTodas = files.map((file) => read(file));

function algumaMigrationCasa(re: RegExp): boolean {
  return sqlDeTodas.some((sql) => re.test(sql));
}

describe('funcoes SQL mortas expostas a visitante (estado vigente das migrations)', () => {
  it.each(FUNCOES_REMOVIDAS)(
    'alguma migration apaga $nome com a assinatura completa',
    ({ nome, assinatura }) => {
      const args = assinatura.replace(/\s+/g, '\\s*');
      const re = new RegExp(
        `DROP\\s+FUNCTION\\s+IF\\s+EXISTS\\s+public\\.${nome}\\s*\\(\\s*${args}\\s*\\)`,
        'i',
      );
      expect(
        algumaMigrationCasa(re),
        `nenhuma migration tem DROP FUNCTION IF EXISTS public.${nome}(${assinatura})`,
      ).toBe(true);
    },
  );

  it(`alguma migration revoga EXECUTE de ${FUNCAO_SO_REVOGADA} para PUBLIC, anon e authenticated`, () => {
    const re = new RegExp(
      `REVOKE\\s+EXECUTE\\s+ON\\s+FUNCTION\\s+public\\.${FUNCAO_SO_REVOGADA}\\s*\\([^)]*\\)\\s*FROM\\s+([^;]+);`,
      'i',
    );
    const match = sqlDeTodas
      .map((sql) => re.exec(sql))
      .find((m): m is RegExpExecArray => m !== null);
    expect(match, `nenhuma migration revoga EXECUTE de public.${FUNCAO_SO_REVOGADA}`).toBeDefined();
    const roles = match![1].toLowerCase().split(',').map((r) => r.trim());
    for (const role of ROLES_PROIBIDOS) {
      expect(roles, `o REVOKE precisa alcancar ${role}`).toContain(role);
    }
  });

  // Independente de ordem: percorre TODOS os arquivos. "A ultima por nome de
  // arquivo" deixaria passar uma migration com timestamp antigo mergeada depois
  // — que `db push --include-all` aplica depois do fix.
  it('nenhuma migration fora do historico recria as funcoes removidas', () => {
    const nomesRemovidos = FUNCOES_REMOVIDAS.map((f) => f.nome);
    const infratores = criacoes()
      .filter((t) => nomesRemovidos.includes(t.nome))
      .filter((t) => !isHistorico(t, CRIACOES_HISTORICAS))
      .filter((t) => !isHistorico(t, REIMPLEMENTACOES_POSTERIORES))
      .map((t) => `${t.file}: recria public.${t.nome}, que foi removida por estar morta`);
    expect(infratores).toEqual([]);
  });

  it('nenhuma migration fora do historico concede EXECUTE dessas funcoes a PUBLIC/anon/authenticated', () => {
    const infratores = grantsProibidos()
      .filter((t) => !isHistorico(t, GRANTS_HISTORICOS))
      .map((t) => `${t.file}: ${t.texto}`);
    expect(infratores).toEqual([]);
  });

  // A isencao so vale enquanto o trecho existe exatamente como fixado: arquivo
  // renomeado/apagado ou corpo editado invalida a chave — e a isencao deixa de
  // cobrir qualquer coisa em silencio.
  it.each([
    ...CRIACOES_HISTORICAS.keys(),
    ...GRANTS_HISTORICOS.keys(),
    ...REIMPLEMENTACOES_POSTERIORES.keys(),
  ])('a excecao historica %s ainda casa com o trecho fixado', (key) => {
    const todos = [...criacoes(), ...grantsProibidos()];
    const casa = todos.filter(
      (t) =>
        trechoKey(t) === key &&
        (isHistorico(t, CRIACOES_HISTORICAS) ||
          isHistorico(t, GRANTS_HISTORICOS) ||
          isHistorico(t, REIMPLEMENTACOES_POSTERIORES)),
    );
    expect(casa).toHaveLength(1);
  });
});
