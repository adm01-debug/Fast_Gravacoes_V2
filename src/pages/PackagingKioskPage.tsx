import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ArrowLeft, PlayCircle, CheckCircle2, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { usePackagingQueue } from '@/features/packaging/hooks/usePackagingQueue';
import { packagingService } from '@/features/packaging/services/packagingService';
import { SlaBadge } from '@/features/packaging/components/SlaBadge';
import { DelayReasonDialog } from '@/features/packaging/components/DelayReasonDialog';
import { usePackagingSettings, computeSla } from '@/features/packaging/hooks/usePackagingSettings';
import { usePackagingSlaOverrides } from '@/features/packaging/hooks/usePackagingSlaOverrides';
import { TASK_STATUS_LABELS, type DelayReasonForm, type PackagingTaskStatus } from '@/features/packaging/types/packaging.schema';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useKioskClaim } from '@/hooks/useKioskClaim';
import { useOperationGuard } from '@/hooks/use-operation-guard';

const ACTIVE_STATUSES: PackagingTaskStatus[] = ['pending', 'in_triage', 'packaging'];

export default function PackagingKioskPage() {
  const { data: tasks = [], isLoading, error, refetch } = usePackagingQueue(ACTIVE_STATUSES);
  const { data: settings } = usePackagingSettings();
  const { data: slaOverrides } = usePackagingSlaOverrides();
  const [busyId, setBusyId] = useState<string | null>(null);
  // R2.2 (RN): liberar para envio com o SLA vencido exige motivo, igual a tela
  // de detalhe. Sem isso o quiosque era uma porta dos fundos: o operador
  // despachava atrasado e o relatorio de atraso nunca sabia por que.
  const [delayTask, setDelayTask] = useState<{ id: string; slaLabel: string } | null>(null);
  const claim = useKioskClaim('packaging');
  // A.18.136: marcar a tarefa grava no banco; sair no meio deixava a fila
  // desatualizada e o operador sem saber se a acao valeu.
  useOperationGuard(busyId !== null, 'Aguarde a gravação da tarefa terminar para sair.');

  // A.18b.60: o rodape do quiosque mostrava `new Date()` no render. A tela
  // quase nao re-renderiza, entao o relogio congelava no horario em que a
  // bancada abriu. Um tique de 30s mantem data e hora corretas.
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const tique = setInterval(() => setAgora(new Date()), 30_000);
    return () => clearInterval(tique);
  }, []);

  const sorted = useMemo(
    () => [...tasks].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()),
    [tasks],
  );

  async function advance(
    id: string,
    next: PackagingTaskStatus,
    label: string,
    extra?: { delay_reason?: string; delay_category?: string; was_overdue?: boolean },
  ) {
    if (claim.isClaimedByOthers) {
      toast.error('Esta bancada já está aberta em outra aba. Clique em Assumir aqui.');
      return;
    }
    setBusyId(id);
    try {
      await packagingService.updateStatus(id, next, extra);
      toast.success(`Tarefa marcada como ${label}`);
      await refetch();
    } catch {
      toast.error('Não foi possível atualizar. Tente novamente.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {claim.isClaimedByOthers && (
        <div className="sticky top-0 z-30 bg-amber-500 text-amber-950 px-4 py-2 flex flex-wrap items-center justify-center gap-3 text-sm font-bold shadow-lg">
          <AlertTriangle className="h-4 w-4" />
          <span>
            Esta bancada já está aberta em outra aba{claim.owner?.userName ? ` (por ${claim.owner.userName})` : ''}.
            Registrar a mesma tarefa em duas abas duplica o despacho.
          </span>
          <Button size="sm" variant="secondary" className="h-8" onClick={claim.assume}>
            Assumir aqui
          </Button>
        </div>
      )}
      <header className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b">
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Package className="h-8 w-8 text-primary" />
            <div>
              <h1 className="text-2xl font-bold leading-tight">Manuseio e Embalagem</h1>
              <p className="text-sm text-muted-foreground">Modo Kiosk · {format(agora, "EEEE, dd 'de' MMMM 'às' HH:mm", { locale: ptBR })}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-base py-2 px-3">
              {sorted.length} ativa(s)
            </Badge>
            <Button asChild variant="outline" size="lg" className="h-14 text-base">
              <Link to="/packaging">
                <ArrowLeft className="h-5 w-5 mr-2" />
                Sair do Kiosk
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="p-6">
        {isLoading ? (
          /* A.18.80: esqueleto com a forma dos cartoes da fila, igual ao quiosque de producao. */
          <div role="status" aria-busy="true" aria-label="Carregando fila de embalagem">
            <span className="sr-only">Carregando fila…</span>
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <li key={i} className="rounded-xl border-2 border-border bg-card p-5 shadow-sm space-y-3">
                  <div className="h-3 w-16 bg-muted animate-pulse rounded" />
                  <div className="h-7 w-40 bg-muted animate-pulse rounded" />
                  <div className="h-4 w-3/4 bg-muted animate-pulse rounded" />
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-14 bg-muted animate-pulse rounded-md" />
                    <div className="h-14 bg-muted animate-pulse rounded-md" />
                  </div>
                  <div className="h-16 w-full bg-muted animate-pulse rounded-lg" />
                  <div className="h-14 w-full bg-muted animate-pulse rounded-lg" />
                </li>
              ))}
            </ul>
          </div>
        ) : error ? (
          /* Etapa 294: sem este ramo, a falha de leitura caia no "Fila zerada"
             com o visto verde — no chao de fabrica o operador lia "nao tem nada
             para fazer" quando na verdade a consulta falhou. */
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <AlertTriangle className="h-16 w-16 text-destructive mb-4" />
            <h2 className="text-2xl font-semibold text-destructive">Não foi possível carregar a fila</h2>
            <p className="text-muted-foreground mt-2 text-lg">
              Esta tela não está mostrando a fila real. Não é fila zerada: a leitura falhou.
            </p>
            <Button size="lg" variant="outline" className="mt-6" onClick={() => refetch()}>
              <RefreshCw className="h-5 w-5 mr-2" />
              Tentar novamente
            </Button>
          </div>
        ) : sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <CheckCircle2 className="h-16 w-16 text-emerald-500 mb-4" />
            <h2 className="text-2xl font-semibold">Fila zerada</h2>
            <p className="text-muted-foreground mt-2 text-lg">Nenhuma tarefa aguardando triagem ou embalagem.</p>
            {/* A.18.81: vazio diz o que fazer agora, nao so que nao ha nada */}
            <p className="text-sm text-muted-foreground mt-1">Esta tela se atualiza sozinha assim que uma OS concluir a produção.</p>
            <Button size="lg" variant="outline" className="mt-6" onClick={() => refetch()}>
              <RefreshCw className="h-5 w-5 mr-2" />
              Verificar agora
            </Button>
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sorted.map((task) => {
              const job = task.jobs;
              const isBusy = busyId === task.id;
              const sla = settings
                ? computeSla(
                    { status: task.status, created_at: task.created_at, started_at: task.started_at, completed_at: task.completed_at ?? null, jobs: task.jobs },
                    settings,
                    slaOverrides,
                  )
                : null;
              const nextAction: { status: PackagingTaskStatus; label: string; Icon: typeof PlayCircle } =
                task.status === 'pending'
                  ? { status: 'in_triage', label: 'Iniciar triagem', Icon: PlayCircle }
                  : task.status === 'in_triage'
                    ? { status: 'packaging', label: 'Iniciar embalagem', Icon: Package }
                    : { status: 'ready_to_ship', label: 'Pronto para envio', Icon: CheckCircle2 };
              return (
                <li key={task.id} className="rounded-xl border-2 border-border bg-card p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Pedido</p>
                      <p className="text-2xl font-bold truncate">{job?.order_number ?? '—'}</p>
                      <p className="text-base text-muted-foreground truncate">{job?.client ?? '—'}</p>
                    </div>
                    {sla && <SlaBadge sla={sla} />}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-md bg-muted/40 px-3 py-2">
                      <p className="text-xs text-muted-foreground">Quantidade</p>
                      <p className="text-lg font-semibold">{task.received_quantity ?? 0}</p>
                    </div>
                    <div className="rounded-md bg-muted/40 px-3 py-2">
                      <p className="text-xs text-muted-foreground">Etapa</p>
                      <p className="text-lg font-semibold">{TASK_STATUS_LABELS[task.status] ?? task.status}</p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-2">
                    <Button
                      size="lg"
                      className="h-16 text-lg"
                      disabled={isBusy}
                      onClick={() => {
                        if (nextAction.status === 'ready_to_ship' && sla?.level === 'overdue') {
                          setDelayTask({
                            id: task.id,
                            slaLabel: `Elapsed ${sla.elapsedHours}h / SLA ${sla.slaHours}h.`,
                          });
                          return;
                        }
                        advance(task.id, nextAction.status, nextAction.label);
                      }}
                    >
                      {isBusy ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : (
                        <>
                          <nextAction.Icon className="h-6 w-6 mr-2" />
                          {nextAction.label}
                        </>
                      )}
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      size="lg"
                      className="h-14 text-base"
                    >
                      <Link to={`/packaging?task=${task.id}`}>
                        <AlertTriangle className="h-5 w-5 mr-2 text-amber-500" />
                        Registrar defeito
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <DelayReasonDialog
        open={!!delayTask}
        onOpenChange={(open) => { if (!open) setDelayTask(null); }}
        slaLabel={delayTask?.slaLabel ?? ''}
        submitting={!!delayTask && busyId === delayTask.id}
        onConfirm={async (values: DelayReasonForm) => {
          if (!delayTask) return;
          await advance(delayTask.id, 'ready_to_ship', 'Pronto para envio', {
            delay_reason: values.delay_reason,
            delay_category: values.delay_category,
            was_overdue: true,
          });
          setDelayTask(null);
        }}
      />
    </div>
  );
}
