import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import ChecklistTemplatesManager from './ChecklistTemplatesManager';

const TEMPLATE = {
  id: 't1', name: 'Checklist Turno A', description: 'Padrão do turno',
  items: [{ description: 'Conferir máquina', order: 0 }],
  machine_id: null, technique_id: null, is_active: true,
  created_by: null, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z',
};

let papel = { isCoordinator: false };
let updateResult: { data: { id: string }[] | null; error: unknown } = { data: [{ id: 't1' }], error: null };
let deleteResult: { data: { id: string }[] | null; error: unknown } = { data: [{ id: 't1' }], error: null };

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('@/features/jobs', () => ({ useTechniques: () => ({ data: [] }) }));
vi.mock('@/features/auth/hooks/useRBAC', () => ({ useRBAC: () => papel }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: () => Promise.resolve({ data: [TEMPLATE], error: null }) }),
      update: () => ({ eq: () => ({ select: () => Promise.resolve(updateResult) }) }),
      delete: () => ({ eq: () => ({ select: () => Promise.resolve(deleteResult) }) }),
    }),
  },
}));

const renderManager = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } })}>
      <ChecklistTemplatesManager />
    </QueryClientProvider>,
  );

describe('ChecklistTemplatesManager — editar/excluir só confirmam se gravou', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    papel = { isCoordinator: false };
    updateResult = { data: [{ id: 't1' }], error: null };
    deleteResult = { data: [{ id: 't1' }], error: null };
  });

  it('sem papel coordenador não mostra editar nem excluir', async () => {
    renderManager();

    expect(await screen.findByText('Checklist Turno A')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Editar template/)).toBeNull();
    expect(screen.queryByLabelText(/^Excluir template/)).toBeNull();
  });

  it('coordenador vê editar e excluir', async () => {
    papel = { isCoordinator: true };
    renderManager();

    // A.18.120: controles repetidos precisam do nome do item no rotulo acessivel.
    expect(await screen.findByLabelText('Editar template: Checklist Turno A')).toBeInTheDocument();
    expect(screen.getByLabelText('Excluir template: Checklist Turno A')).toBeInTheDocument();
    expect(screen.getByLabelText('Duplicar template: Checklist Turno A')).toBeInTheDocument();
  });

  it('update que a RLS barrou (0 linhas) não diz "Template atualizado"', async () => {
    papel = { isCoordinator: true };
    updateResult = { data: [], error: null };
    renderManager();

    fireEvent.click(await screen.findByLabelText(/^Editar template/));
    fireEvent.click(await screen.findByRole('button', { name: /Atualizar Template/i }));

    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
    // showErrorToast ignora a mensagem do Error quando recebe customMessage:
    // o motivo tem de vir como customMessage para aparecer na tela.
    expect(showErrorToast).toHaveBeenCalledWith(
      expect.anything(),
      'Nenhum template foi alterado. Apenas coordenador pode editar templates.',
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('delete que a RLS barrou (0 linhas) não diz "Template removido"', async () => {
    papel = { isCoordinator: true };
    deleteResult = { data: [], error: null };
    renderManager();

    fireEvent.click(await screen.findByLabelText(/^Excluir template/));
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
    expect(showErrorToast).toHaveBeenCalledWith(
      expect.anything(),
      'Nenhum template foi removido. Apenas coordenador pode excluir templates.',
    );
    expect(toast.success).not.toHaveBeenCalled();
  });
});
