// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { transformWithEsbuild } from 'vite';

/**
 * Sem segredo BITRIX24_* a function devolvia
 * `authorizationUrl: "undefined/oauth/authorize/?..."` — string truthy, então o
 * painel habilitava "Reautorizar" e o clique abria uma aba em branco
 * (`sanitizeUrl` descarta o que não começa com http). E o oauth-status não
 * dizia em lugar nenhum que a integração simplesmente não está configurada.
 *
 * Como `index.ts` é Deno (importa por URL e chama `serve()` ao carregar), o
 * harness lê o ARQUIVO DE PRODUÇÃO e avalia só os trechos de interesse — mesma
 * ideia de src/test/bitrix24SyncWriteErrors.test.ts.
 */
const root = path.resolve(__dirname, '../..');
const SRC = readFileSync(path.join(root, 'supabase/functions/bitrix24-sync/index.ts'), 'utf8');

/** Recorta a declaração completa de uma função de topo por contagem de chaves. */
function fnSource(name: string): string {
  const header = new RegExp(`(?:async )?function ${name}\\(`, 'm').exec(SRC);
  if (!header) throw new Error(`funcao ${name} nao encontrada em bitrix24-sync/index.ts`);
  let i = SRC.indexOf('{', header.index);
  let depth = 0;
  for (; i < SRC.length; i++) {
    if (SRC[i] === '{') depth++;
    else if (SRC[i] === '}' && --depth === 0) return SRC.slice(header.index, i + 1);
  }
  throw new Error(`fim da funcao ${name} nao encontrado`);
}

type Env = { domain?: string; clientId?: string };

let buildUrl: (env: Env) => (redirectUri: string, state: string) => string;

beforeAll(async () => {
  const { code } = await transformWithEsbuild(fnSource('getAuthorizationUrl'), 'harness.ts', { loader: 'ts' });
  buildUrl = (env: Env) =>
    new Function(
      'BITRIX24_DOMAIN',
      'BITRIX24_CLIENT_ID',
      `${code}\nreturn getAuthorizationUrl;`
    )(env.domain, env.clientId) as (redirectUri: string, state: string) => string;
});

describe('getAuthorizationUrl', () => {
  it('devolve string vazia sem BITRIX24_DOMAIN', () => {
    const url = buildUrl({ clientId: 'app.123' })('https://erp/callback', 'st');
    expect(url).toBe('');
  });

  it('devolve string vazia sem BITRIX24_CLIENT_ID', () => {
    const url = buildUrl({ domain: 'https://x.bitrix24.com.br' })('https://erp/callback', 'st');
    expect(url).toBe('');
  });

  it('nunca devolve URL com "undefined" no lugar do portal', () => {
    const url = buildUrl({})('https://erp/callback', 'st');
    expect(url).not.toContain('undefined');
    expect(url).toBeFalsy();
  });

  it('monta a URL do portal quando portal e client_id existem', () => {
    const url = buildUrl({ domain: 'https://x.bitrix24.com.br', clientId: 'app.123' })(
      'https://erp/callback',
      'st'
    );
    expect(url).toContain('https://x.bitrix24.com.br/oauth/authorize/?');
    expect(url).toContain('client_id=app.123');
    expect(url).toContain('state=st');
  });
});

/**
 * `providerConfigured` precisa aceitar os TRES caminhos que `callBitrix` sabe
 * percorrer, nao so o trio de OAuth:
 *  - so webhook (PRIORITY 1): nesse setup `hasClientCredentials` e false, entao
 *    gatilhar a tela por aquele campo quebraria o ambiente;
 *  - dominio + client_id + client_secret (fluxo de autorizacao);
 *  - dominio + tokens de ambiente (PRIORITY 2), que `getValidTokens` aceita sem
 *    client credentials.
 * A expressao e lida do proprio arquivo de producao; por isso o regex tolera
 * quebra de linha e espaco, e a ausencia dela falha com mensagem explicita em
 * vez de passar calada.
 */
describe('providerConfigured no oauth-status', () => {
  const expressao = () => {
    const linha = /providerConfigured:\s*(!!\([\s\S]*?\)),/.exec(SRC);
    if (!linha) throw new Error('providerConfigured nao encontrado no resultado de oauth-status');
    return new Function(
      'BITRIX24_WEBHOOK_URL',
      'BITRIX24_DOMAIN',
      'BITRIX24_CLIENT_ID',
      'BITRIX24_CLIENT_SECRET',
      'BITRIX24_ACCESS_TOKEN_ENV',
      'BITRIX24_REFRESH_TOKEN_ENV',
      `return ${linha[1]};`
    ) as (w?: string, d?: string, i?: string, s?: string, a?: string, r?: string) => boolean;
  };

  it('e false quando nenhum segredo existe', () => {
    expect(expressao()()).toBe(false);
  });

  it('e true so com BITRIX24_WEBHOOK_URL', () => {
    expect(expressao()('https://x.bitrix24.com.br/rest/1/abc')).toBe(true);
  });

  it('e true com o trio OAuth completo', () => {
    expect(expressao()(undefined, 'https://x.bitrix24.com.br', 'app.123', 'segredo')).toBe(true);
  });

  it('e false com OAuth pela metade e sem webhook', () => {
    expect(expressao()(undefined, 'https://x.bitrix24.com.br', 'app.123')).toBe(false);
  });

  it('e true com dominio e tokens de ambiente, sem client credentials', () => {
    expect(
      expressao()(undefined, 'https://x.bitrix24.com.br', undefined, undefined, 'acesso', 'refresh'),
    ).toBe(true);
  });

  it('e false com tokens de ambiente e sem dominio', () => {
    expect(expressao()(undefined, undefined, undefined, undefined, 'acesso', 'refresh')).toBe(false);
  });
});
