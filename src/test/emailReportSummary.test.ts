/**
 * Registro do envio de relatório em `daily_summaries` (send-email-report).
 *
 * O banco tem índice único `idx_daily_summaries_date_type` em
 * (date, summary_type) — ver docs/contexto/supabase/tables/public/daily_summaries.md.
 * O insert simples que havia na função quebrava na segunda execução do mesmo
 * dia (cron + chamada manual) com 23505 e, como ninguém conferia o retorno, o
 * erro passava em silêncio e o envio mais recente não ficava registrado.
 *
 * A função é Deno (`Deno.serve`, imports `npm:`) e não pode ser importada pelo
 * vitest. Então o teste EXTRAI o trecho real de gravação do arquivo da função
 * e o executa contra um cliente Supabase falso que aplica a semântica do
 * índice único do Postgres.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const ARQUIVO = path.resolve(
  __dirname,
  '../../supabase/functions/send-email-report/index.ts',
);

/**
 * Varre a fonte a partir de `inicio` e devolve a posição logo após o primeiro
 * `fim` encontrado em profundidade zero, ignorando o que está dentro de
 * strings. Com `fim = ';'` fecha um statement; com `fim = '}'` fecha um bloco
 * iniciado na própria posição `inicio`.
 */
function varrer(fonte: string, inicio: number, fim: ';' | '}'): number {
  let profundidade = 0;
  let citacao: string | null = null;
  for (let i = inicio; i < fonte.length; i++) {
    const c = fonte[i];
    if (citacao) {
      if (c === '\\') i++;
      else if (c === citacao) citacao = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      citacao = c;
      continue;
    }
    if ('({['.includes(c)) profundidade++;
    else if (')}]'.includes(c)) profundidade--;
    if (c === fim && profundidade === 0) return i + 1;
  }
  throw new Error(`"${fim}" não encontrado a partir do índice ${inicio}`);
}

/**
 * Começo do statement que contém `alvo`: subindo da linha do alvo, a primeira
 * linha que abre um statement (`const ...` ou `await ...`).
 */
function inicioDoStatement(fonte: string, alvo: number): number {
  let inicioLinha = fonte.lastIndexOf('\n', alvo) + 1;
  for (;;) {
    const linha = fonte.slice(inicioLinha, fonte.indexOf('\n', inicioLinha)).trim();
    if (linha.startsWith('const ') || linha.startsWith('await ')) return inicioLinha;
    if (inicioLinha === 0) throw new Error('início do statement não encontrado');
    inicioLinha = fonte.lastIndexOf('\n', inicioLinha - 2) + 1;
  }
}

/** Trecho real que grava em daily_summaries, mais o tratamento de erro logo após. */
function trechoGravacao(): string {
  const fonte = readFileSync(ARQUIVO, 'utf8');
  const alvo = fonte.indexOf("'daily_summaries'");
  if (alvo < 0) throw new Error('gravação em daily_summaries não encontrada');

  const inicio = inicioDoStatement(fonte, alvo);
  let fim = varrer(fonte, inicio, ';');

  // Inclui o `if (...) { ... }` imediatamente seguinte, que confere o erro.
  const resto = fonte.slice(fim);
  const posIf = resto.search(/\bif \(/);
  if (posIf >= 0 && /^\s*(\/\/[^\n]*\n\s*)*$/.test(resto.slice(0, posIf))) {
    fim = varrer(fonte, fim + posIf + 3, '}');
  }

  return fonte.slice(inicio, fim);
}

type Linha = {
  date: string;
  summary_type: string;
  data: { sent_count: number; failed_count: number } & Record<string, unknown>;
};

/** Cliente Supabase falso com a semântica do índice único (date, summary_type). */
function bancoFake(erroForcado?: { code: string; message: string }) {
  const linhas: Linha[] = [];
  const mesmaChave = (a: Linha, b: Linha) =>
    a.date === b.date && a.summary_type === b.summary_type;
  const violacao = {
    code: '23505',
    message:
      'duplicate key value violates unique constraint "idx_daily_summaries_date_type"',
  };
  const gravarSemConflito = (linha: Linha) => {
    if (linhas.some((l) => mesmaChave(l, linha))) return { error: violacao };
    linhas.push(linha);
    return { error: null };
  };

  return {
    linhas,
    from(tabela: string) {
      expect(tabela).toBe('daily_summaries');
      return {
        async insert(linha: Linha) {
          return erroForcado ? { error: erroForcado } : gravarSemConflito(linha);
        },
        async upsert(linha: Linha, opcoes?: { onConflict?: string }) {
          if (erroForcado) return { error: erroForcado };
          // Sem onConflict o Postgres usa o índice da PK (`id`, sempre novo) e
          // o conflito de (date, summary_type) continua estourando.
          if (opcoes?.onConflict !== 'date,summary_type') return gravarSemConflito(linha);
          const i = linhas.findIndex((l) => mesmaChave(l, linha));
          if (i >= 0) linhas[i] = linha;
          else linhas.push(linha);
          return { error: null };
        },
      };
    },
  };
}

type Executor = (
  supabase: ReturnType<typeof bancoFake>,
  console: { error: (...args: unknown[]) => void; log: (...args: unknown[]) => void },
  body: { report_type: string; recipients: string[] },
  stats: Record<string, number>,
  sentCount: number,
  failedCount: number,
) => Promise<void>;

const executarGravacao = new Function(
  'supabase',
  'console',
  'body',
  'stats',
  'sentCount',
  'failedCount',
  `return (async () => {\n${trechoGravacao()}\n})();`,
) as unknown as Executor;

const BODY = { report_type: 'daily', recipients: ['dono@exemplo.com'] };
const STATS = { total_jobs: 3 };

describe('send-email-report: registro em daily_summaries', () => {
  beforeEach(() => {
    // Trava o dia: as duas execuções precisam cair na mesma chave.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('mantém uma única linha por dia/tipo e guarda o envio mais recente', async () => {
    const supabase = bancoFake();
    const console = { error: vi.fn(), log: vi.fn() };

    await executarGravacao(supabase, console, BODY, STATS, 2, 0);
    await executarGravacao(supabase, console, BODY, STATS, 5, 1);

    expect(supabase.linhas).toHaveLength(1);
    expect(supabase.linhas[0].date).toBe('2026-12-02');
    expect(supabase.linhas[0].summary_type).toBe('email_report');
    // Com o insert simples a segunda gravação estourava 23505 e a linha ficava
    // com os números do primeiro envio.
    expect(supabase.linhas[0].data.sent_count).toBe(5);
    expect(supabase.linhas[0].data.failed_count).toBe(1);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('não engole falha de gravação', async () => {
    const erro = { code: '42501', message: 'permission denied for table daily_summaries' };
    const supabase = bancoFake(erro);
    const console = { error: vi.fn(), log: vi.fn() };

    await executarGravacao(supabase, console, BODY, STATS, 2, 0);

    expect(supabase.linhas).toHaveLength(0);
    expect(console.error).toHaveBeenCalledWith(expect.anything(), erro.message);
  });
});
