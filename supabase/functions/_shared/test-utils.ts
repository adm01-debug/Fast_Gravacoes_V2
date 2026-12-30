/**
 * A.22b.74 - harness generico de contrato para Edge Functions.
 *
 * Cada function que expoe `handler(req)` descreve suas respostas esperadas
 * como casos e o harness registra um `Deno.test` por caso, sempre com as
 * mesmas garantias: o handler resolve (nao lanca), devolve um dos status
 * declarados e, quando exigido, entrega CORS na resposta.
 */

export type HandlerDeEdge = (req: Request) => Promise<Response> | Response;

export interface CasoDeContrato {
  nome: string;
  montar: () => Request | Promise<Request>;
  esperado: number | number[];
  /** Recebe o corpo ja parseado como JSON (ou o texto, se nao for JSON). */
  verificar?: (resp: Response, corpo: unknown) => void | Promise<void>;
  /** Exige `Access-Control-Allow-Origin` na resposta (preflight/CORS). */
  exigirCors?: boolean;
}

export interface OpcoesDoHarness {
  /** `sanitizeOps`/`sanitizeResources` do Deno.test. Default: false. */
  sanitizar?: boolean;
}

export function requestJson(
  metodo: string,
  corpo: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request("http://localhost:8000", {
    method: metodo,
    headers: { "Content-Type": "application/json", ...headers },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
}

function assertStatus(status: number, esperado: number | number[], nome: string): void {
  const aceitos = Array.isArray(esperado) ? esperado : [esperado];
  if (!aceitos.includes(status)) {
    throw new Error(
      `Contrato violado em "${nome}": status ${status}, esperado ${aceitos.join(" ou ")}`,
    );
  }
}

export async function rodarCaso(handler: HandlerDeEdge, caso: CasoDeContrato): Promise<void> {
  const req = await caso.montar();
  let resp: Response;
  try {
    resp = await handler(req);
  } catch (erro) {
    throw new Error(
      `Contrato violado em "${caso.nome}": o handler lancou ${
        erro instanceof Error ? erro.message : String(erro)
      }`,
    );
  }
  assertStatus(resp.status, caso.esperado, caso.nome);
  if (caso.exigirCors && !resp.headers.get("Access-Control-Allow-Origin")) {
    throw new Error(
      `Contrato violado em "${caso.nome}": resposta sem Access-Control-Allow-Origin`,
    );
  }
  if (caso.verificar) {
    const texto = await resp.clone().text();
    let corpo: unknown = texto;
    try {
      corpo = texto ? JSON.parse(texto) : null;
    } catch {
      // resposta nao-JSON fica como texto puro
    }
    await caso.verificar(resp, corpo);
  } else {
    await resp.body?.cancel();
  }
}

export function runContractSuite(
  nome: string,
  handler: HandlerDeEdge,
  casos: CasoDeContrato[],
  opcoes: OpcoesDoHarness = {},
): void {
  for (const caso of casos) {
    Deno.test({
      name: `${nome}: contrato - ${caso.nome}`,
      sanitizeOps: opcoes.sanitizar ?? false,
      sanitizeResources: opcoes.sanitizar ?? false,
      async fn() {
        await rodarCaso(handler, caso);
      },
    });
  }
}
