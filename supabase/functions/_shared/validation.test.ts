import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { updateOperatorSchema } from './validation.ts';

// Etapa 065. Antes deste esquema, `update-operator` lia o corpo cru com a unica
// checagem `if (!operator_id)`: qualquer string chegava ao `.eq('id', ...)` e o
// nome entrava no perfil sem limite de tamanho.

const UUID = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';

Deno.test('updateOperatorSchema aceita o corpo que a tela de edicao envia', () => {
  const r = updateOperatorSchema.safeParse({ operator_id: UUID, full_name: 'Maria Souza', phone: '(11) 99999-0000' });
  assertEquals(r.success, true);
});

Deno.test('updateOperatorSchema recusa id que nao e uuid', () => {
  for (const id of ['', 'abc', '123', 'or 1=1', `${UUID} `]) {
    const r = updateOperatorSchema.safeParse({ operator_id: id, full_name: 'Maria' });
    assertEquals(r.success, false, `deveria recusar: ${JSON.stringify(id)}`);
  }
});

Deno.test('updateOperatorSchema recusa nome vazio ou so espaco', () => {
  for (const nome of ['', '   ', '\t']) {
    const r = updateOperatorSchema.safeParse({ operator_id: UUID, full_name: nome });
    assertEquals(r.success, false, `deveria recusar: ${JSON.stringify(nome)}`);
  }
});

Deno.test('updateOperatorSchema recusa nome e telefone absurdamente longos', () => {
  assertEquals(updateOperatorSchema.safeParse({ operator_id: UUID, full_name: 'a'.repeat(121) }).success, false);
  assertEquals(
    updateOperatorSchema.safeParse({ operator_id: UUID, full_name: 'Maria', phone: '9'.repeat(31) }).success,
    false,
  );
});

Deno.test('updateOperatorSchema tira espaco das pontas e aceita telefone ausente', () => {
  const r = updateOperatorSchema.safeParse({ operator_id: UUID, full_name: '  Maria Souza  ' });
  assertEquals(r.success, true);
  if (r.success) {
    assertEquals(r.data.full_name, 'Maria Souza');
    assertEquals(r.data.phone, undefined);
  }
});

Deno.test('updateOperatorSchema aceita telefone nulo, como a tela envia quando o campo fica vazio', () => {
  assertEquals(updateOperatorSchema.safeParse({ operator_id: UUID, full_name: 'Maria', phone: null }).success, true);
});
