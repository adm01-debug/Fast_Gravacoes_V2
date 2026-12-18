import { describe, expect, it } from 'vitest';
import { buildStudioOptions, getStudioTechniqueIds } from './biConstants';

// Valores reais de `public.techniques` lidos em 01/12/2026 (13 técnicas).
const TECNICAS_DO_BANCO = [
  { id: 'bordado', name: 'Bordado', short_name: 'Bordado' },
  { id: 'serigrafia', name: 'Serigrafia', short_name: 'Serigrafia' },
  { id: 'laser', name: 'Gravação Laser', short_name: 'Laser' },
  { id: 'uv', name: 'UV DTF', short_name: 'UV DTF' },
  { id: 'sublimacao', name: 'Sublimação', short_name: 'Sublimação' },
];

describe('segmento por Studio (etapa 072)', () => {
  it('monta os segmentos a partir do cadastro, sem nome fixo no código', () => {
    const opcoes = buildStudioOptions(TECNICAS_DO_BANCO);
    expect(opcoes.map(o => o.id)).toContain('laser');
    expect(opcoes.map(o => o.id)).toContain('uv');
    // Os ids inventados do de-para antigo não existem no cadastro: se
    // aparecessem, o filtro zeraria a tela outra vez.
    for (const inventado of ['laser-co2', 'laser-fiber', 'uv-print', 'pad-printing', 'silkscreen', 'embroidery']) {
      expect(opcoes.map(o => o.id)).not.toContain(inventado);
    }
  });

  it('ordena pelo rótulo exibido', () => {
    const nomes = buildStudioOptions(TECNICAS_DO_BANCO).map(o => o.name);
    expect(nomes).toEqual([...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  });

  it('usa o id da técnica como valor do filtro', () => {
    // `jobs.technique_id` guarda o slug ('laser', 'bordado'), não o nome.
    expect(getStudioTechniqueIds('laser', TECNICAS_DO_BANCO)).toEqual(['laser']);
    expect(getStudioTechniqueIds('all', TECNICAS_DO_BANCO)).toEqual([]);
  });

  it('nenhuma técnica real fica de fora do filtro', () => {
    for (const t of TECNICAS_DO_BANCO) {
      expect(getStudioTechniqueIds(t.id, TECNICAS_DO_BANCO)).toContain(t.id);
    }
  });
});