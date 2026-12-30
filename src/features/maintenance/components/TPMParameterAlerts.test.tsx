import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { TPMParameterAlerts } from './TPMParameterAlerts';

const state = {
  isCoordinator: true,
  rows: [] as Record<string, unknown>[],
  updatePatches: [] as Record<string, unknown>[],
  updateResult: { data: { id: 'alert-1' } as { id: string } | null, error: null as unknown },
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({ data: state.rows, error: null }),
        }),
      }),
      update: (patch: Record<string, unknown>) => {
        state.updatePatches.push(patch);
        return {
          eq: () => ({
            select: () => ({
              maybeSingle: async () => state.updateResult,
            }),
          }),
        };
      },
    }),
  },
}));

vi.mock('@/lib/realtimeChannel', () => ({ useRealtimeChannel: () => undefined }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ isCoordinator: state.isCoordinator }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const alertRow = (risk: string | null) => ({
  id: 'alert-1',
  parameter_name: 'Pressão',
  recorded_value: '9',
  recommended_range: '4-6',
  risk_level: risk,
  created_at: '2026-12-01T12:00:00.000Z',
  execution: { machine: { name: 'Laser 01', code: 'L01' } },
});

describe('TPMParameterAlerts — baixa com motivo, evidência e risco', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.isCoordinator = true;
    state.rows = [alertRow('high')];
    state.updatePatches = [];
    state.updateResult = { data: { id: 'alert-1' }, error: null };
  });

  it('mostra o nível de risco do desvio', async () => {
    render(<TPMParameterAlerts />);

    expect(await screen.findByText('Risco alto')).toBeInTheDocument();
  });

  it('risco ausente no banco aparece como não classificado, não como baixo', async () => {
    state.rows = [alertRow(null)];
    render(<TPMParameterAlerts />);

    expect(await screen.findByText('Risco não classificado')).toBeInTheDocument();
  });

  it('não grava a baixa sem motivo escrito', async () => {
    render(<TPMParameterAlerts />);

    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa com motivo/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar baixa/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(state.updatePatches).toHaveLength(0);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('grava motivo e link da evidência junto com a baixa', async () => {
    render(<TPMParameterAlerts />);

    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa com motivo/i }));
    fireEvent.change(screen.getByLabelText(/Motivo da baixa de Pressão/i), {
      target: { value: 'Regulador recalibrado e pressão conferida em 5 bar' },
    });
    fireEvent.change(screen.getByLabelText(/Link da evidência de Pressão/i), {
      target: { value: 'https://exemplo.com/foto.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar baixa/i }));

    await waitFor(() => expect(state.updatePatches).toHaveLength(1));
    expect(state.updatePatches[0]).toEqual({
      is_resolved: true,
      evidence_notes: 'Regulador recalibrado e pressão conferida em 5 bar',
      evidence_url: 'https://exemplo.com/foto.jpg',
    });
    expect(toast.success).toHaveBeenCalled();
  });

  it('recusa link de evidência que não é http(s)', async () => {
    render(<TPMParameterAlerts />);

    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa com motivo/i }));
    fireEvent.change(screen.getByLabelText(/Motivo da baixa de Pressão/i), {
      target: { value: 'Pressão conferida e dentro do range' },
    });
    fireEvent.change(screen.getByLabelText(/Link da evidência de Pressão/i), {
      target: { value: 'foto-no-celular.jpg' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar baixa/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(state.updatePatches).toHaveLength(0);
  });

  it('update barrado pela policy (0 linhas) não é reportado como baixa feita', async () => {
    state.updateResult = { data: null, error: null };
    render(<TPMParameterAlerts />);

    fireEvent.click(await screen.findByRole('button', { name: /Dar baixa com motivo/i }));
    fireEvent.change(screen.getByLabelText(/Motivo da baixa de Pressão/i), {
      target: { value: 'Conferido com o operador no turno da tarde' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar baixa/i }));

    await waitFor(() => expect(state.updatePatches).toHaveLength(1));
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/permissão/i));
  });

  it('sem papel de coordenação a baixa não é oferecida', async () => {
    state.isCoordinator = false;
    render(<TPMParameterAlerts />);

    expect(await screen.findByText(/Baixa restrita à coordenação/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Dar baixa com motivo/i })).toBeNull();
  });
});
