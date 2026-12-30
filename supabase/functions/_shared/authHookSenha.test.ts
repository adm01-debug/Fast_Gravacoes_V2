import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { decidirTentativaDeSenha, type DepsHookSenha } from "./authHookSenha.ts";

const AGORA = new Date("2026-12-25T12:00:00Z");

function deps(travadaAte: string | null, email: string | null = "A@B.com "): DepsHookSenha & { consultado: string[] } {
  const consultado: string[] = [];
  return {
    consultado,
    emailDoUsuario: () => Promise.resolve(email),
    travadaAte: (e) => {
      consultado.push(e);
      return Promise.resolve(travadaAte);
    },
  };
}

Deno.test("conta travada é recusada mesmo com a senha certa, sem derrubar sessões", async () => {
  const d = deps("2026-12-25T12:05:00Z");
  const r = await decidirTentativaDeSenha({ user_id: "u1", valid: true }, d, AGORA);
  assertEquals(r.decision, "reject");
  assertEquals(r.decision === "reject" && r.should_logout_user, false);
  assertEquals(d.consultado, ["a@b.com"]);
});

Deno.test("trava vencida, sem trava, sem e-mail ou payload estranho seguem o Auth", async () => {
  for (const d of [deps("2026-12-25T11:59:00Z"), deps(null), deps("2026-12-25T12:05:00Z", null)]) {
    assertEquals(await decidirTentativaDeSenha({ user_id: "u1", valid: false }, d, AGORA), { decision: "continue" });
  }
  assertEquals(await decidirTentativaDeSenha({}, deps("2026-12-25T12:05:00Z"), AGORA), { decision: "continue" });
});
