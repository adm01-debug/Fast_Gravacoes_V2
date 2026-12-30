// GUARD: bug vivo na main ate 31/12/2026 — `validate-login-ip` comparava IP com rede
// por texto (`ip === cidr`, index.ts:18), partia por ponto (index.ts:12, quebra IPv6)
// e confiava no primeiro IP de X-Forwarded-For (index.ts:33), que o cliente falsifica.
import { describe, expect, it } from 'vitest';
import { canonIpa, ipMatchesCidr, ipv4ToInt, mesmoEndereco } from './ipCidr';

describe('ipMatchesCidr', () => {
  it('casa endereco dentro da rede IPv4 (a main dizia nao)', () => {
    expect(ipMatchesCidr('10.0.0.50', '10.0.0.0/8')).toBe(true);
    expect(ipMatchesCidr('10.255.255.254', '10.0.0.0/8')).toBe(true);
    expect(ipMatchesCidr('192.168.1.5', '192.168.1.0/24')).toBe(true);
  });

  it('recusa endereco fora da rede', () => {
    expect(ipMatchesCidr('11.0.0.5', '10.0.0.0/8')).toBe(false);
    expect(ipMatchesCidr('192.168.2.5', '192.168.1.0/24')).toBe(false);
  });

  it('equipara endereco unico digitado sem barra', () => {
    expect(ipMatchesCidr('203.0.113.7', '203.0.113.7')).toBe(true);
    expect(ipMatchesCidr('203.0.113.8', '203.0.113.7')).toBe(false);
  });

  it('trabalha com IPv6 (a main partia por ponto e nunca casava)', () => {
    expect(ipMatchesCidr('2001:db8::1', '2001:db8::/32')).toBe(true);
    expect(ipMatchesCidr('2001:db9::1', '2001:db8::/32')).toBe(false);
    expect(ipMatchesCidr('::1', '::1/128')).toBe(true);
  });

  it('nao casa familia trocada', () => {
    expect(ipMatchesCidr('10.0.0.1', '2001:db8::/32')).toBe(false);
  });

  it('aceita /0 e /32 nos limites', () => {
    expect(ipMatchesCidr('8.8.8.8', '0.0.0.0/0')).toBe(true);
    expect(ipMatchesCidr('8.8.8.8', '8.8.8.8/32')).toBe(true);
    expect(ipMatchesCidr('8.8.8.9', '8.8.8.8/32')).toBe(false);
  });

  it('devolve falso para entrada invalida em vez de estourar', () => {
    expect(ipMatchesCidr('nao-e-ip', '10.0.0.0/8')).toBe(false);
    expect(ipMatchesCidr('10.0.0.1', 'lixo')).toBe(false);
    expect(ipMatchesCidr('10.0.0.1', '10.0.0.0/99')).toBe(false);
  });
});

describe('ipv4ToInt / canonIpa / mesmoEndereco', () => {
  it('converte IPv4 em inteiro e recusa o resto', () => {
    expect(ipv4ToInt('0.0.0.1')).toBe(1);
    expect(ipv4ToInt('255.255.255.255')).toBe(4294967295);
    expect(ipv4ToInt('10.0.0.256')).toBeNull();
    expect(ipv4ToInt('::1')).toBeNull();
  });

  it('canoniza a mesma forma escrita de jeitos diferentes', () => {
    expect(canonIpa('2001:DB8::0001')).toBe(canonIpa('2001:db8::1'));
    expect(canonIpa('::1')).toBe(canonIpa('0:0:0:0:0:0:0:1'));
  });

  it('reconhece o mesmo endereco mesmo escrito diferente', () => {
    expect(mesmoEndereco('2001:DB8::1', '2001:db8:0:0:0:0:0:1')).toBe(true);
    expect(mesmoEndereco('10.0.0.1', '10.0.0.2')).toBe(false);
  });
});
