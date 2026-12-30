import { describe, expect, it } from 'vitest';
import { BUFFER_CRITICO_PADRAO, resolverBufferCriticoPercent } from './bufferCritico';

// A.9.108: o buffer critico e percentual; minutos (480) nao podem ser lidos como %.
describe('resolverBufferCriticoPercent', () => {
  it('aceita percentual valido', () => {
    expect(resolverBufferCriticoPercent(95)).toBe(95);
    expect(resolverBufferCriticoPercent('85')).toBe(85);
  });

  it('descarta valor herdado em minutos e usa o padrao', () => {
    expect(resolverBufferCriticoPercent(480)).toBe(BUFFER_CRITICO_PADRAO);
  });

  it('descarta zero, negativo, ausente e lixo', () => {
    expect(resolverBufferCriticoPercent(0)).toBe(BUFFER_CRITICO_PADRAO);
    expect(resolverBufferCriticoPercent(-10)).toBe(BUFFER_CRITICO_PADRAO);
    expect(resolverBufferCriticoPercent(undefined)).toBe(BUFFER_CRITICO_PADRAO);
    expect(resolverBufferCriticoPercent(null)).toBe(BUFFER_CRITICO_PADRAO);
    expect(resolverBufferCriticoPercent('abc')).toBe(BUFFER_CRITICO_PADRAO);
    expect(resolverBufferCriticoPercent(Number.NaN)).toBe(BUFFER_CRITICO_PADRAO);
  });
});