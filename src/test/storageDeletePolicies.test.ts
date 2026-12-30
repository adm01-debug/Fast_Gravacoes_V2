import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// Trava a migration 20261206121500_policy_delete_production_photos_e_technical_documents:
// storage.objects precisa de policy de DELETE para production-photos e
// technical-documents.
//
// O defeito original: das 16 policies de storage.objects
// (docs/contexto/supabase/policies.md:329-344) nenhuma era de DELETE para
// esses dois baldes — DELETE existia so para execution-evidence,
// tpm-evidences e tpm_signatures (20260522195454:92,100,108). Resultado: a
// tela dizia "removido" e o arquivo continuava no balde privado, porque a
// policy barrada devolve 200 com lista vazia em vez de erro.
//
// A trava e sobre o ESTADO VIGENTE das migrations, nao sobre "a ultima por
// nome de arquivo" de um jeito ingenuo: .github/workflows/deploy.yml usa
// `supabase db push --include-all` porque este repo tem migration mergeada
// fora de ordem cronologica, logo DROP e CREATE sao aplicados na ordem dos
// nomes de arquivo e um DROP posterior precisa derrubar a policy aqui tambem.
//
// Exigencias de cada policy aceita (o mesmo escopo das tres que ja existiam):
//   * FOR DELETE TO authenticated — nunca anon nem public;
//   * deixa o dono do objeto apagar (owner = auth.uid());
//   * policy criada a partir da 20261127120000 chama has_role so pelo schema
//     app_private: essa migration revogou EXECUTE de public.has_role para
//     authenticated, e uma policy que usasse a funcao do schema publico
//     levantaria "permission denied for function has_role" em producao em vez
//     de apagar. As tres policies de 20260522195454 ficam de fora da regra
//     porque a propria 20261127120000 reescreveu a expressao delas no banco
//     (DO block sobre pg_policy, invisivel para uma leitura de CREATE POLICY).
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

/** Baldes consertados aqui: policy nova, ja no padrao app_private. */
const BALDES_CONSERTADOS = ['production-photos', 'technical-documents'];

/** Regressao: as tres que ja funcionavam nao podem sumir junto. */
const BALDES_COM_DELETE = [
  ...BALDES_CONSERTADOS,
  'execution-evidence',
  'tpm-evidences',
  'tpm_signatures',
];

/** Migration que revogou EXECUTE de public.has_role para authenticated. */
const REVOGACAO_PUBLIC_HAS_ROLE = '20261127120000';

interface PolicyDelete {
  nome: string;
  arquivo: string;
  papeis: string[];
  using: string;
  /** AS RESTRICTIVE nao concede nada: so restringe o que outra policy liberou. */
  restritiva: boolean;
}

/** Remove comentarios de linha e de bloco antes de ler o SQL. */
function lerSql(file: string): string {
  return readFileSync(path.join(migrationsDir, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ');
}

/** Grupo entre parenteses balanceados a partir de `from`, ignorando literais. */
function grupoBalanceado(sql: string, from: number): { texto: string; fim: number } | null {
  const inicio = sql.indexOf('(', from);
  if (inicio === -1) return null;
  let nivel = 0;
  for (let i = inicio; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      i = sql.indexOf("'", i + 1);
      if (i === -1) return null;
      continue;
    }
    if (ch === '(') nivel++;
    else if (ch === ')') {
      nivel--;
      if (nivel === 0) return { texto: sql.slice(inicio + 1, i), fim: i };
    }
  }
  return null;
}

/**
 * Policies de DELETE vigentes em storage.objects: percorre os arquivos na
 * ordem dos nomes aplicando CREATE e DROP, como faz `db push --include-all`.
 */
function policiesDeleteVigentes(): Map<string, PolicyDelete> {
  const vigentes = new Map<string, PolicyDelete>();
  for (const file of files) {
    const sql = lerSql(file);

    const drop = /DROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?"([^"]+)"\s+ON\s+(?:storage\.)?objects/gi;
    let m: RegExpExecArray | null;
    while ((m = drop.exec(sql)) !== null) vigentes.delete(m[1]);

    // `AS PERMISSIVE` e opcional na sintaxe e e o que a regeneracao de RLS
    // (20261204100000_f184_190_rls_subselect.sql) escreve. Sem aceitar a
    // clausula, as policies de execution-evidence/tpm-evidences/tpm_signatures
    // ficavam invisiveis aqui e o teste acusava balde sem DELETE que tem.
    const create =
      /CREATE\s+POLICY\s+"([^"]+)"\s+ON\s+storage\.objects\s+(?:AS\s+(PERMISSIVE|RESTRICTIVE)\s+)?FOR\s+DELETE\s+TO\s+([a-z_,\s]+?)\s+USING/gi;
    while ((m = create.exec(sql)) !== null) {
      const grupo = grupoBalanceado(sql, m.index + m[0].length);
      if (!grupo) continue;
      vigentes.set(m[1], {
        nome: m[1],
        arquivo: file,
        papeis: m[3].split(',').map((p) => p.trim().toLowerCase()).filter(Boolean),
        using: grupo.texto,
        restritiva: (m[2] ?? '').toUpperCase() === 'RESTRICTIVE',
      });
    }
  }
  return vigentes;
}

const policies = policiesDeleteVigentes();

/** has_role sem schema resolve para public.has_role (search_path=public). */
const HAS_ROLE_SEM_APP_PRIVATE = /(?<!app_private\.)\bhas_role\s*\(/i;

/**
 * `owner = auth.uid()` e `(SELECT auth.uid()) = owner` sao a mesma regra: a
 * regeneracao de RLS inverteu os lados ao embrulhar a chamada no subselect
 * (f184/f190). Olhar so um sentido deixaria de reconhecer policy que funciona.
 */
const DONO_APAGA = [
  /\bowner\s*=\s*\(?\s*(?:SELECT\s+)?auth\.uid\(\)/i,
  /\(?\s*(?:SELECT\s+)?auth\.uid\(\)\s*\)?\s*=\s*owner\b/i,
];

function deixaODonoApagar(using: string): boolean {
  return DONO_APAGA.some((re) => re.test(using));
}

function policiesDoBalde(balde: string): PolicyDelete[] {
  return [...policies.values()].filter((p) => p.using.includes(`'${balde}'`));
}

describe('policies de DELETE em storage.objects (estado vigente das migrations)', () => {
  it.each(BALDES_COM_DELETE)('%s tem policy de DELETE vigente para o dono do objeto', (balde) => {
    const utilizaveis = policiesDoBalde(balde).filter(
      (p) =>
        !p.restritiva &&
        p.papeis.includes('authenticated') &&
        !p.papeis.includes('anon') &&
        !p.papeis.includes('public') &&
        deixaODonoApagar(p.using),
    );

    expect(
      utilizaveis.map((p) => `${p.nome} (${p.arquivo})`),
      `nenhuma policy de DELETE vigente serve para ${balde}; vigentes: ${
        policiesDoBalde(balde).map((p) => `${p.nome} (${p.arquivo})`).join(', ') || 'nenhuma'
      }`,
    ).not.toHaveLength(0);
  });

  it.each(BALDES_CONSERTADOS)('a policy de DELETE de %s chama has_role por app_private', (balde) => {
    const servem = policiesDoBalde(balde).filter(
      (p) =>
        p.papeis.includes('authenticated') &&
        !HAS_ROLE_SEM_APP_PRIVATE.test(p.using) &&
        p.arquivo >= REVOGACAO_PUBLIC_HAS_ROLE,
    );
    expect(servem.map((p) => `${p.nome} (${p.arquivo})`)).not.toHaveLength(0);
  });

  it('nenhuma policy de DELETE em storage.objects alcanca anon', () => {
    const expostas = [...policies.values()].filter(
      (p) => p.papeis.includes('anon') || p.papeis.includes('public'),
    );
    expect(expostas.map((p) => `${p.nome} (${p.arquivo})`)).toEqual([]);
  });

  // Depois da revogacao, qualquer policy nova que chame public.has_role nasce
  // quebrada: o authenticated nao tem EXECUTE e o DELETE aborta com erro.
  it('nenhuma policy de DELETE criada depois da revogacao usa public.has_role', () => {
    const quebradas = [...policies.values()].filter(
      (p) => p.arquivo >= REVOGACAO_PUBLIC_HAS_ROLE && HAS_ROLE_SEM_APP_PRIVATE.test(p.using),
    );
    expect(quebradas.map((p) => `${p.nome} (${p.arquivo})`)).toEqual([]);
  });
});
