import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * A.16.50 / A.16.59 - estas seis funcoes aceitavam volume ilimitado: quem
 * tivesse a chave (ou o IP) podia derrubar a cota do projeto e a conta de
 * e-mail. O teto agora mora em `checkRateLimit`, com o nome da funcao como
 * `endpoint` (chave lida de `rate_limit_settings`). Se alguem remover a
 * chamada, o limite volta a valer para ninguem e este teste cai.
 */
const funcoes = [
  'pdf-generator',
  'excel-export',
  'ml-predictions',
  'external-db-bridge',
  'erp-api',
  'send-push-notification',
] as const;

function fonte(nome: string): string {
  return readFileSync(resolve(process.cwd(), `supabase/functions/${nome}/index.ts`), 'utf8');
}

describe('edge functions de exportacao e integracao tem teto de requisicoes', () => {
  it.each(funcoes)('%s chama checkRateLimit antes de trabalhar', (nome) => {
    const codigo = fonte(nome);
    expect(codigo).toContain('import { checkRateLimit } from "../_shared/rateLimit.ts";');
    expect(codigo).toContain('await checkRateLimit(');
    const endpointDeclarado = new RegExp('endpoint:' + String.raw`\s*["']` + nome + String.raw`["']`);
    expect(codigo).toMatch(endpointDeclarado);
    expect(codigo).toMatch(/if \(rateLimited\)/);
  });

  it('erp-api nao cobra cota do proprio cron', () => {
    expect(fonte('erp-api')).toContain('if (!viaCron) {');
  });

  it('send-push-notification nao cobra cota do despacho do pg_cron', () => {
    expect(fonte('send-push-notification')).toContain('if (!isServiceRole) {');
  });
});
