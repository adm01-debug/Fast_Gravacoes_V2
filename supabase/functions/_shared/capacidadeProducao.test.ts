import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  capacidadePorTecnica,
  type TecnicaDeCapacidade,
  type TrabalhoDeCapacidade,
} from "./capacidadeProducao.ts";

const AGORA = new Date("2026-12-16T15:00:00Z");

const TECNICAS: TecnicaDeCapacidade[] = [
  { id: "t1", name: "Serigrafia", setup_time: 30 },
  { id: "t2", name: "Bordado", setup_time: 20 },
  { id: "t3", name: "Laser", setup_time: 10 },
];

function job(over: Partial<TrabalhoDeCapacidade>): TrabalhoDeCapacidade {
  return {
    technique_id: "t1",
    quantity: 100,
    produced_quantity: 0,
    status: "queue",
    actual_end_time: null,
    ...over,
  };
}

Deno.test("fila soma as unidades pendentes por tecnica, nunca negativo", () => {
  const { tecnicas } = capacidadePorTecnica(TECNICAS, [
    job({ quantity: 100, produced_quantity: 40 }),
    job({ quantity: 50, produced_quantity: 0 }),
    job({ quantity: 10, produced_quantity: 10 }),
    job({ quantity: 30, produced_quantity: 80 }),
  ], { agora: AGORA });

  const serigrafia = tecnicas.find((t) => t.technique_id === "t1")!;
  assertEquals(serigrafia.jobs_em_fila, 4);
  assertEquals(serigrafia.unidades_em_fila, 60 + 50 + 0 + 0);
  assertEquals(serigrafia.estimativa, true);
  assertEquals(serigrafia.dias_de_fila, null);
});

Deno.test("capacidade usa o historico de jobs finalizados: unidades por dia com producao", () => {
  const { tecnicas } = capacidadePorTecnica(TECNICAS, [
    job({ status: "finished", quantity: 200, produced_quantity: 200, actual_end_time: "2026-12-15T18:00:00Z" }),
    job({ status: "finished", quantity: 100, produced_quantity: 100, actual_end_time: "2026-12-15T20:00:00Z" }),
    job({ status: "finished", quantity: 300, produced_quantity: 300, actual_end_time: "2026-12-14T13:00:00Z" }),
    job({ quantity: 600, produced_quantity: 0 }),
  ], { agora: AGORA });

  const serigrafia = tecnicas.find((t) => t.technique_id === "t1")!;
  assertEquals(serigrafia.dias_com_producao, 2);
  assertEquals(serigrafia.unidades_concluidas, 600);
  assertEquals(serigrafia.capacidade_unidades_dia, 300);
  assertEquals(serigrafia.unidades_em_fila, 600);
  assertEquals(serigrafia.dias_de_fila, 2);
  assertEquals(serigrafia.estimativa, false);
});

Deno.test("dias de fila arredonda para cima e zera quando nao ha fila", () => {
  const comFila = capacidadePorTecnica([{ id: "t1", name: "Serigrafia" }], [
    job({ status: "finished", quantity: 100, produced_quantity: 100, actual_end_time: "2026-12-15T18:00:00Z" }),
    job({ quantity: 101, produced_quantity: 0 }),
  ], { agora: AGORA });
  assertEquals(comFila.tecnicas[0].dias_de_fila, 2);

  const semFila = capacidadePorTecnica([{ id: "t1", name: "Serigrafia" }], [
    job({ status: "finished", quantity: 100, produced_quantity: 100, actual_end_time: "2026-12-15T18:00:00Z" }),
  ], { agora: AGORA });
  assertEquals(semFila.tecnicas[0].dias_de_fila, 0);
});

Deno.test("historico fora da janela nao conta e deixa a tecnica em estimativa", () => {
  const { tecnicas } = capacidadePorTecnica(TECNICAS, [
    job({ status: "finished", quantity: 500, produced_quantity: 500, actual_end_time: "2026-06-01T18:00:00Z" }),
    job({ quantity: 300, produced_quantity: 0 }),
  ], { agora: AGORA, janelaDias: 30 });

  const serigrafia = tecnicas.find((t) => t.technique_id === "t1")!;
  assertEquals(serigrafia.dias_com_producao, 0);
  assertEquals(serigrafia.capacidade_unidades_dia, null);
  assertEquals(serigrafia.estimativa, true);
  assertEquals(serigrafia.unidades_em_fila, 300);
});

Deno.test("jobs cancelados saem da fila; rework e delayed continuam nela", () => {
  const { tecnicas } = capacidadePorTecnica([{ id: "t1", name: "Serigrafia" }], [
    job({ status: "cancelled", quantity: 100 }),
    job({ status: "rework", quantity: 10 }),
    job({ status: "delayed", quantity: 5 }),
  ], { agora: AGORA });

  assertEquals(tecnicas[0].jobs_em_fila, 2);
  assertEquals(tecnicas[0].unidades_em_fila, 15);
});

Deno.test("job sem tecnica aparece no fim da lista, com o volume descoberto", () => {
  const { tecnicas, total } = capacidadePorTecnica(TECNICAS, [
    job({ technique_id: null, quantity: 70 }),
  ], { agora: AGORA });

  const semTecnica = tecnicas[tecnicas.length - 1];
  assertEquals(tecnicas.length, 4);
  assertEquals(semTecnica.technique_id, null);
  assertEquals(semTecnica.nome, "Sem tecnica");
  assertEquals(semTecnica.unidades_em_fila, 70);
  assertEquals(total.unidades_em_fila, 70);
  assertEquals(total.jobs_em_fila, 1);
});

Deno.test("tecnica cadastrada e sem nenhum job continua na resposta, zerada", () => {
  const { tecnicas } = capacidadePorTecnica(TECNICAS, [], { agora: AGORA });

  const laser = tecnicas.find((t) => t.technique_id === "t3")!;
  assertEquals(tecnicas.length, 3);
  assertEquals(laser.unidades_em_fila, 0);
  assertEquals(laser.dias_de_fila, null);
  assertEquals(laser.setup_time_min, 10);
});

Deno.test("total agrega somente tecnicas com historico e fica estimativa sem nenhuma", () => {
  const comHistorico = capacidadePorTecnica(TECNICAS, [
    job({ technique_id: "t1", status: "finished", quantity: 100, produced_quantity: 100, actual_end_time: "2026-12-15T18:00:00Z" }),
    job({ technique_id: "t2", status: "finished", quantity: 50, produced_quantity: 50, actual_end_time: "2026-12-15T18:00:00Z" }),
    job({ technique_id: "t1", quantity: 300 }),
    job({ technique_id: "t2", quantity: 100 }),
  ], { agora: AGORA });

  assertEquals(comHistorico.total.capacidade_unidades_dia, 150);
  assertEquals(comHistorico.total.unidades_em_fila, 400);
  assertEquals(comHistorico.total.dias_de_fila, 3);
  assertEquals(comHistorico.total.estimativa, false);

  const semHistorico = capacidadePorTecnica(TECNICAS, [job({ quantity: 100 })], { agora: AGORA });
  assertEquals(semHistorico.total.capacidade_unidades_dia, null);
  assertEquals(semHistorico.total.dias_de_fila, null);
  assertEquals(semHistorico.total.estimativa, true);
});
