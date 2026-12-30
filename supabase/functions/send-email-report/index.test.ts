import { assert, assertEquals, assertMatch } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import {
  emailsDosPapeis,
  normalizarRelatorio,
  PAPEIS_DO_RELATORIO,
  periodoDoTipo,
  rodapeRestante,
  tipoRelatorioValido,
} from "./relatorio.ts";

// ---------------------------------------------------------------------------
// Etapa 134 (EDG-11) — totais somados no banco.
//
// public.jobs_production_report existe desde a migration 20261204101000 e
// nunca havia sido chamada: a edge lia `jobs` do PostgREST sem paginacao,
// somava em memoria e publicava o resultado como total do periodo. Acima de
// `max_rows` (1000 no projeto) o e-mail apresentava a fatia como se fosse o
// todo. Medido em Postgres local com 1.500 OS: a RPC devolve
// 1500/135000/150000/4500; a soma sobre 1.000 linhas devolvia
// 1000/90000/100000/3000.
// ---------------------------------------------------------------------------
const RELATORIO_1500 = {
  stats: {
    total_jobs: 1500,
    completed: 1200,
    in_progress: 200,
    delayed: 100,
    total_produced: 135000,
    total_planned: 150000,
    total_lost: 4500,
  },
  by_technique: [
    { technique: "SLK-T", jobs: 500, produced: 45000, lost: 1500 },
    { technique: "F-LAS", jobs: 500, produced: 45000, lost: 1500 },
    { technique: "UV", jobs: 500, produced: 45000, lost: 1500 },
  ],
};

Deno.test("normalizarRelatorio: usa os totais somados pelo banco, nao o tamanho da lista lida", () => {
  const { stats } = normalizarRelatorio(RELATORIO_1500);

  assertEquals(stats.total_jobs, 1500);
  assertEquals(stats.total_produced, 135000);
  assertEquals(stats.total_planned, 150000);
  assertEquals(stats.total_lost, 4500);
  // Os numeros que a soma em memoria sobre 1.000 linhas produzia.
  assert(stats.total_jobs !== 1000, "total_jobs voltou a sair de uma fatia");
  assert(stats.total_produced !== 90000, "total_produced voltou a sair de uma fatia");
});

Deno.test("normalizarRelatorio: bigint que chega como string ainda soma como numero", () => {
  // to_jsonb(bigint) pode chegar como string dependendo do cliente; o HTML
  // faz aritmetica com esses campos (eficiencia, qualidade, rodape).
  const { stats } = normalizarRelatorio({
    stats: { total_jobs: "1500", total_produced: "135000", total_planned: "150000" },
    by_technique: [],
  });

  assertEquals(stats.total_jobs, 1500);
  assertEquals(stats.total_produced, 135000);
  assertEquals(stats.total_planned, 150000);
});

Deno.test("normalizarRelatorio: campo ausente no stats da RPC vira 0, nao undefined", () => {
  const { stats } = normalizarRelatorio({ stats: { total_jobs: 7 }, by_technique: [] });

  assertEquals(stats.total_jobs, 7);
  assertEquals(stats.completed, 0);
  assertEquals(stats.in_progress, 0);
  assertEquals(stats.delayed, 0);
  assertEquals(stats.total_produced, 0);
  assertEquals(stats.total_planned, 0);
  assertEquals(stats.total_lost, 0);
});

Deno.test("normalizarRelatorio: periodo sem OS (RPC devolve null) nao quebra o e-mail", () => {
  const { stats, byTechnique } = normalizarRelatorio(null);

  assertEquals(stats.total_jobs, 0);
  assertEquals(Object.keys(byTechnique).length, 0);
});

Deno.test("normalizarRelatorio: by_technique vira objeto preservando a ordem da RPC", () => {
  const { byTechnique } = normalizarRelatorio(RELATORIO_1500);

  assertEquals(Object.keys(byTechnique), ["SLK-T", "F-LAS", "UV"]);
  assertEquals(byTechnique["F-LAS"], { jobs: 500, produced: 45000, lost: 1500 });
});

Deno.test("rodapeRestante: desconta do total do periodo, nao do total lido", () => {
  // 1.500 OS no periodo, 10 na tabela => 1.490 fora dela. O rodape antigo
  // calculava `jobs.length - 10` sobre a fatia e dizia 990.
  assertMatch(rodapeRestante(1500, 10), /^\.\.\. e mais 1\D?490 jobs no per\u00EDodo$/);
});

Deno.test("rodapeRestante: nada fora da tabela nao imprime rodape", () => {
  assertEquals(rodapeRestante(8, 8), "");
  assertEquals(rodapeRestante(0, 0), "");
  // Defensivo: total menor que o exibido nunca deve virar "e mais -2 jobs".
  assertEquals(rodapeRestante(8, 10), "");
});

// ---------------------------------------------------------------------------
// A.14.15 / A.14.30 — relatorio agendado.
//
// Os tres jobs de pg_cron (20261208010000) mandam apenas
// {"report_type":"daily"|"weekly"|"monthly"}: sem destinatarios e sem periodo.
// A validacao da edge exige recipients e datas, entao o agendamento respondia
// 400 em toda execucao e nenhum relatorio saia.
// ---------------------------------------------------------------------------
Deno.test("periodoDoTipo: diario fecha o dia anterior", () => {
  const { inicio, fim } = periodoDoTipo("daily", new Date("2026-12-09T07:20:00.000Z"));

  assertEquals(inicio, "2026-12-08T07:20:00.000Z");
  assertEquals(fim, "2026-12-09T07:20:00.000Z");
});

Deno.test("periodoDoTipo: semanal fecha 7 dias e mensal fecha o mes anterior", () => {
  const agora = new Date("2026-12-09T07:30:00.000Z");

  assertEquals(periodoDoTipo("weekly", agora).inicio, "2026-12-02T07:30:00.000Z");
  assertEquals(periodoDoTipo("monthly", agora).inicio, "2026-11-09T07:30:00.000Z");
});

Deno.test("periodoDoTipo: frequencia desconhecida cai no dia anterior", () => {
  const agora = new Date("2026-12-09T07:20:00.000Z");

  assertEquals(periodoDoTipo("trimestral", agora).inicio, periodoDoTipo("daily", agora).inicio);
});

Deno.test("tipoRelatorioValido: aceita os quatro tipos e recusa o resto", () => {
  assertEquals(tipoRelatorioValido("daily"), "daily");
  assertEquals(tipoRelatorioValido("monthly"), "monthly");
  assertEquals(tipoRelatorioValido("custom"), "custom");
  assertEquals(tipoRelatorioValido("anual"), null);
  assertEquals(tipoRelatorioValido(undefined), null);
  assertEquals(tipoRelatorioValido(7), null);
});

Deno.test("emailsDosPapeis: cruza user_roles com auth.users (profiles nao tem e-mail)", () => {
  const papeis = [{ user_id: "u1" }, { user_id: "u2" }];
  const usuarios = [
    { id: "u1", email: "coord@promo.test" },
    { id: "u2", email: "gerente@promo.test" },
    { id: "u3", email: "operador@promo.test" },
  ];

  assertEquals(emailsDosPapeis(papeis, usuarios), ["coord@promo.test", "gerente@promo.test"]);
});

Deno.test("emailsDosPapeis: usuario com dois papeis recebe um e-mail so", () => {
  const papeis = [{ user_id: "u1" }, { user_id: "u1" }, { user_id: null }];
  const usuarios = [{ id: "u1", email: "chefe@promo.test" }];

  assertEquals(emailsDosPapeis(papeis, usuarios), ["chefe@promo.test"]);
});

Deno.test("emailsDosPapeis: papel sem e-mail no auth nao entra na lista", () => {
  const papeis = [{ user_id: "u1" }, { user_id: "u2" }];
  const usuarios = [{ id: "u1", email: null }, { id: "u2", email: "ok@promo.test" }];

  assertEquals(emailsDosPapeis(papeis, usuarios), ["ok@promo.test"]);
});

Deno.test("PAPEIS_DO_RELATORIO: so papeis de gestao, nunca operador", () => {
  assertEquals([...PAPEIS_DO_RELATORIO], ["coordinator", "manager", "admin"]);
  assert(!PAPEIS_DO_RELATORIO.includes("operator"), "operador nao recebe relatorio de producao");
});
