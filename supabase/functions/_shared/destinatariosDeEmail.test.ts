import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { destinatariosDoEmail, usuariosComEmail } from "./destinatariosDeEmail.ts";

const TODOS = ["ana", "bruno", "carla"];

Deno.test("sem nenhuma preferencia salva, todos recebem (opt-out)", () => {
  assertEquals(
    destinatariosDoEmail(TODOS, [], { tipo: "due", machineId: "m1", tipoDesligado: "tpm_off" }),
    TODOS,
  );
  assertEquals(
    destinatariosDoEmail(TODOS, null, { tipo: "critical", machineId: "m1", tipoDesligado: "loss_risk_off" }),
    TODOS,
  );
});

Deno.test("email_enabled=false tira o usuario; os demais seguem recebendo", () => {
  const prefs = [{ user_id: "bruno", email_enabled: false, notification_types: null, machine_filters: [] }];
  assertEquals(
    destinatariosDoEmail(TODOS, prefs, { tipo: "overdue", machineId: "m1", tipoDesligado: "tpm_off" }),
    ["ana", "carla"],
  );
});

Deno.test("tipo desligado no canal silencia so aquele canal", () => {
  const prefs = [
    { user_id: "ana", email_enabled: true, notification_types: ["upcoming", "due", "overdue", "critical", "tpm_off"], machine_filters: [] },
    { user_id: "bruno", email_enabled: true, notification_types: ["critical", "loss_risk_off"], machine_filters: [] },
  ];
  // ana desligou os e-mails de manutencao e bruno so quer severidade critical:
  // para um alerta 'due' so carla (sem preferencia salva) recebe.
  assertEquals(
    destinatariosDoEmail(TODOS, prefs, { tipo: "due", machineId: "m1", tipoDesligado: "tpm_off" }),
    ["carla"],
  );
  // bruno desligou o risco de perda, mas quer o alerta critico de manutencao.
  assertEquals(
    destinatariosDoEmail(TODOS, prefs, { tipo: "critical", machineId: "m1", tipoDesligado: "loss_risk_off" }),
    ["ana", "carla"],
  );
});

Deno.test("lista de tipos salva filtra severidade; vazia nao restringe", () => {
  const prefs = [
    { user_id: "ana", email_enabled: true, notification_types: ["critical"], machine_filters: [] },
    { user_id: "bruno", email_enabled: true, notification_types: null, machine_filters: [] },
  ];
  assertEquals(
    destinatariosDoEmail(TODOS, prefs, { tipo: "upcoming", machineId: "m1", tipoDesligado: "tpm_off" }),
    ["bruno", "carla"],
  );
  assertEquals(
    destinatariosDoEmail(TODOS, prefs, { tipo: "critical", machineId: "m1", tipoDesligado: "tpm_off" }),
    TODOS,
  );
});

Deno.test("machine_filters: lista vazia = todas; com filtro, so as maquinas marcadas", () => {
  const prefs = [
    { user_id: "ana", email_enabled: true, notification_types: null, machine_filters: ["m1"] },
    { user_id: "bruno", email_enabled: true, notification_types: null, machine_filters: ["m2"] },
  ];
  assertEquals(
    destinatariosDoEmail(TODOS, prefs, { tipo: "due", machineId: "m1", tipoDesligado: "tpm_off" }),
    ["ana", "carla"],
  );
  // Alerta sem maquina nao passa pelo filtro de quem escolheu maquinas.
  assertEquals(
    destinatariosDoEmail(TODOS, prefs, { tipo: "due", machineId: null, tipoDesligado: "tpm_off" }),
    ["carla"],
  );
});

Deno.test("sem usuarios no Auth ninguem e retornado (nao ha para quem enviar)", () => {
  assertEquals(
    destinatariosDoEmail([], [], { tipo: "due", machineId: "m1", tipoDesligado: "tpm_off" }),
    [],
  );
});

Deno.test("usuariosComEmail pagina ate o fim e ignora quem nao tem e-mail", async () => {
  const paginas: Record<number, Array<{ id: string; email?: string | null }>> = {
    1: [{ id: "u1", email: "a@x.com" }, { id: "u2", email: null }],
    2: [{ id: "u3", email: "c@x.com" }],
  };
  let chamadas = 0;
  const cliente = {
    auth: {
      admin: {
        listUsers: ({ page }: { page: number; perPage: number }) => {
          chamadas++;
          // A primeira pagina devolve 1000 linhas para forcar a segunda chamada.
          if (page === 1) {
            const users = Array.from({ length: 999 }, (_, i) => ({ id: `fake-${i}`, email: `f${i}@x.com` }));
            users.push({ id: "u1", email: "a@x.com" });
            return Promise.resolve({ data: { users } });
          }
          return Promise.resolve({ data: { users: [{ id: "u3", email: "c@x.com" }, { id: "u4", email: null }] } });
        },
      },
    },
  };
  const lista = await usuariosComEmail(cliente);
  assertEquals(chamadas, 2);
  assertEquals(lista.length, 1001);
  assertEquals(lista[999], { id: "u1", email: "a@x.com" });
  assertEquals(lista[1000], { id: "u3", email: "c@x.com" });
  assertEquals(paginas[2].length, 1);
});