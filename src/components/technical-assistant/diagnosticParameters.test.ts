import { describe, expect, it } from 'vitest';
import { extrairParametros } from './diagnosticParameters';

describe('extrairParametros', () => {
  it('extrai pares nome/valor/unidade de uma resposta do assistente', () => {
    const texto = [
      'Diagnóstico da prensa:',
      '- Velocidade de corte: 12,5 mm/s',
      '* Pressão do cabeçote = 4.2 bar',
      'Temperatura: 38°C',
    ].join('\n');

    expect(extrairParametros(texto)).toEqual([
      { nome: 'Velocidade de corte', valor: '12,5', unidade: 'mm/s' },
      { nome: 'Pressão do cabeçote', valor: '4.2', unidade: 'bar' },
      { nome: 'Temperatura', valor: '38', unidade: '°C' },
    ]);
  });

  it('ignora linhas sem unidade conhecida e texto corrido', () => {
    const texto = 'O tempo estimado: 45 minutos. Verifique o manual para conferir o procedimento.';
    expect(extrairParametros(texto)).toEqual([]);
  });

  it('mantém apenas a última ocorrência de um parâmetro repetido', () => {
    const texto = 'Rotação: 1200 rpm\nRotação: 1500 rpm';
    expect(extrairParametros(texto)).toEqual([{ nome: 'Rotação', valor: '1500', unidade: 'rpm' }]);
  });

  it('lê o parâmetro mesmo com negrito do markdown em volta do rótulo', () => {
    const texto = 'Ajuste:\n**Temperatura:** 210 °C\n**Velocidade:** 800 mm/s';
    expect(extrairParametros(texto)).toEqual([
      { nome: 'Temperatura', valor: '210', unidade: '°C' },
      { nome: 'Velocidade', valor: '800', unidade: 'mm/s' },
    ]);
  });

  it('não inventa parâmetro quando a resposta não cita número com unidade', () => {
    expect(extrairParametros('Recomendo revisar o cabeçote antes do próximo turno.')).toEqual([]);
  });

  it('não trata número sem unidade conhecida como parâmetro de máquina', () => {
    expect(extrairParametros('Prioridade: 3\nPrazo: 12')).toEqual([]);
  });
});
