import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// Trava o fim da auditoria duplicada da ficha tecnica
// (supabase/migrations/20261206110300_parar_auditoria_duplicada_ficha_tecnica.sql).
//
// O defeito: public.technical_sheets tinha DOIS gatilhos de auditoria ativos,
// gravando a MESMA alteracao em duas tabelas diferentes —
// tr_audit_technical_sheets -> technical_sheet_audit (a que a tela de historico
// le, em src/hooks/technical-sheets/useTechnicalSheetsQueries.ts:215) e
// tr_log_technical_sheet_changes -> technical_sheet_audit_logs (sem tela
// nenhuma). Duas linhas por salvamento, uma delas invisivel: custo de escrita
// dobrado e duas versoes da verdade que podem divergir.
//
// A migration de correcao derruba o gatilho redundante e a funcao que so ele
// usava. As linhas ja gravadas em technical_sheet_audit_logs ficam: sao
// historico, e apagar a tabela e decisao do dono.
//
// Como `.github/workflows/deploy.yml` usa `supabase db push --include-all`,
// uma migration com timestamp ANTERIOR pode ser mergeada depois e aplicada
// depois. Por isso, alem do estado vigente, a suite exige que todo gatilho de
// auditoria criado sobre technical_sheets fora da tabela viva tenha um DROP em
// arquivo que ordena DEPOIS do que o criou.
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

/** Tabela auditada. */
const TABELA_AUDITADA = 'technical_sheets';

/** A unica tabela de auditoria de ficha tecnica que deve receber escrita. */
const TABELA_DE_AUDITORIA_VIVA = 'technical_sheet_audit';

/**
 * A unica criacao historica de gatilho de auditoria fora da tabela viva: ja
 * aplicada em producao e derrubada pela migration de correcao. Qualquer outro
 * arquivo que crie um gatilho desses e recaida, mesmo com timestamp anterior
 * ao da correcao: mergeado depois, `db push --include-all` o aplica DEPOIS do
 * DROP e a escrita duplicada volta.
 */
const CRIACAO_HISTORICA_FORA_DA_TABELA_VIVA =
  '20260509120259_98878e05-6d31-44ea-971c-c50d9f484741.sql:tr_log_technical_sheet_changes';

function read(file: string): string {
  return (
    readFileSync(path.join(migrationsDir, file), 'utf8')
      // Comentarios fora: o cabecalho da propria migration de correcao cita os
      // dois gatilhos em texto explicativo e nao e codigo.
      .replace(/--[^\n]*/g, '')
      // Em Postgres literal e aspa simples, logo aspa dupla so cerca
      // identificador. Sem isso, `ON "public"."technical_sheets"` escaparia.
      .replace(/"([a-z_][a-z0-9_]*)"/gi, '$1')
  );
}

/** Corpo de uma funcao a partir do dollar-quote que abre depois da assinatura. */
function functionBodyAt(sql: string, fromIndex: number): string | null {
  const tag = /\$([A-Za-z_]*)\$/.exec(sql.slice(fromIndex));
  if (!tag) return null;
  const bodyStart = fromIndex + tag.index + tag[0].length;
  const bodyEnd = sql.indexOf(tag[0], bodyStart);
  return bodyEnd === -1 ? null : sql.slice(bodyStart, bodyEnd);
}

/** Ultima definicao de cada funcao na ordem das migrations = corpo vigente. */
function corposVigentes(): Map<string, string> {
  const bodies = new Map<string, string>();
  for (const file of files) {
    const sql = read(file);
    const re = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?([a-z0-9_]+)\s*\(/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(sql)) !== null) {
      const body = functionBodyAt(sql, match.index + match[0].length);
      if (body !== null) bodies.set(match[1].toLowerCase(), body);
    }
  }
  return bodies;
}

/** Tabelas de auditoria em que o corpo da funcao grava. */
function tabelasDeAuditoriaEscritas(body: string): string[] {
  const alvos = new Set<string>();
  const re = /INSERT\s+INTO\s+(?:public\.)?([a-z0-9_]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    const tabela = match[1].toLowerCase();
    if (tabela.includes('audit')) alvos.add(tabela);
  }
  return [...alvos];
}

interface OperacaoDeGatilho {
  kind: 'create' | 'drop';
  name: string;
  file: string;
  index: number;
  /** Funcao executada; so no create. */
  fn?: string;
}

const ON_TABELA_AUDITADA = new RegExp(`\\bON\\s+(?:public\\.)?${TABELA_AUDITADA}\\b`, 'i');

/** Statement a partir de `from` ate o `;` que o fecha (ou o fim do arquivo). */
function statementAt(sql: string, from: number): string {
  const end = sql.indexOf(';', from);
  return end === -1 ? sql.slice(from) : sql.slice(from, end);
}

/** CREATE/DROP TRIGGER sobre TABELA_AUDITADA, arquivo por arquivo. */
function operacoesDeGatilho(): OperacaoDeGatilho[] {
  const ops: OperacaoDeGatilho[] = [];
  for (const file of files) {
    const sql = read(file);

    const criacao = /CREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+([a-z0-9_]+)\b/gi;
    let match: RegExpExecArray | null;
    while ((match = criacao.exec(sql)) !== null) {
      const statement = statementAt(sql, match.index);
      if (!ON_TABELA_AUDITADA.test(statement)) continue;
      const fn = /EXECUTE\s+(?:FUNCTION|PROCEDURE)\s+(?:public\.)?([a-z0-9_]+)/i.exec(statement);
      ops.push({
        kind: 'create',
        name: match[1].toLowerCase(),
        file,
        index: match.index,
        fn: fn ? fn[1].toLowerCase() : undefined,
      });
    }

    const remocao = /DROP\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?([a-z0-9_]+)\b/gi;
    while ((match = remocao.exec(sql)) !== null) {
      const statement = statementAt(sql, match.index);
      if (!ON_TABELA_AUDITADA.test(statement)) continue;
      ops.push({ kind: 'drop', name: match[1].toLowerCase(), file, index: match.index });
    }
  }
  return ops.sort((a, b) => (a.file === b.file ? a.index - b.index : a.file < b.file ? -1 : 1));
}

interface GatilhoVigente {
  name: string;
  fn?: string;
  file: string;
}

/** Ultima operacao de cada gatilho = estado vigente na tabela auditada. */
function gatilhosVigentes(): GatilhoVigente[] {
  const estado = new Map<string, GatilhoVigente | null>();
  for (const op of operacoesDeGatilho()) {
    estado.set(op.name, op.kind === 'create' ? { name: op.name, fn: op.fn, file: op.file } : null);
  }
  return [...estado.values()].filter((g): g is GatilhoVigente => g !== null);
}

describe('auditoria da ficha tecnica (estado vigente das migrations)', () => {
  const corpos = corposVigentes();
  const vigentes = gatilhosVigentes();

  /** Gatilho vigente -> tabelas de auditoria que ele faz gravar. */
  const auditoriaVigente = vigentes
    .map((gatilho) => ({
      gatilho,
      tabelas: gatilho.fn ? tabelasDeAuditoriaEscritas(corpos.get(gatilho.fn) ?? '') : [],
    }))
    .filter((entrada) => entrada.tabelas.length > 0);

  it('encontrou os gatilhos de public.technical_sheets nas migrations', () => {
    expect(vigentes.length).toBeGreaterThan(0);
  });

  it('a auditoria da ficha tecnica continua existindo, gravando em technical_sheet_audit', () => {
    const tabelas = auditoriaVigente.flatMap((entrada) => entrada.tabelas);
    expect(tabelas).toContain(TABELA_DE_AUDITORIA_VIVA);
  });

  it('public.technical_sheets nao tem dois gatilhos de auditoria gravando em tabelas diferentes', () => {
    const tabelas = [...new Set(auditoriaVigente.flatMap((entrada) => entrada.tabelas))].sort();
    const detalhe = auditoriaVigente
      .map((entrada) => `${entrada.gatilho.name} (${entrada.gatilho.file}) -> ${entrada.tabelas.join(', ')}`)
      .join(' | ');
    expect(tabelas, `gatilhos vigentes: ${detalhe}`).toEqual([TABELA_DE_AUDITORIA_VIVA]);
  });

  // Trava independente de ordem: `supabase db push --include-all` aplica
  // migration mergeada fora de ordem cronologica, logo "a ultima por nome de
  // arquivo" nao basta. Em nenhum arquivo pode nascer gatilho de auditoria
  // fora da tabela viva — so a criacao historica fixada acima — e essa precisa
  // de um DROP em arquivo que ordena DEPOIS do que a criou.
  it('nenhuma migration deixa gatilho de auditoria fora de technical_sheet_audit', () => {
    const ops = operacoesDeGatilho();
    const pendentes: string[] = [];
    for (const op of ops) {
      if (op.kind !== 'create' || !op.fn) continue;
      const tabelas = tabelasDeAuditoriaEscritas(corpos.get(op.fn) ?? '');
      const forasteiras = tabelas.filter((tabela) => tabela !== TABELA_DE_AUDITORIA_VIVA);
      if (forasteiras.length === 0) continue;
      if (`${op.file}:${op.name}` !== CRIACAO_HISTORICA_FORA_DA_TABELA_VIVA) {
        pendentes.push(
          `${op.name} (${op.file}) cria auditoria em ${forasteiras.join(', ')}, fora de ${TABELA_DE_AUDITORIA_VIVA}`,
        );
        continue;
      }
      const derrubado = ops.some(
        (outra) => outra.kind === 'drop' && outra.name === op.name && outra.file > op.file,
      );
      if (!derrubado) {
        pendentes.push(`${op.name} (${op.file}) grava em ${forasteiras.join(', ')} e nunca e derrubado`);
      }
    }
    expect(pendentes).toEqual([]);
  });
});
