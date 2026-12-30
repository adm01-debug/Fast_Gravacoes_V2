import { forwardToSentry } from "./index.ts";

// Dados inventados. Se algum aparecer no que sai, a máscara foi retirada ou furada.
const EMAIL = 'fulano.teste@exemplo.com.br';
const CPF = '529.982.247-25';
const FONE = '(11) 98765-4321';
const IP = '203.0.113.77';
// Token falso, montado em partes para o verificador de segredos não o tomar por um de verdade.
const JWT = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'abcdefghij1234567890'].join('.');
const ID = '3f2b1c9a-4d5e-4a6b-8c7d-9e0f1a2b3c4d';
const TEXTO = `falhou para ${EMAIL} cpf ${CPF} tel ${FONE} ip ${IP} com ${JWT}`;
const PROIBIDOS = [EMAIL, CPF, '52998224725', FONE, '98765-4321', IP, JWT, 'Fulano de Tal'];

function exigir(condicao: boolean, mensagem: string): void {
  if (!condicao) throw new Error(mensagem);
}

function conferirEnvio(corpo: string): void {
  exigir(corpo.length > 0, 'nada foi enviado');
  for (const dado of PROIBIDOS) exigir(!corpo.includes(dado), `saiu dado de pessoa: ${dado}`);
  exigir(/falhou para \[email\]/i.test(corpo), 'o erro técnico precisa continuar legível');
}

/** Troca o fetch global e devolve o que seria enviado. */
async function capturar(envio: () => unknown): Promise<string> {
  const original = globalThis.fetch;
  let corpo = '';
  globalThis.fetch = ((_url: unknown, opcoes?: RequestInit) => {
    corpo += String(opcoes?.body ?? '');
    return Promise.resolve(new Response('{}', { status: 200 }));
  }) as typeof fetch;
  try {
    await envio();
  } finally {
    globalThis.fetch = original;
  }
  return corpo;
}

Deno.test("forwardToSentry não deixa dado de pessoa sair", async () => {
  const corpo = await capturar(() =>
    forwardToSentry(
      "https://chave@o0.ingest.de.sentry.io/1",
      { status: "fail", checks: { banco: { status: "fail", output: TEXTO, observedValue: { email: EMAIL, obs: TEXTO } } } },
      ID,
    )
  );
  conferirEnvio(corpo);
  exigir(corpo.includes(ID), "o identificador da requisição precisa ficar");
});
