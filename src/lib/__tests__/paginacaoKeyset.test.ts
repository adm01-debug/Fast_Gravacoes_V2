import { describe, expect, it } from 'vitest';
import { cursorDaUltimaPagina, filtroKeyset, juntarPaginasSemDuplicata } from '../paginacaoKeyset';

const item = (id: string, created_at: string) => ({ id, created_at });

describe('cursorDaUltimaPagina', () => {
  it('devolve o cursor do ultimo item quando a pagina esta cheia', () => {
    const pagina = [item('a', '2026-01-02T10:00:00Z'), item('b', '2026-01-01T10:00:00Z')];
    expect(cursorDaUltimaPagina(pagina, 2)).toEqual({ createdAt: '2026-01-01T10:00:00Z', id: 'b' });
  });

  it('devolve undefined quando a pagina veio incompleta (fim da lista)', () => {
    expect(cursorDaUltimaPagina([item('a', '2026-01-02T10:00:00Z')], 2)).toBeUndefined();
  });

  it('devolve undefined para lista vazia ou limite invalido', () => {
    expect(cursorDaUltimaPagina([], 10)).toBeUndefined();
    expect(cursorDaUltimaPagina([item('a', '2026-01-02T10:00:00Z')], 0)).toBeUndefined();
  });
});

describe('filtroKeyset', () => {
  it('monta o filtro composto created_at/id', () => {
    expect(filtroKeyset({ createdAt: '2026-01-01T10:00:00.123456+00:00', id: 'abc' })).toBe(
      'created_at.lt.2026-01-01T10:00:00.123456+00:00,and(created_at.eq.2026-01-01T10:00:00.123456+00:00,id.lt.abc)',
    );
  });

  it('nao filtra a primeira pagina', () => {
    expect(filtroKeyset(undefined)).toBeUndefined();
  });
});

describe('juntarPaginasSemDuplicata', () => {
  it('achata as paginas e remove ids repetidos', () => {
    const paginas = [[item('a', '1'), item('b', '2')], [item('b', '2'), item('c', '3')]];
    expect(juntarPaginasSemDuplicata(paginas).map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });
});
