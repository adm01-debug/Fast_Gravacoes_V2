// A.21.58: era um script solto que chamava testBridge() no topo do modulo —
// ninguem executava e, se alguem rodasse, batia na bridge em producao com
// service role. Virou funcao exportada (import.meta.main abaixo).
//
// A bridge exige sessao de USUARIO admin/manager com MFA (AAL2); service role
// nao e usuario e recebe 401. Variaveis de ambiente:
//   SUPABASE_URL, SUPABASE_ANON_KEY
//   BRIDGE_USER_ACCESS_TOKEN  access token da sessao ja verificada no MFA
//                             (login e senha sozinhos dao AAL1: 403 MFA_REQUIRED)

export async function testBridge(): Promise<number> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const accessToken = Deno.env.get("BRIDGE_USER_ACCESS_TOKEN");
  if (!supabaseUrl || !anonKey || !accessToken) {
    console.error("Defina SUPABASE_URL, SUPABASE_ANON_KEY e BRIDGE_USER_ACCESS_TOKEN.");
    return 0;
  }
  const edgeFunctionUrl = `${supabaseUrl}/functions/v1/external-db-bridge`;

  console.log("🚀 Starting Edge Function Contract Validation...");

  const contratos = [
    {
      name: "Select Action Contract",
      payload: {
        action: "select",
        table: "jobs",
        params: { limit: 1 }
      },
      validate: (res: any) => res.data && Array.isArray(res.data) && res.meta && typeof res.meta.duration_ms === "number"
    },
    {
      name: "RPC Action Contract",
      payload: {
        action: "rpc",
        rpc: "get_user_role",
        params: { _user_id: "00000000-0000-0000-0000-000000000000" } // Dummy UUID
      },
      validate: (res: any) => res.data !== undefined && res.meta
    },
    {
      name: "Blocked Table Contract",
      payload: {
        action: "select",
        // job_status_audit e a trilha de alteracao de OS: fica fora da
        // allowlist (SEG-04) e precisa responder 400, nunca dados.
        table: "job_status_audit"
      },
      // A recusa acontece na validacao, antes da consulta: 400, sem telemetria.
      validate: (res: any, status: number) => status === 400 && res.error === "Tabela não permitida"
    },
    {
      name: "Error Handling Contract",
      payload: {
        action: "select",
        table: "non_existent_table"
      },
      validate: (res: any, status: number) => status === 400 && res.error === "Tabela não permitida"
    }
  ];

  let passed = 0;
  for (const test of contratos) {
    try {
      console.log(`\nTesting: ${test.name}...`);
      const response = await fetch(edgeFunctionUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": anonKey,
          "Authorization": `Bearer ${accessToken}`
        },
        body: JSON.stringify(test.payload),
        signal: AbortSignal.timeout(15_000),
      });

      const body = await response.json();
      if (test.validate(body, response.status)) {
        console.log(`✅ ${test.name} passed.`);
        passed++;
      } else {
        console.error(`❌ ${test.name} failed validation.`, body);
      }
    } catch (err) {
      console.error(`❌ ${test.name} exception:`, err);
    }
  }

  console.log(`\n📊 Summary: ${passed}/${contratos.length} tests passed.`);
  return passed;
}

if (import.meta.main) {
  const passaram = await testBridge();
  if (passaram === 0) Deno.exit(1);
}
