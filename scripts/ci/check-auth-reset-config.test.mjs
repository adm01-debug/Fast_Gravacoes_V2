import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { conferir, lerConfigAuth, ROTA_RESET } from './check-auth-reset-config.mjs';

const RODAPE = '';

describe('check-auth-reset-config (etapa 297)', () => {
  it('le site_url e a lista de enderecos extras da secao [auth]', () => {
    const texto = [
      'project_id = "x"',
      '[functions.foo]',
      'verify_jwt = true',
      '[auth]',
      'site_url = "https://sistema.exemplo.com"',
      'additional_redirect_urls = ["https://*.vercel.app", "http://localhost:8080"]',
    ].join('\n');
    const cfg = lerConfigAuth(texto);
    assert.equal(cfg.siteUrl, 'https://sistema.exemplo.com');
    assert.deepEqual(cfg.extras, ['https://*.vercel.app', 'http://localhost:8080']);
  });

  it('le array multilinha de additional_redirect_urls', () => {
    const texto = [
      '[auth]',
      'site_url = "https://sistema.exemplo.com"',
      'additional_redirect_urls = [',
      '  "https://sistema.exemplo.com/reset-password",',
      '  "http://localhost:8080/reset-password",',
      ']',
    ].join('\n');
    const cfg = lerConfigAuth(texto);
    assert.deepEqual(cfg.extras, [
      'https://sistema.exemplo.com/reset-password',
      'http://localhost:8080/reset-password',
    ]);
  });

  it('passa quando a allowlist so existe no array multilinha', () => {
    const texto = [
      '[auth]',
      'site_url = "https://sistema.exemplo.com"',
      'additional_redirect_urls = [',
      '  "https://sistema.exemplo.com/reset-password",',
      ']',
    ].join('\n');
    assert.deepEqual(conferir(lerConfigAuth(texto)), []);
  });

  it('nao confunde site_url de outra secao com a de [auth]', () => {
    const texto = ['[functions.x]', 'site_url = "https://errado.com"'].join('\n');
    assert.equal(lerConfigAuth(texto).siteUrl, null);
  });

  it('passa quando a rota de reset esta na allowlist', () => {
    const problemas = conferir({
      siteUrl: 'https://sistema.exemplo.com',
      extras: [`https://sistema.exemplo.com${ROTA_RESET}`],
    });
    assert.deepEqual(problemas, []);
  });

  it('passa quando o curinga cobre a rota', () => {
    const problemas = conferir({
      siteUrl: 'https://*.vercel.app',
      extras: [],
    });
    assert.deepEqual(problemas, []);
  });

  it('reprova quando falta a secao [auth]', () => {
    const problemas = conferir({ siteUrl: null, extras: null });
    assert.ok(problemas.length >= 1);
    assert.ok(problemas.some((p) => /nao declara \[auth\] site_url/.test(p)));
  });

  it('reprova quando a allowlist nao cobre a rota de reset', () => {
    const problemas = conferir({
      siteUrl: 'https://sistema.exemplo.com',
      extras: ['https://outro.exemplo.com/reset-password'],
    });
    assert.equal(problemas.length, 1);
    assert.match(problemas[0], /nenhum endereco/);
  });

  it('reprova site_url sem https', () => {
    const problemas = conferir({
      siteUrl: 'http://sistema.exemplo.com',
      extras: [`http://sistema.exemplo.com${ROTA_RESET}`],
    });
    assert.ok(problemas.some((p) => /nao usa https/.test(p)));
  });
});