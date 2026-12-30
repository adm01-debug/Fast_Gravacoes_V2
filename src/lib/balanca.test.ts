import { describe, expect, it } from 'vitest';
import { extrairPeso, balancaDisponivel } from './balanca';

describe('extrairPeso', () => {
  it('le o formato Toledo com kg e espacos', () => {
    expect(extrairPeso('  12.345 kg\r\n')).toBeCloseTo(12.345);
  });

  it('le o formato Filizola com virgula decimal', () => {
    expect(extrairPeso('ST,GS,+  1,250kg\r\n')).toBeCloseTo(1.25);
  });

  it('ignora o zero de estabilidade e pega o primeiro peso valido', () => {
    expect(extrairPeso('0 0 0 0\r\n  3.700 kg\r\n')).toBeCloseTo(3.7);
  });

  it('devolve null quando o buffer so tem texto', () => {
    expect(extrairPeso('ST,GS\r\n')).toBeNull();
    expect(extrairPeso('')).toBeNull();
  });

  it('descarta numeros fora da faixa de balanca de bancada', () => {
    expect(extrairPeso('1234.5 kg 2.4 kg')).toBeCloseTo(2.4);
  });
});

describe('balancaDisponivel', () => {
  it('nao quebra quando o navegador nao tem Web Serial', () => {
    expect(typeof balancaDisponivel()).toBe('boolean');
  });
});