import { describe, it, expect } from 'vitest';
import { extrairParametros } from './extrairParametros';

describe('extrairParametros (Gerar JSON / Aplicar Parametros)', () => {
  it('le os pares "Nome: valor" com unidade citados na resposta', () => {
    const texto = [
      'Ajuste recomendado para o lote:',
      '- Velocidade sugerida: 800 mm/s',
      '**Temperatura:** 210 \u00b0C',
      'Pressao = 5.5 bar',
    ].join('\n');
    expect(extrairParametros(texto)).toEqual([
      { nome: 'Velocidade sugerida', valor: '800 mm/s' },
      { nome: 'Temperatura', valor: '210 \u00b0C' },
      { nome: 'Pressao', valor: '5.5 bar' },
    ]);
  });

  it('nao inventa parametro quando a resposta nao cita numero com unidade', () => {
    expect(
      extrairParametros('Recomendo revisar o cabecote antes do proximo turno.')
    ).toEqual([]);
  });

  it('ignora a mesma grandeza repetida e valores sem unidade conhecida', () => {
    const texto = 'Velocidade: 500 mm/s\nVelocidade: 900 mm/s\nPrioridade: 3';
    expect(extrairParametros(texto)).toEqual([
      { nome: 'Velocidade', valor: '500 mm/s' },
    ]);
  });
});
