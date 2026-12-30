import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const confirmar = vi.hoisted(() => vi.fn());
const remover = vi.hoisted(() => vi.fn());

vi.mock('@/contexts/ConfirmationContext', () => ({
  useConfirmation: () => ({ confirm: confirmar }),
}));

vi.mock('@/features/auth', () => ({
  useRBAC: () => ({ isCoordinator: true, isManager: false }),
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
    remove: { mutate: remover },
  }),
}));

vi.mock('../hooks/usePackagingSettings', () => ({
  usePackagingSettings: () => ({ data: null }),
}));

vi.mock('@/features/jobs', () => ({
  useTechniquesData: () => ({ data: [] }),
}));

import { PackagingSlaOverridesManager } from './PackagingSlaOverridesManager';

describe('PackagingSlaOverridesManager - confirmacao', () => {
  beforeEach(() => {
    confirmar.mockReset();
    remover.mockReset();
  });

  it('usa o dialogo da aplicacao antes de remover o override', async () => {
    confirmar.mockResolvedValue(true);
    render(<PackagingSlaOverridesManager />);

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(confirmar).toHaveBeenCalledTimes(1));
    expect(confirmar.mock.calls[0][0]).toMatchObject({
      title: 'Remover este override de SLA?',
      variant: 'destructive',
    });
    await waitFor(() => expect(remover).toHaveBeenCalledWith('ovr-1', expect.any(Object)));
  });

  it('nao remove quando o usuario cancela no dialogo', async () => {
    confirmar.mockResolvedValue(false);
    render(<PackagingSlaOverridesManager />);

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(confirmar).toHaveBeenCalledTimes(1));
    expect(remover).not.toHaveBeenCalled();
  });
});
