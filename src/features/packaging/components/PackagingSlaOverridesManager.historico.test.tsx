import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// E416: a tela precisa mostrar quem mudou o prazo, quando, e o valor anterior.
const historico = vi.hoisted(() => ({ atual: [] as unknown[] }));

vi.mock('@/contexts/ConfirmationContext', () => ({
  useConfirmation: () => ({ confirm: vi.fn() }),
}));

vi.mock('@/features/auth', () => ({
  useRBAC: () => ({ isCoordinator: true, isManager: false, isAdmin: false }),
}));

vi.mock('../hooks/usePackagingSlaOverrides', () => ({
  usePackagingSlaOverrides: () => ({ data: [], isLoading: false }),
  usePackagingSlaOverrideHistory: () => ({
    data: historico.atual,
    isLoading: false,
    error: null,
  }),
  usePackagingSlaOverrideMutations: () => ({
    save: { mutate: vi.fn(), isPending: false },
    remove: { mutate: vi.fn() },
  }),
}));

vi.mock('../hooks/usePackagingSettings', () => ({
  usePackagingSettings: () => ({ data: null }),
}));

vi.mock('@/features/jobs', () => ({
  useTechniquesData: () => ({ data: [] }),
}));

import { PackagingSlaOverridesManager } from './PackagingSlaOverridesManager';

describe('PackagingSlaOverridesManager - historico de vigencia (E416)', () => {
  it('mostra o prazo anterior e o novo de cada alteracao', () => {
    historico.atual = [
      {
        id: 'h1',
        override_id: 'ovr-1',
        operacao: 'alteracao',
        antes: {
          client: 'Cliente Teste',
          technique_id: null,
          sla_triage_hours: 4,
          sla_packaging_hours: 8,
          sla_total_hours: 24,
        },
        depois: {
          client: 'Cliente Teste',
          technique_id: null,
          sla_triage_hours: 4,
          sla_packaging_hours: 12,
          sla_total_hours: 30,
        },
        alterado_por: 'user-1',
        alterado_em: '2026-12-30T09:00:00.000Z',
      },
    ];

    render(<PackagingSlaOverridesManager />);

    expect(screen.getByText('Histórico de vigência')).toBeInTheDocument();
    expect(screen.getByText('Alteração')).toBeInTheDocument();
    expect(screen.getByText('Cliente: Cliente Teste')).toBeInTheDocument();
    // antes
    expect(screen.getByText('4h triagem / 8h embalagem / 24h total')).toBeInTheDocument();
    // depois
    expect(screen.getByText('4h triagem / 12h embalagem / 30h total')).toBeInTheDocument();
  });

  it('avisa quando nenhuma alteracao foi registrada', () => {
    historico.atual = [];
    render(<PackagingSlaOverridesManager />);
    expect(
      screen.getByText(/Nenhuma alteração registrada ainda/),
    ).toBeInTheDocument();
  });
});