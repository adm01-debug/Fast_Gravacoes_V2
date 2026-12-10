import { describe, expect, it } from 'vitest';
import { createSseDataReader } from './sseDataReader';

function leitor() {
  const recebidos: string[] = [];
  const sse = createSseDataReader((json) => recebidos.push(json));
  return { sse, recebidos };
}

describe('createSseDataReader (N44)', () => {
  it('junta o evento cortado no meio entre dois pedaços do stream', () => {
    const { sse, recebidos } = leitor();
    sse.push('data: {"choices":[{"delta":{"con');
    expect(recebidos).toEqual([]);
    sse.push('tent":"ola"}}]}\n\ndata: {"a":1}\n\n');
    expect(recebidos).toEqual(['{"choices":[{"delta":{"content":"ola"}}]}', '{"a":1}']);
  });

  it('ignora [DONE], comentários e linhas que não são data', () => {
    const { sse, recebidos } = leitor();
    sse.push(': keep-alive\n\nevent: x\n\ndata: [DONE]\n\n');
    expect(recebidos).toEqual([]);
  });

  it('aceita CRLF entre eventos', () => {
    const { sse, recebidos } = leitor();
    sse.push('data: {"a":1}\r\n\r\ndata: {"b":2}\r\n\r\n');
    expect(recebidos).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('flush entrega a sobra de quem fecha sem a linha em branco final', () => {
    const { sse, recebidos } = leitor();
    sse.push('data: {"a":1}');
    expect(recebidos).toEqual([]);
    sse.flush();
    expect(recebidos).toEqual(['{"a":1}']);
  });
});
