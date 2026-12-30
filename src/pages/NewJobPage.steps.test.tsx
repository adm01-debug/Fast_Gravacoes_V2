import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import NewJobPage from './NewJobPage';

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

    expect(screen.getByRole('button', { name: /ir para a etapa 2/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /ir para a etapa 3/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /ir para a etapa 1/i })).toBeEnabled();
  });
});
