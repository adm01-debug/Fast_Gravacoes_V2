import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/queryConfig';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: { order?: string }) => (o?.order ? `${k} ${o.order}` : k) }),
}));

const toastError = vi.fn();
const toastSuccess = vi.fn();
const toastInfo = vi.fn();
vi.mock('sonner', () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: (...a: unknown[]) => toastError(...a), info: (...a: unknown[]) => toastInfo(...a) } }));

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
  JobConflictError: JobConflictErrorMock,
  useSchedulingData: () => ({ getTechniqueById: () => undefined, getMachineById: () => undefined }),
  useUpdateJob: () => ({ mutateAsync: (...a: unknown[]) => updateJobMutateAsync(...a), isPending: false }),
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

const { passthrough, dialogPassthrough, confirmMock, archiveMutateAsync, authMock, updateJobMutateAsync, JobConflictErrorMock } = vi.hoisted(() => {
  // Classe de conflito real: o modal usa `instanceof`, entao o modulo mockado
  // precisa devolver a MESMA classe que o teste rejeita.
  class JobConflictErrorMock extends Error {
    readonly jobId: string;
    constructor(jobId: string) {
      super('Esta OS foi alterada por outra pessoa.');
      this.name = 'JobConflictError';
      this.jobId = jobId;
    }
  }
  return {
    updateJobMutateAsync: vi.fn(),
    JobConflictErrorMock,
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  // Respeita a prop `open` para o teste conseguir provar que o diálogo fecha.
  dialogPassthrough: ({ open, children }: { open?: boolean; children?: React.ReactNode }) =>
    open === false ? null : <div>{children}</div>,
  confirmMock: vi.fn(),
  archiveMutateAsync: vi.fn(),
    authMock: vi.fn(() => ({ isManager: true, isAdmin: false })),
  };
});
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
  updated_at: '2026-12-14T18:00:00Z',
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
    <QueryClientProvider client={client}>
      <JobDetailsModal
        job={{ ...baseJob, ...job } as never}
        open
        onOpenChange={onOpenChange}
        {...nav}
      />
    </QueryClientProvider>,
  );
  // Sem esperar aqui: o teste le o primeiro desenho e so resolve a leitura
  // fresca (ja em cache) quando de fato interage com a tela.
  return onOpenChange;
}


function openCancelDialog() {
  fireEvent.click(screen.getByText('abrir-cancelamento'));
  return document.getElementById('cancel-reason') as HTMLTextAreaElement;
}

describe('JobDetailsModal - conflito de versao na OS (A.2.16)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockReturnValue({ isManager: true, isAdmin: false });
  });

  function abrirEdicaoESalvar() {
    fireEvent.click(screen.getByText('common.edit'));
    fireEvent.click(screen.getByText('common.save'));
  }

  it('oferece manter a minha versao ou usar a do servidor em vez de so avisar', async () => {
    updateJobMutateAsync.mockRejectedValueOnce(new JobConflictErrorMock('job-1'));
    confirmMock.mockResolvedValue(false);
    await renderModal({});
    abrirEdicaoESalvar();

    await vi.waitFor(() => expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({
      confirmLabel: 'Manter a minha',
      cancelLabel: 'Usar a do servidor',
    })));
    expect(toastError).not.toHaveBeenCalled();
  });

  it('manter a minha regrava sem a trava de versao e confirma o salvamento', async () => {
    updateJobMutateAsync
      .mockRejectedValueOnce(new JobConflictErrorMock('job-1'))
      .mockResolvedValueOnce({ id: 'job-1' });
    confirmMock.mockResolvedValue(true);
    await renderModal({});
    abrirEdicaoESalvar();

    await vi.waitFor(() => expect(updateJobMutateAsync).toHaveBeenCalledTimes(2));
    expect(updateJobMutateAsync.mock.calls[0][0].expectedUpdatedAt).toBe(baseJob.updated_at ?? undefined);
    expect(updateJobMutateAsync.mock.calls[1][0]).toMatchObject({
      jobId: 'job-1',
      expectedUpdatedAt: null,
      data: { order_number: 'OS-900', client: 'ACME' },
    });
    expect(toastSuccess).toHaveBeenCalledWith('jobs.jobUpdated');
  });

  it('usar a do servidor descarta o rascunho, recarrega a OS e nao regrava', async () => {
    const linhaDoServidor = { ...baseJob, client: 'SERVIDOR', updated_at: '2026-12-14T20:00:00Z' };
    getByIdMock.mockResolvedValue(linhaDoServidor);
    updateJobMutateAsync.mockRejectedValueOnce(new JobConflictErrorMock('job-1'));
    confirmMock.mockResolvedValue(false);
    await renderModal({});
    abrirEdicaoESalvar();

    await vi.waitFor(() => expect(getByIdMock).toHaveBeenCalledWith('job-1'));
    await vi.waitFor(() => expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining('versão do servidor')));
    expect(updateJobMutateAsync).toHaveBeenCalledTimes(1);
  });
});
