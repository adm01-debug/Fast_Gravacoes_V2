import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

// As ações rápidas reais ficam no próprio teste delas; aqui importa o que o
// detalhe faz com cada pedido de entrar ou sair da espera.
vi.mock('./JobQuickActions', () => ({
  JobQuickActions: ({ handleAction }: { handleAction: (a: string) => void }) => (
    <>
      <button type="button" onClick={() => handleAction('wait-art')}>pedir-espera-arte</button>
      <button type="button" onClick={() => handleAction('wait-material')}>pedir-espera-material</button>
      <button type="button" onClick={() => handleAction('release')}>pedir-volta-para-fila</button>
    </>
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

describe('JobDetailsModal - esperas de arte e material', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    updateStatusMutateAsync.mockResolvedValue({ id: 'job-1' });
  });

  it.each([
    ['pedir-espera-arte', 'waiting_art'],
    ['pedir-espera-material', 'waiting_material'],
    ['pedir-volta-para-fila', 'queue'],
  ])('%s grava o status %s direto pelo serviço, sem depender de onStatusChange', async (botao, status) => {
    const onOpenChange = await renderModal({});
    fireEvent.click(screen.getByText(botao));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
    expect(updateStatusMutateAsync).toHaveBeenCalledTimes(1);
    expect(updateStatusMutateAsync).toHaveBeenCalledWith({ jobId: 'job-1', status });
    // A OS continua aberta: quem pôs em espera vê o novo estado sem reabrir.
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('não avisa sucesso quando o banco recusa a troca de status', async () => {
    updateStatusMutateAsync.mockRejectedValue(new Error('Transicao de status invalida'));
    await renderModal({ status: 'production' });
    fireEvent.click(screen.getByText('pedir-espera-arte'));

    await waitFor(() => expect(updateStatusMutateAsync).toHaveBeenCalledTimes(1));
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
