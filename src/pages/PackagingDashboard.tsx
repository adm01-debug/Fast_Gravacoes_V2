import { sanitizeCsvCell } from '@/lib/csvSafety';
import { formatDateOnly } from '@/lib/dateUtils';
import { formatarNumero } from '@/lib/format';
import { useState, useMemo } from 'react';
import { useTabDefault } from '@/hooks/use-tab-default';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePackagingQueue } from '@/features/packaging/hooks/usePackagingQueue';
import type { PackagingTaskStatus } from '@/features/packaging/types/packaging.schema';
import { usePackagingSettings, computeSla } from '@/features/packaging/hooks/usePackagingSettings';
import { usePackagingSlaOverrides } from '@/features/packaging/hooks/usePackagingSlaOverrides';
import { PackagingQueueList } from '@/features/packaging/components/PackagingQueueList';
import { PackagingStatsCards } from '@/features/packaging/components/PackagingStatsCards';
import { PackagingTaskDetail } from '@/features/packaging/components/PackagingTaskDetail';
import { PackagingQualityDashboard } from '@/features/packaging/components/PackagingQualityDashboard';
import { PackagingThroughputTable } from '@/features/packaging/components/PackagingThroughputTable';
import { PackagingSlaAlerts } from '@/features/packaging/components/PackagingSlaAlerts';
import { PackagingSlaOverridesManager } from '@/features/packaging/components/PackagingSlaOverridesManager';
import { PackagingGeneralSettingsCard } from '@/features/packaging/components/PackagingGeneralSettingsCard';
import { PackagingLeaderboard } from '@/features/packaging/components/PackagingLeaderboard';
import { fetchPackagingManifest } from '@/features/packaging/hooks/usePackagingManifest';
import { Package as PackageIcon, Monitor, TimerOff as OverdueIcon, Download as DownloadIcon, Users as UsersIcon, User as UserIcon, Search as SearchIcon, X as XIcon, FileText as FileTextIcon, Printer as PrinterIcon, RotateCcw as RotateCcwIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Toggle } from '@/components/ui/toggle';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { BulkReassignDialog } from '@/features/packaging/components/BulkReassignDialog';
import { useAuth, useRBAC } from '@/features/auth';
import { useDebounce } from '@/hooks/useDebounce';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { MainLayout } from '@/components/layout/MainLayout';
import { EmptyState } from '@/components/ui/empty-state';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import { packagingService, PACKAGING_QUEUE_LIMIT } from '@/features/packaging/services/packagingService';
import { usePageTitle } from '@/hooks/usePageTitle';


// Status que a fila de embalagem ainda tem de resolver. `ready_to_ship` fica
// fora: e historico e so entra na tela o que foi concluido hoje.
const FILA_STATUS_ABERTOS: PackagingTaskStatus[] = ['pending', 'in_triage', 'packaging', 'on_hold'];

export default function PackagingDashboard() {
  // A.18.46 (onda 2): a aba aberta fica em ?tab= para o link abrir direto nela.
  const { propriedadesAbas } = useTabDefault('pending', ['pending', 'in-progress', 'triage', 'done', 'quality', 'settings']);
  usePageTitle("Manuseio e Embalagem — Fast Gravações", { "description": "Fila do setor de manuseio e embalagem: triagem de defeitos, registro de embalagem e liberação para expedição." });
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [overdueOnly, setOverdueOnly] = useLocalStorage<boolean>('packaging.filter.overdueOnly', false);
  const [mineOnly, setMineOnly] = useLocalStorage<boolean>('packaging.filter.mineOnly', false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useLocalStorage<string>('packaging.filter.search', '');
  const debouncedSearch = useDebounce(searchTerm, 250);
  const { user } = useAuth();
  const { isManager, isCoordinator } = useRBAC();
  // O painel de qualidade agrega defeitos de todos os pedidos; a RLS entrega ao
  // operador só as tarefas dele, então o número sairia pela metade. Mostra só
  // para quem vê a fila inteira.
  const showQuality = isManager || isCoordinator;
  // A.7.3: a fila so puxa do servidor as tarefas que estao na tela. Antes vinha
  // so as 1.000 mais recentes de qualquer status: com o tempo, as concluidas
  // empurravam as pendentes para fora do teto e elas sumiam da tela.
  const { data: queueTasks, isLoading, error: queueError, refetch: refetchQueue } = usePackagingQueue(
    FILA_STATUS_ABERTOS,
  );
  const hoje = formatDateOnly(new Date());
  // As concluidas sao filtradas no servidor desde a meia-noite local: sem isso,
  // 1.000 concluidas antigas ocupam o teto e escondem as de hoje.
  const inicioDeHoje = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }, [hoje]); // eslint-disable-line react-hooks/exhaustive-deps -- recalcula quando o dia vira
  const { data: concluidasHoje } = usePackagingQueue('ready_to_ship', { completedSince: inicioDeHoje });
  const allTasks = useMemo(() => {
    const abertas = queueTasks ?? [];
    const concluidas = (concluidasHoje ?? []).filter(
      (t) => !!t.completed_at && formatDateOnly(new Date(t.completed_at)) === hoje,
    );
    const vistos = new Set(abertas.map((t) => t.id));
    return [...abertas, ...concluidas.filter((t) => !vistos.has(t.id))];
  }, [queueTasks, concluidasHoje, hoje]);
  const { data: settings, error: settingsError, refetch: refetchSettings } = usePackagingSettings();
  const { data: slaOverrides, error: overridesError, refetch: refetchOverrides } = usePackagingSlaOverrides();

  const overdueTasks = useMemo(() => {
    if (!settings || !allTasks) return [];
    return allTasks.filter(t => computeSla(t, settings, slaOverrides).level === 'overdue');
  }, [allTasks, settings, slaOverrides]);
  const overdueCount = overdueTasks.length;

  const mineCount = useMemo(() => {
    if (!user || !allTasks) return 0;
    return allTasks.filter(t => t.assigned_to === user.id).length;
  }, [allTasks, user]);

  const filteredTasks = useMemo(() => {
    let list = allTasks ?? [];
    if (mineOnly && user) list = list.filter(t => t.assigned_to === user.id);
    if (overdueOnly && settings) list = list.filter(t => computeSla(t, settings, slaOverrides).level === 'overdue');
    const term = debouncedSearch.trim().toLowerCase();
    if (term) {
      list = list.filter(t => {
        const j = t.jobs;
        return (
          (j?.order_number ?? '').toLowerCase().includes(term) ||
          (j?.client ?? '').toLowerCase().includes(term) ||
          (j?.product ?? '').toLowerCase().includes(term)
        );
      });
    }
    return list;
  }, [allTasks, overdueOnly, mineOnly, settings, slaOverrides, user, debouncedSearch]);

  const grouped = useMemo(() => {
    const list = filteredTasks;
    const today = formatDateOnly(new Date());
    return {
      pending: list.filter(t => t.status === 'pending'),
      inProgress: list.filter(t => t.status === 'in_triage' || t.status === 'packaging' || t.status === 'on_hold'),
      triage: list.filter(t => t.status === 'in_triage'),
      completedToday: list.filter(t => t.status === 'ready_to_ship' && !!t.completed_at && formatDateOnly(new Date(t.completed_at)) === today),
    };
  }, [filteredTasks]);

  const completedTodayAll = useMemo(() => {
    const today = formatDateOnly(new Date());
    return (allTasks ?? []).filter(t => t.status === 'ready_to_ship' && !!t.completed_at && formatDateOnly(new Date(t.completed_at)) === today);
  }, [allTasks]);

  // Etapa 167/294: falha de leitura deixava a fila vazia, igual a "nada para embalar",
  // e o prazo (SLA) era calculado sem as excecoes cadastradas.
  if (queueError || settingsError || overridesError) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-6">
          <EmptyState
            variant="error"
            title="Não foi possível carregar a fila de embalagem"
            description="A leitura da fila, das configurações de prazo ou das exceções falhou, então esta tela não mostra o que realmente está pendente. Nada foi alterado: tente novamente para recarregar."
            action={{
              label: "Tentar novamente",
              onClick: () => { void refetchQueue(); void refetchSettings(); void refetchOverrides(); },
              icon: <RotateCcwIcon className="h-4 w-4" />,
            }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-6 space-y-6">
        <div className="flex items-center gap-3">
          <PackageIcon className="w-6 h-6 text-primary" />
          <div className="flex-1">
            <h1 className="text-2xl font-bold">Manuseio e Embalagem</h1>
            <p className="text-sm text-muted-foreground">
              Triagem final, embalagem e liberação para expedição.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link to="/packaging/kiosk">
              <Monitor className="h-4 w-4 mr-2" />
              Modo Kiosk
            </Link>
          </Button>
        </div>

        {packagingService.isQueueTruncated(allTasks) && (
          <Alert variant="destructive" role="status">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Fila parcial</AlertTitle>
            <AlertDescription>
              Esta tela mostra as {PACKAGING_QUEUE_LIMIT} tarefas de embalagem mais recentes. Existem
              mais na fila — conclua ou filtre as pendentes para ver o restante.
            </AlertDescription>
          </Alert>
        )}

        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="relative w-full sm:w-72">
            <SearchIcon className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por pedido, cliente ou produto…"
              aria-label="Buscar tarefas"
              className="pl-8 pr-8 h-9"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar busca"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <XIcon className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex items-center flex-wrap gap-2">
          <Toggle
            pressed={mineOnly}
            onPressedChange={setMineOnly}
            aria-label="Filtrar somente minhas tarefas"
            variant="outline"
            size="sm"
            disabled={!user}
          >
            <UserIcon className="h-4 w-4 mr-2" />
            Minhas tarefas
            {mineCount > 0 && (
              <Badge variant="secondary" className="ml-2">{mineCount}</Badge>
            )}
          </Toggle>
          <Toggle
            pressed={overdueOnly}
            onPressedChange={setOverdueOnly}
            aria-label="Filtrar somente SLA vencido"
            variant="outline"
            size="sm"
          >
            <OverdueIcon className="h-4 w-4 mr-2" />
            Somente SLA vencido
            {overdueCount > 0 && (
              <Badge variant="destructive" className="ml-2">{overdueCount}</Badge>
            )}
          </Toggle>
          <Button
            variant="outline"
            size="sm"
            className="ml-2"
            disabled={!settings || !allTasks || overdueCount === 0}
            onClick={() => {
              if (!settings || !allTasks) return;
              const rows = allTasks.filter(t => computeSla(t, settings, slaOverrides).level === 'overdue');
              if (rows.length === 0) {
                toast.info('Nenhuma tarefa com SLA vencido para exportar.');
                return;
              }
              const headers = [
                'task_id','pedido','cliente','produto','status','recebidas',
                'atribuido_a','criado_em','iniciado_em','horas_decorridas','sla_horas','atraso_horas'
              ];
              const escape = (v: unknown) => {
                const s = v === null || v === undefined ? '' : String(v);
                return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
              };
              const lines = [headers.join(';')];
              for (const t of rows) {
                const sla = computeSla(t, settings, slaOverrides);
                lines.push([
                  t.id,
                  t.jobs?.order_number ?? '',
                  t.jobs?.client ?? '',
                  t.jobs?.product ?? '',
                  t.status,
                  t.received_quantity ?? 0,
                  t.assigned_to ?? '',
                  t.created_at,
                  t.started_at ?? '',
                  formatarNumero(sla.elapsedHours, 2),
                  formatarNumero(sla.slaHours, 2),
                  formatarNumero(Math.max(0, sla.elapsedHours - sla.slaHours), 2),
                ].map(escape).join(';'));
              }
              const csv = '\uFEFF' + lines.join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `packaging-sla-vencido-${new Date().toISOString().slice(0, 10)}.csv`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
              toast.success(`Exportadas ${rows.length} tarefa(s) com SLA vencido.`);
            }}
          >
            <DownloadIcon className="h-4 w-4 mr-2" />
            Exportar SLA vencido
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="ml-2"
            disabled={overdueCount === 0}
            onClick={() => setReassignOpen(true)}
          >
            <UsersIcon className="h-4 w-4 mr-2" />
            Reatribuir SLA vencido
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="ml-2"
            onClick={() => {
              toast.info('Nenhuma impressora térmica integrada. As etiquetas de lote podem ser impressas pelo navegador no card do item de inventário.');
            }}
          >
            <PrinterIcon className="h-4 w-4 mr-2" />
            Impressoras
          </Button>
          </div>
        </div>

        <PackagingStatsCards tasks={allTasks ?? []} />
        <PackagingSlaAlerts tasks={allTasks ?? []} onOpen={setOpenTaskId} />

        <Tabs {...propriedadesAbas}>
          <TabsList className="grid grid-cols-2 md:grid-cols-6 w-full">
            <TabsTrigger value="pending">Fila ({grouped.pending.length})</TabsTrigger>
            <TabsTrigger value="in-progress">Em andamento ({grouped.inProgress.length})</TabsTrigger>
            <TabsTrigger value="triage">Triagem ({grouped.triage.length})</TabsTrigger>
            <TabsTrigger value="done">Concluídos hoje ({grouped.completedToday.length})</TabsTrigger>
            {showQuality && <TabsTrigger value="quality">Qualidade</TabsTrigger>}
            <TabsTrigger value="settings">Regras</TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="mt-4">
            <PackagingQueueList
              tasks={grouped.pending}
              isLoading={isLoading}
              emptyLabel="Nenhuma tarefa pendente."
              onOpen={setOpenTaskId}
            />
          </TabsContent>
          <TabsContent value="in-progress" className="mt-4">
            <PackagingQueueList
              tasks={grouped.inProgress}
              isLoading={isLoading}
              emptyLabel="Nenhuma tarefa em andamento."
              onOpen={setOpenTaskId}
            />
          </TabsContent>
          <TabsContent value="triage" className="mt-4">
            <PackagingQueueList
              tasks={grouped.triage}
              isLoading={isLoading}
              emptyLabel="Nenhuma triagem em andamento."
              onOpen={setOpenTaskId}
            />
          </TabsContent>
          <TabsContent value="done" className="mt-4">
            <PackagingQueueList
              tasks={grouped.completedToday}
              isLoading={isLoading}
              emptyLabel="Nenhuma tarefa concluída hoje."
              onOpen={setOpenTaskId}
            />
            <div className="mt-4 flex justify-end">
              <Button
                onClick={async () => {
                  // Manifesto é documento operacional: usa TODAS as tarefas
                  // concluídas hoje, não o subconjunto dos filtros de tela.
                  const rows = completedTodayAll;
                  if (rows.length === 0) return;
                  // A.7.16: endereço de entrega vem da RPC get_packaging_manifest
                  // (o operador de embalagem não lê o pedido direto). Desde a
                  // 20261231140000 a RPC lê a expedição registrada em `shipments`
                  // e devolve vazio quando a OS ainda não tem envio — o Bitrix24
                  // não é mais consultado.
                  let addresses = new Map<string, string>();
                  try {
                    const manifest = await fetchPackagingManifest(rows.map(t => t.id));
                    const byOrder = new Map(manifest.map(m => [m.order_number, m.shipping_address]));
                    addresses = new Map(rows.map(t => [t.id, byOrder.get(t.jobs?.order_number ?? '') ?? '']));
                  } catch {
                    toast.warning('Endereço de entrega indisponível; manifesto gerado sem ele.');
                  }
                  const headers = [
                    'task_id','pedido','cliente','produto','recebidas','aprovadas',
                    'rejeitadas','tipo_embalagem','pacotes','peso_kg','atribuido_a','concluido_em','endereco_entrega'
                  ];
                  const escape = (v: unknown) => {
                    // sanitizeCsvCell neutraliza injeção de fórmula (= + - @).
                    const s = sanitizeCsvCell(v === null || v === undefined ? '' : String(v));
                    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
                  };
                  const lines = [headers.join(';')];
                  for (const t of rows) {
                    lines.push([
                      t.id,
                      t.jobs?.order_number ?? '',
                      t.jobs?.client ?? '',
                      t.jobs?.product ?? '',
                      t.received_quantity ?? 0,
                      t.approved_quantity ?? 0,
                      t.rejected_quantity ?? 0,
                      t.package_type ?? '',
                      t.packages_count ?? '',
                      t.total_weight_kg ?? '',
                      t.assigned_to ?? '',
                      t.completed_at ?? '',
                      addresses.get(t.id) ?? '',
                    ].map(escape).join(';'));
                  }
                  const csv = '\uFEFF' + lines.join('\n');
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `manifesto-carga-${formatDateOnly(new Date())}.csv`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                  toast.success(`Manifesto gerado com ${rows.length} tarefa(s) concluída(s).`);
                }}
                disabled={completedTodayAll.length === 0}
              >
                <FileTextIcon className="h-4 w-4 mr-2" />
                Gerar Manifesto de Carga
              </Button>
            </div>
          </TabsContent>
          {showQuality && <TabsContent value="quality" className="mt-4 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4">
                <PackagingQualityDashboard />
                <PackagingThroughputTable days={30} />
              </div>
              <div className="lg:col-span-1">
                <PackagingLeaderboard />
              </div>
            </div>
          </TabsContent>}
          <TabsContent value="settings" className="mt-4 space-y-4">
            <PackagingGeneralSettingsCard />
            <PackagingSlaOverridesManager />
          </TabsContent>
        </Tabs>

        <PackagingTaskDetail
          taskId={openTaskId}
          onOpenChange={(open) => { if (!open) setOpenTaskId(null); }}
        />

        <BulkReassignDialog
          open={reassignOpen}
          onOpenChange={setReassignOpen}
          taskIds={overdueTasks.map(t => t.id)}
          title="Reatribuir tarefas com SLA vencido"
        />
      </div>
    </MainLayout>
  );
}
