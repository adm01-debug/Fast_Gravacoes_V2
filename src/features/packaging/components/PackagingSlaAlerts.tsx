import { AlertTriangle as AlertIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePackagingSettings, computeSla } from '../hooks/usePackagingSettings';
import { usePackagingSlaOverrides, resolveEffectiveSlaSettings } from '../hooks/usePackagingSlaOverrides';
import { usePackagingSlaServer } from '../hooks/usePackagingSlaServer';
import type { PackagingTaskWithJob } from '../services/packagingService';

interface Props {
  tasks: PackagingTaskWithJob[];
  onOpen: (id: string) => void;
}

export function PackagingSlaAlerts({ tasks, onOpen }: Props) {
  const { data: settings } = usePackagingSettings();
  const { data: overrides } = usePackagingSlaOverrides();

  // Pré-seleção local (barata) e confirmação no banco: o relógio do navegador
  // pode estar errado, e o do servidor é o que vale. Sem resposta do servidor
  // (erro ou carregando), vale o cálculo local.
  const candidatas = settings
    ? tasks
        .map(t => ({ task: t, sla: computeSla(t, settings, overrides) }))
        .filter(x => x.sla.level === 'overdue' || x.sla.level === 'warning')
    : [];
  const { data: noServidor } = usePackagingSlaServer(
    candidatas.map(({ task }) => ({
      id: task.id,
      task,
      settings:
        overrides && overrides.length > 0 && task.jobs && settings
          ? resolveEffectiveSlaSettings(task.jobs, settings, overrides).settings
          : (settings as NonNullable<typeof settings>),
    })),
  );
  if (!settings) return null;

  const flagged = candidatas
    .map(({ task, sla }) => {
      const srv = noServidor?.get(task.id);
      if (!srv) return { task, sla };
      // O texto do botão acompanha o nível/horas do servidor, não o do navegador.
      const label =
        srv.level === 'overdue'
          ? `Atrasado ${Math.max(0, srv.elapsedHours - srv.slaHours).toFixed(1)}h`
          : `${Math.round(srv.progressPct)}% do SLA`;
      return { task, sla: { ...sla, level: srv.level, progressPct: srv.progressPct, label } };
    })
    .filter(x => x.sla.level === 'overdue' || x.sla.level === 'warning')
    .sort((a, b) => b.sla.progressPct - a.sla.progressPct);

  if (flagged.length === 0) return null;

  const overdue = flagged.filter(f => f.sla.level === 'overdue').length;
  const warning = flagged.length - overdue;

  return (
    <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
      <div className="flex items-center gap-2 text-amber-200 text-sm font-medium">
        <AlertIcon className="w-4 h-4" />
        <span>
          SLA: {overdue > 0 && <strong className="text-destructive">{overdue} atrasada(s)</strong>}
          {overdue > 0 && warning > 0 && ' · '}
          {warning > 0 && <span>{warning} próxima(s) do limite</span>}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {flagged.slice(0, 6).map(({ task, sla }) => (
          <Button
            key={task.id}
            size="sm"
            variant="outline"
            className={sla.level === 'overdue' ? 'border-destructive/60 text-destructive' : 'border-amber-500/50 text-amber-300'}
            onClick={() => onOpen(task.id)}
          >
            {task.jobs?.order_number ?? task.id.slice(0, 6)} · {sla.label}
          </Button>
        ))}
        {flagged.length > 6 && (
          <span className="text-xs text-muted-foreground self-center">+{flagged.length - 6} outras</span>
        )}
      </div>
    </div>
  );
}
