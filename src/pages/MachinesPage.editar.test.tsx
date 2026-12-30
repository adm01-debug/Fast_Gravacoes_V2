import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';

// O perfil da máquina tem o botão "Editar", mas a tela não passava `onEdit`:
// o formulário de edição só abria por "restaurar versão". A rede é simulada,
// então o PATCH conferido é o que o client do Supabase realmente envia.

const MACHINE = {
  id: 'm1', code: 'MQ-01', name: 'Laser Alpha', is_active: true, technique_id: 't1',
  created_at: '2026-01-01T00:00:00Z',
};
const TECHNIQUE = { id: 't1', name: 'Gravação a Laser', color: '#ff0000', setup_time: 23 };

let auth = { isCoordinator: false, isManager: false, isAdmin: false };

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: null, profile: null, ...auth }) }));
vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/voice/VoiceCommands', () => ({ VoiceButton: () => null }));
vi.mock('@/components/machines/MachineStatsCards', () => ({ MachineStatsCards: () => null }));
vi.mock('@/features/maintenance/components/MachineTPMPanel', () => ({ MachineTPMPanel: () => null }));
vi.mock('@/features/maintenance/components/MaintenanceExecutionModal', () => ({ MaintenanceExecutionModal: () => null }));
vi.mock('@/features/maintenance/components/CreateScheduleModal', () => ({ CreateScheduleModal: () => null }));
vi.mock('@/features/maintenance/hooks/useTPM', () => ({
  useTPM: () => ({
    schedules: [], maintenanceTypes: [],
    startMaintenance: { mutate: vi.fn() },
    completeMaintenance: { mutate: vi.fn(), isPending: false },
    cancelExecution: { mutate: vi.fn(), isPending: false },
    createSchedule: { mutate: vi.fn(), isPending: false },
  }),
}));
vi.mock('@/features/admin', () => ({ useDataExport: () => ({ exportData: vi.fn() }) }));
vi.mock('@/features/production', () => ({
  useMTBFMTTR: () => ({ summary: null, isLoading: false }),
  useOEE: () => ({ data: null }),
}));
vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({
    machines: [MACHINE],
    techniques: [TECHNIQUE],
    isLoadingMachines: false,
    getTechniqueById: () => TECHNIQUE,
  }),
}));

import { ConfirmationProvider } from '@/contexts/ConfirmationContext';
import MachinesPage from './MachinesPage';

const rede = vi.fn();

/** Abre o perfil da maquina e devolve o dialog. Chamado de novo apos fechar. */
function abrirPerfil() {
  fireEvent.click(screen.getByRole('button', { name: 'Configurações da máquina Laser Alpha' }));
  return within(screen.getByRole('dialog'));
}

function renderPagina() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConfirmationProvider>
        <MemoryRouter>
          <MachinesPage />
        </MemoryRouter>
      </ConfirmationProvider>
    </QueryClientProvider>,
  );
  return abrirPerfil();
}

describe('MachinesPage → Editar máquina pelo perfil', () => {
  beforeEach(() => {
    rede.mockReset();
    rede.mockImplementation(async () =>
      new Response(JSON.stringify({ ...MACHINE, name: 'Laser Alpha 2' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', rede);
    // O jsdom não implementa ResizeObserver, que o Switch do formulário usa.
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('coordenador abre o formulário preenchido e salvar envia PATCH só com colunas da tabela', async () => {
    auth = { isCoordinator: true, isManager: false, isAdmin: false };
    const perfil = renderPagina();

    fireEvent.click(perfil.getByRole('button', { name: 'Editar' }));

    expect(screen.getByRole('heading', { name: 'Editar máquina' })).toBeInTheDocument();
    expect(screen.getByLabelText('Código')).toHaveValue('MQ-01');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Laser Alpha 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(rede.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(true));
    const [url, init] = rede.mock.calls.find(([, i]) => i?.method === 'PATCH')!;
    expect(String(url)).toContain('/rest/v1/machines?id=eq.m1');
    expect(JSON.parse(String(init.body))).toEqual({
      name: 'Laser Alpha 2', code: 'MQ-01', technique_id: 't1', is_active: true,
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('Remover só apaga depois de confirmado', async () => {
    auth = { isCoordinator: true, isManager: false, isAdmin: false };
    const apagou = () => rede.mock.calls.some(([, init]) => init?.method === 'DELETE');
    const perfil = renderPagina();
    fireEvent.click(perfil.getByRole('button', { name: 'Editar' }));

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    const aviso = await screen.findByRole('alertdialog');
    fireEvent.click(within(aviso).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(apagou()).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(apagou()).toBe(true));
  });

  // A policy de UPDATE de `machines` só aceita coordinator e admin.
  it.each([
    ['gerente sem coordenação', { isCoordinator: false, isManager: true, isAdmin: false }],
    ['operador', { isCoordinator: false, isManager: false, isAdmin: false }],
  ])('%s não vê o botão Editar', (_papel, flags) => {
    auth = flags;
    const perfil = renderPagina();

    expect(perfil.queryByRole('button', { name: 'Editar' })).toBeNull();
  });
});
