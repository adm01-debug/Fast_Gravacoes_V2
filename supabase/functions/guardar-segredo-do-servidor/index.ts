// Guarda no cofre (vault do Supabase) o segredo que as rotinas usam na hora da
// chamada. Existe para que NINGUEM grave chave a mao na producao, nem por SELECT
// no painel SQL: quem entrega a chave e o proprio servidor, autenticado duas vezes.
//
// Entrada: { nome: "SERVICE_ROLE_KEY", valor: "<segredo>" }
// Exige, ao mesmo tempo:
//   1. o segredo de cron (`x-cron-secret` ou `Authorization: Bearer <CRON_SECRET>`),
//      fail-closed: sem CRON_SECRET configurado a funcao recusa;
//   2. um JWT de usuario que exista em auth.users (ninguem anonimo escreve);
//   3. o papel `admin` ativo em public.user_roles, conferido no banco.
//
// Nao devolve o segredo em nenhuma hipotese: a resposta so diz o nome gravado e o
// tamanho. O valor nunca vai para log.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { requireCronSecret } from "../_shared/cronAuth.ts";

const NOMES_ACEITOS = new Set(["SERVICE_ROLE_KEY"]);
const TAMANHO_MAXIMO = 4096;

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method Not Allowed" }, 405);

  const semCron = requireCronSecret(req, { failClosed: true });
  if (semCron) return semCron;

  let corpo: { nome?: string; valor?: string };
  try {
    corpo = await req.json();
  } catch {
    return json({ error: "corpo invalido" }, 400);
  }

  const nome = (corpo.nome ?? "").trim();
  const valor = (corpo.valor ?? "").trim();
  if (!NOMES_ACEITOS.has(nome)) {
    return json({ error: `nome nao aceito: ${nome || "(vazio)"}` }, 400);
  }
  if (valor.length < 20 || valor.length > TAMANHO_MAXIMO) {
    return json({ error: "valor fora do tamanho esperado" }, 400);
  }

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

  // O vault e a unica copia: UPDATE quando o segredo ja existe, INSERT quando nao.
  const { error: erroGrava } = await admin.rpc("cofre_do_servidor_gravar", {
    p_nome: nome,
    p_valor: valor,
  });

  if (erroGrava) {
    console.error("[guardar-segredo-do-servidor] falhou ao gravar", erroGrava.message);
    return json({ error: "nao foi possivel gravar no cofre" }, 500);
  }

  return json({ ok: true, nome, tamanho: valor.length, por: usuario.user.id });
});
