import { memo, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { StatusBadge } from '@/components/ui/status-badge';
import { useOperatorDashboardData } from '@/features/production';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { JobStatus } from '@/types/scheduling';
import { DbJob, DbTechnique, DbMachine, jobsService, useJobNavigation } from '@/features/jobs';
import { JobDetailsModal } from '@/components/jobs/JobDetailsModal';
import { useHighlightAfterClose } from '@/hooks/use-highlight-after-close';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useOverflowing } from '@/hooks/use-overflowing';

interface JobRowProps {
  job: DbJob;
  technique: DbTechnique | undefined;
  machine: DbMachine | undefined;
  onClick: () => void;
  isLoading?: boolean;
}

const JobRow = memo(function JobRow({ job, technique, machine, onClick, isLoading }: JobRowProps) {
  return (
    <TableRow
      data-focus-id={job.id}
      className={`border-border/20 hover:bg-secondary/50 transition-all hover:-translate-x-0.5 cursor-pointer ${isLoading ? 'opacity-60 pointer-events-none animate-pulse' : ''}`}
      onClick={onClick}
    >
      <TableCell className="font-mono text-sm font-medium text-primary">
        {job.order_number}
      </TableCell>
      <TableCell className="font-medium max-w-[150px] truncate">
        {job.client}
      </TableCell>
      <TableCell className="max-w-[150px] truncate text-muted-foreground hidden sm:table-cell">
        {job.product}
      </TableCell>
      <TableCell className="text-center">
        <Badge variant="secondary" className="font-mono bg-secondary/80">
          {job.quantity.toLocaleString('pt-BR')}
        </Badge>
      </TableCell>
      <TableCell>
        <span className="text-sm">{technique?.short_name}</span>
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <Badge variant="outline" className="font-mono text-xs border-border/50">
          {machine?.code || 'N/A'}
        </Badge>
      </TableCell>
      <TableCell className="text-sm text-muted-foreground hidden md:table-cell">
        {job.start_time && job.end_time ? `${job.start_time} - ${job.end_time}` : 'N/A'}
      </TableCell>
      <TableCell>
        <StatusBadge status={job.status as JobStatus} size="sm" />
      </TableCell>
    </TableRow>
  );
});
JobRow.displayName = 'JobRow';

function RecentJobsTableComponent() {
  const { t } = useTranslation();
  const { jobs, isLoading, getTechniqueById, getMachineById, refetchAll } = useOperatorDashboardData();
  const [selectedJob, setSelectedJob] = useState<DbJob | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  // A.18.138: fechar o detalhe devolve o foco e destaca a linha de origem.
  useHighlightAfterClose(isModalOpen, selectedJob?.id);
  const [loadingJobId, setLoadingJobId] = useState<string | null>(null);
  // A tabela tem largura minima de 700px: em telas estreitas quem rola e o
  // CardContent, que precisa virar parada de Tab so quando houver transbordo.
  const { ref: scrollRef, overflowing } = useOverflowing<HTMLDivElement>();

  const recentJobs = useMemo(() => jobs.slice(0, 10), [jobs]);

  const handleJobClick = (job: DbJob) => {
    setLoadingJobId(job.id);
    setTimeout(() => {
      setSelectedJob(job);
      setIsModalOpen(true);
      setLoadingJobId(null);
    }, 100);
  };

  // A.18.137: anterior/proximo percorrem as OS exibidas na tabela.
  const jobNavigation = useJobNavigation(recentJobs, selectedJob, (job: DbJob) => {
    setSelectedJob(job);
  });

  // Etapa 283 — a troca de status da tabela gravava direto em `jobs`, sem passar
  // por `assertTransition` nem carimbar operador/Bitrix24. Agora usa o mesmo
  // caminho do Kanban e das acoes rapidas.
  const handleStatusChange = async (jobId: string, newStatus: DbJob['status']) => {
    try {
      const motivo = newStatus === 'cancelled'
        ? window.prompt(t('jobs.cancelReasonPrompt', { defaultValue: 'Motivo do cancelamento:' })) ?? ''
        : undefined;
      if (newStatus === 'cancelled' && !motivo?.trim()) return;

      await jobsService.updateStatus(jobId, newStatus as JobStatus, motivo);

      // Traduzir aqui: com o codigo cru (production), o usuario lia o status
      // em ingles tecnico mesmo com o app em portugues.
      const statusLabel = t(`jobs.statuses.${newStatus}`, { defaultValue: newStatus });
      toast.success(t('jobs.statusUpdated', { status: statusLabel }));
      refetchAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('common.error'));
    }
  };

  if (isLoading) {
    return (
      <Card className="col-span-3 glass-card">
        <CardHeader className="pb-2">
          <Skeleton className="h-6 w-32" />
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="col-span-3 glass-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-title gradient-text">{t('dashboard.recentJobs', 'Jobs Recentes')}</CardTitle>
        </CardHeader>
        <CardContent
          ref={scrollRef}
          tabIndex={overflowing ? 0 : undefined}
          className="overflow-x-auto"
        >
          <div className="min-w-[700px]">
            <Table caption="Ordens de servico recentes">
              <TableHeader>
                <TableRow className="border-border/30 hover:bg-transparent">
                  <TableHead className="w-[100px] text-muted-foreground">{t('jobs.orderNumber', 'OS')}</TableHead>
                  <TableHead className="text-muted-foreground">{t('jobs.client', 'Cliente')}</TableHead>
                  <TableHead className="text-muted-foreground hidden sm:table-cell">{t('jobs.product', 'Produto')}</TableHead>
                  <TableHead className="text-center text-muted-foreground">{t('jobs.quantity', 'Qtd')}</TableHead>
                  <TableHead className="text-muted-foreground">{t('jobs.technique', 'Técnica')}</TableHead>
                  <TableHead className="text-muted-foreground hidden lg:table-cell">{t('jobs.machine', 'Máquina')}</TableHead>
                  <TableHead className="text-muted-foreground hidden md:table-cell">{t('common.time', 'Horário')}</TableHead>
                  <TableHead className="text-muted-foreground">{t('common.status', 'Status')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentJobs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                      {t('jobs.noJobsFound', 'Nenhum job encontrado')}
                    </TableCell>
                  </TableRow>
                ) : (
                  recentJobs.map((job) => (
                    <JobRow
                      key={job.id}
                      job={job}
                      technique={getTechniqueById(job.technique_id)}
                      machine={getMachineById(job.machine_id)}
                      onClick={() => handleJobClick(job)}
                      isLoading={loadingJobId === job.id}
                    />
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <JobDetailsModal
        job={selectedJob}
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        onStatusChange={handleStatusChange}
        {...jobNavigation}
      />
    </>
  );
}

export const RecentJobsTable = memo(RecentJobsTableComponent);
RecentJobsTable.displayName = 'RecentJobsTable';
