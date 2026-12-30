import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVersionHistory } from './useVersionHistory';

type Maquina = { nome: string; meta: number };

const CHAVE = 'version-history-machines-m1';
const renderizar = () => renderHook(() => useVersionHistory<Maquina>('machines'));

describe('useVersionHistory', () => {
  beforeEach(() => localStorage.clear());

  it('grava a versão com só os campos que mudaram e a mais nova primeiro', () => {
    const { result } = renderizar();
    act(() => {
      result.current.recordVersion('m1', 'create', { nome: 'Laser', meta: 10 }, 'u1', 'Ana');
    });
    act(() => {
      result.current.recordVersion('m1', 'update', { nome: 'Laser', meta: 20 }, 'u1', 'Ana', { nome: 'Laser', meta: 10 });
    });

    expect(result.current.versions.map((v) => v.action)).toEqual(['update', 'create']);
    expect(result.current.versions[0]?.changes).toEqual([{ field: 'meta', oldValue: 10, newValue: 20 }]);
    expect(result.current.versions[1]?.changes).toEqual([]);
    expect(JSON.parse(localStorage.getItem(CHAVE) ?? '[]')).toHaveLength(2);
  });

  it('mantém no máximo 50 versões', () => {
    const { result } = renderizar();
    act(() => {
      for (let meta = 1; meta <= 55; meta++) {
        result.current.recordVersion('m1', 'update', { nome: 'Laser', meta }, 'u1', 'Ana');
      }
    });

    expect(result.current.versions).toHaveLength(50);
    expect(result.current.versions[0]?.snapshot.meta).toBe(55);
    expect(result.current.versions.at(-1)?.snapshot.meta).toBe(6);
  });

  it('carrega o que foi salvo e devolve vazio para entidade sem histórico ou JSON corrompido', () => {
    const { result } = renderizar();
    act(() => {
      result.current.recordVersion('m1', 'create', { nome: 'Laser', meta: 10 }, 'u1', 'Ana');
    });

    act(() => {
      result.current.loadVersions('outra');
    });
    expect(result.current.versions).toEqual([]);

    act(() => {
      result.current.loadVersions('m1');
    });
    expect(result.current.versions).toHaveLength(1);

    localStorage.setItem(CHAVE, '{quebrado');
    act(() => {
      result.current.loadVersions('m1');
    });
    expect(result.current.versions).toEqual([]);
  });

  it('armazenamento cheio devolve a entrada sem derrubar a tela', () => {
    const cheio = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const { result } = renderizar();
    let entrada: ReturnType<typeof result.current.recordVersion> | undefined;
    act(() => {
      entrada = result.current.recordVersion('m1', 'create', { nome: 'Laser', meta: 10 }, 'u1', 'Ana');
    });

    expect(entrada?.snapshot).toEqual({ nome: 'Laser', meta: 10 });
    expect(result.current.versions).toEqual([]);
    cheio.mockRestore();
  });

  it('compara duas versões e restaura uma cópia do snapshot', () => {
    const { result } = renderizar();
    let a!: ReturnType<typeof result.current.recordVersion>;
    let b!: ReturnType<typeof result.current.recordVersion>;
    act(() => {
      a = result.current.recordVersion('m1', 'create', { nome: 'Laser', meta: 10 }, 'u1', 'Ana');
      b = result.current.recordVersion('m1', 'update', { nome: 'Laser', meta: 30 }, 'u1', 'Ana');
    });

    expect(result.current.compareVersions(a, b)).toEqual([{ field: 'meta', valueA: 10, valueB: 30 }]);
    const copia = result.current.restoreVersion(a);
    expect(copia).toEqual(a.snapshot);
    expect(copia).not.toBe(a.snapshot);
  });
});
