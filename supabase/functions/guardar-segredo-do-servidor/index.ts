// Guarda no cofre (vault do Supabase) o segredo que as rotinas usam na hora da
// chamada. Existe para que NINGUEM grave chave a mao na producao, nem por SELECT
// no painel SQL: quem entrega a chave e o proprio servidor.
//
// A CHAVE NAO VEM NO CORPO. A funcao le a chave do proprio ambiente e so grava o
// que ela mesma conseguiu usar:
//   1. le `SB_SECRET` (a chave que o gateway aceita; medido: a antiga do banco da
//      401, a `sb_secret_` da 200). Se nao existir, cai para `SUPABASE_SERVICE_ROLE_KEY`;
//   2. TESTA a chave contra o gateway de verdade -- chama `auth/v1/user` sem JWT e
//      exige que o gateway aceite a chave (401 "sem JWT" e sucesso: a chave passou);
//      chave recusada pelo gateway nao vai para o cofre;
//   3. so entao grava no vault, por `cofre_do_servidor_gravar` (SECURITY DEFINER em
//      public que chama a de app_private -- o PostgREST so expoe `public`).
//
// Entrada: {} (nada obrigatorio). Exige, ao mesmo tempo:
//   - o segredo de cron (`x-cron-secret` ou `Authorization: Bearer <CRON_SECRET>`),
//     fail-closed: sem CRON_SECRET configurado a funcao recusa;
//   - um JWT de usuario que exista em auth.users;
//   - o papel `admin` ativo em public.user_roles, conferido no banco.
//
// Nao devolve a chave em nenhuma hipotese: a resposta so diz o nome, o tamanho e
// quantos caracteres o gateway aceitou. O valor nunca vai para log.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { requireCronSecret } from "../_shared/cronAuth.ts";

const NOME = "SERVICE_ROLE_KEY";
const TAMANHO_MINIMO = 20;

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// A chave do servidor, na ordem em que o projeto a publica. `SB_SECRET` primeiro
// porque e a que o gateway aceita; a antiga `SERVICE_ROLE_KEY` do banco da 401.
function chaveDoAmbiente(): { chave: string; de: string } | null {
  const candidatos = [
    ["SB_SECRET", Deno.env.get("SB_SECRET")],
    ["SUPABASE_SERVICE_ROLE_KEY", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")],
    ["SERVICE_ROLE_KEY", Deno.env.get("SERVICE_ROLE_KEY")],
  ] as const;
  for (const [de, valor] of candidatos) {
    const limpo = (valor ?? "").trim();
    if (limpo.length >= TAMANHO_MINIMO) return { chave: limpo, de };
  }
  return null;
}

// Testa a chave no gateway de verdade: sem JWT de usuario, a resposta correta do
// gateway e 401 (chave valida, usuario ausente). Chave invalida tambem da 401, mas
// com corpo distinto -- por isso conferimos a mensagem, nao so o status.
async function gatewayAceita(
  supabaseUrl: string,
  chave: string,
): Promise<{ ok: boolean; detalhe: string }> {
  const resposta = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: chave, Authorization: `Bearer ${chave}` },
  });
  const corpo = await resposta.text();
  const semJwt = /missing authorization header|invalid jwt|jwt/i.test(corpo);
  if (resposta.status === 401 && semJwt) return { ok: true, detalhe: "401 sem JWT (chave aceita)" };
  if (resposta.status === 200) return { ok: true, detalhe: "200 (chave aceita)" };
  return { ok: false, detalhe: `${resposta.status}: ${corpo.slice(0, 120)}` };
}

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

  const semCron = requireCronSecret(req, { failClosed: true });
  if (semCron) return semCron;

  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceKey) return json({ error: "funcao sem configuracao" }, 500);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  if (!jwt) return json({ error: "sem credencial de usuario" }, 401);
  const { data: usuario, error: erroUsuario } = await admin.auth.getUser(jwt);
  if (erroUsuario || !usuario?.user) return json({ error: "credencial de usuario invalida" }, 401);

  const { data: papeis, error: erroPapeis } = await admin
    .from("user_roles")
    .select("role, is_active")
    .eq("user_id", usuario.user.id);

  if (erroPapeis) return json({ error: "nao foi possivel conferir o papel" }, 500);
  const ehAdmin = (papeis ?? []).some(
    (p: { role: string; is_active: boolean | null }) => p.role === "admin" && p.is_active !== false,
  );
  if (!ehAdmin) return json({ error: "somente admin grava segredo do servidor" }, 403);

  // A chave vem do ambiente, nunca do corpo.
  const achada = chaveDoAmbiente();
  if (!achada) return json({ error: "funcao sem SB_SECRET no ambiente" }, 500);

  const teste = await gatewayAceita(supabaseUrl, achada.chave);
  if (!teste.ok) {
    console.error("[guardar-segredo-do-servidor] gateway recusou a chave do ambiente", teste.detalhe);
    return json({ error: "a chave do ambiente nao e aceita pelo gateway", detalhe: teste.detalhe }, 502);
  }

  // O vault e a unica copia: a funcao de banco faz UPDATE quando o segredo ja
  // existe e INSERT quando nao.
  const { error: erroGrava } = await admin.rpc("cofre_do_servidor_gravar", {
    p_nome: NOME,
    p_valor: achada.chave,
  });

  if (erroGrava) {
    console.error("[guardar-segredo-do-servidor] falhou ao gravar", erroGrava.message);
    return json({ error: "nao foi possivel gravar no cofre" }, 500);
  }

  return json({
    ok: true,
    nome: NOME,
    tamanho: achada.chave.length,
    de: achada.de,
    gateway: teste.detalhe,
    por: usuario.user.id,
  });
});
