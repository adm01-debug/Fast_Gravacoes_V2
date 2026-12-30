import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { requireUserOrCronSecret } from "../_shared/cronAuth.ts";
import { authenticate, requireRole } from "../_shared/auth.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";
import { getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { assertMethod } from "../_shared/http.ts";
import { computeStockCoverage } from "../_shared/inventoryIntelligence.ts";

serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const naoPermitido = assertMethod(req, ['POST'], getCorsHeaders(req));
  if (naoPermitido) return naoPermitido;

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const unauthorized = await requireUserOrCronSecret(req, {
    supabaseUrl,
    supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    corsHeaders: getCorsHeaders(req),
  });
  if (unauthorized) return unauthorized;

  try {
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // requireUserOrCronSecret above accepts either an authenticated user or the
    // cron secret. When a user session is presented, also enforce that the user
    // holds the admin role ? this endpoint recalculates data for the entire
    // inventory and must not be callable by any signed-in user.
    // A0164: a identidade vem do authenticate() comum (mesma leitura de
    // user_roles, com envelope padronizado), sem getUser() local.
    if (req.headers.get('authorization')) {
      const requestId = getOrCreateRequestId(req);
      const cors = withRequestId(getCorsHeaders(req), requestId);
      const auth = await authenticate(req, {
        supabaseUrl,
        supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
        requestId,
        corsHeaders: cors,
      });
      // Bearer que nao resolve sessao (service_role dos crons) ja passou pelo
      // cron secret em requireUserOrCronSecret: aqui so se aplica o papel.
      if (auth.ok) {
        const forbidden = requireRole(auth.ctx, ['admin'], { requestId, corsHeaders: cors });
        if (forbidden) return forbidden;

        // Recalcula o estoque inteiro a cada chamada: teto por usuário. O cron
        // não resolve sessão e, por isso, não entra na conta.
        const rateLimited = await checkRateLimit(supabase, {
          endpoint: 'calculate-inventory-intelligence',
          identity: { userId: auth.ctx.userId, email: auth.ctx.email },
          max: 20,
          windowSeconds: 3600,
          corsHeaders: cors,
          requestId,
        });
        if (rateLimited) return rateLimited;
      } else if (auth.response.status !== 401) {
        return auth.response;
      }
    }

    console.log('Starting inventory intelligence calculation...');

    // 1. Fetch all items
    const { data: items, error: itemsError } = await supabase
      .from('inventory_items')
      // `current_stock` entra para calcular `days_of_supply`: sem gravar essa
      // coluna, quem lia o estoque (painel de cadeia de suprimentos) tinha de
      // inventar prazo de recompra e percentual de resiliencia.
      .select('id, name, current_stock');

    if (itemsError) throw itemsError;

    // 2. Fetch movements from last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data: movements, error: movesError } = await supabase
      .from('inventory_movements')
      .select('item_id, quantity, type, created_at')
      .eq('type', 'OUT')
      .gte('created_at', thirtyDaysAgo.toISOString());

    if (movesError) throw movesError;

    // 3. Process items
    const updates = items.map(item => {
      const itemMoves = movements.filter(m => m.item_id === item.id);
      const totalConsumed = itemMoves.reduce((sum, m) => sum + Number(m.quantity), 0);
      
      const { dailyUsageAvg, daysOfSupply } = computeStockCoverage({
        currentStock: item.current_stock,
        consumedInWindow: totalConsumed,
        windowDays: 30,
      });

      return {
        id: item.id,
        daily_usage_avg: dailyUsageAvg,
        days_of_supply: daysOfSupply,
        updated_at: new Date().toISOString()
      };
    });

    // 4. Update database
    const { error: updateError } = await supabase
      .from('inventory_items')
      .upsert(updates);

    if (updateError) throw updateError;

    // A resposta carrega so o que foi medido. Antes vinha `accuracy: 98.5`
    // fixo, um numero que nenhuma conta do endpoint produzia.
    return new Response(JSON.stringify({
      success: true,
      processedItems: items.length,
      movementsAnalyzed: movements.length,
      windowDays: 30,
    }), {
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    console.error('Error in inventory intelligence:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
