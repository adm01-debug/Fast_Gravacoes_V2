import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const db = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  eqUpdate: vi.fn(),
  eqDelete: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      insert: db.insert,
      update: (payload: unknown) => {
        db.update(payload);
        return { eq: db.eqUpdate };
      },
      delete: () => ({ eq: db.eqDelete }),
    }),
  },
}));

import {
  usePackagingSlaOverrideMutations,
  resolveEffectiveSlaSettings,
  type PackagingSlaOverride,
} from './usePackagingSlaOverrides';
import type { PackagingSettings } from './usePackagingSettings';

const global = {
  id: '', package_types: [], defect_reasons: [], weight_unit: 'kg',
  sla_triage_hours: 4, sla_packaging_hours: 8, sla_total_hours: 24, warning_threshold_pct: 75,
} as PackagingSettings;

const regra = (
  id: string,
  extra: Partial<PackagingSlaOverride>,
): PackagingSlaOverride => ({
  id, technique_id: null, client: null,
  sla_triage_hours: 1, sla_packaging_hours: 2, sla_total_hours: 3, warning_threshold_pct: 50,
  notes: null, is_active: true, created_at: '', updated_at: '',
  ...extra,
});

describe('resolveEffectiveSlaSettings', () => {
  const regras = [
    regra('tecnica', { technique_id: 'laser' }),
    regra('cliente', { client: 'Acme' }),
    regra('ambos', { client: 'Acme', technique_id: 'laser' }),
  ];
  const resolver = (client: string, technique_id: string, lista = regras) =>
    resolveEffectiveSlaSettings({ client, technique_id }, global, lista);

  it('vale a regra mais específica: cliente+técnica, cliente, técnica, global', () => {
    expect(resolver(' acme ', 'laser').matched?.id).toBe('ambos');
    expect(resolver('Acme', 'silk').matched?.id).toBe('cliente');
    expect(resolver('Outro', 'laser').matched?.id).toBe('tecnica');
    expect(resolver('Outro', 'silk')).toEqual({ settings: global, matched: null, scope: 'global' });
  });

  it('ignora regra inativa', () => {
    const inativa = [regra('cliente', { client: 'Acme', is_active: false })];

    expect(resolver('Acme', 'laser', inativa).scope).toBe('global');
  });
});

describe('usePackagingSlaOverrideMutations', () => {
  const entrada = {
    technique_id: null, client: '  Acme  ',
    sla_triage_hours: 1, sla_packaging_hours: 2, sla_total_hours: 3, warning_threshold_pct: 50,
  };

  function renderizar() {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const invalidar = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(() => usePackagingSlaOverrideMutations(), {
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client }, children),
    });
    return { result, invalidar };
  }

  beforeEach(() => {
    db.insert.mockReset().mockResolvedValue({ error: null });
    db.update.mockReset();
    db.eqUpdate.mockReset().mockResolvedValue({ error: null });
    db.eqDelete.mockReset().mockResolvedValue({ error: null });
  });

  it('cria a regra com o cliente sem espaços, ativa por padrão, e recarrega a lista', async () => {
    const { result, invalidar } = renderizar();

    await result.current.save.mutateAsync(entrada);

    expect(db.insert).toHaveBeenCalledWith(expect.objectContaining({ client: 'Acme', is_active: true, notes: null }));
    expect(db.update).not.toHaveBeenCalled();
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['packaging-sla-overrides'] });
  });

  it('com id, atualiza a regra existente; cliente em branco vira null', async () => {
    const { result } = renderizar();

    await result.current.save.mutateAsync({ ...entrada, id: 'r1', client: '   ' });

    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ client: null }));
    expect(db.eqUpdate).toHaveBeenCalledWith('id', 'r1');
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('remove pelo id e propaga a recusa do banco', async () => {
    const { result } = renderizar();
    await result.current.remove.mutateAsync('r1');
    expect(db.eqDelete).toHaveBeenCalledWith('id', 'r1');

    db.eqDelete.mockResolvedValue({ error: new Error('permission denied') });
    await expect(result.current.remove.mutateAsync('r1')).rejects.toThrow(/permission denied/);
  });
});
