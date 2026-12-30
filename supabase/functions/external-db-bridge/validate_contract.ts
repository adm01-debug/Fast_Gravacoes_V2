// A.21.58: era um script solto que chamava testBridge() no topo do modulo —
// ninguem executava e, se alguem rodasse, batia na bridge em producao com
// service role. Virou funcao exportada (import.meta.main abaixo).
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const EDGE_FUNCTION_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/external-db-bridge`;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

export async function testBridge(): Promise<number> {
  console.log("🚀 Starting Edge Function Contract Validation...");
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, SERVICE_ROLE_KEY);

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
        params: { p_user_id: "00000000-0000-0000-0000-000000000000" } // Dummy UUID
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
      validate: (res: any) => res.error && res.telemetry && res.telemetry.severity === "error"
    },
    {
      name: "Error Handling Contract",
      payload: {
        action: "select",
        table: "non_existent_table"
      },
      validate: (res: any) => res.error && res.telemetry && res.telemetry.severity === "error"
    }
  ];

  let passed = 0;
  for (const test of contratos) {
    try {
      console.log(`\nTesting: ${test.name}...`);
      const response = await fetch(EDGE_FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SERVICE_ROLE_KEY}`
        },
        body: JSON.stringify(test.payload),
        signal: AbortSignal.timeout(15_000),
      });

      const body = await response.json();
      if (test.validate(body)) {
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
