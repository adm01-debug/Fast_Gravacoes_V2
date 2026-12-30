import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

const { passthrough, dialogPassthrough, textareaStub } = vi.hoisted(() => ({
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  // Respeita `open` para o teste provar que o diálogo só aparece depois do clique.
  dialogPassthrough: ({ open, children }: { open?: boolean; children?: React.ReactNode }) =>
    open === false ? null : <div data-testid="detalhes-dialog">{children}</div>,
  textareaStub: (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} />,
}));

vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: passthrough }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/shift/CreateHandoverModal', () => ({ default: () => null }));
vi.mock('@/components/shift/PendingTasksPanel', () => ({ default: () => null }));
vi.mock('@/components/shift/OccurrencesPanel', () => ({ default: () => null }));
vi.mock('@/components/shift/ChecklistTemplatesManager', () => ({ default: () => null }));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: dialogPassthrough,
  DialogContent: passthrough,
  DialogHeader: passthrough,
  DialogTitle: passthrough,
  DialogDescription: passthrough,
}));
// Passthrough nas abas para que checklist, ocorrências e notas fiquem todos visíveis.
vi.mock('@/components/ui/tabs', () => ({
  Tabs: passthrough,
  TabsList: passthrough,
  TabsContent: passthrough,
  TabsTrigger: ({ children }: React.PropsWithChildren) => <button type="button">{children}</button>,
}));
// Card sem onClick (mesmo padrão de NotificationsPage.test.tsx): isola o botão do
// clique do cartão, provando que "Ver detalhes" carrega a ação por conta própria.
vi.mock('@/components/ui/card', () => ({
  Card: passthrough,
  CardContent: passthrough,
  CardHeader: passthrough,
  CardTitle: passthrough,
  CardDescription: passthrough,
}));
vi.mock('@/components/ui/textarea', () => ({ Textarea: textareaStub }));
vi.mock('@/components/ui/scroll-area', () => ({ ScrollArea: passthrough }));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'op-entrando' } }) }));

const passagem = {
  id: 'handover-1',
  shift_date: '2026-12-01',
  shift_type: 'morning' as const,
  outgoing_operator_id: 'op-saindo',
  incoming_operator_id: null,
  machine_id: 'maq-1',
  status: 'pending_acceptance' as const,
  general_notes: 'Cilindro ficou com ruido no fim do turno',
  started_at: '2026-12-01T06:00:00.000Z',
  completed_at: null,
  accepted_at: null,
  created_at: '2026-12-01T06:00:00.000Z',
  updated_at: '2026-12-01T06:00:00.000Z',
  machine: { id: 'maq-1', name: 'Gravadora 2', code: 'G2' },
  outgoing_profile: { id: 'op-saindo', full_name: 'Joana Lima' },
  incoming_profile: undefined,
};

const itemChecklist = {
  id: 'chk-1',
  handover_id: 'handover-1',
  item_description: 'Limpar o cilindro de gravacao',
  is_checked: false,
  checked_at: null,
  notes: null,
  item_order: 1,
  created_at: '2026-12-01T06:00:00.000Z',
};

const ocorrencia = {
  id: 'occ-1',
  handover_id: 'handover-1',
  occurrence_type: 'incident' as const,
  severity: 'warning' as const,
  title: 'Parada por falha no alimentador',
  description: 'Alimentador travou duas vezes',
  machine_id: 'maq-1',
  job_id: null,
  occurred_at: '2026-12-01T08:00:00.000Z',
  resolution: null,
  resolved_at: null,
  resolved_by: null,
  photos: [],
  created_at: '2026-12-01T08:00:00.000Z',
};

const aceitarTurno = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };
const mutacaoVazia = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };

vi.mock('@/hooks/useShiftHandover', () => ({
  useShiftHandovers: () => ({ data: [passagem], isLoading: false, refetch: vi.fn() }),
  // A página não pede checklist/ocorrências por passagem; o modal pede pelo id.
  useShiftChecklist: (handoverId: string | null) => ({ data: handoverId === 'handover-1' ? [itemChecklist] : [] }),
  useShiftPendingTasks: () => ({ data: [] }),
  useShiftOccurrences: (handoverId?: string) => ({ data: handoverId === 'handover-1' ? [ocorrencia] : [] }),
  useShiftHandoverMutations: () => ({
    acceptHandover: aceitarTurno,
    updateHandover: mutacaoVazia,
    completeHandover: mutacaoVazia,
    updateChecklistItem: mutacaoVazia,
    addPendingTask: mutacaoVazia,
  }),
}));

// A.8.72: a pagina le os turnos pela configuracao (useShiftSchedule).
vi.mock('@/hooks/shift-handover/useShiftSchedule', () => ({
  useShiftSchedule: () => ({
    schedule: {
      morning: { start: 6, end: 14, label: 'Manhã' },
      afternoon: { start: 14, end: 22, label: 'Tarde' },
      night: { start: 22, end: 6, label: 'Noite' },
    },
    labels: { morning: 'Manhã (06:00 - 14:00)', afternoon: 'Tarde (14:00 - 22:00)', night: 'Noite (22:00 - 06:00)' },
    isLoading: false,
  }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => {
      const chain: Record<string, unknown> = {};
      chain.select = vi.fn(() => chain);
      chain.eq = vi.fn(() => chain);
      chain.order = vi.fn(() => Promise.resolve({ data: [], error: null }));
      return chain;
    }),
    channel: vi.fn(() => {
      const canal: Record<string, unknown> = {};
      canal.on = vi.fn(() => canal);
      canal.subscribe = vi.fn(() => canal);
      return canal;
    }),
    removeChannel: vi.fn(),
  },
}));

import ShiftHandoverPage from './ShiftHandoverPage';

// A.18.46 (onda 2): a tela le a aba de ?tab= via useTabParam, que exige um Router.
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <MemoryRouter>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {children}
    </QueryClientProvider>
  </MemoryRouter>
);

describe('ShiftHandoverPage - botão "Ver detalhes" da passagem', () => {
  it('abre os detalhes da passagem (checklist, ocorrências e notas) ao clicar em "Ver detalhes"', () => {
    render(<ShiftHandoverPage />, { wrapper });

    expect(screen.queryByTestId('detalhes-dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ver detalhes' }));

    const dialog = screen.getByTestId('detalhes-dialog');
    expect(within(dialog).getByText('Limpar o cilindro de gravacao')).toBeTruthy();
    expect(within(dialog).getByText('Parada por falha no alimentador')).toBeTruthy();
    expect(
      within(dialog).getByDisplayValue('Cilindro ficou com ruido no fim do turno')
    ).toBeTruthy();
  });

  it('não dispara o aceite do turno ao pedir os detalhes', () => {
    render(<ShiftHandoverPage />, { wrapper });

    fireEvent.click(screen.getByRole('button', { name: 'Ver detalhes' }));

    expect(aceitarTurno.mutate).not.toHaveBeenCalled();
  });
});
