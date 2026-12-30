import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { decidirGeobloqueio } from './index.ts';

const BR = { country_code: 'BR' };

const base = {
  modoListaBranca: false,
  bloquearPaisDesconhecido: false,
  pais: BR,
  regra: null,
  falhouLeituraDaRegra: false,
};

Deno.test('lista negra libera pais sem regra (antes bloqueava)', () => {
  const d = decidirGeobloqueio(base);
  assertEquals(d.bloqueado, false);
  assertEquals(d.motivo, null);
});

Deno.test('lista branca barra pais sem regra', () => {
  const d = decidirGeobloqueio({ ...base, modoListaBranca: true });
  assertEquals(d.bloqueado, true);
  assertEquals(d.motivo, 'Pais nao esta na lista de paises permitidos');
});

Deno.test('pais marcado como bloqueado cai nos dois modos', () => {
  const regra = { is_blocked: true, block_type: 'country', reason: null };
  assertEquals(decidirGeobloqueio({ ...base, regra }).bloqueado, true);
  assertEquals(decidirGeobloqueio({ ...base, regra, modoListaBranca: true }).bloqueado, true);
});

Deno.test('motivo da regra tem prioridade sobre o texto padrao', () => {
  const d = decidirGeobloqueio({
    ...base,
    regra: { is_blocked: true, block_type: 'country', reason: 'Fraude recorrente' },
  });
  assertEquals(d.motivo, 'Fraude recorrente');
});

Deno.test('pais na lista branca com regra liberada passa', () => {
  const d = decidirGeobloqueio({
    ...base,
    modoListaBranca: true,
    regra: { is_blocked: false, block_type: null, reason: null },
  });
  assertEquals(d.bloqueado, false);
});

Deno.test('pais desconhecido respeita o interruptor do painel', () => {
  assertEquals(decidirGeobloqueio({ ...base, pais: null }).bloqueado, false);
  assertEquals(
    decidirGeobloqueio({ ...base, pais: null, bloquearPaisDesconhecido: true }).bloqueado,
    true,
  );
});

Deno.test('falha ao ler a regra nao bloqueia por conta propria', () => {
  const d = decidirGeobloqueio({ ...base, falhouLeituraDaRegra: true });
  assertEquals(d.bloqueado, false);
  assertEquals(
    decidirGeobloqueio({ ...base, falhouLeituraDaRegra: true, bloquearPaisDesconhecido: true }).bloqueado,
    true,
  );
});