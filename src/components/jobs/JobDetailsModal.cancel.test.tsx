import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { QUERY_KEYS } from '@/lib/queryConfig';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: { order?: string }) => (o?.order ? `${k} ${o.order}` : k) }),
}));

const toastError = vi.fn();
const toastSuccess = vi.fn();
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: (...a: unknown[]) => toastError(...a) } }));

const updateStatusMutateAsync = vi.fn();
// A leitura fresca da OS nao deve bater na rede durante o teste.
const { getByIdMock } = vi.hoisted(() => ({
  // Leitura travada de proposito: o modal trabalha com a linha recebida por
  // prop (o mesmo estado que a lista mostra) e nao ha promessa pendente
  // atualizando a arvore no meio do teste.
  getByIdMock: vi.fn(() => new Promise(() => {})),
}));
vi.mock('@/features/jobs/services/jobsService', () => ({
  jobsService: { getById: getByIdMock },
}));

vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({ getTechniqueById: () => undefined, getMachineById: () => undefined }),
  useUpdateJob: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteJob: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateJobStatus: () => ({ mutateAsync: (...a: unknown[]) => updateStatusMutateAsync(...a), isPending: false }),
  useArchiveJob: () => ({ mutateAsync: (...a: unknown[]) => archiveMutateAsync(...a), isPending: false }),
  useDuplicateJob: () => ({ duplicateJob: vi.fn() }),
}));

vi.mock('@/features/admin', () => ({
  useEntityAuditTrail: () => ({ data: [], isLoading: false, error: null }),
  useDataExport: () => ({ exportAuditTrail: vi.fn() }),
}));
vi.mock('@/features/auth', () => ({ useAuth: () => authMock() }));
vi.mock('@/features/admin/components/audit/AuditEntryCard', () => ({ AuditEntryCard: () => null }));
vi.mock('@/features/admin/components/audit/HistoryPeriodFilter', () => ({ HistoryPeriodFilter: () => null }));
vi.mock('@/contexts/ConfirmationContext', () => ({ useConfirmation: () => ({ confirm: confirmMock }) }));
vi.mock('@/components/qrcode/JobQRCode', () => ({ JobQRCode: () => null }));
vi.mock('@/components/production/ProductionPhotos', () => ({ ProductionPhotos: () => null, PhotosCountBadge: () => null }));

vi.mock('./JobCostsTab', () => ({ JobCostsTab: () => null }));
vi.mock('./JobTraceabilityTab', () => ({ JobTraceabilityTab: () => null }));
vi.mock('./JobStatusAuditLegacy', () => ({ JobStatusAuditLegacy: () => null }));
vi.mock('./JobQualityTab', () => ({ JobQualityTab: () => null }));
vi.mock('./JobInstructionsTab', () => ({ JobInstructionsTab: () => null }));
vi.mock('./JobTechnicalSheetLink', () => ({ JobTechnicalSheetLink: () => null }));
vi.mock('./JobInfoGrid', () => ({ JobInfoGrid: () => null }));
vi.mock('./JobLossesTab', () => ({ JobLossesTab: () => null }));

// O gancho real entre as quick actions e o diálogo de cancelamento.
vi.mock('./JobQuickActions', () => ({
  JobQuickActions: ({ handleAction }: { handleAction: (a: string) => void }) => (
    <button type="button" onClick={() => handleAction('cancel')}>abrir-cancelamento</button>
  ),
}));

const { passthrough, dialogPassthrough, confirmMock, archiveMutateAsync, authMock } = vi.hoisted(() => ({
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  // Respeita a prop `open` para o teste conseguir provar que o diálogo fecha.
  dialogPassthrough: ({ open, children }: { open?: boolean; children?: React.ReactNode }) =>
    open === false ? null : <div>{children}</div>,
  confirmMock: vi.fn(),
  archiveMutateAsync: vi.fn(),
  authMock: vi.fn(() => ({ isManager: true, isAdmin: false })),
}));
vi.mock('@/components/ui/dialog', () => ({
  Dialog: dialogPassthrough,
  DialogContent: passthrough,
  DialogHeader: passthrough,
  DialogTitle: passthrough,
  DialogDescription: passthrough,
}));
vi.mock('@/components/ui/button', () => ({
  Button: (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...p} />,
  LoadingButton: (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...p} />,
}));
vi.mock('@/components/ui/textarea', () => ({
  Textarea: (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} />,
}));
vi.mock('@/components/ui/input', () => ({
  Input: (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} />,
}));
vi.mock('@/components/ui/badge', () => ({ Badge: passthrough }));
vi.mock('@/components/ui/separator', () => ({ Separator: () => null }));
vi.mock('@/components/ui/status-badge', () => ({ StatusBadge: () => null }));
vi.mock('@/components/ui/skeleton', () => ({ Skeleton: () => null }));
vi.mock('@/components/ui/scroll-area', () => ({ ScrollArea: passthrough }));
vi.mock('@/components/ui/label', () => ({ Label: passthrough }));
vi.mock('@/components/ui/tabs', () => ({
  Tabs: passthrough,
  TabsList: passthrough,
  TabsTrigger: () => null,
  TabsContent: passthrough,
}));
vi.mock('@/components/ui/select', () => ({
  Select: passthrough,
  SelectContent: passthrough,
  SelectItem: () => null,
  SelectTrigger: passthrough,
  SelectValue: () => null,
}));

import { JobDetailsModal } from './JobDetailsModal';

const baseJob = {
  id: 'job-1',
  order_number: 'OS-900',
  client: 'ACME',
  product: 'Adesivo vinil',
  quantity: 10,
  technique_id: 't1',
  machine_id: 'm1',
  product_category_id: 'c1',
  status: 'queue',
  priority: 'medium',
  notes: null,
  gravure_color: null,
  produced_quantity: 0,
  lost_pieces: 0,
  production_photos: [],
  cancel_reason: null,
};

async function renderModal(
  job: Record<string, unknown>,
  onOpenChange = vi.fn(),
  nav: { onPrevious?: () => void; onNext?: () => void; positionLabel?: string } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } },
  });
  // A leitura fresca da OS vem pronta, em cache: sem promessa pendente nao ha
  // alerta de act() no meio do teste.
  const linha = { ...baseJob, ...job };
  client.setQueryData([QUERY_KEYS.JOBS, 'byId', (job as { id?: string }).id ?? baseJob.id], linha);
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
      <JobDetailsModal
        job={{ ...baseJob, ...job } as never}
        open
        onOpenChange={onOpenChange}
        {...nav}
      />
    </QueryClientProvider>
    </MemoryRouter>,
  );
  // Sem esperar aqui: o teste le o primeiro desenho e so resolve a leitura
  // fresca (ja em cache) quando de fato interage com a tela.
  return onOpenChange;
}


function openCancelDialog() {
  fireEvent.click(screen.getByText('abrir-cancelamento'));
  return document.getElementById('cancel-reason') as HTMLTextAreaElement;
}

describe('JobDetailsModal - cancelamento de OS', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateStatusMutateAsync.mockResolvedValue({ id: 'job-1', status: 'cancelled' });
  });

  it('shows the cancel reason of a cancelled job', async () => {
    await renderModal({ status: 'cancelled', cancel_reason: 'Cliente desistiu' });
    expect(screen.getByText('Cliente desistiu')).toBeTruthy();
  });

  it('keeps the confirmation disabled while the reason is empty', async () => {
    await renderModal({});
    openCancelDialog();
    expect(screen.getByText('Confirmar cancelamento').closest('button')).toBeDisabled();
  });

  it('sends the trimmed reason and closes the dialog on confirmation', async () => {
    const onOpenChange = await renderModal({});
    const textarea = openCancelDialog();
    fireEvent.change(textarea, { target: { value: '  Cliente desistiu  ' } });
    fireEvent.click(screen.getByText('Confirmar cancelamento'));

    await vi.waitFor(() => expect(updateStatusMutateAsync).toHaveBeenCalledWith({
      jobId: 'job-1',
      status: 'cancelled',
      cancelReason: 'Cliente desistiu',
    }));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    await vi.waitFor(() => expect(screen.queryByText('Confirmar cancelamento')).toBeNull());
    expect(toastSuccess).toHaveBeenCalledWith('OS cancelada. Embalagem deste pedido em espera e despacho do envio bloqueado.');
  });

  it('blocks a reason longer than the limit without cutting the pasted text', async () => {
    await renderModal({});
    const textarea = openCancelDialog();
    const pasted = 'a'.repeat(2001);
    fireEvent.change(textarea, { target: { value: pasted } });

    expect(textarea.value).toBe(pasted);
    expect(textarea.hasAttribute('maxlength')).toBe(false);
    expect(screen.getByText('2001/2000 caracteres')).toBeTruthy();
    const confirm = screen.getByText('Confirmar cancelamento').closest('button') as HTMLButtonElement;
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(updateStatusMutateAsync).not.toHaveBeenCalled();
  });

  it('accepts a reason that only exceeds the limit because of outer spaces', async () => {
    await renderModal({});
    const textarea = openCancelDialog();
    fireEvent.change(textarea, { target: { value: `  ${'b'.repeat(2000)}  ` } });

    fireEvent.click(screen.getByText('Confirmar cancelamento'));
    await vi.waitFor(() => expect(updateStatusMutateAsync).toHaveBeenCalledWith({
      jobId: 'job-1',
      status: 'cancelled',
      cancelReason: 'b'.repeat(2000),
    }));
  });

  // Cancelar a OS poe as tarefas de embalagem em `on_hold` por gatilho no banco
  // (trg_job_cancelled_hold_packaging) e, com tarefa em espera,
  // `update_shipment_status` devolve 'blocked' no despacho. Quem cancelava nao era
  // avisado de nada disso. O aviso tambem nao pode prometer mais que a regra:
  // a RPC so barra `in_transit` (e `delivered` vindo de pre-despacho), nao toda a
  // expedicao, e nenhum gatilho tira a tarefa de `on_hold` quando a OS deixa de
  // estar cancelada — reabrir a OS nao destrava nada sozinho.
  it('avisa no diálogo que a embalagem fica em espera e o envio não despacha', async () => {
    await renderModal({});
    openCancelDialog();

    const aviso = screen.getByText(/embalagem deste pedido em espera/i);
    expect(aviso.textContent).toMatch(/envio não pode ser despachado/i);
    expect(aviso.textContent).not.toMatch(/trava a mudança de status da expedição/i);
    expect(aviso.textContent).toMatch(/Reabrir a OS não tira as tarefas da espera/i);
    expect(aviso.textContent).not.toMatch(/até a OS ser reaberta/i);
  });

  it('does not keep the typed reason after going back', async () => {
    await renderModal({});
    const textarea = openCancelDialog();
    fireEvent.change(textarea, { target: { value: 'rascunho' } });
    fireEvent.click(screen.getByText('Voltar'));

    expect(openCancelDialog().value).toBe('');
    expect(updateStatusMutateAsync).not.toHaveBeenCalled();
  });
});

describe('JobDetailsModal - arquivamento de OS', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockReturnValue({ isManager: true, isAdmin: false });
    confirmMock.mockResolvedValue(true);
    archiveMutateAsync.mockResolvedValue({ archived: 1, skipped: 0 });
  });

  it('esconde o botão de arquivar de quem não é gerente nem admin', async () => {
    authMock.mockReturnValue({ isManager: false, isAdmin: false });
    await renderModal({ status: 'finished', produced_quantity: 10 });

    expect(screen.queryByText('Arquivar')).toBeNull();
  });

  it('esconde o botão de arquivar em OS que não está finalizada', async () => {
    await renderModal({ status: 'production', produced_quantity: 5 });

    expect(screen.queryByText('Arquivar')).toBeNull();
  });

  it('arquiva a OS finalizada e fecha o diálogo', async () => {
    const onOpenChange = await renderModal({ status: 'finished', produced_quantity: 10 });
    fireEvent.click(screen.getByText('Arquivar'));

    await vi.waitFor(() => expect(archiveMutateAsync).toHaveBeenCalledWith('job-1'));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toastSuccess).toHaveBeenCalledWith('OS arquivada.');
    expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({ title: 'Arquivar OS' }));
  });

  it('não arquiva quando o usuário desiste da confirmação', async () => {
    confirmMock.mockResolvedValue(false);
    await renderModal({ status: 'finished', produced_quantity: 10 });
    fireEvent.click(screen.getByText('Arquivar'));

    // Sem esperar a confirmação, a asserção passaria mesmo se o arquivamento
    // disparasse depois dela — provava nada.
    await vi.waitFor(() => expect(confirmMock).toHaveBeenCalled());
    expect(archiveMutateAsync).not.toHaveBeenCalled();
  });
});

describe('JobDetailsModal - navegacao entre OS (A.18.137)', () => {
  it('mostra a posicao na lista e aciona anterior/proxima', async () => {
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    await renderModal({}, vi.fn(), { onPrevious, onNext, positionLabel: '2 de 5' });

    expect(screen.getByText('2 de 5')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('OS anterior'));
    fireEvent.click(screen.getByLabelText('Próxima OS'));
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('desabilita a seta quando nao ha vizinho naquela direcao', async () => {
    await renderModal({}, vi.fn(), { onNext: vi.fn(), positionLabel: '1 de 5' });
    expect(screen.getByLabelText('OS anterior')).toBeDisabled();
    expect(screen.getByLabelText('Próxima OS')).not.toBeDisabled();
  });

  it('sem navegacao o detalhe nao mostra setas', async () => {
    await renderModal({});
    expect(screen.queryByLabelText('OS anterior')).toBeNull();
  });
});
