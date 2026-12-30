import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTabParam } from "@/hooks/use-tab-param";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button, LoadingButton } from "@/components/ui/button";
import { safeParseInt } from "@/lib/utils";

import {
  Package,
  FileText,
  Hash,
  ChevronLeft,
  ChevronRight,
  Building,
  Copy,
  History,
  DollarSign,
  Activity,
  TrendingDown,
  Pencil,
  Trash2,
  Save,
  X,
  Camera,
  Archive,
  ScanEye
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSchedulingData } from "@/features/jobs";
import { jobsService } from "@/features/jobs/services/jobsService";
import { QUERY_KEYS } from "@/lib/queryConfig";
import { DbJob, JobConflictError, useUpdateJob, useDeleteJob, useUpdateJobStatus, useArchiveJob } from "@/features/jobs";
import { JobQRCode } from "@/components/qrcode/JobQRCode";
import { useDuplicateJob } from "@/features/jobs";
import { useEntityAuditTrail } from "@/features/admin";
import { AuditEntryCard } from "@/features/admin/components/audit/AuditEntryCard";
import { HistoryPeriodFilter, type HistoryPeriodValue } from "@/features/admin/components/audit/HistoryPeriodFilter";
import { JobStatusAuditLegacy } from "./JobStatusAuditLegacy";
import { Skeleton } from "@/components/ui/skeleton";
import { JobCostsTab } from "./JobCostsTab";
import { JobTraceabilityTab } from "./JobTraceabilityTab";
import { JobQualityTab } from "./JobQualityTab";
import { baixarRelatorio, dadosRelatorioOs } from "@/features/jobs/lib/relatorioPdf";
import { JobLossesTab } from "./JobLossesTab";
import { FirstPieceApprovalTab } from "./FirstPieceApprovalTab";
import { JobInstructionsTab } from "./JobInstructionsTab";
import { JobTechnicalSheetLink } from "./JobTechnicalSheetLink";
import { JobInfoGrid } from "./JobInfoGrid";
import { JobQuickActions } from "./JobQuickActions";
import { PreProductionChecklistModal } from "@/components/operator/PreProductionChecklistModal";
import { useState, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useDataExport } from "@/features/admin";
import { useConfirmation } from "@/contexts/ConfirmationContext";
import { useAuth } from "@/features/auth";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { jobEditFieldsSchema } from "@/schemas";
import { toast } from "sonner";
import { useAnuncioAcessivel } from "@/hooks/useLiveAnnounce";
import { ProductionPhotos, PhotosCountBadge } from "@/components/production/ProductionPhotos";

// Etapa 055: campos e regras vem do schema canonico da OS, para que a edicao
// no detalhe cobre os mesmos limites que a criacao e a leitura.
// A quantidade ja chega numero (vem da OS); o resto segue a regra da criacao.
const jobEditSchema = jobEditFieldsSchema.pick({
  order_number: true,
  client: true,
  product: true,
  gravure_color: true,
  notes: true,
  priority: true,
  quantity: true,
  dispatch_deadline: true,
});

const JOB_DETAIL_TABS = ['details', 'instructions', 'quality', 'losses', 'first-piece', 'photos', 'costs', 'traceability', 'history'] as const;
type JobDetailTab = (typeof JOB_DETAIL_TABS)[number];

interface JobDetailsModalProps {
  job: DbJob | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStatusChange?: (jobId: string, newStatus: DbJob['status']) => void;
  /** A.18.137: navegar entre OS sem fechar o detalhe. */
  onPrevious?: () => void;
  onNext?: () => void;
  /** Posição na lista de origem, ex.: "3 de 12". */
  positionLabel?: string;
}

const priorityColors: Record<string, string> = {
  urgent: 'bg-priority-urgent/20 text-priority-urgent border-priority-urgent/30',
  high: 'bg-priority-high/20 text-priority-high border-priority-high/30',
  medium: 'bg-priority-medium/20 text-priority-medium border-priority-medium/30',
  low: 'bg-priority-low/20 text-priority-low border-priority-low/30'
};

const priorityLabels: Record<string, string> = {
  urgent: 'Urgente',
  high: 'Alta',
  medium: 'Média',
  low: 'Baixa'
};

export function JobDetailsModal({
  job,
  open,
  onOpenChange,
  onStatusChange,
  onPrevious,
  onNext,
  positionLabel,
}: JobDetailsModalProps) {
  const { t } = useTranslation();
  const { getTechniqueById, getMachineById } = useSchedulingData();
  const { duplicateJob } = useDuplicateJob();
  const { confirm } = useConfirmation();
  const { isManager, isAdmin } = useAuth();
  // A.18.87: a confirmacao do salvamento tambem vai para a regiao aria-live.
  const anunciar = useAnuncioAcessivel();
  const queryClient = useQueryClient();
  const updateJobMutation = useUpdateJob();
  const deleteJobMutation = useDeleteJob();
  const archiveJobMutation = useArchiveJob();
  const updateStatusMutation = useUpdateJobStatus();
  // A.18.45: a aba do detalhe da OS vai para a URL (jobTab), para o link abrir direto
  // em Fotos ou Perdas sem brigar com o ?tab= da pagina que abriu o modal.
  const [abaDetalhe, setAbaDetalhe] = useTabParam<JobDetailTab>('details', JOB_DETAIL_TABS, 'jobTab');
  const [isEditing, setIsEditing] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  // R1.5: iniciar produção passa pelo checklist pré-produção (só inicia ao completar); retomar OS pausada não repete o checklist.
  const [checklistJobId, setChecklistJobId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const tituloRef = useRef<HTMLHeadingElement>(null);

  // O schema canonico traz `.optional().nullable()` em tres campos; o form
  // trabalha com string vazia e normaliza no envio.
  type JobEditFormValues = z.input<typeof jobEditSchema>;
  type JobEditOutput = z.output<typeof jobEditSchema>;

  const { control, handleSubmit, reset, formState: { isSubmitting, errors } } = useForm<JobEditFormValues, unknown, JobEditOutput>({
    resolver: zodResolver(jobEditSchema),
    mode: "onBlur"
  });

  useEffect(() => {
    if (job) {
      // O formulario parte sempre da linha clicada; edicoes pendentes nao
      // devem ser sobrescritas pelo refresh silencioso da leitura fresca.
      reset({
        order_number: job.order_number,
        client: job.client,
        product: job.product,
        quantity: job.quantity,
        gravure_color: job.gravure_color || '',
        notes: job.notes || '',
        priority: job.priority,
        dispatch_deadline: job.dispatch_deadline || '',
      });
    }
  }, [job, reset]);

  /* Lista e calendario guardam a linha lida na renderizacao: concluida,
     reaberta ou editada por outra pessoa, o modal mostrava o estado antigo.
     A leitura fresca usa `jobsService.getById` (com tecnica e maquina). */
  const jobId = job?.id;
  const { data: freshJob } = useQuery({
    queryKey: [QUERY_KEYS.JOBS, 'byId', jobId],
    queryFn: () => jobsService.getById(jobId as string),
    enabled: open && Boolean(jobId),
    staleTime: 15_000,
  });
  const jobView = (freshJob as unknown as DbJob | undefined) ?? job;

  const [baixandoRelatorio, setBaixandoRelatorio] = useState(false);
  const handleRelatorioOs = useCallback(async () => {
    if (!jobView) return;
    setBaixandoRelatorio(true);
    try {
      await baixarRelatorio('job-report', dadosRelatorioOs({
        ...jobView,
        machine_name: getMachineById(jobView.machine_id)?.name ?? null,
      }), `relatorio_os_${jobView.order_number}`);
      toast.success('Relatório da OS baixado');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível gerar o relatório');
    } finally {
      setBaixandoRelatorio(false);
    }
  }, [jobView, getMachineById]);

  // Sem `onStatusChange` (só o painel inicial passa), o detalhe grava direto.
  const mudarStatus = async (id: string, status: DbJob['status']) => {
    if (onStatusChange) {
      onStatusChange(id, status);
      return;
    }
    try {
      await updateStatusMutation.mutateAsync({ jobId: id, status });
      const aviso = t('jobs.statusUpdated', { status: t(`jobs.statuses.${status}`, { defaultValue: status }) });
      toast.success(aviso);
      anunciar.sucesso(aviso);
    } catch {
      // Erro exibido pelo handler da mutação
    }
  };

  // Fica fora do `!jobView`: a tela aberta por link zera `job` ao fechar o
  // detalhe, e o checklist tem de continuar na tela.
  const checklist = (
    <PreProductionChecklistModal
      jobId={checklistJobId}
      open={checklistJobId !== null}
      onOpenChange={(aberto) => { if (!aberto) setChecklistJobId(null); }}
      onComplete={(id) => void mudarStatus(id, 'production')}
    />
  );

  if (!jobView) return checklist;

  const technique = getTechniqueById(jobView.technique_id);
  const machine = getMachineById(jobView.machine_id);
  const canDelete = !jobView.produced_quantity && !jobView.lost_pieces && ['queue', 'scheduled', 'cancelled'].includes(jobView.status);
  const canArchive = jobView.status === 'finished' && (isManager || isAdmin);


  const handleSave = async (data: JobEditOutput) => {
    // A data-limite só vai no envio quando mudou: quem edita outro campo não
    // regrava o prazo por cima do que outra pessoa acabou de definir.
    const prazo = data.dispatch_deadline || null;
    const payload = {
      order_number: data.order_number,
      client: data.client,
      product: data.product,
      quantity: data.quantity,
      priority: data.priority,
      gravure_color: data.gravure_color ?? null,
      notes: data.notes ?? null,
      ...(prazo !== (jobView.dispatch_deadline ?? null) ? { dispatch_deadline: prazo } : {}),
    };
    try {
      // Etapa 237 (RN-03): envia a marca de versao lida na abertura do modal. Se
      // outra pessoa (ou outra aba) salvou antes, o servico recusa e o usuario
      // recebe o aviso de recarregar em vez de sobrescrever em silencio.
      await updateJobMutation.mutateAsync({
        jobId: jobView.id,
        expectedUpdatedAt: jobView.updated_at,
        data: payload,
      });
      toast.success(t('jobs.jobUpdated'));
      anunciar.sucesso('OS atualizada');
      setIsEditing(false);
    } catch (error) {
      const conflito = error instanceof JobConflictError
        || (error as { cause?: unknown })?.cause instanceof JobConflictError;
      if (!conflito) return; // Demais erros: tratados pelo handler da mutation.

      // A.2.16: o aviso "recarregue a lista" jogava fora o que o operador
      // digitou. Agora a escolha e explicita: sobrescrever a versao da outra
      // pessoa (com a marca de versao removida de proposito) ou descartar o
      // rascunho e seguir com a linha do servidor.
      const manterMinha = await confirm({
        title: 'Esta OS foi alterada por outra pessoa',
        description: 'Manter a sua versão sobrescreve as alterações feitas por quem salvou antes. Usar a do servidor descarta o que você digitou e recarrega a OS.',
        confirmLabel: 'Manter a minha',
        cancelLabel: 'Usar a do servidor',
      });

      if (!manterMinha) {
        const atual = await queryClient.fetchQuery({
          queryKey: [QUERY_KEYS.JOBS, 'byId', jobView.id],
          queryFn: () => jobsService.getById(jobView.id),
          staleTime: 0,
        });
        if (atual) {
          reset({
            order_number: atual.order_number,
            client: atual.client,
            product: atual.product,
            quantity: atual.quantity,
            gravure_color: atual.gravure_color || '',
            notes: atual.notes || '',
            priority: atual.priority,
            dispatch_deadline: atual.dispatch_deadline || '',
          });
        }
        setIsEditing(false);
        toast.info('OS recarregada com a versão do servidor. Confira antes de editar de novo.');
        return;
      }

      try {
        // Sem `expectedUpdatedAt` o servico grava sem comparar versao: e a
        // sobrescrita que o usuario acabou de autorizar.
        await updateJobMutation.mutateAsync({ jobId: jobView.id, expectedUpdatedAt: null, data: payload });
        toast.success(t('jobs.jobUpdated'));
        anunciar.sucesso('OS atualizada');
        setIsEditing(false);
      } catch {
        // Demais erros: tratados pelo handler da mutation.
      }
    }
  };

  const handleDelete = async () => {
    const confirmed = await confirm({
      title: t('jobs.deleteJob') || 'Excluir Job',
      description: t('jobs.deleteConfirmation', { order: jobView.order_number }) || `Tem certeza que deseja excluir o job ${jobView.order_number}? Esta ação não pode ser desfeita.`,
      confirmLabel: t('common.delete'),
      variant: 'destructive'
    });

    if (confirmed) {
      try {
        await deleteJobMutation.mutateAsync(jobView.id);
        toast.success(t('jobs.jobDeleted'));
        onOpenChange(false);
      } catch {
        // Error handled by mutation
      }
    }
  };

  const handleArchive = async () => {
    const confirmed = await confirm({
      title: 'Arquivar OS',
      description: `A OS ${jobView.order_number} sairá da listagem de operação e ficará no histórico de arquivadas, com toda a produção registrada. Deseja arquivar?`,
      confirmLabel: 'Arquivar',
    });

    if (confirmed) {
      try {
        await archiveJobMutation.mutateAsync(jobView.id);
        toast.success('OS arquivada.');
        onOpenChange(false);
      } catch {
        // Error handled by mutation
      }
    }
  };

  // InfoRow was moved to JobInfoRow.tsx

  const trimmedCancelReason = cancelReason.trim();
  const isCancelReasonTooLong = trimmedCancelReason.length > 2000;

  const handleCancelJob = async () => {
    const reason = cancelReason.trim();
    if (!reason) {
      toast.error('Informe o motivo do cancelamento.');
      return;
    }
    if (reason.length > 2000) {
      toast.error('O motivo do cancelamento deve ter no máximo 2000 caracteres.');
      return;
    }
    try {
      await updateStatusMutation.mutateAsync({ jobId: jobView.id, status: 'cancelled', cancelReason: reason });
      toast.success('OS cancelada. Embalagem deste pedido em espera e despacho do envio bloqueado.');
      setIsCancelOpen(false);
      setCancelReason("");
      onOpenChange(false);
    } catch {
      // Erro exibido pelo handler da mutação
    }
  };

  // Entrar e sair da espera grava direto pelo serviço (como o cancelamento):
  // nem toda tela que abre este detalhe passa `onStatusChange`, e a ação não
  // pode virar um botão que não faz nada.
  const ESPERAS: Record<string, { status: DbJob['status']; aviso: string }> = {
    'wait-art': { status: 'waiting_art', aviso: 'OS aguardando arte: saiu da fila' },
    'wait-material': { status: 'waiting_material', aviso: 'OS aguardando material: saiu da fila' },
    'release': { status: 'queue', aviso: 'OS de volta para a fila' },
  };

  const handleEspera = async (action: string) => {
    const destino = ESPERAS[action];
    try {
      await updateStatusMutation.mutateAsync({ jobId: jobView.id, status: destino.status });
      toast.success(destino.aviso);
      anunciar.sucesso(destino.aviso);
    } catch {
      // Erro exibido pelo handler da mutação
    }
  };

  const handleAction = (action: string) => {
    if (action === 'cancel') {
      setIsCancelOpen(true);
      return;
    }
    if (action in ESPERAS) {
      void handleEspera(action);
      return;
    }
    if (action === 'start' && !['paused', 'delayed', 'rework'].includes(jobView.status)) {
      setChecklistJobId(jobView.id);
      onOpenChange(false);
      return;
    }
    switch (action) {
      case 'start':
        void mudarStatus(jobView.id, 'production');
        break;
      case 'pause':
        void mudarStatus(jobView.id, 'paused');
        break;
      case 'finish':
        void mudarStatus(jobView.id, 'finished');
        break;
      case 'rework':
        void mudarStatus(jobView.id, 'rework');
        break;
    }
    onOpenChange(false);
  };

  return (
    <>
      {checklist}
      <Dialog open={open} onOpenChange={(val) => { onOpenChange(val); if (!val) { setIsEditing(false); setIsCancelOpen(false); setCancelReason(""); } }}>
      {/* A.18.119: o foco inicial vai para o titulo da ordem, nao para o botao de fechar.
          O titulo nao e focavel por padrao, por isso tabIndex=-1. */}
      <DialogContent
        className="max-w-2xl bg-card border-border/50 backdrop-blur-sm"
        aria-describedby="job-details-description"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          tituloRef.current?.focus({ preventScroll: true });
        }}
      >
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <DialogTitle
                ref={tituloRef}
                tabIndex={-1}
                className="text-xl font-bold text-foreground flex items-center gap-2 focus:outline-none"
              >
                <Hash className="h-5 w-5 text-primary" />
                {jobView.order_number}
                <PhotosCountBadge count={jobView.production_photos?.length ?? 0} />
              </DialogTitle>
              <DialogDescription id="job-details-description" className="text-xs text-muted-foreground">
                {t('jobs.viewDetailsAndManage')} - {jobView.product}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              {(onPrevious || onNext) && (
                <div className="flex items-center gap-1" role="group" aria-label="Navegar entre ordens">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="OS anterior"
                    title="OS anterior"
                    disabled={!onPrevious}
                    onClick={onPrevious}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  {positionLabel && (
                    <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
                      {positionLabel}
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Próxima OS"
                    title="Próxima OS"
                    disabled={!onNext}
                    onClick={onNext}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
              {!isEditing && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRelatorioOs}
                    disabled={baixandoRelatorio}
                    title="Baixar o relatório desta OS em texto"
                    className="border-border/50 text-muted-foreground hover:text-foreground"
                  >
                    <FileText className="h-4 w-4 mr-1" />
                    Relatório
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => duplicateJob(jobView)}
                    className="border-border/50 text-muted-foreground hover:text-foreground"
                    title="Duplicar Job"
                  >
                    <Copy className="h-4 w-4 mr-1" />
                    {t('common.duplicate')}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditing(true)}
                    className="border-border/50 text-muted-foreground hover:text-foreground"
                  >
                    <Pencil className="h-4 w-4 mr-1" />
                    {t('common.edit')}
                  </Button>
                  {canArchive && (
                    <LoadingButton
                      variant="outline"
                      size="sm"
                      onClick={handleArchive}
                      isLoading={archiveJobMutation.isPending}
                      title="Arquivar OS finalizada: sai da operação e fica no histórico, com a produção registrada"
                      className="border-border/50 text-muted-foreground hover:text-foreground"
                    >
                      <Archive className="h-4 w-4 mr-1" />
                      Arquivar
                    </LoadingButton>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDelete}
                    disabled={!canDelete}
                    title={!canDelete ? 'Não é possível excluir: job possui peças produzidas ou está em andamento' : undefined}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="h-4 w-4 mr-1" />
                    {t('common.delete')}
                  </Button>
                </>
              )}
              {isEditing && (
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)} className="gap-1">
                    <X className="h-4 w-4" /> {t('common.cancel')}
                  </Button>
                  <LoadingButton size="sm" onClick={handleSubmit(handleSave)} isLoading={isSubmitting} className="gap-1 gradient-primary">
                    <Save className="h-4 w-4" /> {t('common.save')}
                  </LoadingButton>

                </div>
              )}
              <Badge className={`${priorityColors[jobView.priority]} border`}>
                {priorityLabels[jobView.priority]}
              </Badge>
              <StatusBadge status={jobView.status} />
            </div>
          </div>
          <DialogDescription className="sr-only">
            {t('jobs.detailsFor', { order: jobView.order_number })}
          </DialogDescription>
        </DialogHeader>

                {jobView.status === 'cancelled' && jobView.cancel_reason && (
                  <div className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                    <p className="text-xs font-semibold uppercase text-destructive">Motivo do cancelamento</p>
                    <p className="mt-1 text-sm text-foreground">{jobView.cancel_reason}</p>
                  </div>
                )}

        <Tabs value={abaDetalhe} onValueChange={setAbaDetalhe} className="mt-4">
          <TabsList className="grid w-full grid-cols-5 sm:grid-cols-9 h-auto">
            <TabsTrigger value="details" className="text-[10px] sm:text-xs">{t('common.details')}</TabsTrigger>
            <TabsTrigger value="instructions" className="flex items-center gap-1 text-[10px] sm:text-xs">
              <FileText className="h-3 w-3" />
              {t('jobs.instructions')}
            </TabsTrigger>
            <TabsTrigger value="quality" className="flex items-center gap-1 text-[10px] sm:text-xs">
              <Activity className="h-3 w-3" />
              {t('common.quality')}
            </TabsTrigger>
            <TabsTrigger value="losses" className="flex items-center gap-1 text-[10px] sm:text-xs">
              <TrendingDown className="h-3 w-3" />
              Perdas
            </TabsTrigger>
            <TabsTrigger value="first-piece" className="flex items-center gap-1 text-[10px] sm:text-xs">
              <ScanEye className="h-3 w-3" />
              Primeira peça
            </TabsTrigger>
            <TabsTrigger value="photos" className="flex items-center gap-1 text-[10px] sm:text-xs">
              <Camera className="h-3 w-3" />
              {t('common.photos')}
              <PhotosCountBadge count={jobView.production_photos?.length ?? 0} />
            </TabsTrigger>
            <TabsTrigger value="costs" className="flex items-center gap-1 text-[10px] sm:text-xs">
              <DollarSign className="h-3 w-3" />
              {t('common.costs')}
            </TabsTrigger>
            <TabsTrigger value="traceability" className="flex items-center gap-1 text-[10px] sm:text-xs">
              <Package className="h-3 w-3" />
              {t('common.tracking')}
            </TabsTrigger>
            <TabsTrigger value="history" className="flex items-center gap-1 text-[10px] sm:text-xs">
              <History className="h-3 w-3" />
              {t('common.history')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="space-y-6 mt-4">
            {isEditing ? (
              <form className="space-y-4 pt-2">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="order_number">{t('jobs.orderNumber')}</Label>
                    <Controller
                      name="order_number"
                      control={control}
                      render={({ field }) => <Input {...field} className={errors.order_number ? 'border-destructive' : ''} />}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="client">{t('jobs.client')}</Label>
                    <Controller
                      name="client"
                      control={control}
                      render={({ field }) => <Input {...field} className={errors.client ? 'border-destructive' : ''} />}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="product">{t('jobs.product')}</Label>
                    <Controller
                      name="product"
                      control={control}
                      render={({ field }) => <Input {...field} className={errors.product ? 'border-destructive' : ''} />}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="quantity">{t('jobs.quantity')}</Label>
                    <Controller
                      name="quantity"
                      control={control}
                      render={({ field: { onChange, value, ...field } }) => (
                        <Input
                          {...field}
                          type="number"
                          value={value}
                          onChange={(e) => onChange(safeParseInt(e.target.value, 0)) as never}
                          className={errors.quantity ? 'border-destructive' : ''}
                        />
                      )}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('jobs.priority')}</Label>
                    <Controller
                      name="priority"
                      control={control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="low">{t('jobs.priorities.low')}</SelectItem>
                            <SelectItem value="medium">{t('jobs.priorities.medium')}</SelectItem>
                            <SelectItem value="high">{t('jobs.priorities.high')}</SelectItem>
                            <SelectItem value="urgent">{t('jobs.priorities.urgent')}</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="gravure_color">{t('jobs.gravureColor')}</Label>
                    <Controller
                      name="gravure_color"
                      control={control}
                      render={({ field }) => <Input {...field} />}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="dispatch_deadline">Data-limite de despacho</Label>
                  <Controller
                    name="dispatch_deadline"
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        id="dispatch_deadline"
                        type="date"
                        value={field.value ?? ''}
                        aria-invalid={Boolean(errors.dispatch_deadline)}
                        className={errors.dispatch_deadline ? 'border-destructive' : ''}
                      />
                    )}
                  />
                  <p className="text-xs text-muted-foreground">Dia em que a OS precisa sair para a expedição. Opcional.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notes">{t('common.notes')}</Label>
                  <Controller
                    name="notes"
                    control={control}
                    render={({ field }) => <Textarea {...field} rows={3} />}
                  />
                </div>
              </form>
            ) : (
              <>
                {/* Client & Product */}
                <div className="p-4 rounded-xl bg-muted/30 border border-border/50">
                  <div className="flex items-start gap-4">
                    <div className="p-3 rounded-xl bg-indicator-info/20">
                      <Building className="h-6 w-6 text-indicator-info" />
                    </div>
                    <div className="flex-1">
                      <h2 className="text-lg font-semibold text-foreground">{jobView.client}</h2>
                      <p className="text-muted-foreground mt-1">{jobView.product}</p>
                    </div>
                  </div>
                </div>

                {/* Details Grid */}
                <JobInfoGrid job={jobView} machine={machine} />

                {/* Technique & Machine */}
                <div className="flex gap-4">
                  <div className="flex-1 p-4 rounded-xl border border-border/30" style={{ backgroundColor: `${technique?.color}10` }}>
                    <p className="text-xs text-muted-foreground mb-1">{t('jobs.technique')}</p>
                    <Badge
                      variant="outline"
                      className="text-sm"
                      style={{
                        backgroundColor: `${technique?.color}20`,
                        borderColor: `${technique?.color}50`,
                        color: technique?.color
                      }}
                    >
                      {technique?.name || t('common.notDefined')}
                    </Badge>
                  </div>
                  <div className="flex-1 p-4 rounded-xl bg-muted/20 border border-border/30">
                    <p className="text-xs text-muted-foreground mb-1">{t('jobs.machine')}</p>
                    <p className="text-sm font-medium text-foreground">
                      {machine ? `${machine.code} - ${machine.name}` : 'Não atribuída'}
                    </p>
                  </div>
                </div>

                {/* QR Code Section */}
                <div className="flex justify-center">
                  <JobQRCode
                    jobId={jobView.id}
                    orderNumber={jobView.order_number}
                    product={jobView.product}
                    client={jobView.client}
                    size={120}
                  />
                </div>

                {/* Notes */}
                {jobView.notes && (
                  <div className="p-4 rounded-xl bg-muted/20 border border-border/30">
                    <div className="flex items-center gap-2 mb-2">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">Observações</p>
                    </div>
                    <p className="text-sm text-foreground">{jobView.notes}</p>
                  </div>
                )}

                <Separator className="bg-border/50" />

                {/* Quick Actions */}
                <JobQuickActions job={jobView} handleAction={handleAction} semFinalizar={!onStatusChange} />
              </>
            )}
          </TabsContent>

          <TabsContent value="instructions">
            <JobTechnicalSheetLink jobId={jobView.id} techniqueId={jobView.technique_id} />
            <JobInstructionsTab techniqueId={jobView.technique_id} productCategoryId={jobView.product_category_id} />
          </TabsContent>

          <TabsContent value="quality">
            <JobQualityTab jobId={jobView.id} techniqueId={jobView.technique_id} machineId={jobView.machine_id} job={jobView} />
          </TabsContent>

          <TabsContent value="losses">
            <JobLossesTab jobId={jobView.id} />
          </TabsContent>

          <TabsContent value="photos" className="mt-4">
            <ScrollArea className="h-[450px] pr-4">
              <ProductionPhotos
                photos={jobView.production_photos}
                jobId={jobView.id}
              />
            </ScrollArea>
          </TabsContent>

          <TabsContent value="first-piece" className="mt-4">
            <FirstPieceApprovalTab jobId={jobView.id} />
          </TabsContent>

          <TabsContent value="costs">
            <JobCostsTab jobId={jobView.id} />
          </TabsContent>

          <TabsContent value="traceability">
            <JobTraceabilityTab jobId={jobView.id} />
          </TabsContent>

          <TabsContent value="history">
            <JobHistoryTab jobId={jobView.id} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>

      <Dialog open={isCancelOpen} onOpenChange={(open) => {
        setIsCancelOpen(open);
        if (!open) setCancelReason("");
      }}>
        <DialogContent className="max-w-md bg-card border-border/50">
          <DialogHeader>
            <DialogTitle>Cancelar OS {jobView.order_number}</DialogTitle>
            <DialogDescription>
              O motivo é obrigatório e fica registrado na OS. O cancelamento também põe as tarefas de
              embalagem deste pedido em espera e, enquanto elas ficarem assim, o envio não pode ser
              despachado. Reabrir a OS não tira as tarefas da espera: alguém precisa liberar cada uma.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="cancel-reason">Motivo do cancelamento</Label>
            <Textarea
              id="cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ex.: cliente desistiu do pedido"
              rows={3}
              aria-describedby="cancel-reason-counter"
              aria-invalid={isCancelReasonTooLong}
            />
            <p
              id="cancel-reason-counter"
              className={isCancelReasonTooLong ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
            >
              {trimmedCancelReason.length}/2000 caracteres
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => { setIsCancelOpen(false); setCancelReason(""); }}>
              Voltar
            </Button>
            <Button
              variant="destructive"
              onClick={handleCancelJob}
              disabled={!trimmedCancelReason || isCancelReasonTooLong || updateStatusMutation.isPending}
            >
              {updateStatusMutation.isPending ? 'Cancelando...' : 'Confirmar cancelamento'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function JobHistoryTab({ jobId }: { jobId: string }) {
  const [period, setPeriod] = useState<HistoryPeriodValue>({ preset: 'all' });
  const { data, isLoading, error } = useEntityAuditTrail('jobs', jobId, {
    fromDate: period.fromDate,
    toDate: period.toDate,
  });
  const { exportAuditTrail } = useDataExport('jobs');

  const handleExport = useCallback((format: 'csv' | 'pdf') => {
    exportAuditTrail({
      entityType: 'jobs',
      entityId: jobId,
      fromDate: period.fromDate,
      toDate: period.toDate,
    }, `auditoria_job_${jobId.slice(0, 8)}`, format);
  }, [jobId, period, exportAuditTrail]);

  return (
    <div className="mt-4">
      <HistoryPeriodFilter
        value={period}
        onChange={setPeriod}
        onExport={handleExport}
        resultCount={data?.length}
      />
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : error ? (
        <div className="text-sm text-destructive p-4 border border-destructive/30 rounded-md bg-destructive/10">
          Não foi possível carregar o histórico.
        </div>
      ) : !data || data.length === 0 ? (
        <div className="text-sm text-muted-foreground text-center py-12 border border-dashed rounded-xl">
          Nenhum registro encontrado no período selecionado.
        </div>
      ) : (
        <ScrollArea className="h-[420px] pr-4">
          <div className="space-y-3 pb-4">
            {data.map((entry) => (
              <AuditEntryCard key={entry.id} entry={entry} />
            ))}
          </div>
        </ScrollArea>
      )}
      <JobStatusAuditLegacy jobId={jobId} />
    </div>
  );
}
