import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { classificarErroDoAuth } from './index.ts';

Deno.test('e-mail ja cadastrado: codigo email_exists vira 409', () => {
  assertEquals(
    classificarErroDoAuth({ code: 'email_exists', status: 422, message: 'User already registered' }),
    'email_exists',
  );
});

Deno.test('e-mail ja cadastrado: status 422 basta, mesmo sem codigo', () => {
  assertEquals(classificarErroDoAuth({ code: null, status: 422, message: '' }), 'email_exists');
});

Deno.test('e-mail ja cadastrado: mensagem em ingles basta', () => {
  assertEquals(
    classificarErroDoAuth({ status: 0, message: 'A user with this email address has already been registered' }),
    'email_exists',
  );
});

Deno.test('Auth fora do ar (5xx) vira 502, nao "e-mail invalido"', () => {
  assertEquals(classificarErroDoAuth({ status: 503, message: 'Service Unavailable' }), 'auth_unavailable');
});

Deno.test('falha de rede do Auth vira 502', () => {
  assertEquals(classificarErroDoAuth({ status: 0, message: 'fetch failed' }), 'auth_unavailable');
});

Deno.test('senha fraca continua 400 (dado recusado)', () => {
  assertEquals(
    classificarErroDoAuth({ code: 'weak_password', status: 400, message: 'Password should be stronger' }),
    'invalid',
  );
});

Deno.test('erro desconhecido nao mascara como e-mail duplicado', () => {
  assertEquals(classificarErroDoAuth({ status: 400, message: 'algo novo' }), 'invalid');
});
