import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { requireCronSecret } from "../_shared/cronAuth.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";
import { requireCronSecret } from "../_shared/cronAuth.ts";
import { parseOrError } from "../_shared/validate.ts";
import { getOrCreateRequestId } from "../_shared/logger.ts";
import { validateIPRequestSchema } from "../_shared/validation.ts";

// IPv4-only general-prefix CIDR match (any /0-/32, not just /8, /16, /24).
function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(p => Number.isNaN(p) || p < 0 || p > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function ipMatchesCidr(ip: string, cidr: string): boolean {
  if (!cidr.includes('/')) return ip === cidr;
  const [network, bitsStr] = cidr.split('/');
  const bits = parseInt(bitsStr, 10);
  const ipInt = ipv4ToInt(ip);
  const networkInt = ipv4ToInt(network);
  if (ipInt === null || networkInt === null || Number.isNaN(bits) || bits < 0 || bits > 32) return false;
  if (bits === 0) return true;
  const mask = (0xffffffff << (32 - bits)) >>> 0;
  return (ipInt & mask) === (networkInt & mask);
}

// The client cannot be trusted to report its own IP — that defeats the whole
// point of an allowlist. Derive it from the platform-set forwarding header.
function getClientIp(req: Request): string | null {
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) return forwardedFor.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return null;
}

serve(async (req) => {
  // Handle CORS preflight requests
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

<<<<<<< HEAD
    // A.21.2: mesma porta de CRON_SECRET usada pelas demais functions de cron
    // (x-cron-secret ou Bearer <secret>, fail-closed se o segredo nao existir).
    const unauthorized = requireCronSecret(req, {
      failClosed: true,
      corsHeaders: getCorsHeaders(req),
    });
    if (unauthorized) return unauthorized;
=======
    // A.21.2/QA.019: a trava compara com WEBHOOK_API_KEY/CRON_API_KEY, que
    // nunca existiram nos secrets — a function respondia 401 sempre. O guard
    // padrao do repo e o CRON_SECRET (x-cron-secret ou Bearer), fail-closed
    // porque escreve em login_audit com service role.
    const semSegredo = requireCronSecret(req, {
      failClosed: true,
      corsHeaders: getCorsHeaders(req),
    });
    if (semSegredo) return semSegredo;
>>>>>>> origin/main

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const parsed = await parseOrError(validateIPRequestSchema, req, { corsHeaders: getCorsHeaders(req), requestId: getOrCreateRequestId(req) });
    if (parsed.response) return parsed.response;
    const { user_id, user_email, user_agent, action, failure_reason } = parsed.data;
    // Server-derived — never trust a client-supplied IP for an allowlist decision.
    const ip_address = getClientIp(req);

    // Abuse mitigation: o gateway exige JWT válido (verify_jwt = true em
    // config.toml) mas qualquer sessão pode gravar em login_audit.
    // Limitamos por IP para impedir enumeração/flood de registros.
    const limited = await checkRateLimit(supabase, {
      endpoint: 'validate-login-ip',
      identity: { ip: ip_address },
      max: 30,
      windowSeconds: 60,
      corsHeaders: getCorsHeaders(req),
    });
    if (limited) return limited;

    console.log(`[validate-login-ip] Action: ${action}, IP: ${ip_address}`);

    // Check if IP allowlist is configured and validate
    let ipBlocked = false;
    let blockReason = '';

    if (ip_address) {
      // Get all active IP entries
      const { data: ipList, error: ipError } = await supabase
        .from('ip_allowlist')
        .select('*')
        .eq('is_active', true);

      if (ipError) {
        console.error('[validate-login-ip] Error fetching IP list:', ipError);
      }

      // If there are IPs in the allowlist, we need to check
      if (ipList && ipList.length > 0) {
        // Check global IPs first
        const globalIPs = ipList.filter(ip => ip.is_global);
        
        // Check user-specific IPs if user_id is provided
        const userIPs = user_id 
          ? ipList.filter(ip => ip.user_id === user_id)
          : [];

        const allowedIPs = [...globalIPs, ...userIPs];

        const isAllowed = allowedIPs.some(entry => ipMatchesCidr(ip_address, entry.ip_address));

        if (!isAllowed) {
          ipBlocked = true;
          blockReason = `IP ${ip_address} não está na lista de IPs permitidos`;
          console.log(`[validate-login-ip] IP blocked: ${ip_address}`);
        }
      }
    }

    // Map action to login_status
    let loginStatus: string;
    switch (action) {
      case 'login_attempt':
        loginStatus = ipBlocked ? 'blocked_ip' : 'success';
        break;
      case 'login_success':
        loginStatus = 'success';
        break;
      case 'login_failed':
        loginStatus = 'failed';
        break;
      case 'mfa_required':
        loginStatus = 'mfa_required';
        break;
      case 'mfa_failed':
        loginStatus = 'mfa_failed';
        break;
      case 'mfa_success':
        loginStatus = 'success';
        break;
      default:
        loginStatus = 'failed';
    }

    // Override status if IP is blocked
    if (ipBlocked) {
      loginStatus = 'blocked_ip';
    }

    // Record the audit entry
    const { error: auditError } = await supabase
      .from('login_audit')
      .insert({
        user_id: user_id || null,
        user_email,
        ip_address: ip_address || null,
        user_agent: user_agent || null,
        login_status: loginStatus,
        failure_reason: ipBlocked ? blockReason : (failure_reason || null),
      });

    if (auditError) {
      console.error('[validate-login-ip] Error recording audit:', auditError);
    }

    return new Response(
      JSON.stringify({
        allowed: !ipBlocked,
        blocked: ipBlocked,
        reason: ipBlocked ? blockReason : null,
        status: loginStatus,
      }),
      {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      }
    );

  } catch (error: unknown) {
    console.error('[validate-login-ip] Error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      }
    );
  }
});
