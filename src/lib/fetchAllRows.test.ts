import { describe, it, expect, vi } from 'vitest';
import { fetchAllRows, fetchAllRowsByCursor } from './fetchAllRows';

type Row = { id: number; captured_at: string };

const linhas = (de: number, ate: number): Row[] =>
  Array.from({ length: ate - de }, (_, i) => ({ id: de + i, captured_at: `2026-12-0${(de + i) % 9 + 1}` }));

describe('fetchAllRows (por offset)', () => {
  it('junta todas as paginas e para na pagina incompleta', async () => {
    const paginas = vi.fn((offset: number, limit: number) =>
      Promise.resolve({ data: linhas(offset, Math.min(offset + limit, 2500)), error: null }),
    );

    const todas = await fetchAllRows<Row>(paginas, { pageSize: 1000 });

    expect(todas).toHaveLength(2500);
    expect(todas[0].id).toBe(0);
    expect(todas[2499].id).toBe(2499);
    expect(paginas).toHaveBeenCalledTimes(3);
  });

  it('respeita maxRows sem pedir pagina alem do teto', async () => {
    const paginas = vi.fn((offset: number, limit: number) =>
      Promise.resolve({ data: linhas(offset, offset + limit), error: null }),
    );

    const todas = await fetchAllRows<Row>(paginas, { pageSize: 100, maxRows: 250 });

    expect(todas).toHaveLength(250);
    expect(paginas).toHaveBeenCalledTimes(3);
    expect(paginas.mock.calls[2]).toEqual([200, 50]);
  });

  it('propaga o erro da consulta em vez de devolver lista parcial', async () => {
    const paginas = vi.fn(() => Promise.resolve({ data: null, error: { message: 'permission denied' } }));

    await expect(fetchAllRows<Row>(paginas)).rejects.toThrow('permission denied');
  });
});

describe('fetchAllRowsByCursor (keyset)', () => {
  it('passa o cursor da ultima linha vista para a pagina seguinte', async () => {
    const vistos: Array<Pick<Row, 'id' | 'captured_at'> | null> = [];
    const paginas = vi.fn((cursor: Pick<Row, 'id' | 'captured_at'> | null, limit: number) => {
      vistos.push(cursor);
      const de = cursor ? cursor.id + 1 : 0;
      return Promise.resolve({ data: linhas(de, Math.min(de + limit, 2300)), error: null });
    });

    const todas = await fetchAllRowsByCursor<Row, Pick<Row, 'id' | 'captured_at'>>(
      paginas,
      (row) => ({ id: row.id, captured_at: row.captured_at }),
      { pageSize: 1000 },
    );

    expect(todas).toHaveLength(2300);
    expect(vistos[0]).toBeNull();
    expect(vistos[1]?.id).toBe(999);
    expect(vistos[2]?.id).toBe(1999);
    // Nenhuma linha repetida: o que a paginacao por offset erraria com INSERT concorrente.
    expect(new Set(todas.map((r) => r.id)).size).toBe(2300);
  });

  it('para quando a pagina volta vazia', async () => {
    const paginas = vi.fn(() => Promise.resolve({ data: [] as Row[], error: null }));

    await expect(
      fetchAllRowsByCursor<Row, number>(paginas, (row) => row.id, { pageSize: 10 }),
    ).resolves.toEqual([]);
    expect(paginas).toHaveBeenCalledTimes(1);
  });

  it('propaga o erro da consulta', async () => {
    const paginas = vi.fn(() => Promise.resolve({ data: null, error: { message: 'max-rows' } }));

    await expect(fetchAllRowsByCursor<Row, number>(paginas, (row) => row.id)).rejects.toThrow('max-rows');
  });
});
