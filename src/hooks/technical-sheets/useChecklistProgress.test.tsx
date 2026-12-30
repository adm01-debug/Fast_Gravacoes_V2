import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useChecklistProgress } from './useChecklistProgress';

const from = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => from(...args),
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }) },
  },
}));

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

/**
 * Builder de supabase para a tabela de progresso (A.12.3).
 * `leitura` responde ao select; `escrita` responde ao upsert/delete.
 */
function wire(opcoes: {
  leitura?: { data: unknown; error: unknown };
  escrita?: { data: unknown; error: unknown };
}) {
  const chamadas: Array<{ metodo: string; args: unknown[] }> = [];
  from.mockImplementation((tabela: string) => {
    const builder: Record<string, unknown> = {};
    const anotar = (metodo: string) =>
      (...args: unknown[]) => {
        chamadas.push({ metodo, args });
        return builder;
      };
    for (const m of ['select', 'eq', 'delete']) builder[m] = anotar(m);
    builder.maybeSingle = () => Promise.resolve(opcoes.leitura ?? { data: null, error: null });
    builder.upsert = (linha: unknown, cfg: unknown) => {
      chamadas.push({ metodo: `upsert:${tabela}`, args: [linha, cfg] });
      const p = Promise.resolve(opcoes.escrita ?? { data: [{ technical_sheet_id: 'sheet-1' }], error: null });
      return Object.assign(p, { select: () => p });
    };
    // delete().eq().eq() termina em promise
    Object.defineProperty(builder, 'then', {
      get: () => (resolve: (v: unknown) => unknown) =>
        Promise.resolve(opcoes.escrita ?? { data: null, error: null }).then(resolve),
    });
    Object.defineProperty(builder, 'select', {
      value: (...args: unknown[]) => {
        chamadas.push({ metodo: 'select', args });
        return builder;
      },
    });
    return builder;
  });
  return chamadas;
}

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
  return renderHook(() => useChecklistProgress('sheet-1'), { wrapper });
}

describe('useChecklistProgress (A.12.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
  });

  it('le o progresso gravado no banco para o usuario', async () => {
    wire({ leitura: { data: { completed_items: ['q1', 'q3'] }, error: null } });
    const { result } = montar();
    await waitFor(() => expect(result.current.persistidoNoBanco).toBe(true));
    expect(result.current.concluidos).toEqual(['q1', 'q3']);
    expect(result.current.erroDeGravacao).toBeNull();
  });

  it('banco vazio prevalece sobre o cache do navegador (nao ressuscita item)', async () => {
    window.localStorage.setItem('ficha-tecnica:checklist:sheet-1', JSON.stringify(['q1']));
    wire({ leitura: { data: null, error: null } });
    const { result } = montar();
    await waitFor(() => expect(result.current.persistidoNoBanco).toBe(true));
    expect(result.current.concluidos).toEqual([]);
  });

  it('marcar item grava so a linha do proprio usuario', async () => {
    const chamadas = wire({ leitura: { data: null, error: null } });
    const { result } = montar();
    await waitFor(() => expect(result.current.persistidoNoBanco).toBe(true));

    await act(async () => {
      await result.current.definir(['q2']);
    });

    const gravacao = chamadas.find((c) => c.metodo === 'upsert:technical_sheet_checklist_progress');
    expect(gravacao).toBeTruthy();
    const [linha, cfg] = gravacao!.args as [Record<string, unknown>, Record<string, unknown>];
    expect(linha).toMatchObject({
      technical_sheet_id: 'sheet-1',
      user_id: 'user-1',
      completed_items: ['q2'],
    });
    expect(cfg).toEqual({ onConflict: 'technical_sheet_id,user_id' });
    expect(result.current.erroDeGravacao).toBeNull();
  });

  it('recusa da RLS (0 linhas, sem erro) vira aviso na tela', async () => {
    wire({ leitura: { data: null, error: null }, escrita: { data: [], error: null } });
    const { result } = montar();
    await waitFor(() => expect(result.current.persistidoNoBanco).toBe(true));

    await act(async () => {
      await result.current.definir(['q2']);
    });

    expect(result.current.erroDeGravacao).toContain('continua neste navegador');
  });

  it('tabela ausente no ambiente cai para o cache offline sem quebrar a ficha', async () => {
    window.localStorage.setItem('ficha-tecnica:checklist:sheet-1', JSON.stringify(['q1']));
    wire({ leitura: { data: null, error: { code: 'PGRST205', message: 'table not found' } } });
    const { result } = montar();
    await waitFor(() => expect(result.current.persistidoNoBanco).toBe(false));
    expect(result.current.concluidos).toEqual(['q1']);
    expect(result.current.erroDeGravacao).toBeNull();
  });
});
