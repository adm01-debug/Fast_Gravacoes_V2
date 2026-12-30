// A.4.108: item da fila de notificacoes que falhou por falta de provedor de
// envio vira 'pending' de novo (estadoAposFalha) e queima as retentativas ate
// 'failed'. O health-check tem que apontar isso como falha, nao como backlog.
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { itensSemProvedor } from "./itensSemProvedor.ts";

Deno.test("fila sem erro de provedor nao tem item travado", () => {
  assertEquals(
    itensSemProvedor([
      { channel: "email", retry_count: 0, error_log: null },
      { channel: "email", retry_count: 2, error_log: "Falha ao enviar e-mail: 500" },
    ]),
    [],
  );
});

Deno.test("item que falhou por falta de provedor e apontado como travado", () => {
  const travados = itensSemProvedor([
    {
      channel: "email",
      retry_count: 1,
      error_log: "Canal 'email' sem provedor de envio configurado (RESEND_API_KEY ausente)",
    },
    { channel: "whatsapp", retry_count: 1, error_log: "Canal 'whatsapp' sem provedor de envio configurado" },
    { channel: "push", retry_count: 1, error_log: null },
  ]);
  assertEquals(travados.map((i) => i.channel), ["email", "whatsapp"]);
});
