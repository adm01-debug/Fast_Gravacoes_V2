import { describe, it, expect } from 'vitest';
import {
  chaveDeParametro,
  fichasComLimites,
  fichaCitada,
  normalizarTexto,
  parametrosForaDaFaixa,
} from './parameterLimits';
import type { TechnicalSheet } from '@/hooks/technical-sheets/technicalSheetsTypes';

const sheet = (over: Partial<TechnicalSheet> = {}) => ({
  id: 'f1',
  title: 'Serigrafia em caneca',
  technique_id: 't1',
  settings_ranges: {
    speed: { min: '200', max: '500' },
    temperature: { min: '150', max: '180' },
    squeegee_passes: { min: '1', max: '3' },
  },
  techniques: { id: 't1', name: 'Serigrafia', color: '#000000', short_name: 'SER' },
  ...over,
}) as unknown as TechnicalSheet;

describe('normalizacao de nomes de parametro', () => {
  it('remove acento e caixa', () => {
    expect(normalizarTexto('Press\u00e3o M\u00e1xima')).toBe('pressao maxima');
  });

  it('mapeia sinonimos para as chaves de settings_ranges', () => {
    expect(chaveDeParametro('Press\u00e3o')).toBe('pressure');
    expect(chaveDeParametro('Pressure')).toBe('pressure');
    expect(chaveDeParametro('Velocidade')).toBe('speed');
    expect(chaveDeParametro('Temperatura')).toBe('temperature');
    expect(chaveDeParametro('Passadas do rodo')).toBe('squeegee_passes');
  });

  it('nao inventa chave para parametro sem faixa cadastrada', () => {
    expect(chaveDeParametro('Tempo de ciclo')).toBeNull();
  });
});

describe('fichasComLimites', () => {
  it('converte as faixas da ficha para numero', () => {
    const [ficha] = fichasComLimites([sheet()]);
    expect(ficha.faixas.speed).toEqual({ min: 200, max: 500 });
    expect(ficha.tecnica).toBe('Serigrafia');
  });

  it('descarta faixa nao numerica e ficha sem nenhuma faixa valida', () => {
    const invalida = sheet({ id: 'f2', settings_ranges: { speed: { min: 'abc', max: '' } } });
    expect(fichasComLimites([invalida])).toEqual([]);
  });
});

describe('fichaCitada', () => {
  it('reconhece a ficha pelo titulo, ignorando acento', () => {
    const ficha = fichasComLimites([sheet()])[0];
    expect(fichaCitada('Segundo a ficha SERIGRAFIA EM CANECA, ajuste a pressao.', [ficha])?.id).toBe('f1');
  });

  it('usa a tecnica quando existe uma unica ficha daquela tecnica', () => {
    const ficha = fichasComLimites([sheet()])[0];
    expect(fichaCitada('Na serigrafia, comece com 1 passada.', [ficha])?.id).toBe('f1');
  });

  it('nao escolhe ficha quando a tecnica tem mais de uma variante', () => {
    const fichas = fichasComLimites([
      sheet(),
      sheet({ id: 'f2', title: 'Serigrafia em garrafa' }),
    ]);
    expect(fichaCitada('Na serigrafia, comece com 1 passada.', fichas)).toBeNull();
  });
});

describe('parametrosForaDaFaixa', () => {
  const ficha = () => fichasComLimites([sheet()])[0];

  it('sinaliza valor acima do maximo com a faixa real da ficha', () => {
    const achados = parametrosForaDaFaixa([{ nome: 'Velocidade', valor: '800', unidade: 'mm/s' }], ficha());
    expect(achados).toEqual([{ nome: 'Velocidade', valor: '800', referencia: '200 a 500 mm/s' }]);
  });

  it('sinaliza valor abaixo do minimo', () => {
    const achados = parametrosForaDaFaixa([{ nome: 'Temperatura', valor: '120', unidade: '\u00b0C' }], ficha());
    expect(achados[0].referencia).toBe('150 a 180 \u00b0C');
  });

  it('aceita valor dentro da faixa e virgula decimal', () => {
    expect(parametrosForaDaFaixa([{ nome: 'Velocidade', valor: '300' }], ficha())).toEqual([]);
    expect(parametrosForaDaFaixa([{ nome: 'Passadas', valor: '2,5' }], ficha())).toEqual([]);
  });

  it('ignora parametro sem faixa na ficha', () => {
    expect(parametrosForaDaFaixa([{ nome: 'Tempo de ciclo', valor: '12', unidade: 's' }], ficha())).toEqual([]);
  });
});
