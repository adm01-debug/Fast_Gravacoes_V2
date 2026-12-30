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

// O gancho entre as quick actions e o início de produção.
vi.mock('./JobQuickActions', () => ({
  JobQuickActions: ({ handleAction }: { handleAction: (a: string) => void }) => (
    <button type="button" onClick={() => handleAction('start')}>iniciar-producao</button>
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

// O checklist real busca dados; aqui basta o contrato: só chama onComplete ao concluir.
vi.mock('@/components/operator/PreProductionChecklistModal', () => ({
  PreProductionChecklistModal: ({ jobId, open, onComplete }: { jobId: string | null; open: boolean; onComplete: (id: string) => void }) =>
    jobId && open ? <button type="button" onClick={() => onComplete(jobId)}>concluir-checklist</button> : null,
}));

import { JobDetailsModal } from './JobDetailsModal';

const baseJob = {
  id: 'job-1', order_number: 'OS-900', client: 'ACME', product: 'Adesivo vinil', quantity: 10,
  technique_id: 't1', machine_id: 'm1', product_category_id: 'c1', status: 'ready', priority: 'medium',
  notes: null, gravure_color: null, produced_quantity: 0, lost_pieces: 0, production_photos: [], cancel_reason: null,
};

function renderModal(job: Record<string, unknown>, onStatusChange = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });
  const linha = { ...baseJob, ...job };
  client.setQueryData([QUERY_KEYS.JOBS, 'byId', linha.id], linha);
  const { rerender } = render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
      <JobDetailsModal job={linha as never} open onOpenChange={vi.fn()} onStatusChange={onStatusChange} />
    </QueryClientProvider>
    </MemoryRouter>,
  );
  return { onStatusChange, rerender };
}

describe('JobDetailsModal - iniciar produção exige o checklist (R1.5)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('não muda o status ao clicar em iniciar: abre o checklist primeiro', () => {
    const { onStatusChange } = renderModal({ status: 'ready' });
    fireEvent.click(screen.getByText('iniciar-producao'));
    expect(onStatusChange).not.toHaveBeenCalled();
    expect(screen.getByText('concluir-checklist')).toBeTruthy();
  });

  it('inicia a produção só depois de concluir o checklist', () => {
    const { onStatusChange } = renderModal({ status: 'ready' });
    fireEvent.click(screen.getByText('iniciar-producao'));
    fireEvent.click(screen.getByText('concluir-checklist'));
    expect(onStatusChange).toHaveBeenCalledTimes(1);
    expect(onStatusChange).toHaveBeenCalledWith('job-1', 'production');
  });

  it('retomar uma OS pausada não repete o checklist', () => {
    const { onStatusChange } = renderModal({ status: 'paused' });
    fireEvent.click(screen.getByText('iniciar-producao'));
    expect(onStatusChange).toHaveBeenCalledWith('job-1', 'production');
    expect(screen.queryByText('concluir-checklist')).toBeNull();
  });
});
