import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// R2.4: coordinator, manager e admin gerenciam override de SLA; operator nao.
const papel = vi.hoisted(() => ({
  atual: { isCoordinator: false, isManager: false, isAdmin: false },
}));

vi.mock('@/contexts/ConfirmationContext', () => ({
  useConfirmation: () => ({ confirm: vi.fn() }),
}));

vi.mock('@/features/auth', () => ({
  useRBAC: () => papel.atual,
}));

vi.mock('../hooks/usePackagingSlaOverrides', () => ({
  usePackagingSlaOverrides: () => ({
    data: [
      {
        id: 'ovr-1',
        technique_id: null,
        client: 'Cliente Teste',
        sla_triage_hours: 4,
        sla_packaging_hours: 8,
        sla_total_hours: 24,
        warning_threshold_pct: 75,
        notes: null,
        is_active: true,
      },
    ],
    isLoading: false,
  }),
  usePackagingSlaOverrideHistory: () => ({ data: [], isLoading: false, error: null }),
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

describe('PackagingSlaOverridesManager - papeis (R2.4)', () => {
  beforeEach(() => {
    papel.atual = { isCoordinator: false, isManager: false, isAdmin: false };
  });

  it.each([
    ['coordinator', { isCoordinator: true }],
    ['manager', { isManager: true }],
    ['admin', { isAdmin: true }],
  ])('%s salva e remove', (_, extra) => {
    papel.atual = { ...papel.atual, ...extra };
    render(<PackagingSlaOverridesManager />);

    expect(screen.getByRole('button', { name: /criar override/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Remover' })).toBeEnabled();
  });

  it('operador nao salva nem remove', () => {
    render(<PackagingSlaOverridesManager />);

    expect(screen.getByRole('button', { name: /criar override/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remover' })).toBeDisabled();
  });
});
