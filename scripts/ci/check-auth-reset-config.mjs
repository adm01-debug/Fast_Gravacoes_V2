#!/usr/bin/env node
/**
 * Etapa 297 (AUT-01): trava a configuracao do link de recuperacao de senha.
 *
 * `AuthService.resetPassword` pede o e-mail com `redirectTo = `${origin}/reset-password``
 * (src/features/auth/services/authService.ts:31-36). Se esse endereco nao estiver na
 * allowlist do provedor (`additional_redirect_urls`), o Supabase troca o link pelo
 * `site_url` e o usuario cai na tela errada sem aviso. Nenhum teste percebia isso:
 * o teste unitario so confere o argumento que o cliente envia.
 *
 * Fonte da verdade aqui e o `supabase/config.toml` versionado (o que a CLI usa em
 * `supabase start` e em `link`). Producao tem a mesma lista no painel; enquanto o
 * painel nao for versionavel, a verificacao e de CONFIG, nao de runtime, e diz isso.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONFIG = join(RAIZ, 'supabase', 'config.toml');
export const ROTA_RESET = '/reset-password';

/** Le `site_url` e `additional_redirect_urls` da secao [auth] do config.toml. */
export function lerConfigAuth(texto) {
  const linhas = texto.split(/\r?\n/);
  let naAuth = false;
  let siteUrl = null;
  let extras = null;
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i].trim();
    if (linha.startsWith('[')) {
      naAuth = linha === '[auth]';
      continue;
    }
    if (!naAuth || linha.startsWith('#')) continue;
    const site = linha.match(/^site_url\s*=\s*"([^"]*)"/);
    if (site) siteUrl = site[1];
    const adic = linha.match(/^additional_redirect_urls\s*=\s*\[(.*)$/);
    if (adic) {
      // O array pode quebrar em varias linhas (TOML aceita). Junta ate fechar o `]`.
      let corpo = adic[1];
      let j = i;
      while (!corpo.includes(']') && j + 1 < linhas.length) {
        j += 1;
        corpo += '\n' + linhas[j];
        i = j;
      }
      extras = [...corpo.slice(0, corpo.indexOf(']')).matchAll(/"([^"]*)"/g)].map((m) => m[1]);
    }
  }
  return { siteUrl, extras };
}

/**
 * `curinga` e o padrao com `*` no lugar do host. Devolve a lista de problemas:
 * vazia = o endereco de reset esta coberto.
 */
export function conferir({ siteUrl, extras }, curinga = 'https://*.vercel.app', rota = ROTA_RESET) {
  const problemas = [];
  if (!siteUrl) {
    problemas.push(
      'supabase/config.toml nao declara [auth] site_url: sem ele o Supabase troca o link de recuperacao pelo endereco padrao e o usuario aterrissa fora do sistema.',
    );
  } else if (!siteUrl.startsWith('https://')) {
    problemas.push(`site_url "${siteUrl}" nao usa https: o token de recuperacao viajaria em claro.`);
  }
  const lista = [siteUrl, ...(extras ?? [])].filter(Boolean);
  // O endereco tem de ser o do proprio sistema (`site_url` + rota), um curinga
  // que case exatamente, ou alguma entrada cujo ORIGEM seja o do `site_url`.
  // `includes(rota)` sozinho aceitaria `https://outro.exemplo.com/reset-password`
  // e liberaria um destino que nao e nosso.
  const origemSite = siteUrl ? new URL(siteUrl).origin : null;
  const cobertos = lista.some((alvo) => {
    if (alvo === curinga) return true;
    if (siteUrl && alvo === `${siteUrl}${rota}`) return true;
    if (siteUrl && alvo.endsWith(rota) && alvo.startsWith(`${siteUrl}/`)) return true;
    if (origemSite) {
      try {
        return new URL(alvo).origin === origemSite && alvo.endsWith(rota);
      } catch {
        return false;
      }
    }
    return false;
  });
  if (!cobertos) {
    problemas.push(
      `nenhum endereco de supabase/config.toml termina em "${rota}". A allowlist hoje e: ${lista.join(', ') || '(vazia)'}. O AuthService pede redirectTo apontando para essa rota, entao o Supabase descartaria o pedido e mandaria o link para site_url.`,
    );
  }
  return problemas;
}

export function verificar(raiz = RAIZ) {
  const texto = readFileSync(join(raiz, 'supabase', 'config.toml'), 'utf8');
  return conferir(lerConfigAuth(texto));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problemas = verificar();
  for (const p of problemas) console.error(`::error::${p}`);
  if (problemas.length) {
    console.error(`\n${problemas.length} problema(s) na configuracao de recuperacao de senha.`);
    process.exit(1);
  }
  console.log('Configuracao de recuperacao de senha OK: o endereco de reset esta na allowlist.');
}