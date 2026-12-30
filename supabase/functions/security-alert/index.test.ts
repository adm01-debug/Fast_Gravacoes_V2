import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { limitarDetalhes, MAX_DETAILS_BYTES, tokenDoBearer } from './detalhes.ts';

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

Deno.test('details dentro do teto passa sem alteração', () => {
  const details = { reason: 'conferência', lotes: ['a', 'b'] };
  assertEquals(limitarDetalhes(details), details);
});

Deno.test('campo gigante vira marcador e os pequenos são preservados', () => {
  const saida = limitarDetalhes({ reason: 'conferência', payload: { x: 'é'.repeat(MAX_DETAILS_BYTES) } });
  assertEquals(saida.reason, 'conferência');
  assertEquals((saida.payload as { truncado: boolean }).truncado, true);
  assert(bytes(saida) <= MAX_DETAILS_BYTES);
});

Deno.test('excesso de chaves também respeita o teto', () => {
  const details = Object.fromEntries(Array.from({ length: 10_000 }, (_, i) => [`campo_${i}`, i]));
  const saida = limitarDetalhes(details);
  assertEquals(saida.truncado, true);
  assert(bytes(saida) <= MAX_DETAILS_BYTES);
});

Deno.test('a origem do ator é gravada depois do details do chamador', async () => {
  // Se viesse antes do espalhamento, o chamador forjaria `actor_source`.
  const fonte = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  assert(/\.\.\.limitarDetalhes\(details\),\s+actor_source: jwtIdentity \? 'jwt' : requireCronSecret\(/.test(fonte));
});

Deno.test('o token é lido com bearer em qualquer caixa', () => {
  assertEquals(tokenDoBearer('Bearer abc.def'), 'abc.def');
  assertEquals(tokenDoBearer('bearer abc.def'), 'abc.def');
  assertEquals(tokenDoBearer('Basic abc'), null);
  assertEquals(tokenDoBearer(null), null);
});
