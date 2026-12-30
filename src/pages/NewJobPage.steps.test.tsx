import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import NewJobPage from './NewJobPage';
import { toast } from 'sonner';

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/features/jobs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/jobs')>();
  return {
    ...actual,
    useSchedulingData: () => ({
      techniques: [{ id: 't1', name: 'Laser', setup_time: 10 }],
      getMachinesByTechnique: () => [],
      refetchJobs: vi.fn(),
    }),
  };
});

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'u1' }, role: 'operator' }),
}));

vi.mock('@/hooks/use-smart-back', () => ({
  useSmartBack: () => ({ goBack: vi.fn() }),
}));

vi.mock('@/contexts/DirtyFormContext', () => ({
  useDirtyForm: () => {},
  useDirtyGuard: () => ({ confirmIfDirty: (fn: () => void) => fn() }),
}));

vi.mock('@/contexts/BreadcrumbContext', () => ({
  useBreadcrumbLabel: () => {},
}));

vi.mock('@/components/layout/PageHeader', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

vi.mock('@/components/scheduling/MachineSuggestionPanel', () => ({
  MachineSuggestionPanel: () => null,
}));

vi.mock('@/features/analytics/hooks/useKPIs', () => ({
  calculateEstimatedTime: () => 10,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

vi.mock('sonner', () => ({
  toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() },
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/new-job']}>
      <NewJobPage />
    </MemoryRouter>,
  );
}

function renderPageComRepeticao(state: { repetir: Record<string, string> }) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/new-job', state }]}>
      <NewJobPage />
    </MemoryRouter>,
  );
}

describe('NewJobPage - etapas (A.18.131, A.18.132)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('bloqueia o avanco e anuncia o primeiro erro', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /próximo/i }));

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(/não foi possível avançar/i);
    expect(screen.getByText(/etapa 1 de 3/i)).toBeInTheDocument();
  });

  it('leva o foco ao primeiro campo invalido', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /próximo/i }));
    await screen.findByRole('alert');

    expect(document.activeElement).toBe(screen.getByLabelText(/número da os/i));
  });

  it('nao deixa pular para etapa ainda nao validada', () => {
    renderPage();

    expect(screen.getByRole('button', { name: /etapa 2:/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /etapa 3:/i })).toBeDisabled();
    // A etapa atual nao e um destino de navegacao: e marcada como `step` e
    // fica inerte. Para voltar a ela existe o botao Voltar do formulario.
    expect(screen.getByRole('button', { name: /etapa 1:/i })).toHaveAttribute('aria-current', 'step');
  });
});

describe('NewJobPage - criar outro igual (A.2.17)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('reabre o formulário preenchido com a OS anterior e sugere número livre', async () => {
    // O toast do envio normal aparece depois do redirect ao Kanban: o pedido de
    // repetição chega pela navegação (`state.repetir`), não por estado local.
    renderPageComRepeticao({
      repetir: {
        order_number: 'OS-2026-100',
        client: 'Cliente A',
        product: 'Caneca',
        quantity: '25',
        technique_id: 't1',
        machine_id: '',
        start_time: '08:00',
        end_time: '10:00',
        notes: 'urgente',
        priority: 'high',
        gravure_color: 'Preto',
      },
    });

    await waitFor(() => expect(screen.getByLabelText(/número da os/i)).toHaveValue('OS-2026-100-COPIA'));
    expect(screen.getByLabelText(/cliente/i)).toHaveValue('Cliente A');
    expect(screen.getByLabelText(/produto/i)).toHaveValue('Caneca');
    expect(
      vi.mocked(toast.info).mock.calls.some(([msg]) => String(msg).includes('Ajuste o nº da OS')),
    ).toBe(true);
    // Volta para a primeira etapa: o operador revisa antes de salvar.
    expect(screen.getByText(/etapa 1 de 3/i)).toBeInTheDocument();
  });
});

describe('NewJobPage - rascunho restaurado (A.18.123)', () => {
  const DRAFT_KEY = 'fg-new-job-draft:u1';
  const draft = {
    values: {
      order_number: 'OS-RASCUNHO',
      client: 'Cliente Salvo',
      product: 'Caneca',
      quantity: '10',
      technique_id: 't1',
      machine_id: '',
      start_time: '',
      end_time: '',
      notes: '',
      priority: 'medium',
      gravure_color: '',
    },
    scheduled_date: '2026-12-20',
    saved_at: new Date().toISOString(),
  };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('oferece Descartar no aviso e limpa o rascunho ao usar', async () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    renderPage();

    const aviso = vi.mocked(toast.info).mock.calls.find(([msg]) =>
      String(msg).includes('Rascunho restaurado'),
    );
    expect(aviso).toBeTruthy();
    const acao = (aviso?.[1] as { action?: { label: string; onClick: () => void } } | undefined)?.action;
    expect(acao?.label).toBe('Descartar');

    expect(screen.getByLabelText(/número da os/i)).toHaveValue('OS-RASCUNHO');

    acao?.onClick();

    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toBeNull());
    expect(screen.getByLabelText(/número da os/i)).toHaveValue('');
    expect(screen.getByLabelText(/cliente/i)).toHaveValue('');
    expect(screen.getByText(/etapa 1 de 3/i)).toBeInTheDocument();
  });
});
