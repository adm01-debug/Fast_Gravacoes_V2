/**
 * Leitor de SSE que so entrega eventos completos.
 *
 * O pedaco lido do stream nao respeita a fronteira do evento: dividir cada
 * pedaco em '\n' e tentar JSON.parse jogava fora a metade que veio cortada e a
 * resposta do assistente aparecia com buracos (N44). O texto so e processado em
 * eventos completos (separados por linha em branco); `flush` consome a sobra de
 * um servidor que fecha sem o '\n\n' final.
 */
export function createSseDataReader(onData: (json: string) => void) {
  let buffer = '';

  const emitLine = (rawLine: string) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (!line.startsWith('data: ')) return;
    const json = line.slice(6).trim();
    if (json === '[DONE]') return;
    onData(json);
  };

  return {
    push(chunk: string) {
      buffer += chunk;
      const eventos = buffer.split(/\r?\n\r?\n/);
      buffer = eventos.pop() ?? '';
      for (const evento of eventos) {
        for (const line of evento.split('\n')) emitLine(line);
      }
    },
    flush() {
      const resto = buffer;
      buffer = '';
      for (const line of resto.split('\n')) emitLine(line);
    },
  };
}
