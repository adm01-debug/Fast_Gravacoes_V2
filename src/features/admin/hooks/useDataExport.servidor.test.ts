import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const h = vi.hoisted(() => ({
  linhas: [] as Record<string, unknown>[],
  invoke: vi.fn(),
  warning: vi.fn(),
  toast: { success: vi.fn(), info: vi.fn(), loading: vi.fn(() => 'id1'), dismiss: vi.fn(), warning: vi.fn() },
}));

vi.mock('sonner', () => ({ toast: h.toast }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const b: Record<string, unknown> = {};
      Object.assign(b, {
        select: () => b, eq: () => b, in: () => b, order: () => b,
        // Como o PostgREST em produção: nunca mais de 1.000 linhas por resposta.
        range: (de: number, ate: number) =>
          Promise.resolve({ data: h.linhas.slice(de, Math.min(ate + 1, de + 1000)), error: null }),
      });
      return b;
    },
    functions: { invoke: h.invoke },
  },
}));

import { useDataExport, podeExportarNoServidor } from './useDataExport';

describe('exportação pelo servidor (excel-export)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.toast.loading.mockReturnValue('id1');
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });

  it('só oferece o servidor para tabela da allowlist e formato CSV', () => {
    expect(podeExportarNoServidor('jobs')).toBe(true);
    expect(podeExportarNoServidor('jobs', 'csv')).toBe(true);
    expect(podeExportarNoServidor('jobs', 'json')).toBe(false);
    expect(podeExportarNoServidor('profiles')).toBe(false);
  });

  it('quando o navegador corta em 10.000 linhas, o aviso traz a ação que chama a edge', async () => {
    h.linhas = Array.from({ length: 10001 }, (_, i) => ({ id: i }));
    h.invoke.mockResolvedValue({ data: 'id\n1\n', error: null });
    const { result } = renderHook(() => useDataExport('jobs'));

    await act(async () => {
      await result.current.exportData({ filters: { status: 'finished' } });
    });

    const [, opcoes] = h.toast.warning.mock.calls[0];
    expect(opcoes.action.label).toMatch(/servidor/i);

    await act(async () => {
      opcoes.action.onClick();
    });
    expect(h.invoke).toHaveBeenCalledWith('excel-export', {
      body: { table: 'jobs', columns: undefined, filters: { status: 'finished' } },
    });
    expect(h.toast.success).toHaveBeenCalledWith('Exportação completa baixada', { id: 'id1' });
  });

  it('envia filtro com lista de valores (status) como lista, para o servidor aplicar `in`', async () => {
    h.linhas = Array.from({ length: 10001 }, (_, i) => ({ id: i }));
    h.invoke.mockResolvedValue({ data: 'id\n1\n', error: null });
    const { result } = renderHook(() => useDataExport('jobs'));
    await act(async () => {
      await result.current.exportData({ filters: { status: ['pending', 'approved'] } });
    });
    const [, opcoes] = h.toast.warning.mock.calls[0];
    await act(async () => {
      opcoes.action.onClick();
    });
    expect(h.invoke).toHaveBeenCalledWith('excel-export', {
      body: { table: 'jobs', columns: undefined, filters: { status: ['pending', 'approved'] } },
    });
  });

  it('avisa quando o próprio servidor corta o arquivo, em vez de dizer "completa"', async () => {
    h.linhas = Array.from({ length: 10001 }, (_, i) => ({ id: i }));
    h.invoke.mockResolvedValue({
      data: 'id\n1\n',
      error: null,
      response: new Response(null, { headers: { 'X-Export-Truncated': '20000' } }),
    });
    const { result } = renderHook(() => useDataExport('jobs'));
    await act(async () => {
      await result.current.exportData();
    });
    const [, opcoes] = h.toast.warning.mock.calls[0];
    await act(async () => {
      opcoes.action.onClick();
    });
    expect(h.toast.warning).toHaveBeenLastCalledWith('Arquivo cortado em 20.000 registros', {
      id: 'id1',
      description: expect.any(String),
    });
    expect(h.toast.success).not.toHaveBeenCalledWith('Exportação completa baixada', { id: 'id1' });
  });

  it('não oferece a ação para tabela fora da allowlist', async () => {
    h.linhas = Array.from({ length: 10001 }, (_, i) => ({ id: i }));
    const { result } = renderHook(() => useDataExport('profiles'));
    await act(async () => {
      await result.current.exportData();
    });
    const [, opcoes] = h.toast.warning.mock.calls[0];
    expect(opcoes.action).toBeUndefined();
  });
});
