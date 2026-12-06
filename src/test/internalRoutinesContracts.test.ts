/**
 * Contratos das rotinas internas de monitoramento.
 *
 * Cobre os dois defeitos que impediam o monitor de saude de gravar qualquer
 * coisa e a coleta de metricas de contar o dia errado:
 *  - health-check responde healthy/degraded/unhealthy, mas a tabela
 *    edge_health_history tem CHECK ('pass','warn','fail');
 *  - a coleta usava meia-noite UTC como inicio do dia operacional.
 */
import { readFileSync, readdirSync } from "fs";
import path from "path";

import { describe, it, expect } from "vitest";

import { toCheckStatus } from "../../supabase/functions/_shared/checkStatus";
import {
  localMidnightToUtc,
  startOfOperationalDayUtc,
} from "../../supabase/functions/_shared/operationalDay";

describe("toCheckStatus", () => {
  it("traduz o vocabulario do health-check para o CHECK da tabela", () => {
    expect(toCheckStatus("healthy")).toBe("pass");
    expect(toCheckStatus("degraded")).toBe("warn");
    expect(toCheckStatus("unhealthy")).toBe("fail");
  });

  it("aceita o vocabulario antigo e tolera caixa/espacos", () => {
    expect(toCheckStatus("pass")).toBe("pass");
    expect(toCheckStatus("WARN")).toBe("warn");
    expect(toCheckStatus(" Fail ")).toBe("fail");
  });

  it("trata valor desconhecido ou ausente como fail, nunca como pass", () => {
    expect(toCheckStatus(undefined)).toBe("fail");
    expect(toCheckStatus(null)).toBe("fail");
    expect(toCheckStatus("")).toBe("fail");
    expect(toCheckStatus("banana")).toBe("fail");
  });
});

describe("startOfOperationalDayUtc", () => {
  it("usa a meia-noite de Brasilia, nao a de UTC", () => {
    // 05:00Z = 02:00 BRT de 26/11 -> o dia operacional comeca 03:00Z de 26/11.
    expect(startOfOperationalDayUtc(new Date("2026-11-26T05:00:00Z")).toISOString())
      .toBe("2026-11-26T03:00:00.000Z");
  });

  it("mantem a producao da noite no dia anterior ate a meia-noite local", () => {
    // 02:30Z = 23:30 BRT de 25/11 -> ainda pertence ao dia 25/11.
    expect(startOfOperationalDayUtc(new Date("2026-11-26T02:30:00Z")).toISOString())
      .toBe("2026-11-25T03:00:00.000Z");
  });

  it("localMidnightToUtc devolve o instante UTC da meia-noite local", () => {
    expect(localMidnightToUtc(2026, 1, 1).toISOString()).toBe("2026-01-01T03:00:00.000Z");
  });
});
/**
 * Trava a remocao do atalho public.create_operator
 * (supabase/migrations/20261206110200_remover_rpc_create_operator.sql).
 *
 * A funcao era SECURITY DEFINER e gravava direto em auth.users com a senha em
 * hash bcrypt — criando login fora da edge function create-operator, o unico
 * caminho da tela, que exige coordinator/admin + AAL2. Em producao o EXECUTE
 * era so de service_role, mas supabase/create_operator_fn.sql trazia
 * `GRANT EXECUTE ... TO anon, authenticated` pronto para colar no painel.
 *
 * Como a prova nao pode rodar SQL (producao e somente leitura), a trava e
 * estatica sobre os .sql do repo: a migration precisa dropar a assinatura de
 * producao, nenhuma migration pode recriar a funcao e nenhum .sql, nem solto
 * fora de migrations/, pode conceder EXECUTE dela a anon/authenticated.
 */
describe("public.create_operator (atalho de criacao de login)", () => {
  const repoRoot = path.resolve(__dirname, "../..");
  const migrationsRelative = path.join("supabase", "migrations");
  const ignoredDirs = new Set([
    ".git",
    "node_modules",
    "dist",
    "coverage",
    "graphify-out",
    "graphify-local-out",
    "playwright-report",
    "test-results",
  ]);

  /** Caminhos relativos ao repo de todos os .sql versionados. */
  function sqlFiles(dir = repoRoot): string[] {
    const found: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (ignoredDirs.has(entry.name)) continue;
        found.push(...sqlFiles(path.join(dir, entry.name)));
        continue;
      }
      if (entry.name.endsWith(".sql")) found.push(path.relative(repoRoot, path.join(dir, entry.name)));
    }
    return found;
  }

  /** Sem comentarios: um `-- SELECT create_operator(...)` de exemplo nao e codigo. */
  function sqlWithoutComments(relative: string): string {
    return readFileSync(path.join(repoRoot, relative), "utf8").replace(/--[^\n]*/g, "");
  }

  const files = sqlFiles();
  const migrations = files.filter((f) => f.startsWith(migrationsRelative + path.sep));

  it("encontra os .sql do repo (se nao, as travas abaixo nao provariam nada)", () => {
    expect(migrations.length).toBeGreaterThan(0);
  });

  it("alguma migration dropa public.create_operator com a assinatura de producao", () => {
    const assinaturas: string[] = [];
    for (const file of migrations) {
      const re = /DROP\s+FUNCTION\s+(?:IF\s+EXISTS\s+)?(?:public\.)?create_operator\s*\(([^)]*)\)/gi;
      let match: RegExpExecArray | null;
      while ((match = re.exec(sqlWithoutComments(file))) !== null) {
        const tipos = match[1]
          .split(",")
          .map((arg) => arg.trim().split(/\s+/).pop()?.toLowerCase() ?? "")
          .filter(Boolean);
        assinaturas.push(tipos.join(","));
      }
    }
    // functions.md (origin/contexto): (_email text, _password text,
    // _full_name text, _phone text, _role text) -> uuid.
    expect(assinaturas).toContain("text,text,text,text,text");
  });

  it("nenhuma migration recria public.create_operator", () => {
    const offenders = migrations.filter((file) =>
      /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?create_operator\s*\(/i.test(
        sqlWithoutComments(file),
      ),
    );
    expect(offenders).toEqual([]);
  });

  it("nenhum .sql do repo concede EXECUTE em create_operator a anon/authenticated", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const re = /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+(?:public\.)?create_operator\b([^;]*);/gi;
      let match: RegExpExecArray | null;
      while ((match = re.exec(sqlWithoutComments(file))) !== null) {
        const papeis = /\bTO\b([\s\S]*)$/i.exec(match[1])?.[1] ?? "";
        for (const papel of ["anon", "authenticated"]) {
          if (new RegExp(`\\b${papel}\\b`, "i").test(papeis)) {
            offenders.push(`${file}: GRANT EXECUTE em create_operator para ${papel}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
