// A.22.17: render, estados (carregando / erro) e caminho principal da semana
// (OS na grade, navegacao entre semanas, detalhe e exportacao iCal).
import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { format } from 'date-fns';
import WeeklyCalendar from './WeeklyCalendar';

const { dadosMock, refetchMock, icalMock, toastInfoMock, toastSuccessMock } = vi.hoisted(() => ({
  dadosMock: vi.fn(),
  refetchMock: vi.fn(),
  icalMock: vi.fn(),
  toastInfoMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { info: toastInfoMock, success: toastSuccessMock, error: vi.fn() } }));
vi.mock('@/lib/calendarExports', () => ({ exportElementToPdf: vi.fn(), downloadICalFeed: icalMock }));
vi.mock('@/features/jobs', () => ({
  useSchedulingData: dadosMock,
  useJobNavigation: () => ({}),
  useUpdateJobStatus: () => ({ mutate: vi.fn() }),
  useSchedulingConflicts: () => ({ conflicts: [] }),
  useWeeklyDragDrop: () => ({ handleDragStart: vi.fn(), handleDragEnd: vi.fn(), activeId: null }),
}));
vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/components/mobile/PullToRefresh', () => ({ MobilePullToRefresh: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/calendar/MobileFAB', () => ({ MobileFAB: () => null }));
vi.mock('@/components/calendar/CalendarSkeleton', () => ({ CalendarSkeleton: () => <div data-testid="carregando" /> }));
vi.mock('@/components/jobs/JobDetailsModal', () => ({
  JobDetailsModal: ({ job, open }: { job: { client: string } | null; open: boolean }) =>
    open && job ? <div role="dialog">Detalhe de {job.client}</div> : null,
}));
vi.mock('@/components/calendar/CalendarHeader', () => ({
  CalendarHeader: ({ onNext, onToday, jobCount }: { onNext: () => void; onToday: () => void; jobCount: number }) => (
    <div>
      <h1>Calendário Semanal</h1>
      <span data-testid="total">{jobCount}</span>
      <button type="button" onClick={onNext}>Próxima semana</button>
      <button type="button" onClick={onToday}>Esta Semana</button>
    </div>
  ),
}));
vi.mock('@/components/calendar/CalendarToolbar', () => ({
  CalendarToolbar: ({ onExportICal }: { onExportICal: () => void }) => (
    <button type="button" onClick={onExportICal}>Exportar iCal</button>
  ),
}));
vi.mock('@/components/calendar/CalendarFilters', () => ({ CalendarFilters: () => null }));
vi.mock('@/components/calendar/CalendarOnboarding', () => ({ CalendarOnboarding: () => null }));
vi.mock('@/components/scheduling/UtilizationHeatmap', () => ({ UtilizationHeatmap: () => null }));

const tecnica = { id: 't1', name: 'Laser', short_name: 'LAS', color: '#ff5a1f' };
const maquina = { id: 'm1', code: 'LASER-01', technique_id: 't1' };
const os = {
  id: 'j1',
  order_number: 'OS-100',
  client: 'Cliente Semana',
  product: 'Caneca',
  quantity: 10,
  status: 'queue',
  machine_id: 'm1',
  technique_id: 't1',
  scheduled_date: format(new Date(), 'yyyy-MM-dd'),
  start_time: '08:00',
  end_time: '09:00',
};

function renderizar(extra: Record<string, unknown> = {}) {
  dadosMock.mockReturnValue({
    jobs: [os],
    machines: [maquina],
    techniques: [tecnica],
    getTechniqueById: () => tecnica,
    refetchJobs: refetchMock,
    error: null,
    isLoadingJobs: false,
    ...extra,
  });
  return render(
    <MemoryRouter>
      <WeeklyCalendar />
    </MemoryRouter>,
  );
}

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

describe('WeeklyCalendar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('mostra o esqueleto enquanto as ordens carregam, sem dizer que a semana está vazia', () => {
    renderizar({ jobs: [], isLoadingJobs: true });

    expect(screen.getByTestId('carregando')).toBeInTheDocument();
    expect(screen.queryByText(/agendamento/)).toBeNull();
  });

  it('falha de leitura oferece tentar novamente', () => {
    renderizar({ jobs: [], error: new Error('rede fora') });

    expect(screen.getByRole('heading', { level: 1, name: 'Não foi possível carregar o calendário semanal' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    expect(refetchMock).toHaveBeenCalledTimes(1);
  });

  it('mostra a OS de hoje na linha da máquina e abre o detalhe', async () => {
    renderizar();

    expect(screen.getByText('LASER-01')).toBeInTheDocument();
    expect(screen.getByText('1 agendamento')).toBeInTheDocument();
    // O dnd-kit envolve o bloco num segundo role=button; o clique e no texto.
    fireEvent.click(screen.getByText('OS-100'));

    expect(screen.getByRole('dialog')).toHaveTextContent('Detalhe de Cliente Semana');
  });

  it('a semana seguinte não mostra a OS desta, e "Esta Semana" volta', async () => {
    renderizar();

    fireEvent.click(await screen.findByRole('button', { name: 'Próxima semana' }));
    expect(screen.queryByText('OS-100')).toBeNull();
    expect(screen.getByText('0 agendamentos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Esta Semana' }));
    expect(screen.getByText('OS-100')).toBeInTheDocument();
  });

  it('exporta as OS da semana em iCal; semana vazia só avisa', async () => {
    renderizar();

    fireEvent.click(await screen.findByRole('button', { name: 'Exportar iCal' }));
    expect(icalMock).toHaveBeenCalledWith([os], [maquina], expect.stringMatching(/\.ics$/), expect.any(String));
    expect(toastSuccessMock).toHaveBeenCalledWith('Arquivo iCal gerado');

    fireEvent.click(await screen.findByRole('button', { name: 'Próxima semana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Exportar iCal' }));
    expect(icalMock).toHaveBeenCalledTimes(1);
    expect(toastInfoMock).toHaveBeenCalledWith('Nao ha ordens nesta semana para exportar');
  });
});
