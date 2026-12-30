import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ConfirmationProvider } from '@/contexts/ConfirmationContext';

// Prova de ponta a ponta da etapa 216: o cartão da máquina na tela de Máquinas
// abre o MachineDetailsModal, que calcula o OEE real somente com os jobs
// daquela máquina.

const MACHINES = [
  { id: 'm1', code: 'MQ-01', name: 'Laser Alpha', is_active: true, technique_id: 't1', created_at: '2026-01-01T00:00:00Z' },
  { id: 'm2', code: 'MQ-02', name: 'Laser Beta', is_active: false, technique_id: 't1', created_at: '2026-01-01T00:00:00Z' },
];

const TECHNIQUE = {
  id: 't1',
  name: 'Gravação a Laser',
  short_name: 'LAS',
  color: '#ff0000',
  setup_time: 23,
  created_at: '2026-01-01T00:00:00Z',
  high_threshold: null,
  medium_threshold: null,
  low_threshold: null,
};

const JOBS = [
  // Máquina em foco: 60 min reais, 60 min estimados, 100 peças, 10 perdidas.
  {
    id: 'j1', machine_id: 'm1', status: 'finished',
    actual_start_time: '2026-03-02T10:00:00Z', actual_end_time: '2026-03-02T11:00:00Z',
    estimated_duration: 60, produced_quantity: 100, lost_pieces: 10,
  },
  // Outra máquina: se o filtro por machine_id quebrar, as peças boas sobem.
  {
    id: 'j2', machine_id: 'm2', status: 'finished',
    actual_start_time: '2026-03-02T10:00:00Z', actual_end_time: '2026-03-02T12:00:00Z',
    estimated_duration: 120, produced_quantity: 500, lost_pieces: 0,
  },
];

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/voice/VoiceCommands', () => ({ VoiceButton: () => null }));
vi.mock('@/components/machines/FactoryHeatmap', () => ({ FactoryHeatmap: () => null }));
vi.mock('@/components/machines/MachineQRDialog', () => ({ MachineQRDialog: () => null }));
vi.mock('@/components/machines/MachineProfileDialog', () => ({ MachineProfileDialog: () => null }));
vi.mock('@/components/machines/MachineStatsCards', () => ({ MachineStatsCards: () => null }));
vi.mock('@/components/machines/MachineBulkActions', () => ({ MachineBulkActions: () => null }));
vi.mock('@/components/machines/MachineReliabilityTab', () => ({ MachineReliabilityTab: () => null }));
vi.mock('@/components/machines/MachineHistoryTab', () => ({ MachineHistoryTab: () => null }));
vi.mock('@/features/maintenance/components/MaintenanceExecutionModal', () => ({ MaintenanceExecutionModal: () => null }));
vi.mock('@/features/maintenance/components/CreateScheduleModal', () => ({ CreateScheduleModal: () => null }));
vi.mock('@/features/maintenance/hooks/useTPM', () => ({
  useTPM: () => ({
    schedules: [],
    maintenanceTypes: [],
    startMaintenance: { mutate: vi.fn() },
    completeMaintenance: { mutate: vi.fn(), isPending: false },
    cancelExecution: { mutate: vi.fn(), isPending: false },
    createSchedule: { mutate: vi.fn(), isPending: false },
  }),
}));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: null, profile: null }) }));
vi.mock('@/features/admin', () => ({ useDataExport: () => ({ exportData: vi.fn(), exportAuditTrail: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  // useBulkActions (lote de maquinas) usa useMutation; o mock precisa expor.
  useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({
    machines: MACHINES,
    techniques: [TECHNIQUE],
    jobs: JOBS,
    isLoadingMachines: false,
    getTechniqueById: (id: string) => (id === TECHNIQUE.id ? TECHNIQUE : undefined),
  }),
}));

// Mantém a matemática real do OEE; só os hooks de rede são substituídos.
vi.mock('@/features/production', async () => {
  const actual = await vi.importActual<typeof import('@/features/production/services/oeeCalculations')>(
    '@/features/production/services/oeeCalculations'
  );
  return {
    calculateRealOEE: actual.calculateRealOEE,
    useMTBFMTTR: () => ({ summary: null, isLoading: false }),
    useOEE: () => ({ data: null }),
  };
});

vi.mock('@/contexts/ConfirmationContext', () => ({
  useConfirmation: () => ({ confirm: vi.fn() }),
  // A pagina e' montada dentro do provider real; o mock precisa entrega-lo.
  ConfirmationProvider: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
import MachinesPage from './MachinesPage';

describe('MachinesPage → MachineDetailsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('abre o detalhe da máquina pelo cartão e calcula o OEE real só com os jobs dela', () => {
    render(
      <MemoryRouter>
        <ConfirmationProvider>
          <MachinesPage />
        </ConfirmationProvider>
      </MemoryRouter>,
    );

    // Fechado por padrão.
    expect(screen.queryByText(/Saúde em Tempo Real/)).toBeNull();

    const entry = screen.getByRole('button', { name: 'Ver detalhes da máquina MQ-01' });
    fireEvent.click(entry);

    // O modal está montado numa árvore que o usuário alcança.
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('MQ-01 - Laser Alpha')).toBeInTheDocument();
    expect(dialog.getByText(/Saúde em Tempo Real/)).toBeInTheDocument();

    // Dado real vindo do hook: setup_time da técnica vinculada.
    expect(dialog.getByText('23 min')).toBeInTheDocument();
    expect(dialog.getByText('Gravação a Laser')).toBeInTheDocument();

    // OEE real de m1: disponibilidade 60/660, performance 100%, qualidade 90/100.
    expect(dialog.getByText('9.1%')).toBeInTheDocument();
    expect(dialog.getByText('100%')).toBeInTheDocument();
    expect(dialog.getByText('90%')).toBeInTheDocument();
    expect(dialog.getByText('8.2%')).toBeInTheDocument();

    // Se o filtro por machine_id quebrasse, viria 590 (soma com a MQ-02).
    expect(dialog.getByText('Produção: 90 pçs')).toBeInTheDocument();
    expect(dialog.getByText('Perdas: 10 pçs')).toBeInTheDocument();
  });

  // Furo 3 do grupo 216a: o botão de detalhes ficava em right-[5.5rem] (88px),
  // 12px além do fim da faixa de controles do cartão (~76px da borda), solto no
  // vazio em vez de encostado no botão de QR.
  it('encosta o botão de detalhes na faixa de controles, ao lado do QR', () => {
    render(
      <MemoryRouter>
        <ConfirmationProvider>
          <MachinesPage />
        </ConfirmationProvider>
      </MemoryRouter>,
    );

    const REM = 16;
    // Tailwind: right-<n> = n * 0.25rem; w-7 = 1.75rem.
    const offset = (el: Element) => {
      const cls = [...el.classList].find(c => /^right-/.test(c));
      if (!cls) throw new Error(`sem classe right-: ${el.className}`);
      const raw = cls.slice('right-'.length);
      const arbitrary = raw.match(/^\[(.+)rem\]$/);
      return arbitrary ? Number(arbitrary[1]) * REM : Number(raw) * 0.25 * REM;
    };
    // A.18.66: o alvo de toque e 44px (h-11 w-11), mas a pastilha visivel dentro
    // dele continua w-7 (28px) — e o que encosta na faixa de controles do cartao.
    const details = screen.getByRole('button', { name: 'Ver detalhes da máquina MQ-01' });
    const qr = screen.getByRole('button', { name: 'Gerar QR Code da máquina MQ-01' });

    // A faixa de controles do cartão termina a 76px da borda: padding p-4 (16px)
    // + ícone de status w-5 (20px) + gap-1 (4px) + botão de settings w-9 (36px).
    // A.18.66: o alvo de toque e h-11 w-11 (44px), mas a pastilha que o usuario
    // ve continua w-7 (28px), centrada: 8px de folga de cada lado. O fim visual
    // do QR (right + 8 + 28) e o que precisa encostar na faixa do cartao.
    expect(offset(qr) + 8 + 28).toBe(76);
    // E o botão de detalhes fica logo à esquerda do QR, com o mesmo gap de 4px
    // usado dentro da faixa — sem buraco entre os dois.
    // Os alvos de toque ficam a 48px um do outro com 44px de largura: 4px de gap,
    // sem buraco entre os dois botoes.
    expect(offset(details) - (offset(qr) + 44)).toBe(4);
  });

  it('fecha o detalhe quando o diálogo pede o fechamento', () => {
    render(
      <MemoryRouter>
        <ConfirmationProvider>
          <MachinesPage />
        </ConfirmationProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ver detalhes da máquina MQ-02' }));
    expect(screen.getByText('MQ-02 - Laser Beta')).toBeInTheDocument();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    expect(screen.queryByText('MQ-02 - Laser Beta')).toBeNull();
  });

  // A.11.5: o link do chat do assistente tecnico chega como ?maquina=<nome> e a
  // lista precisa abrir ja filtrada, senao o link nao leva a maquina nenhuma.
  it('abre a lista filtrada quando chega ?maquina= do chat', () => {
    render(
      <MemoryRouter initialEntries={['/machines?maquina=Laser%20Alpha']}>
        <ConfirmationProvider>
          <MachinesPage />
        </ConfirmationProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: /Ver detalhes da m.quina MQ-01/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ver detalhes da m.quina MQ-02/ })).toBeNull();
  });
});
