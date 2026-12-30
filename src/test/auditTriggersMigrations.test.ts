import { describe, it, expect } from 'vitest';
import { createHash } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// Trava a correcao dos gatilhos de auditoria de OS
// (supabase/migrations/20261121110000_fix_audit_triggers_old_values.sql).
//
// O defeito original: log_job_status_change (20260516172507) e
// audit_job_status_change (20260516174623) gravavam em public.audit_log usando
// colunas inexistentes (old_values/new_values) e action='status_change', fora do
// CHECK audit_log_action_check. Como sao triggers AFTER UPDATE em public.jobs,
// QUALQUER mudanca de status abortava com 42703/23514: o fluxo central da
// fabrica (Kanban, finalizar job, promocao automatica de buffer) parava.
//
// A migration de correcao tirou o INSERT em audit_log das duas funcoes (a
// auditoria generica audit_trigger_func ja grava todo UPDATE com hash em
// cadeia) e devolveu o historico para public.job_status_history. Nada impedia
// uma migration futura de redefinir a funcao com o nome de coluna errado e
// quebrar o fluxo de novo sem ninguem notar.
//
// "Ultima definicao por ordem de nome de arquivo" NAO serve de trava:
// .github/workflows/deploy.yml usa `supabase db push --include-all` justamente
// porque este repo tem migration mergeada fora de ordem cronologica. Uma
// migration com timestamp ANTERIOR ao da correcao pode ser adicionada depois e
// aplicada em producao depois dela — ficando como definicao real no banco
// enquanto a ordem de nome diria o contrario.
//
// Por isso a trava e sobre TODAS as definicoes de TODOS os arquivos: nenhuma
// migration, em lugar nenhum, pode gravar em audit_log com coluna inexistente
// ou action fora do CHECK, e os dois gatilhos de OS nao podem voltar a gravar
// em audit_log nem ler NEW.code. A unica isencao e o trecho historico ja
// aplicado em producao, fixado por hash em DEFINICOES_HISTORICAS_QUEBRADAS.
// A nocao de "definicao vigente" continua valendo so para exigir o que a
// correcao PRECISA ter (job_status_history).
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

/** Gatilhos de status de OS corrigidos por 20261121110000_fix_audit_triggers_old_values. */
const OS_AUDIT_FUNCTIONS = ['audit_job_status_change', 'log_job_status_change'];

// As duas unicas definicoes pre-fix aceitas: ja estao aplicadas em producao e
// foram corrigidas depois (forward-only). A isencao e do TRECHO, nao do
// arquivo — vale so para esta funcao, neste arquivo, com exatamente este corpo
// (sha256 do corpo sem comentarios). Acrescentar uma funcao nova ao fim de um
// desses arquivos, ou editar o corpo historico, nao herda a isencao.
const DEFINICOES_HISTORICAS_QUEBRADAS = new Map<string, string>([
  [
    '20260516172507_1193e061-8bc4-44b8-9cf5-ba855879c3bb.sql:log_job_status_change',
    '363d0a172c1d6cdfeeab92f89dd755820fd1367601a86210e3e6ec8d37e3b887',
  ],
  [
    '20260516174623_70372cef-5273-4e8f-8a85-b425f24bdae6.sql:audit_job_status_change',
    'a71d310193212b0157551d8437d728c1c181c2ddd5d65ae84a6bfaa84c7565c3',
  ],
]);

function read(file: string): string {
  return (
    readFileSync(path.join(migrationsDir, file), 'utf8')
      // Comentarios fora: um `-- old_values` em texto explicativo nao e codigo.
      .replace(/--[^\n]*/g, '')
      // Aspas de identificador fora: em Postgres literal e aspa simples, logo
      // aspa dupla so cerca identificador. Sem isso,
      // `INSERT INTO "public"."audit_log"` e `NEW."code"` escapariam da trava.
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

interface FunctionDefinition {
  name: string;
  file: string;
  body: string;
}

function definitionKey(def: FunctionDefinition): string {
  return `${def.file}:${def.name}`;
}

/** Isento so o trecho historico exato — mesmo arquivo, mesma funcao, mesmo corpo. */
function isHistoricoQuebrado(def: FunctionDefinition): boolean {
  const pinned = DEFINICOES_HISTORICAS_QUEBRADAS.get(definitionKey(def));
  return pinned !== undefined && pinned === createHash('sha256').update(def.body).digest('hex');
}

/** TODAS as definicoes de funcao, arquivo por arquivo, na ordem dos nomes. */
function allFunctionDefinitions(): FunctionDefinition[] {
  const defs: FunctionDefinition[] = [];
  for (const file of files) {
    const sql = read(file);
    const re = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?([a-z0-9_]+)\s*\(/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(sql)) !== null) {
      const body = functionBodyAt(sql, match.index + match[0].length);
      if (body !== null) defs.push({ name: match[1].toLowerCase(), file, body });
    }
  }
  return defs;
}

/** Ultima definicao de cada funcao na ordem das migrations = definicao vigente. */
function effectiveFunctions(): Map<string, FunctionDefinition> {
  const defs = new Map<string, FunctionDefinition>();
  for (const def of allFunctionDefinitions()) defs.set(def.name, def);
  return defs;
}

const CREATE_AUDIT_LOG_RE = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?public\.audit_log\s*\(([\s\S]*?)\n\s*\)\s*;/i;
const TABLE_LEVEL_KEYWORDS = new Set(['constraint', 'primary', 'unique', 'check', 'foreign', 'exclude']);

function auditLogColumns(): Set<string> {
  const columns = new Set<string>();
  for (const file of files) {
    const sql = read(file);
    const create = CREATE_AUDIT_LOG_RE.exec(sql);
    if (create) {
      for (const line of create[1].split('\n')) {
        const col = /^\s*([a-z_][a-z0-9_]*)\s+\S/i.exec(line);
        if (col && !TABLE_LEVEL_KEYWORDS.has(col[1].toLowerCase())) columns.add(col[1].toLowerCase());
      }
    }
    const addColumn = /ALTER\s+TABLE\s+(?:public\.)?audit_log\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z_][a-z0-9_]*)/gi;
    let match: RegExpExecArray | null;
    while ((match = addColumn.exec(sql)) !== null) columns.add(match[1].toLowerCase());
  }
  if (columns.size === 0) throw new Error('nao encontrei a definicao de public.audit_log nas migrations');
  return columns;
}

function quotedLiterals(text: string): string[] {
  return Array.from(text.matchAll(/'([^']*)'/g)).map((m) => m[1]);
}

/** Valores aceitos por audit_log_action_check, na versao vigente. */
function auditLogActions(): Set<string> {
  let literals: string[] | null = null;
  for (const file of files) {
    const sql = read(file);
    const create = CREATE_AUDIT_LOG_RE.exec(sql);
    if (create) {
      const inline = /CHECK\s*\(\s*action\s+IN\s*\(([^)]*)\)\s*\)/i.exec(create[1]);
      if (inline) literals = quotedLiterals(inline[1]);
    }
    const constraint = /ADD\s+CONSTRAINT\s+audit_log_action_check\s+CHECK\s*\(([\s\S]*?)\)\s*;/gi;
    let match: RegExpExecArray | null;
    while ((match = constraint.exec(sql)) !== null) literals = quotedLiterals(match[1]);
  }
  if (!literals || literals.length === 0) throw new Error('nao encontrei audit_log_action_check nas migrations');
  return new Set(literals);
}

/** Separa por virgula no nivel zero (ignora parenteses, arrays e literais). */
function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'") {
      const end = text.indexOf("'", i + 1);
      const literal = end === -1 ? text.slice(i) : text.slice(i, end + 1);
      current += literal;
      i += literal.length - 1;
      continue;
    }
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function balancedGroup(sql: string, from: number): string | null {
  const start = sql.indexOf('(', from);
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      i = sql.indexOf("'", i + 1);
      if (i === -1) return null;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return sql.slice(start + 1, i);
    }
  }
  return null;
}

interface AuditLogInsert {
  /** Vazio quando o INSERT e posicional (sem lista de colunas). */
  columns: string[];
  values: string[] | null;
}

function auditLogInserts(body: string): AuditLogInsert[] {
  const inserts: AuditLogInsert[] = [];
  // Lista de colunas opcional: `INSERT INTO public.audit_log VALUES (...)`
  // posicional tambem conta como gravacao em audit_log.
  const re = /INSERT\s+INTO\s+(?:public\.)?audit_log\s*(?:\(([\s\S]*?)\)\s*)?(VALUES|SELECT)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    const columns = match[1] === undefined ? [] : splitTopLevel(match[1]).map((c) => c.toLowerCase());
    let values: string[] | null = null;
    if (match[2].toUpperCase() === 'VALUES') {
      const tuple = balancedGroup(body, re.lastIndex);
      if (tuple !== null) values = splitTopLevel(tuple);
    }
    inserts.push({ columns, values });
  }
  return inserts;
}

describe('gatilhos de auditoria de OS (estado vigente das migrations)', () => {
  const columns = auditLogColumns();
  const actions = auditLogActions();
  const functions = effectiveFunctions();
  const definitions = allFunctionDefinitions();

  it('audit_log guarda old_data/new_data — old_values/new_values nunca existiram', () => {
    expect(columns.has('old_data')).toBe(true);
    expect(columns.has('new_data')).toBe(true);
    expect(columns.has('old_values')).toBe(false);
    expect(columns.has('new_values')).toBe(false);
  });

  // Independente de ordem: percorre TODAS as definicoes de TODOS os arquivos.
  // "A ultima por nome de arquivo" deixaria passar uma redefinicao com
  // timestamp antigo mergeada depois — que `db push --include-all` aplica
  // depois e e a que fica valendo no banco.
  it('nenhuma funcao de nenhuma migration grava em audit_log usando coluna inexistente', () => {
    const offenders: string[] = [];
    for (const def of definitions) {
      if (isHistoricoQuebrado(def)) continue;
      for (const insert of auditLogInserts(def.body)) {
        for (const column of insert.columns) {
          if (!columns.has(column)) {
            offenders.push(`${def.name} (${def.file}): coluna "${column}" nao existe em audit_log`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('nenhuma funcao de nenhuma migration grava action fora de audit_log_action_check', () => {
    const offenders: string[] = [];
    for (const def of definitions) {
      if (isHistoricoQuebrado(def)) continue;
      for (const insert of auditLogInserts(def.body)) {
        const index = insert.columns.indexOf('action');
        if (index === -1 || !insert.values || insert.values.length !== insert.columns.length) continue;
        const literal = /^'([^']*)'(?:::text)?$/i.exec(insert.values[index]);
        if (literal && !actions.has(literal[1])) {
          offenders.push(`${def.name} (${def.file}): action '${literal[1]}' viola audit_log_action_check`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it.each(OS_AUDIT_FUNCTIONS)(
    '%s nao grava em audit_log (quem audita o UPDATE e audit_trigger_func) nem usa NEW.code',
    (name) => {
      const def = functions.get(name);
      expect(def, `${name} nao esta definida em nenhuma migration`).toBeDefined();
      expect(auditLogInserts(def!.body)).toEqual([]);
      // jobs nao tem coluna code — o identificador e order_number.
      expect(def!.body).not.toMatch(/NEW\.code\b/);
    },
  );

  // Trava independente de ordem: nao olha "a ultima" definicao, olha TODOS os
  // arquivos. Migration com timestamp anterior ao da correcao, adicionada
  // depois, e aplicada em producao por `db push --include-all` depois dela.
  it('nenhum arquivo de migration fora do historico redefine os gatilhos de OS com o codigo pre-fix', () => {
    const offenders: string[] = [];
    for (const def of definitions) {
      if (!OS_AUDIT_FUNCTIONS.includes(def.name)) continue;
      if (isHistoricoQuebrado(def)) continue;
      if (auditLogInserts(def.body).length > 0) {
        offenders.push(`${def.file}: ${def.name} volta a gravar em public.audit_log`);
      }
      if (/NEW\.code\b/.test(def.body)) {
        offenders.push(`${def.file}: ${def.name} le NEW.code (jobs nao tem coluna code)`);
      }
    }
    expect(offenders).toEqual([]);
  });

  // A isencao so vale enquanto o trecho existe exatamente como fixado: arquivo
  // renomeado/apagado, funcao renomeada ou corpo editado invalida a chave —
  // e a isencao deixa de cobrir qualquer coisa em silencio.
  it.each([...DEFINICOES_HISTORICAS_QUEBRADAS.keys()])(
    'a excecao historica %s ainda casa com o corpo fixado',
    (key) => {
      const matches = definitions.filter((def) => definitionKey(def) === key && isHistoricoQuebrado(def));
      expect(matches).toHaveLength(1);
    },
  );

  it('audit_job_status_change mantem o historico em job_status_history', () => {
    const def = functions.get('audit_job_status_change');
    expect(def).toBeDefined();
    expect(def!.body).toMatch(/INSERT\s+INTO\s+(?:public\.)?job_status_history/i);
  });
});
