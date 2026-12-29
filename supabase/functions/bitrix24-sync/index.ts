import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { authenticate, type AuthContext } from "../_shared/auth.ts";
import { getOrCreateRequestId } from "../_shared/logger.ts";
import { createInboundThrottle, guardPublicRequest } from "../_shared/publicRateGuard.ts";
import { verifyBitrixWebhookSecret } from "../_shared/bitrixWebhookAuth.ts";
import {
  BITRIX_MAX_PAGES,
  derivePullStatus,
  fetchAllBitrixPages,
  resumeStartFromDetails
} from "./pagination.ts";
import {
  BitrixWebhookPayloadSchema,
  DeleteMappingBodySchema,
  HistoryQuerySchema,
  PullQuerySchema,
  PushBodySchema,
  SaveMappingBodySchema,
  primeiroErro,
  statusForResult
} from "./schemas.ts";

// Teto por IP da function (ver guardPublicRequest no handler). O contador em
// memória vive no isolate e é a barreira que impede que um flood anônimo
// vire volume de escrita em rate_limit_logs.
const RATE_PER_IP_MAX = 120;
const inboundThrottle = createInboundThrottle();

// OAuth credentials from environment (initial values)

const BITRIX24_WEBHOOK_URL = Deno.env.get('BITRIX24_WEBHOOK_URL');
const BITRIX24_CLIENT_ID = Deno.env.get('BITRIX24_CLIENT_ID');
const BITRIX24_CLIENT_SECRET = Deno.env.get('BITRIX24_CLIENT_SECRET');
const BITRIX24_ACCESS_TOKEN_ENV = Deno.env.get('BITRIX24_ACCESS_TOKEN');
const BITRIX24_REFRESH_TOKEN_ENV = Deno.env.get('BITRIX24_REFRESH_TOKEN');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');

// Base URL for Bitrix24 REST API (configurado via secret BITRIX24_DOMAIN — sem tenant hardcoded)
const BITRIX24_DOMAIN = Deno.env.get('BITRIX24_DOMAIN');
if (!BITRIX24_DOMAIN) {
  console.error('[bitrix24-sync] BITRIX24_DOMAIN secret is not configured — OAuth endpoints will fail until set');
}

// Token refresh buffer (refresh 5 minutes before expiry)
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;

interface OAuthTokens {
  access_token: string;
  refresh_token: string;
  expires_at: Date;
}

// Get current valid tokens from database or environment
async function getValidTokens(supabase: SupabaseClient): Promise<OAuthTokens | null> {
  // First, check database for stored tokens
  const { data: storedTokens } = await supabase
    .from('bitrix24_oauth_tokens')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (storedTokens) {
    const expiresAt = new Date(storedTokens.expires_at);
    const now = new Date();
    
    // Check if token is still valid (with buffer)
    if (expiresAt.getTime() - now.getTime() > TOKEN_REFRESH_BUFFER_MS) {
      console.log('Using stored token, expires at:', expiresAt.toISOString());
      return {
        access_token: storedTokens.access_token,
        refresh_token: storedTokens.refresh_token,
        expires_at: expiresAt
      };
    }
    
    // Token expired or about to expire, try to refresh
    console.log('Stored token expired or expiring soon, refreshing...');
    const refreshed = await refreshAccessToken(storedTokens.refresh_token, supabase);
    if (refreshed) {
      return refreshed;
    }
    
    // Refresh failed - don't fallback to env tokens if we had stored tokens
    // This prevents using stale env tokens when reauthorization is needed
    return null;
  }

  // No stored tokens, check if we should try environment variables
  // Only use env tokens on first setup, not after reauthorization failures
  if (BITRIX24_ACCESS_TOKEN_ENV && BITRIX24_REFRESH_TOKEN_ENV && !needsReauthorization) {
    console.log('Using environment tokens for initial setup...');
    // Store initial tokens from environment with 1 hour expiry
    const expiresAt = new Date(Date.now() + 3600 * 1000);
    
    await saveTokens(supabase, {
      access_token: BITRIX24_ACCESS_TOKEN_ENV,
      refresh_token: BITRIX24_REFRESH_TOKEN_ENV,
      expires_at: expiresAt
    });
    
    return {
      access_token: BITRIX24_ACCESS_TOKEN_ENV,
      refresh_token: BITRIX24_REFRESH_TOKEN_ENV,
      expires_at: expiresAt
    };
  }

  return null;
}

// Track if reauthorization is needed
let needsReauthorization = false;
let reauthorizationReason = '';

// Refresh access token using refresh token
async function refreshAccessToken(refreshToken: string, supabase: SupabaseClient): Promise<OAuthTokens | null> {
  try {
    console.log('Refreshing Bitrix24 access token...');
    
    if (!BITRIX24_CLIENT_ID || !BITRIX24_CLIENT_SECRET) {
      console.error('Missing OAuth credentials (CLIENT_ID or CLIENT_SECRET)');
      needsReauthorization = true;
      reauthorizationReason = 'Credenciais OAuth não configuradas (CLIENT_ID ou CLIENT_SECRET)';
      return null;
    }
    
    const refreshUrl = `${BITRIX24_DOMAIN}/oauth/token/?` + new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: BITRIX24_CLIENT_ID,
      client_secret: BITRIX24_CLIENT_SECRET,
      refresh_token: refreshToken
    });

    const response = await fetch(refreshUrl, { method: 'POST', signal: AbortSignal.timeout(15_000) });
    const responseText = await response.text();
    
    let data;
    try {
      data = JSON.parse(responseText);
    } catch {
      console.error('Invalid JSON response from token refresh:', responseText);
      needsReauthorization = true;
      reauthorizationReason = 'Resposta inválida do servidor Bitrix24';
      return null;
    }
    
    if (!response.ok || data.error) {
      console.error('Token refresh failed:', response.status, data);
      
      // Check for specific errors that require reauthorization
      if (data.error === 'invalid_token' || data.error === 'invalid_grant' || 
          data.error === 'expired_token' || data.error === 'invalid_request') {
        needsReauthorization = true;
        reauthorizationReason = `Token inválido ou expirado: ${data.error_description || data.error}. Reautorização necessária.`;
        
        // Clear invalid tokens from database
        await supabase.from('bitrix24_oauth_tokens').delete().neq('id', '00000000-0000-0000-0000-000000000000');
        console.log('Invalid tokens cleared from database');
      }
      return null;
    }

    // Bitrix24 returns expires_in in seconds (usually 3600)
    const expiresIn = data.expires_in || 3600;
    const expiresAt = new Date(Date.now() + expiresIn * 1000);

    const tokens: OAuthTokens = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: expiresAt
    };

    // Save new tokens to database
    await saveTokens(supabase, tokens);
    
    // Reset reauthorization flag on success
    needsReauthorization = false;
    reauthorizationReason = '';
    
    console.log('Token refreshed successfully, expires at:', expiresAt.toISOString());
    return tokens;
  } catch (error) {
    console.error('Token refresh exception:', error);
    needsReauthorization = true;
    reauthorizationReason = `Erro ao renovar token: ${error}`;
    return null;
  }
}

// Generate a HMAC-signed, time-bound, single-use state token for OAuth CSRF
// protection. O nonce vai gravado em bitrix24_oauth_states e é consumido no
// callback — um state capturado não pode ser reutilizado para trocar o code
// e substituir os tokens (token substitution).
async function generateOAuthState(supabase: SupabaseClient): Promise<string> {
  const ts = Date.now().toString();
  const nonce = crypto.randomUUID();
  const keyMat = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!keyMat) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(keyMat), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${ts}.${nonce}`)));
  const sigHex = Array.from(sig).map(b => b.toString(16).padStart(2, '0')).join('');
  const state = `${ts}.${nonce}.${sigHex}`;
  await supabase
    .from('bitrix24_oauth_states')
    .delete()
    .lt('created_at', new Date(Date.now() - 15 * 60 * 1000).toISOString());
  const { error } = await supabase.from('bitrix24_oauth_states').insert({ state });
  if (error) throw new Error(`Failed to persist OAuth state: ${error.message}`);
  return state;
}

async function verifyOAuthState(state: string, supabase: SupabaseClient): Promise<boolean> {
  if (!state) return false;
  const parts = state.split('.');
  if (parts.length !== 3) return false;
  const [ts, nonce, sig] = parts;
  const tsNum = parseInt(ts, 10);
  if (isNaN(tsNum) || Date.now() - tsNum > 15 * 60 * 1000) return false;
  const keyMat = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!keyMat) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(keyMat), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${ts}.${nonce}`)));
  const expectedHex = Array.from(expected).map(b => b.toString(16).padStart(2, '0')).join('');
  if (sig !== expectedHex) return false;
  // Consome o state: só vale se existir na tabela (emitido por nós) e é
  // removido na mesma operação — reutilizar retorna 0 linhas -> false.
  const { data } = await supabase
    .from('bitrix24_oauth_states')
    .delete()
    .eq('state', state)
    .select('state');
  return Array.isArray(data) && data.length === 1;
}

// Generate OAuth authorization URL for reauthorization
function getAuthorizationUrl(redirectUri: string, state: string): string {
  // Sem portal (BITRIX24_DOMAIN) ou sem client_id não existe URL de autorização:
  // devolver '' em vez de "undefined/oauth/authorize/?..." mantém o botão
  // "Reautorizar" desabilitado no painel em vez de abrir uma aba em branco.
  if (!BITRIX24_DOMAIN || !BITRIX24_CLIENT_ID) return '';

  const params = new URLSearchParams({
    client_id: BITRIX24_CLIENT_ID || '',
    response_type: 'code',
    redirect_uri: redirectUri,
    state
  });
  return `${BITRIX24_DOMAIN}/oauth/authorize/?${params.toString()}`;
}

// Exchange authorization code for tokens
async function exchangeCodeForTokens(code: string, redirectUri: string, supabase: SupabaseClient): Promise<OAuthTokens | null> {
  try {
    console.log('Exchanging authorization code for tokens...');
    
    if (!BITRIX24_CLIENT_ID || !BITRIX24_CLIENT_SECRET) {
      console.error('Missing OAuth credentials');
      return null;
    }
    
    const tokenUrl = `${BITRIX24_DOMAIN}/oauth/token/?` + new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: BITRIX24_CLIENT_ID,
      client_secret: BITRIX24_CLIENT_SECRET,
      code: code,
      redirect_uri: redirectUri
    });

    const response = await fetch(tokenUrl, { method: 'POST', signal: AbortSignal.timeout(15_000) });
    const data = await response.json();
    
    if (!response.ok || data.error) {
      console.error('Token exchange failed:', data);
      return null;
    }

    // Trava token substitution: mesmo com state válido de uso único, quem
    // completa o callback pode ter autorizado a app em OUTRO portal Bitrix.
    // A resposta do exchange declara `domain`/`member_id` — só aceita tokens
    // do portal configurado em BITRIX24_DOMAIN.
    const expectedDomain = (() => {
      try { return new URL(BITRIX24_DOMAIN!).hostname; } catch { return null; }
    })();
    if (expectedDomain && data.domain && data.domain !== expectedDomain) {
      console.error(`OAuth domain mismatch: got ${data.domain}, expected ${expectedDomain} — tokens rejected`);
      return null;
    }

    const expiresIn = data.expires_in || 3600;
    const expiresAt = new Date(Date.now() + expiresIn * 1000);

    const tokens: OAuthTokens = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: expiresAt
    };

    // Save new tokens to database
    await saveTokens(supabase, tokens);
    
    // Reset reauthorization flag
    needsReauthorization = false;
    reauthorizationReason = '';
    
    console.log('Token exchange successful, expires at:', expiresAt.toISOString());
    return tokens;
  } catch (error) {
    console.error('Token exchange exception:', error);
    return null;
  }
}

// Save tokens to database
async function saveTokens(supabase: SupabaseClient, tokens: OAuthTokens): Promise<void> {
  try {
    // Delete old tokens first
    await supabase.from('bitrix24_oauth_tokens').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    // Insert new tokens
    const { error } = await supabase.from('bitrix24_oauth_tokens').insert({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: tokens.expires_at.toISOString()
    });

    if (error) {
      console.error('Error saving tokens:', error);
    } else {
      console.log('Tokens saved to database');
    }
  } catch (error) {
    console.error('Exception saving tokens:', error);
  }
}

interface BitrixDeal {
  ID: string;
  TITLE: string;
  STAGE_ID: string;
  [key: string]: unknown; // Allow dynamic UF_CRM_* fields
}

// Dynamic mapping cache
interface MappingCache {
  fieldMapping: Record<string, string[]>;
  techniqueMapping: Record<string, string>;
  priorityMapping: Record<string, string>;
  stageToStatus: Record<string, string>;
  statusToStage: Record<string, string>;
  loadedAt: number;
}

let mappingCache: MappingCache | null = null;
const CACHE_TTL_MS = 60 * 1000; // 1 minute cache

// Load mappings from database
async function loadMappingsFromDB(supabase: SupabaseClient): Promise<MappingCache> {
  // Check cache
  if (mappingCache && Date.now() - mappingCache.loadedAt < CACHE_TTL_MS) {
    return mappingCache;
  }

  console.log('Loading field mappings from database...');
  
  const { data: mappings, error } = await supabase
    .from('bitrix24_field_mappings')
    .select('*')
    .eq('is_active', true)
    .order('priority', { ascending: true });

  if (error) {
    console.error('Error loading mappings:', error);
    // Return fallback defaults
    return getDefaultMappings();
  }

  const fieldMapping: Record<string, string[]> = {};
  const techniqueMapping: Record<string, string> = {};
  const priorityMapping: Record<string, string> = {};
  const stageToStatus: Record<string, string> = {};
  const statusToStage: Record<string, string> = {};

  for (const mapping of mappings || []) {
    switch (mapping.mapping_type) {
      case 'field':
        if (!fieldMapping[mapping.source_key]) {
          fieldMapping[mapping.source_key] = [];
        }
        fieldMapping[mapping.source_key].push(mapping.target_key);
        break;
      case 'technique':
        techniqueMapping[mapping.source_key.toLowerCase()] = mapping.target_key;
        break;
      case 'priority':
        priorityMapping[mapping.source_key.toLowerCase()] = mapping.target_key;
        break;
      case 'stage':
        stageToStatus[mapping.source_key] = mapping.target_key;
        // Build reverse mapping
        if (!statusToStage[mapping.target_key]) {
          statusToStage[mapping.target_key] = mapping.source_key;
        }
        break;
    }
  }

  mappingCache = {
    fieldMapping,
    techniqueMapping,
    priorityMapping,
    stageToStatus,
    statusToStage,
    loadedAt: Date.now()
  };

  console.log('Mappings loaded:', {
    fieldMappings: Object.keys(fieldMapping).length,
    techniqueMappings: Object.keys(techniqueMapping).length,
    priorityMappings: Object.keys(priorityMapping).length,
    stageMappings: Object.keys(stageToStatus).length
  });

  return mappingCache;
}

// Fallback default mappings if database is empty
function getDefaultMappings(): MappingCache {
  return {
    fieldMapping: {
      client: ['UF_CRM_CLIENT', 'UF_CRM_CLIENTE', 'COMPANY_ID'],
      product: ['UF_CRM_PRODUCT', 'UF_CRM_PRODUTO', 'TITLE'],
      quantity: ['UF_CRM_QUANTITY', 'UF_CRM_QUANTIDADE', 'UF_CRM_QTD'],
      technique_id: ['UF_CRM_TECHNIQUE', 'UF_CRM_TECNICA', 'UF_CRM_TIPO_GRAVACAO'],
      priority: ['UF_CRM_PRIORITY', 'UF_CRM_PRIORIDADE', 'UF_CRM_URGENCIA'],
      scheduled_date: ['UF_CRM_SCHEDULED_DATE', 'UF_CRM_DATA_AGENDADA', 'UF_CRM_DATA_ENTREGA'],
      gravure_color: ['UF_CRM_GRAVURE_COLOR', 'UF_CRM_COR_GRAVURA', 'UF_CRM_COR'],
      notes: ['UF_CRM_NOTES', 'UF_CRM_OBSERVACOES', 'COMMENTS'],
      estimated_duration: ['UF_CRM_DURATION', 'UF_CRM_TEMPO_ESTIMADO'],
    },
    techniqueMapping: {
      'silk_textil': 'silk-textile',
      'silk textil': 'silk-textile',
      'fiber_laser': 'fiber-laser',
      'fiber laser': 'fiber-laser',
      'laser_co2': 'laser-co2',
      'tampografia': 'tampo',
      'sublimacao': 'sublimation-mug',
    },
    priorityMapping: {
      'urgente': 'urgent',
      'urgent': 'urgent',
      'alta': 'high',
      'high': 'high',
      'media': 'medium',
      'medium': 'medium',
      'normal': 'medium',
      'baixa': 'low',
      'low': 'low',
    },
    stageToStatus: {
      'NEW': 'queue',
      'PREPARATION': 'queue',
      'PREPAID_INVOICE': 'ready',
      'EXECUTING': 'production',
      'FINAL_INVOICE': 'production',
      'WON': 'finished',
      'LOSE': 'cancelled',
      'APOLOGY': 'cancelled'
    },
    statusToStage: {
      'queue': 'NEW',
      'ready': 'PREPAID_INVOICE',
      'scheduled': 'PREPAID_INVOICE',
      'production': 'EXECUTING',
      'finished': 'WON',
      'cancelled': 'LOSE',
    },
    loadedAt: Date.now()
  };
}

// Clear mapping cache (called when mappings are updated)
function clearMappingCache() {
  mappingCache = null;
}

// Helper function to get value from deal using dynamic field mapping
function getMappedValueDynamic(deal: BitrixDeal, fieldName: string, fieldMapping: Record<string, string[]>, defaultValue: unknown = null): unknown {
  const possibleFields = fieldMapping[fieldName] || [];
  for (const field of possibleFields) {
    if (deal[field] !== undefined && deal[field] !== null && deal[field] !== '') {
      return deal[field];
    }
  }
  return defaultValue;
}

// Safely convert a raw Bitrix date into a yyyy-MM-dd string. Returns null for
// empty or unparseable values instead of throwing a RangeError (which would
// abort the whole deal sync).
// parseInt direto estoura o type check com valor dinamico; `Number(String(x))`
// preserva o comportamento anterior (NaN -> fallback do `||`).
function parseIntDynamic(raw: unknown): number {
  return parseInt(String(raw ?? ''));
}

function toDateOnly(rawDate: unknown): string | null {
  if (!rawDate || typeof rawDate !== 'string') return null;
  const d = new Date(rawDate);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().split('T')[0];
}

// Helper to normalize technique value using dynamic mapping
function normalizeTechniqueDynamic(value: unknown, techniqueMapping: Record<string, string>): string {
  if (typeof value !== 'string' || !value) return 'silk-textile';
  const normalized = value.toLowerCase().trim().replace(/\s+/g, '_');
  return techniqueMapping[normalized] || techniqueMapping[value.toLowerCase()] || 'silk-textile';
}

// Helper to normalize priority value using dynamic mapping
function normalizePriorityDynamic(value: unknown, priorityMapping: Record<string, string>): string {
  if (typeof value !== 'string' || !value) return 'medium';
  const normalized = value.toLowerCase().trim();
  return priorityMapping[normalized] || 'medium';
}

async function callBitrix(method: string, params: Record<string, unknown> = {}, supabase?: SupabaseClient) {
  // Causa real da falha do webhook, para nao terminar com a mensagem de
  // "autenticacao nao configurada" quando o webhook existe e respondeu erro
  // (QUERY_LIMIT_EXCEEDED, por exemplo).
  let webhookFailure: string | null = null;

  // PRIORITY 1: Try webhook URL first (most reliable)
  if (BITRIX24_WEBHOOK_URL) {
    try {
      const url = `${BITRIX24_WEBHOOK_URL}/${method}`;
      console.log(`Calling Bitrix24 (Webhook - Primary): ${method}`, params);
      
      const response = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params)
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Bitrix24 Webhook error response:', errorText);
        webhookFailure = `webhook HTTP ${response.status}: ${errorText}`;
        // Don't throw, try OAuth fallback
        console.log('Webhook failed, trying OAuth...');
      } else {
        const data = await response.json();
        
        if (data.error) {
          console.error('Bitrix24 Webhook API error:', data.error, data.error_description);
          webhookFailure = `webhook ${data.error}${data.error_description ? ` - ${data.error_description}` : ''}`;
          // Don't throw, try OAuth fallback
          console.log('Webhook returned error, trying OAuth...');
        } else {
          console.log(`Bitrix24 Webhook response success`);
          return data;
        }
      }
    } catch (webhookError) {
      console.error('Webhook exception:', webhookError);
      webhookFailure = `webhook ${webhookError instanceof Error ? webhookError.message : String(webhookError)}`;
      console.log('Trying OAuth fallback...');
    }
  }

  // PRIORITY 2: Try OAuth tokens as fallback
  if (supabase) {
    const tokens = await getValidTokens(supabase);
    if (tokens) {
      const url = `${BITRIX24_DOMAIN}/rest/${method}?auth=${tokens.access_token}`;
      console.log(`Calling Bitrix24 (OAuth fallback): ${method}`, params);
      
      const response = await fetch(url, {
        method: 'POST',
        signal: AbortSignal.timeout(15_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params)
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Bitrix24 OAuth API error response:', errorText);
        throw new Error(`Bitrix24 API error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      
      // Check for expired_token error and try to refresh
      if (data.error === 'expired_token' || data.error === 'invalid_token') {
        console.log('Token expired, attempting refresh...');
        const refreshedTokens = await refreshAccessToken(tokens.refresh_token, supabase);
        if (refreshedTokens) {
          // Retry with new token
          return callBitrix(method, params, supabase);
        }
        throw new Error('Token refresh failed');
      }
      
      if (data.error) {
        console.error('Bitrix24 OAuth API error:', data.error, data.error_description);
        throw new Error(`Bitrix24 API error: ${data.error} - ${data.error_description || ''}`);
      }

      console.log(`Bitrix24 OAuth response success`);
      return data;
    }
  }
  
  // Sem fallback OAuth disponivel: se o webhook falhou, a causa e a dele — nao
  // "autenticacao nao configurada".
  if (webhookFailure) {
    throw new Error(`Bitrix24 API error (${method}): ${webhookFailure}`);
  }
  throw new Error('No valid Bitrix24 authentication configured. Please configure BITRIX24_WEBHOOK_URL or OAuth tokens.');
}

/**
 * Ponto de parada da ultima importacao: o deslocamento que o bloco anterior
 * deixou em `details.nextStart` no historico de sincronizacao. Sem isso o teto
 * de paginas seria um limite permanente — toda execucao releria as paginas
 * iniciais e os negocios acima do teto nunca entrariam.
 *
 * Guardado no historico que ja existe (bitrix24_sync_history.details), sem
 * tabela nem coluna nova.
 */
async function loadPullResumeStart(supabase: SupabaseClient, categoryId?: string): Promise<number> {
  try {
    const { data, error } = await supabase
      .from('bitrix24_sync_history')
      .select('details')
      .eq('sync_type', 'pull')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('Erro lendo ponto de parada da importacao:', error);
      return 0;
    }

    const resumeStart = resumeStartFromDetails(data?.details, categoryId);
    if (resumeStart > 0) {
      console.log(`[bitrix24-sync] retomando a importacao no deslocamento ${resumeStart}`);
    }
    return resumeStart;
  } catch (e) {
    console.error('Erro lendo ponto de parada da importacao:', e);
    return 0;
  }
}

// Pull deals from Bitrix24 and sync to our system
async function pullFromBitrix(supabase: SupabaseClient, categoryId?: string) {
  console.log('Pulling deals from Bitrix24...');
  
  // Load mappings from database
  const mappings = await loadMappingsFromDB(supabase);
  
  const filter: Record<string, unknown> = {};
  if (categoryId) {
    filter['CATEGORY_ID'] = categoryId;
  }

  // crm.deal.list devolve 50 negocios por pagina: sem o laco de paginacao
  // (parametro `start` + campo `next`) tudo alem do 50o era descartado. O bloco
  // comeca onde o anterior parou, para o teto nao virar limite permanente.
  const resumeStart = await loadPullResumeStart(supabase, categoryId);
  const page = await fetchAllBitrixPages<BitrixDeal>((start) => callBitrix('crm.deal.list', {
    filter,
    select: ['ID', 'TITLE', 'STAGE_ID', 'UF_*'],
    start
  }, supabase), BITRIX_MAX_PAGES, { startOffset: resumeStart });

  const deals = page.items;
  console.log(`Bitrix24 deals lidos: ${deals.length} a partir do deslocamento ${page.startOffset}, de ${page.reportedTotal ?? '?'} em ${page.pages} pagina(s)`);
  if (!page.complete) {
    console.warn(`[bitrix24-sync] ${page.incompleteReason}`);
  }

  const synced: string[] = [];
  const errors: string[] = [];

  for (const deal of deals) {
    try {
      // Check if job already exists by order_number (using deal ID as reference)
      const orderNumber = `BTX-${deal.ID}`;
      
      const { data: existingJob } = await supabase
        .from('jobs')
        .select('id, status')
        .eq('order_number', orderNumber)
        .maybeSingle();

      const status = mappings.stageToStatus[deal.STAGE_ID] || 'queue';
      
      // Use dynamic field mapping to extract values
      const rawTechnique = getMappedValueDynamic(deal, 'technique_id', mappings.fieldMapping);
      const rawPriority = getMappedValueDynamic(deal, 'priority', mappings.fieldMapping);
      const rawQuantity = getMappedValueDynamic(deal, 'quantity', mappings.fieldMapping);
      const rawDuration = getMappedValueDynamic(deal, 'estimated_duration', mappings.fieldMapping);
      const rawDate = getMappedValueDynamic(deal, 'scheduled_date', mappings.fieldMapping);

      const jobData = {
        order_number: orderNumber,
        client: getMappedValueDynamic(deal, 'client', mappings.fieldMapping, deal.TITLE || 'Cliente Bitrix'),
        product: getMappedValueDynamic(deal, 'product', mappings.fieldMapping, deal.TITLE || 'Produto'),
        quantity: parseIntDynamic(rawQuantity) || 1,
        technique_id: normalizeTechniqueDynamic(rawTechnique, mappings.techniqueMapping),
        status,
        priority: normalizePriorityDynamic(rawPriority, mappings.priorityMapping),
        gravure_color: getMappedValueDynamic(deal, 'gravure_color', mappings.fieldMapping),
        scheduled_date: toDateOnly(rawDate),
        estimated_duration: parseIntDynamic(rawDuration) || 60,
        notes: getMappedValueDynamic(deal, 'notes', mappings.fieldMapping, `Importado do Bitrix24 - Deal ID: ${deal.ID}`)
      };

      if (existingJob) {
        // O caminho de atualização foi escrito antes do mapeamento de campos e
        // só gravava o status. Agora reaproveita o `jobData`, mas só os campos
        // que o negócio pode sobrescrever: cliente e produto ficam com a
        // correção manual feita no sistema; `notes` também, para não apagar o
        // registro de quem trabalhou na OS.
        const { error: updateError } = await supabase
          .from('jobs')
          .update({
            status,
            quantity: jobData.quantity,
            scheduled_date: jobData.scheduled_date,
            priority: jobData.priority,
            technique_id: jobData.technique_id,
            gravure_color: jobData.gravure_color,
            estimated_duration: jobData.estimated_duration,
            updated_at: new Date().toISOString()
          })
          .eq('id', existingJob.id);
        if (updateError) throw new Error(updateError.message || String(updateError));
      } else {
        // Create new job
        const { error: insertError } = await supabase.from('jobs').insert(jobData);
        if (insertError) throw new Error(insertError.message || String(insertError));
      }

      // Só conta como sincronizado depois de confirmar que a gravação não deu erro.
      synced.push(orderNumber);
    } catch (error: unknown) {
      console.error(`Error syncing deal ${deal.ID}:`, error);
      errors.push(`${deal.ID}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return {
    synced,
    errors,
    total: deals.length,
    reportedTotal: page.reportedTotal,
    pages: page.pages,
    truncated: page.truncated,
    startOffset: page.startOffset,
    nextStart: page.nextStart,
    stopReason: page.stopReason,
    complete: page.complete,
    incompleteReason: page.incompleteReason,
    categoryId: categoryId ?? null
  };
}

// Push status update to Bitrix24
async function pushToBitrix(jobId: string, newStatus: string, supabase: SupabaseClient) {
  console.log(`Pushing status update to Bitrix24: ${jobId} -> ${newStatus}`);

  // Load mappings from database
  const mappings = await loadMappingsFromDB(supabase);

  // Get job details
  const { data: job, error } = await supabase
    .from('jobs')
    .select('*')
    .eq('id', jobId)
    .single();

  if (error || !job) {
    throw new Error(`Job not found: ${jobId}`);
  }

  // Check if this is a Bitrix-synced job
  if (!job.order_number?.startsWith('BTX-')) {
    console.log('Not a Bitrix-synced job, skipping push');
    return { skipped: true };
  }

  const dealId = job.order_number.replace('BTX-', '');
  const newStage = mappings.statusToStage[newStatus] || 'EXECUTING';

  // Update deal in Bitrix24
  const updateData: { id: string; fields: Record<string, unknown> } = {
    id: dealId,
    fields: {
      STAGE_ID: newStage
    }
  };

  // Add completion data if finished
  if (newStatus === 'finished') {
    // A.9.96: `|| job.quantity` mandava o planejado como se fosse produzido
    // quando a OS nao registrava peca boa. Agora vai so o realizado (0 quando
    // nao registrado), e o planejado segue no proprio campo de quantidade.
    updateData.fields.UF_CRM_PRODUCED_QTY = job.produced_quantity ?? 0;
    updateData.fields.UF_CRM_LOST_PIECES = job.lost_pieces || 0;
    updateData.fields.UF_CRM_COMPLETED_AT = new Date().toISOString();
  }

  const result = await callBitrix('crm.deal.update', updateData, supabase);

  // Log the sync action
  console.log(`Bitrix24 deal ${dealId} updated to stage ${newStage}`);

  return { 
    success: true, 
    dealId, 
    newStage,
    bitrixResult: result 
  };
}

// Webhook handler for Bitrix24 events
interface BitrixWebhookPayload {
  event?: string;
  data?: { FIELDS?: { ID?: string | number } };
  [key: string]: unknown;
}

async function handleBitrixWebhook(rawPayload: unknown, supabase: SupabaseClient) {
  const payload = (rawPayload ?? {}) as BitrixWebhookPayload;
  console.log('Received Bitrix24 webhook:', payload);

  // Load mappings from database
  const mappings = await loadMappingsFromDB(supabase);

  const event = payload.event;
  const data = payload.data;

  if (event === 'ONCRMDEALUPDATE' || event === 'ONCRMDEALADD') {
    const dealId = data?.FIELDS?.ID;
    if (!dealId) return { error: 'No deal ID in webhook' };

    // Fetch full deal data
    const dealResult = await callBitrix('crm.deal.get', { id: dealId }, supabase);
    const deal = dealResult.result;

    if (!deal) return { error: 'Deal not found' };

    const orderNumber = `BTX-${dealId}`;
    const status = mappings.stageToStatus[deal.STAGE_ID] || 'queue';

    const { data: existingJob } = await supabase
      .from('jobs')
      .select('id')
      .eq('order_number', orderNumber)
      .maybeSingle();

    if (existingJob) {
      const { error: updateError } = await supabase
        .from('jobs')
        .update({ 
          status, 
          updated_at: new Date().toISOString() 
        })
        .eq('id', existingJob.id);

      if (updateError) {
        console.error(`Error updating job ${orderNumber} from webhook:`, updateError);
        return { error: `Falha ao atualizar ${orderNumber}: ${updateError.message || String(updateError)}` };
      }

      return { updated: orderNumber };
    } else {
      // Use dynamic field mapping to extract values
      const rawTechnique = getMappedValueDynamic(deal, 'technique_id', mappings.fieldMapping);
      const rawPriority = getMappedValueDynamic(deal, 'priority', mappings.fieldMapping);
      const rawQuantity = getMappedValueDynamic(deal, 'quantity', mappings.fieldMapping);
      const rawDuration = getMappedValueDynamic(deal, 'estimated_duration', mappings.fieldMapping);
      const rawDate = getMappedValueDynamic(deal, 'scheduled_date', mappings.fieldMapping);

      const jobData = {
        order_number: orderNumber,
        client: getMappedValueDynamic(deal, 'client', mappings.fieldMapping, deal.TITLE || 'Cliente Bitrix'),
        product: getMappedValueDynamic(deal, 'product', mappings.fieldMapping, deal.TITLE || 'Produto'),
        quantity: parseIntDynamic(rawQuantity) || 1,
        technique_id: normalizeTechniqueDynamic(rawTechnique, mappings.techniqueMapping),
        status,
        priority: normalizePriorityDynamic(rawPriority, mappings.priorityMapping),
        gravure_color: getMappedValueDynamic(deal, 'gravure_color', mappings.fieldMapping),
        scheduled_date: toDateOnly(rawDate),
        estimated_duration: parseIntDynamic(rawDuration) || 60,
        notes: getMappedValueDynamic(deal, 'notes', mappings.fieldMapping, `Importado do Bitrix24 - Deal ID: ${dealId}`)
      };

      const { error: insertError } = await supabase.from('jobs').insert(jobData);

      if (insertError) {
        console.error(`Error creating job ${orderNumber} from webhook:`, insertError);
        return { error: `Falha ao criar ${orderNumber}: ${insertError.message || String(insertError)}` };
      }

      return { created: orderNumber };
    }
  }

  return { ignored: event };
}

// Log sync operation to history
async function logSyncHistory(
  supabase: SupabaseClient,
  syncType: 'pull' | 'push' | 'webhook',
  status: 'success' | 'partial' | 'error',
  jobsSynced: number,
  jobsFailed: number,
  errorMessage: string | null,
  details: unknown,
  triggeredBy: string
) {
  try {
    await supabase.from('bitrix24_sync_history').insert({
      sync_type: syncType,
      status,
      jobs_synced: jobsSynced,
      jobs_failed: jobsFailed,
      error_message: errorMessage,
      details,
      triggered_by: triggeredBy,
      completed_at: new Date().toISOString()
    });
  } catch (e) {
    console.error('Error logging sync history:', e);
  }
}

interface AuthResult {
  ok: boolean;
  status?: number;
  error?: string;
}

// Any authenticated app user may trigger a status push for a job they can see
// (disparado pelo webhook do Bitrix24, integracao legada em desligamento).
/**
 * A0164: a sessao e lida pelo authenticate() comum (envelope padronizado de
 * 401) em vez de um getUser() local por verificacao.
 *
 * - Qualquer usuario autenticado pode pedir o envio de status de uma OS que
 *   ele enxerga (disparado pelo webhook legado a cada mudanca).
 * - Acoes de configuracao/gestao exigem coordenador, gerente ou admin.
 *
 * Bearer que nao resolve sessao (service_role dos crons) devolve 401 aqui,
 * mas os crons passam por verifyBitrixWebhookSecret/guardPublicRequest antes
 * de chegar a estas funcoes, como ja era.
 */
async function sessaoDoChamador(req: Request, cors: Record<string, string>): Promise<AuthResult & {
  ctx?: AuthContext;
}> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { ok: false, status: 401, error: 'Nao autorizado' };
  }
  const auth = await authenticate(req, {
    supabaseUrl: SUPABASE_URL,
    supabaseAnonKey: SUPABASE_ANON_KEY,
    requestId: getOrCreateRequestId(req),
    corsHeaders: cors,
  });
  if (!auth.ok) {
    return { ok: false, status: auth.response.status, error: 'Nao autorizado' };
  }
  return { ok: true, ctx: auth.ctx };
}

async function requireAuthenticatedUser(req: Request): Promise<AuthResult> {
  const sessao = await sessaoDoChamador(req, getCorsHeaders(req));
  return sessao.ok ? { ok: true } : { ok: false, status: sessao.status, error: sessao.error };
}

async function requireElevatedRole(req: Request): Promise<AuthResult> {
  const cors = getCorsHeaders(req);
  const sessao = await sessaoDoChamador(req, cors);
  if (!sessao.ok || !sessao.ctx) {
    return { ok: false, status: sessao.status, error: sessao.error };
  }
  if (!sessao.ctx.roles.some((role) => ['coordinator', 'manager', 'admin'].includes(role))) {
    return { ok: false, status: 403, error: 'Apenas coordenadores, gerentes e administradores podem gerenciar a integracao Bitrix24' };
  }
  return { ok: true };
}

serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const supabase = createClient(
    SUPABASE_URL!,
    SUPABASE_SERVICE_ROLE_KEY!
  );

  // Teto de volume antes de qualquer trabalho: esta é a única function
  // pública (verify_jwt desligado) que usa a chave de serviço, então um flood
  // anônimo chegaria às consultas de papel e à API do Bitrix24. Mesmo padrão
  // do csp-report, a outra function anônima: último IP do XFF (o primeiro é
  // forjável), teto em memória antes do banco e par durável per-IP + global.
  // 120/min por IP é folgado para a sincronização legítima e para o retorno
  // do OAuth, que vem do navegador do usuário.
  const guard = await guardPublicRequest(supabase, req, {
    endpoint: 'bitrix24-sync',
    globalEndpoint: 'bitrix24-sync-global',
    perIpMax: RATE_PER_IP_MAX,
    globalMax: 240,
    // Igual ao per-IP durável: a partir da 121ª requisição do mesmo IP neste
    // isolate a recusa sai sem nenhuma ida ao banco. O global em memória é o
    // piso contra flood distribuído.
    memoryIpMax: RATE_PER_IP_MAX,
    memoryGlobalMax: 600,
    throttle: inboundThrottle,
    corsHeaders: getCorsHeaders(req),
  });
  if (guard.kind === 'limited') {
    console.warn(`[bitrix24-sync] rate limit excedido (bucket ${guard.bucket}) — recusada com 429`);
    return guard.response;
  }
  if (guard.kind === 'unavailable') {
    // Decisão explícita: fail CLOSED. Numa function anônima com a chave de
    // serviço, seguir sem teto é pior que ficar indisponível — e o sinal fica
    // no log em vez de a recusa desaparecer em silêncio.
    console.error(`[bitrix24-sync] teto de volume indisponível (${guard.reason}) — recusando com 503`);
    return new Response(
      JSON.stringify({ error: 'Serviço temporariamente indisponível' }),
      {
        status: 503,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json', 'Retry-After': '60' },
      },
    );
  }

  const url = new URL(req.url);
  const action = url.searchParams.get('action');
  const triggeredBy = url.searchParams.get('triggered_by') || 'manual';

  // Auth gate — every action except the OAuth browser-redirect callback
  // (which cannot carry a Supabase session) requires either a signed-in user
  // (push), an elevated role (management/config actions) or the Bitrix
  // webhook shared secret (webhook). Essa é a ÚNICA verificação do webhook:
  // o `case 'webhook'` não repete a checagem com outro segredo.
  if (action === 'webhook') {
    const auth = verifyBitrixWebhookSecret(req);
    if (!auth.ok) {
      return new Response(JSON.stringify({ error: auth.error }), {
        status: auth.status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
  } else if (action === 'push') {
    const auth = await requireAuthenticatedUser(req);
    if (!auth.ok) {
      return new Response(JSON.stringify({ error: auth.error }), {
        status: auth.status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
  } else if (action !== 'oauth-callback') {
    const auth = await requireElevatedRole(req);
    if (!auth.ok) {
      return new Response(JSON.stringify({ error: auth.error }), {
        status: auth.status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
  }

  try {
    let result;

    switch (action) {
      case 'pull': {
        // Pull deals from Bitrix24
        const pullQuery = PullQuerySchema.safeParse({
          categoryId: url.searchParams.get('categoryId') || undefined
        });
        if (!pullQuery.success) {
          return new Response(JSON.stringify({ error: primeiroErro(pullQuery) }), {
            status: 400,
            headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
          });
        }
        result = await pullFromBitrix(supabase, pullQuery.data.categoryId);

        // Log the sync. `complete` compara o que entrou com o `total`
        // informado pela API: cobre o teto de paginas, o deslocamento que nao
        // avanca, a pagina vazia e a lista que acaba cedo. So e 'success'
        // quando veio tudo.
        const pullStatus = derivePullStatus({
          errors: result.errors?.length || 0,
          synced: result.synced?.length || 0,
          complete: result.complete
        });
        const pullMessages = [
          ...(result.errors || []),
          ...(result.incompleteReason ? [result.incompleteReason] : [])
        ];
        await logSyncHistory(
          supabase,
          'pull',
          pullStatus,
          result.synced?.length || 0,
          result.errors?.length || 0,
          pullMessages.length > 0 ? pullMessages.join('; ') : null,
          {
            total: result.total,
            reportedTotal: result.reportedTotal,
            pages: result.pages,
            truncated: result.truncated,
            complete: result.complete,
            stopReason: result.stopReason,
            startOffset: result.startOffset,
            // Lido por loadPullResumeStart na proxima execucao: null fecha o
            // ciclo e a importacao seguinte recomeca do inicio da lista.
            nextStart: result.nextStart,
            categoryId: result.categoryId,
            synced: result.synced
          },
          triggeredBy
        );
        break;
      }

      case 'push': {
        // Push status update to Bitrix24
        const pushBody = PushBodySchema.safeParse(await req.json().catch(() => ({})));
        if (!pushBody.success) {
          const erro = primeiroErro(pushBody);
          const campo = pushBody.error.issues[0]?.path?.[0];
          return new Response(
            JSON.stringify({ error: campo === 'status' ? 'status inválido' : 'jobId inválido', message: erro }),
            { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
          );
        }

        result = await pushToBitrix(pushBody.data.jobId, pushBody.data.status, supabase);

        if (!result.skipped && result.success !== undefined) {
          await logSyncHistory(
            supabase,
            'push',
            result.success ? 'success' : 'error',
            result.success ? 1 : 0,
            result.success ? 0 : 1,
            null,
            { dealId: result.dealId, newStage: result.newStage },
            'auto'
          );
        }
        break;
      }

      case 'webhook': {
        // A autenticação já foi feita no gate acima (verifyBitrixWebhookSecret,
        // cabeçalho x-bitrix-webhook-secret ou ?token=). Não há segunda
        // verificação aqui: a porta que exigia BITRIX24_WEBHOOK_TOKEN no mesmo
        // parâmetro saiu (achado INT-02 — nenhum valor satisfazia as duas).
        // Handle incoming Bitrix24 webhook
        const webhookParsed = BitrixWebhookPayloadSchema.safeParse(await req.json().catch(() => ({})));
        if (!webhookParsed.success) {
          result = { error: 'No deal ID in webhook', message: primeiroErro(webhookParsed) };
          break;
        }
        result = await handleBitrixWebhook(webhookParsed.data, supabase);

        await logSyncHistory(
          supabase,
          'webhook',
          result.error ? 'error' : 'success',
          result.created || result.updated ? 1 : 0,
          result.error ? 1 : 0,
          result.error || null,
          result,
          'bitrix24'
        );
        break;
      }

      case 'test': {
        // Test connection
        const testResult = await callBitrix('app.info', {}, supabase);
        result = { connected: true, info: testResult.result };
        break;
      }

      case 'history': {
        // Get sync history
        const historyQuery = HistoryQuerySchema.safeParse({
          limit: url.searchParams.get('limit') ?? undefined
        });
        if (!historyQuery.success) {
          return new Response(JSON.stringify({ error: primeiroErro(historyQuery) }), {
            status: 400,
            headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
          });
        }
        const { data: history, error: historyError } = await supabase
          .from('bitrix24_sync_history')
          .select('*')
          .order('started_at', { ascending: false })
          .limit(historyQuery.data.limit);

        if (historyError) throw historyError;
        result = { history };
        break;
      }

      case 'fields': {
        // Get deal custom fields from Bitrix24 and current mappings from database
        const fieldsResult = await callBitrix('crm.deal.fields', {}, supabase);
        const allFields = fieldsResult.result || {};
        const fieldsMappings = await loadMappingsFromDB(supabase);

        // Filter to show only UF_CRM_* fields (custom fields)
        const customFields = Object.entries(allFields)
          .filter(([key]) => key.startsWith('UF_CRM_'))
          .reduce((acc: Record<string, unknown>, [key, value]) => {
            acc[key] = value;
            return acc;
          }, {});

        result = {
          customFields,
          totalCustomFields: Object.keys(customFields).length,
          currentMapping: fieldsMappings.fieldMapping,
          techniqueMapping: fieldsMappings.techniqueMapping,
          priorityMapping: fieldsMappings.priorityMapping,
          stageMapping: fieldsMappings.stageToStatus
        };
        break;
      }

      case 'mapping': {
        // Return current field mapping configuration from database
        const currentMappings = await loadMappingsFromDB(supabase);
        result = {
          fieldMapping: currentMappings.fieldMapping,
          techniqueMapping: currentMappings.techniqueMapping,
          priorityMapping: currentMappings.priorityMapping,
          stageToStatus: currentMappings.stageToStatus,
          statusToStage: currentMappings.statusToStage,
          source: 'database',
          instructions: {
            pt: 'Mapeamentos carregados do banco de dados. Use as ações save-mapping e delete-mapping para gerenciar.',
            en: 'Mappings loaded from database. Use save-mapping and delete-mapping actions to manage.'
          }
        };
        break;
      }

      case 'save-mapping': {
        // Save or update a mapping
        const saveBody = SaveMappingBodySchema.safeParse(await req.json().catch(() => ({})));
        if (!saveBody.success) {
          result = {
            error: 'Missing required fields: mapping_type, source_key, target_key',
            message: primeiroErro(saveBody)
          };
          break;
        }
        const { mapping_type, source_key, target_key, priority: mappingPriority } = saveBody.data;

        // Upsert mapping
        const { error: saveError } = await supabase
          .from('bitrix24_field_mappings')
          .upsert({
            mapping_type,
            source_key,
            target_key,
            priority: mappingPriority,
            is_active: true
          }, {
            onConflict: 'mapping_type,source_key,target_key'
          });

        if (saveError) {
          console.error('Error saving mapping:', saveError);
          result = { error: 'Erro ao salvar mapeamento' };
        } else {
          clearMappingCache();
          result = { success: true, message: 'Mapeamento salvo com sucesso' };
        }
        break;
      }

      case 'delete-mapping': {
        // Delete a mapping
        const deleteBody = DeleteMappingBodySchema.safeParse(await req.json().catch(() => ({})));
        if (!deleteBody.success) {
          result = {
            error: 'Missing id or (mapping_type, source_key, target_key)',
            message: primeiroErro(deleteBody)
          };
          break;
        }
        const { id: mappingId, mapping_type: delType, source_key: delSource, target_key: delTarget } = deleteBody.data;

        let deleteQuery = supabase.from('bitrix24_field_mappings').delete();

        if (mappingId) {
          deleteQuery = deleteQuery.eq('id', mappingId);
        } else {
          deleteQuery = deleteQuery
            .eq('mapping_type', delType!)
            .eq('source_key', delSource!)
            .eq('target_key', delTarget!);
        }

        const { error: deleteError } = await deleteQuery;

        if (deleteError) {
          console.error('Error deleting mapping:', deleteError);
          result = { error: 'Erro ao remover mapeamento' };
        } else {
          clearMappingCache();
          result = { success: true, message: 'Mapeamento removido com sucesso' };
        }
        break;
      }

      case 'list-mappings': {
        // List all mappings from database
        const { data: allMappings, error: listError } = await supabase
          .from('bitrix24_field_mappings')
          .select('*')
          .order('mapping_type')
          .order('source_key')
          .order('priority', { ascending: true });

        if (listError) {
          console.error('Error listing mappings:', listError);
          result = { error: 'Erro ao listar mapeamentos' };
        } else {
          result = { mappings: allMappings };
        }
        break;
      }

      case 'oauth-status': {
        // Check OAuth status and if reauthorization is needed
        const { data: currentTokens } = await supabase
          .from('bitrix24_oauth_tokens')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        let tokenStatus = 'no_tokens';
        let tokenExpiry = null;

        if (currentTokens) {
          const expiresAt = new Date(currentTokens.expires_at);
          tokenExpiry = expiresAt.toISOString();
          
          if (expiresAt.getTime() > Date.now()) {
            tokenStatus = 'valid';
          } else {
            tokenStatus = 'expired';
          }
        }
        
        const redirectUri = url.searchParams.get('redirect_uri') || `${url.origin}/functions/v1/bitrix24-sync?action=oauth-callback`;
        
        result = {
          tokenStatus,
          tokenExpiry,
          needsReauthorization,
          reauthorizationReason,
          hasClientCredentials: !!(BITRIX24_CLIENT_ID && BITRIX24_CLIENT_SECRET),
          // Integração configurada = qualquer um dos três caminhos que callBitrix
          // sabe percorrer. Sem este campo a tela dizia "Não verificado" e oferecia
          // importar/testar num ambiente sem nenhum segredo definido.
          //  1. webhook (PRIORITY 1, :536-566) — retorna antes de qualquer OAuth,
          //     então um portal só-webhook teria hasClientCredentials=false;
          //  2. trio de OAuth (domínio + client), para o fluxo de autorização;
          //  3. domínio + tokens de ambiente (PRIORITY 2, :579), que getValidTokens
          //     aceita sem client credentials (:96) — faltava neste cálculo e fazia
          //     a tela dizer "não configurada" num portal que importa.
          providerConfigured: !!(
            BITRIX24_WEBHOOK_URL ||
            (BITRIX24_DOMAIN && BITRIX24_CLIENT_ID && BITRIX24_CLIENT_SECRET) ||
            (BITRIX24_DOMAIN && BITRIX24_ACCESS_TOKEN_ENV && BITRIX24_REFRESH_TOKEN_ENV)
          ),
          authorizationUrl: getAuthorizationUrl(redirectUri, await generateOAuthState(supabase)),
          instructions: {
            pt: needsReauthorization 
              ? 'Reautorização necessária. Acesse a URL de autorização para reconectar sua conta Bitrix24.'
              : 'Tokens OAuth configurados. A renovação automática está ativa.',
            en: needsReauthorization
              ? 'Reauthorization required. Access the authorization URL to reconnect your Bitrix24 account.'
              : 'OAuth tokens configured. Automatic refresh is active.'
          }
        };
        break;
      }

      case 'oauth-callback': {
        // Validate OAuth state to prevent CSRF token replacement
        const oauthState = url.searchParams.get('state');
        if (!oauthState || !(await verifyOAuthState(oauthState, supabase))) {
          return new Response(JSON.stringify({
            error: 'Invalid or expired OAuth state parameter',
            message: 'Restart the authorization flow using action=oauth-status'
          }), {
            status: 400,
            headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
          });
        }

        // Handle OAuth callback with authorization code
        const code = url.searchParams.get('code');
        const callbackRedirectUri = url.searchParams.get('redirect_uri') || `${url.origin}/functions/v1/bitrix24-sync?action=oauth-callback`;

        if (!code) {
          result = {
            error: 'No authorization code provided',
            message: 'Use action=oauth-status to get the authorization URL'
          };
          break;
        }

        const exchangedTokens = await exchangeCodeForTokens(code, callbackRedirectUri, supabase);

        if (exchangedTokens) {
          result = {
            success: true,
            message: 'Autorização concluída com sucesso! Tokens OAuth renovados.',
            expiresAt: exchangedTokens.expires_at.toISOString()
          };
        } else {
          result = {
            error: 'Token exchange failed',
            message: 'Falha ao trocar código de autorização por tokens. Verifique as credenciais OAuth.'
          };
        }
        break;
      }

      case 'clear-tokens': {
        // Clear all stored tokens (for troubleshooting)
        const { error: clearError } = await supabase
          .from('bitrix24_oauth_tokens')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000');
        if (clearError) {
          // Sem isto a resposta dizia "removidos" mesmo com o delete falhando
          // e os tokens continuavam validos (N46).
          console.error('Error clearing OAuth tokens:', clearError);
          result = { error: 'Falha ao remover tokens OAuth' };
          break;
        }
        needsReauthorization = true;
        reauthorizationReason = 'Tokens limpos manualmente';
        result = {
          success: true,
          message: 'Tokens OAuth removidos. Reautorização necessária.'
        };
        break;
      }

      default:
        result = { 
          error: 'Invalid action',
          availableActions: ['pull', 'push', 'webhook', 'test', 'history', 'fields', 'mapping', 'save-mapping', 'delete-mapping', 'list-mappings', 'oauth-status', 'oauth-callback', 'clear-tokens']
        };
    }

    // Webhook fica em 200 mesmo com erro no corpo: o Bitrix24 reenvia em
    // qualquer status fora de 2xx e um payload que ele nao sabe montar viraria
    // fila de retentativa infinita. As demais acoes respondem o status real.
    const status = action === 'webhook' ? 200 : statusForResult(result);
    return new Response(JSON.stringify(result), {
      status,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' }
    });

  } catch (error: unknown) {
    console.error('Bitrix24 sync error:', error);
    const errMsg = error instanceof Error ? error.message : String(error);
    const errStack = error instanceof Error ? error.stack : undefined;

    // Log error to history
    if (action && ['pull', 'push', 'webhook'].includes(action)) {
      await logSyncHistory(
        supabase,
        action as 'pull' | 'push' | 'webhook',
        'error',
        0,
        1,
        errMsg,
        { stack: errStack },
        triggeredBy
      );
    }

    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' }
      }
    );
  }
});
