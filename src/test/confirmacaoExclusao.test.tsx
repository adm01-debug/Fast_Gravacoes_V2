/**
 * A.18b.43 — nas telas que passaram para `useConfirmation`, cancelar não apaga e
 * confirmar apaga. Tipos de manutenção e componentes de lote já têm o próprio teste.
 */
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfirmationProvider } from '@/contexts/ConfirmationContext';
import { ABCActivitiesCard } from '@/components/abc/ABCActivitiesCard';
import { ABCCostPoolsCard } from '@/components/abc/ABCCostPoolsCard';
import { SheetCatalogManagerDialog } from '@/components/knowledge/SheetCatalogManagerDialog';
import { EditorMaterialsSection } from '@/components/knowledge/editor/EditorMaterialsSection';
import { EditorStepsSection } from '@/components/knowledge/editor/EditorStepsSection';
import { EditorTipsSection } from '@/components/knowledge/editor/EditorTipsSection';
import { ActiveDevicesPanel } from '@/features/admin/components/security/ActiveDevicesPanel';
import { BlockedIPsPanel } from '@/features/admin/components/security/BlockedIPsPanel';
import { RateLimitSettings } from '@/features/admin/components/security/RateLimitSettings';

const apagar = vi.hoisted(() => vi.fn());
const mutacao = vi.hoisted(() => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false, error: null }));

vi.mock('@/features/auth', () => ({ useRBAC: () => ({ role: 'coordinator' }), useAuth: () => ({ role: 'coordinator' }) }));
vi.mock('@/features/inventory', () => ({ useInventory: () => ({ items: [] }) }));
vi.mock('@/hooks/technical-sheets/useSheetCatalogMutations', () => ({
  useSheetCatalog: () => ({ data: [{ id: 'cat-1', name: 'Lona', description: null }], isLoading: false, error: null }),
  sheetCatalogLabels: () => ({ titulo: 'Materiais', singular: 'Material', vazio: 'Vazio' }),
  useSheetCatalogMutations: () => ({
    createEntry: mutacao,
    renameEntry: mutacao,
    deleteEntry: { ...mutacao, mutateAsync: apagar },
  }),
}));
vi.mock('@/hooks/useUserDevices', () => ({
  useUserDevices: () => ({
    devices: [{ id: 'dev-1', device_name: 'Notebook', is_trusted: false, last_seen_at: '2026-12-01T10:00:00Z' }],
    isLoading: false,
    trustDevice: vi.fn(),
    untrustDevice: vi.fn(),
    removeDevice: apagar,
    isTrusting: false,
  }),
}));
vi.mock('@/features/admin/hooks/useRateLimitLogs', () => {
  const ip = { id: 'ip-1', ip_address: '10.0.0.1', blocked_at: '2026-12-01T10:00:00Z', is_permanent: true, unblocked_at: null };
  const regra = { id: 'regra-1', endpoint: 'login', max_requests: 5, window_seconds: 60, block_duration_minutes: 15, is_active: true };
  return {
    useBlockedIPs: () => ({ data: [ip], isLoading: false }),
    useBlockedIPsHistory: () => ({ data: [ip], isLoading: false }),
    useBlockIP: () => mutacao,
    useUnblockIP: () => ({ ...mutacao, mutateAsync: apagar }),
    isBlockedIPActive: () => true,
    useRateLimitSettings: () => ({ data: [regra], isLoading: false }),
    useUpdateRateLimitSetting: () => mutacao,
    useCreateRateLimitSetting: () => mutacao,
    useDeleteRateLimitSetting: () => ({ ...mutacao, mutateAsync: apagar }),
  };
});
vi.mock('@/features/admin/hooks/useSecurityEvents', () => ({ useRealtimeBlockedIPs: () => ({ newBlocks: [] }) }));

const data = '2026-12-01T10:00:00Z';
const nada = vi.fn();

const casos: Array<[string, () => ReactElement, RegExp, string, unknown]> = [
  [
    'atividade ABC',
    () => (
      <ABCActivitiesCard
        activities={[{ id: 'atv-1', name: 'Setup', description: null, cost_driver: 'machine_hours', technique_id: null, is_active: true, created_at: data, updated_at: data }]}
        techniques={[]}
        onCreate={nada}
        onUpdate={nada}
        onDeactivate={apagar}
      />
    ),
    /^Desativar$/,
    'Desativar',
    'atv-1',
  ],
  [
    'pool de custo ABC',
    () => (
      <ABCCostPoolsCard
        costPools={[{ id: 'pool-1', name: 'Máquinas', description: null, pool_type: 'machine', monthly_budget: 10, is_active: true, created_at: data, updated_at: data }]}
        totalAllocated={10}
        onUpdateBudget={nada}
        onDeactivatePool={apagar}
      />
    ),
    /Desativar pool Máquinas/,
    'Confirmar',
    'pool-1',
  ],
  [
    'catálogo de fichas',
    () => <SheetCatalogManagerDialog kind="materials" open onOpenChange={nada} />,
    /Excluir Lona/,
    'Excluir',
    { id: 'cat-1', name: 'Lona' },
  ],
  [
    'material da ficha',
    () => (
      <EditorMaterialsSection
        materials={[{ id: 'm1', technical_sheet_id: 's1', name: 'Vinil', specification: null, quantity: null, notes: null, inventory_item_id: null }]}
        sheetId="s1"
        onAdd={nada}
        onUpdate={nada}
        onDelete={apagar}
        isAdding={false}
      />
    ),
    /Remover material Vinil/,
    'Remover',
    'm1',
  ],
  [
    'passo da ficha',
    () => (
      <EditorStepsSection
        steps={[{ id: 'p1', technical_sheet_id: 's1', step_number: 1, title: 'Limpar', description: 'Desengraxar', tips: null, warnings: null }]}
        sheetId="s1"
        onAddStep={vi.fn()}
        onUpdateStep={vi.fn()}
        onDeleteStep={apagar}
        isAdding={false}
        isUpdating={false}
      />
    ),
    /Remover passo 1/,
    'Remover',
    'p1',
  ],
  [
    'dica da ficha',
    () => (
      <EditorTipsSection
        tips={[{ id: 't1', technical_sheet_id: 's1', tip_type: 'tip', content: 'Usar estufa' }]}
        sheetId="s1"
        onAdd={nada}
        onUpdate={nada}
        onDelete={apagar}
        isAdding={false}
      />
    ),
    /Remover dica/,
    'Remover',
    't1',
  ],
  ['dispositivo ativo', () => <ActiveDevicesPanel />, /^Excluir$/, 'Remover', 'dev-1'],
  ['IP bloqueado', () => <BlockedIPsPanel />, /Desbloquear/, 'Desbloquear', 'ip-1'],
  ['regra de limite', () => <RateLimitSettings />, /^Excluir$/, 'Excluir', 'regra-1'],
];

describe('confirmação de exclusão', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(casos)('%s: cancelar não apaga e confirmar apaga', async (_nome, tela, gatilho, confirmar, esperado) => {
    render(tela(), { wrapper: ConfirmationProvider });
    const abrir = () => fireEvent.click(screen.getAllByRole('button', { name: gatilho })[0]);

    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByTestId('confirmacao-app')).not.toBeInTheDocument());
    expect(apagar).not.toHaveBeenCalled();

    abrir();
    await screen.findByTestId('confirmacao-app');
    fireEvent.click(screen.getByRole('button', { name: confirmar }));
    await waitFor(() => expect(apagar).toHaveBeenCalledWith(esperado));
    expect(apagar).toHaveBeenCalledTimes(1);
  });
});
