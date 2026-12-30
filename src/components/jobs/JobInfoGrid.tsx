import { InfoRow } from "./JobInfoRow";
import { parseDateOnly } from "@/lib/dateUtils";
import { Calendar, CalendarClock, Clock, User, Package, Palette, Building, Undo2, AlertTriangle, Repeat, PackageX } from "lucide-react";
import { DbJob, DbMachine } from "@/features/jobs";
import { useJobReworkChain, parseReworkReason } from "@/features/jobs/hooks/useJobReworkChain";
import { useTranslation } from "react-i18next";

interface JobInfoGridProps {
  job: DbJob;
  machine?: DbMachine;
}

export function JobInfoGrid({ job, machine }: JobInfoGridProps) {
  const { t } = useTranslation();
  const {
    isRework,
    parentJob,
    reason,
    reworkJobs,
    isLoadingParent,
    isLoadingReworkJobs,
    isParentError,
    isReworkJobsError,
  } = useJobReworkChain(job);

  // Defeito, severidade e obs vêm concatenados em `rework_reason`. Motivo escrito
  // sem esses rótulos é mostrado cru, para não sumir com o texto de quem escreveu.
  const reasonText = reason
    ? [
        reason.defectType && `Defeito: ${reason.defectType}`,
        reason.severity && `Severidade: ${reason.severity}`,
        reason.notes && `Obs: ${reason.notes}`,
      ].filter(Boolean).join(' · ') || reason.raw
    : 'Motivo não informado';

  // `loss_category` chega em texto livre pelo ERP (erp-api) e só existe na OS
  // que teve perda classificada; sem valor o bloco some, em vez de mostrar
  // rótulo vazio para quem abre a OS.
  const lossCategory = job.loss_category?.trim();

  const parentValue = isLoadingParent
    ? 'Carregando OS de origem...'
    : isParentError
      ? 'Não foi possível carregar a OS de origem'
      : parentJob
        ? parentJob.order_number
        : 'OS de origem não encontrada';

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="space-y-1 p-4 rounded-xl bg-muted/20 border border-border/30">
        <InfoRow
          icon={Building}
          label={t('jobs.client')}
          value={job.client}
          color="bg-primary/20"
        />
        <InfoRow
          icon={Package}
          label={t('jobs.product')}
          value={job.product}
          color="bg-accent/20"
        />
        <InfoRow
          icon={Palette}
          label={t('jobs.gravureColor')}
          value={job.gravure_color || t('common.notDefined')}
          color="bg-indicator-warning/20"
        />
        <InfoRow
          icon={Clock}
          label={t('jobs.estimatedDuration')}
          value={`${job.estimated_duration} ${t('common.minutes')}`}
          color="bg-priority-high/20"
        />
      </div>

      <div className="space-y-1 p-4 rounded-xl bg-muted/20 border border-border/30">
        <InfoRow
          icon={Calendar}
          label={t('jobs.scheduledDate')}
          value={job.scheduled_date ? (parseDateOnly(job.scheduled_date)?.toLocaleDateString('pt-BR') ?? '-') : t('common.notScheduled')}
          color="bg-indicator-info/20"
        />
        <InfoRow
          icon={CalendarClock}
          label="Data-limite de despacho"
          value={job.dispatch_deadline ? (parseDateOnly(job.dispatch_deadline)?.toLocaleDateString('pt-BR') ?? '-') : t('common.notDefined')}
          color="bg-indicator-danger/20"
        />
        <InfoRow
          icon={Clock}
          label={t('common.time')}
          value={job.start_time && job.end_time ? `${job.start_time} - ${job.end_time}` : t('common.notDefined')}
          color="bg-indicator-warning/20"
        />
        <InfoRow
          icon={User}
          label={t('jobs.machine')}
          value={machine ? `${machine.code} - ${machine.name}` : t('common.notAssigned')}
          color="bg-accent-pink/20"
        />
      </div>

      {lossCategory && (
        <div className="md:col-span-2 space-y-1 p-4 rounded-xl bg-muted/20 border border-border/30">
          <InfoRow
            icon={PackageX}
            label="Motivo da perda"
            value={lossCategory}
            color="bg-indicator-danger/20"
          />
        </div>
      )}

      {(isRework || isReworkJobsError || reworkJobs.length > 0) && (
        <div className="md:col-span-2 space-y-1 p-4 rounded-xl bg-muted/20 border border-border/30">
          {isRework && (
            <>
              <InfoRow
                icon={Undo2}
                label="Retrabalho da OS"
                value={parentValue}
                color="bg-priority-urgent/20"
              />
              <InfoRow
                icon={AlertTriangle}
                label="Defeito que gerou o retrabalho"
                value={reasonText}
                color="bg-indicator-danger/20"
              />
            </>
          )}

          {isReworkJobsError ? (
            <p className="text-xs text-muted-foreground py-2">Não foi possível carregar os retrabalhos desta OS</p>
          ) : isLoadingReworkJobs ? (
            <p className="text-xs text-muted-foreground py-2">Carregando retrabalhos desta OS...</p>
          ) : reworkJobs.length > 0 ? (
            <div className="flex items-start gap-3 py-2">
              <div className="p-2 rounded-lg bg-indicator-warning/20">
                <Repeat className="h-4 w-4 text-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-xs text-muted-foreground">Retrabalhos gerados ({reworkJobs.length})</p>
                <ul className="space-y-0.5">
                  {reworkJobs.map((rework) => {
                    const defectType = parseReworkReason(rework.rework_reason)?.defectType;
                    return (
                      <li key={rework.id} className="text-sm font-medium text-foreground">
                        {rework.order_number} · {t(`jobs.statuses.${rework.status}`)}
                        {defectType && (
                          <span className="font-normal text-muted-foreground"> · {defectType}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
