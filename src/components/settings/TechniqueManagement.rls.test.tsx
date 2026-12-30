import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// A policy de escrita de `public.techniques` e `Coordinators can manage
// techniques` (ALL, USING/WITH CHECK = app_private.has_role(uid,'coordinator')),
// mas /settings tambem libera manager (AppRoutes.tsx:260). Um DELETE barrado
// pela RLS no PostgREST volta sem erro e com 0 linhas: o teste espelha isso.
const estado = {
  role: 'coordinator' as string | null,
  delete: { data: null as { id: string } | null, error: null as unknown },
  upsert: { data: [] as unknown[], error: null as unknown },
};

const TECNICA = {
  id: 'serigrafia',
  name: 'Serigrafia Têxtil',
  short_name: 'SERI',
  color: '#3b82f6',
  setup_time: 10,
  low_threshold: 30,
  medium_threshold: 70,
  high_threshold: 90,
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: () => Promise.resolve({ data: [TECNICA], error: null }) }),
      upsert: () => ({ select: () => Promise.resolve(estado.upsert) }),
      delete: () => ({
        eq: () => ({
          select: () => ({ maybeSingle: () => Promise.resolve(estado.delete) }),
        }),
      }),
    }),
  },
}));

vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({
    getMachinesByTechnique: () => [],
    getJobsByTechnique: () => [],
    isLoading: false,
  }),
}));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: estado.role }) }));

// A exclusao pede confirmacao pelo dialogo acessivel do ConfirmationContext.
const confirmMock = vi.fn(async () => true);
vi.mock('@/contexts/ConfirmationContext', () => ({
  useConfirmation: () => ({ confirm: confirmMock }),
}));

const toastSuccess = vi.fn();
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn() } }));

const showErrorToast = vi.fn();
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: (...a: unknown[]) => showErrorToast(...a) }));

import { TechniqueManagement } from './TechniqueManagement';

function renderTela() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TechniqueManagement />
    </QueryClientProvider>
  );
}

describe('TechniqueManagement — exclusao barrada pela RLS', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    estado.role = 'coordinator';
    estado.delete = { data: null, error: null };
    estado.upsert = { data: [], error: null };
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('nao diz "Técnica excluída" quando o DELETE casa 0 linhas (RLS)', async () => {
    renderTela();
    await screen.findByText('Serigrafia Têxtil');

    // Papel sem permissao de escrita na tabela, mas com acesso a tela.
    estado.delete = { data: null, error: null };

    const botoes = screen.getAllByRole('button');
    const excluir = botoes[botoes.length - 1];
    await userEvent.click(excluir);

    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(showErrorToast.mock.calls[0][1]).toContain('Nenhuma técnica foi excluída');
  });

  it('confirma a exclusao quando o DELETE devolve a linha apagada', async () => {
    renderTela();
    await screen.findByText('Serigrafia Têxtil');

    estado.delete = { data: { id: 'serigrafia' }, error: null };

    const botoes = screen.getAllByRole('button');
    await userEvent.click(botoes[botoes.length - 1]);

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Técnica excluída'));
    expect(showErrorToast).not.toHaveBeenCalled();
  });

  it('explica o vinculo quando a FK (23503) barra a exclusao', async () => {
    renderTela();
    await screen.findByText('Serigrafia Têxtil');

    estado.delete = { data: null, error: { code: '23503', message: 'violates foreign key constraint' } };

    const botoes = screen.getAllByRole('button');
    await userEvent.click(botoes[botoes.length - 1]);

    await waitFor(() => expect(showErrorToast).toHaveBeenCalled());
    expect(showErrorToast.mock.calls[0][1]).toContain('Técnica em uso');
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('desabilita as acoes para quem nao e coordinator (manager alcanca /settings)', async () => {
    estado.role = 'manager';
    renderTela();
    await screen.findByText('Serigrafia Têxtil');

    for (const botao of screen.getAllByRole('button')) {
      expect(botao).toBeDisabled();
    }
    // `title` em botao desabilitado nao aparece: o motivo precisa estar na tela.
    expect(screen.getByText('Apenas coordenadores podem gerenciar técnicas.')).toBeInTheDocument();
  });
});
