import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A regra que decide "este IP pode entrar?" (allowlist e blocklist) vivia
 * duplicada em check-login-lockout e validate-login-ip, e nos dois lugares
 * comparava TEXTO quando a entrada era um IP solto: `ip === cidr`. Como a
 * coluna do painel e `inet`, o Postgres devolve a forma canonica e qualquer
 * diferenca de escrita deixava a regra muda — o IP bloqueado continuava
 * entrando. Agora a comparacao e sobre o endereco normalizado, em
 * _shared/ipCidr.ts.
 *
 * O arquivo e Deno/TS sem transpilacao no projeto; aqui ele e carregado por
 * require depois de virar CommonJS, so para exercitar a funcao pura.
 */

async function carregar(): Promise<{ ipMatchesCidr: (ip: string, cidr: string) => boolean }> {
  // vite transforma o TS; o arquivo real e testado, sem copia.
  return await import(/* @vite-ignore */ resolve(process.cwd(), 'supabase/functions/_shared/ipCidr.ts'));
}

const { ipMatchesCidr } = await carregar();


describe('bloqueio/allowlist de IP casa endereco normalizado', () => {
  it('IP solto identico casa', () => {
    expect(ipMatchesCidr('200.1.2.3', '200.1.2.3')).toBe(true);
  });

  it('IP solto com zero a esquerda casa (o banco guarda sem zero)', () => {
    expect(ipMatchesCidr('200.1.2.03', '200.1.2.3')).toBe(true);
    expect(ipMatchesCidr('200.1.2.3', '200.1.2.03')).toBe(true);
  });

  it('IP solto diferente nao casa', () => {
    expect(ipMatchesCidr('200.1.2.4', '200.1.2.3')).toBe(false);
  });

  it('/24 casa a rede e recusa o vizinho', () => {
    expect(ipMatchesCidr('200.1.2.99', '200.1.2.0/24')).toBe(true);
    expect(ipMatchesCidr('200.1.3.1', '200.1.2.0/24')).toBe(false);
  });

  it('/32 equivale ao IP solto', () => {
    expect(ipMatchesCidr('200.1.2.3', '200.1.2.3/32')).toBe(true);
    expect(ipMatchesCidr('200.1.2.4', '200.1.2.3/32')).toBe(false);
  });

  it('/0 casa qualquer IPv4', () => {
    expect(ipMatchesCidr('8.8.8.8', '0.0.0.0/0')).toBe(true);
  });

  it('IPv6 escrito de outra forma casa', () => {
    expect(ipMatchesCidr('2001:db8::1', '2001:0db8:0000:0000:0000:0000:0000:0001')).toBe(true);
    expect(ipMatchesCidr('2001:DB8::1', '2001:db8::1')).toBe(true);
  });

  it('IPv6 fora da rede nao casa', () => {
    expect(ipMatchesCidr('2001:db9::2', '2001:db8::/64')).toBe(false);
    expect(ipMatchesCidr('2001:db8::8', '2001:db8::/126')).toBe(false);
    expect(ipMatchesCidr('2001:db8::2', '2001:db8::/64')).toBe(true);
    expect(ipMatchesCidr('2001:db8::2', '2001:db8::/126')).toBe(true);
    expect(ipMatchesCidr('2001:db8::3', '2001:db8::/126')).toBe(true);
  });

  it('IPv4 e IPv6 nunca se misturam', () => {
    expect(ipMatchesCidr('200.1.2.3', '::/0')).toBe(false);
    expect(ipMatchesCidr('::1', '200.1.2.0/24')).toBe(false);
  });

  it('entrada vazia ou lixo nao casa', () => {
    expect(ipMatchesCidr('', '200.1.2.0/24')).toBe(false);
    expect(ipMatchesCidr('200.1.2.3', '')).toBe(false);
    expect(ipMatchesCidr('200.1.2.3', 'nao-e-ip')).toBe(false);
    expect(ipMatchesCidr('200.1.2.3', '200.1.2.0/33')).toBe(false);
  });

  it('as funcoes que decidem bloqueio usam a regra compartilhada', () => {
    for (const nome of ['check-login-lockout', 'validate-login-ip']) {
      const codigo = readFileSync(resolve(process.cwd(), `supabase/functions/${nome}/index.ts`), 'utf8');
      expect(codigo).toContain('import { ipMatchesCidr } from "../_shared/ipCidr.ts";');
      expect(codigo).not.toMatch(/function ipMatchesCidr/);
    }
  });
});
