// Regras HTTP comuns das Edge Functions.
//
// Uso (logo depois do preflight, antes de auth/cron):
//   const naoPermitido = assertMethod(req, ["POST"], getCorsHeaders(req));
//   if (naoPermitido) return naoPermitido;

/** 405 com `Allow` quando o método não está na lista; null = pode prosseguir. */
export function assertMethod(
  req: Request,
  permitidos: readonly string[],
  corsHeaders: Record<string, string>,
): Response | null {
  if (permitidos.includes(req.method)) return null;
  return new Response(JSON.stringify({ error: "Método não permitido" }), {
    status: 405,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      Allow: permitidos.join(", "),
    },
  });
}
