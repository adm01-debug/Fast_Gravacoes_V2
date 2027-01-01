/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useEffect, useMemo, useState } from "react";
import { MainLayout } from "@/components/layout/MainLayout";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useVirtualRows } from "@/hooks/useVirtualRows";
import { useDocumentVisible } from "@/hooks/useDocumentVisible";
import { TableScroll } from "@/components/ui/table-scroll";
import { FeatureFlagsPanel } from "@/features/admin/components/FeatureFlagsPanel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EmptyState } from "@/components/ui/empty-state";
import {
  AlertTriangle as AlertTriangleIcon,
  ShieldAlert as ShieldAlertIcon,
  ServerCrash as ServerCrashIcon,
  Gauge as GaugeIcon,
  UserX as UserXIcon,
  Settings as SettingsIcon,
  RefreshCw as RefreshCwIcon,
} from "lucide-react";
// A.19.38: importar direto de `recharts` faz o ESM da lib se dividir entre
// chunks de rota e quebra o build de producao (TDZ). O wrapper fixa um
// boundary CommonJS unico.
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "@/lib/recharts";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  useMonitoringData,
  loadThresholds,
  saveThresholds,
  DEFAULT_THRESHOLDS,
  type AlertThresholds,
  type MonitoringWindow,
} from "@/features/admin/hooks/useMonitoringData";
import { CronHealthCard } from "@/features/admin/components/monitoring/CronHealthCard";
import { BackupFreshnessCard } from "@/features/admin/components/monitoring/BackupFreshnessCard";
import { BackupHistoryCard } from "@/features/admin/components/monitoring/BackupHistoryCard";
import { CronHealthHistoryCard } from "@/features/admin/components/monitoring/CronHealthHistoryCard";
import { CronEmailPreferenceCard } from "@/features/admin/components/monitoring/CronEmailPreferenceCard";
import { CronP95TrendCard } from "@/features/admin/components/monitoring/CronP95TrendCard";
import { SystemMetricsCard } from "@/features/admin/components/monitoring/SystemMetricsCard";
import { EdgeHealthCard } from "@/features/admin/components/monitoring/EdgeHealthCard";

function StatCard({
  title,
  value,
  hint,
  breached,
  Icon,
}: {
  title: string;
  value: string | number;
  hint: string;
  breached: boolean;
  Icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card className={breached ? "border-destructive/60" : ""}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle as="h2" className="text-sm font-medium">{title}</CardTitle>
        <Icon className={`h-4 w-4 ${breached ? "text-destructive" : "text-muted-foreground"}`} />
      </CardHeader>
      <CardContent>
        <div className={`text-2xl font-bold ${breached ? "text-destructive" : ""}`}>{value}</div>
        <p className="text-xs text-muted-foreground mt-1">{hint}</p>
      </CardContent>
    </Card>
  );
}

export default function SystemMonitoringPage() {
  const [windowKey, setWindowKey] = useState<MonitoringWindow>("24h");
  const [thresholds, setThresholds] = useState<AlertThresholds>(DEFAULT_THRESHOLDS);
  const [draft, setDraft] = useState<AlertThresholds>(DEFAULT_THRESHOLDS);
  const [refreshKey, setRefreshKey] = useState(0);
  const documentVisible = useDocumentVisible();
  // A.19.17: aba em segundo plano nao consulta o banco.
  const { data, isLoading, refetch, isFetching, error } = useMonitoringData(windowKey, documentVisible);

  // Etapa 154 (A.19.41): cada aba lista centenas de eventos da janela; so as
  // linhas visiveis viram DOM.
  const rlsVirtual = useVirtualRows(data?.rlsViolations ?? [], 45);
  const apiVirtual = useVirtualRows(data?.apiErrors ?? [], 45);
  const slowVirtual = useVirtualRows(data?.slowQueries ?? [], 45);
  const failedVirtual = useVirtualRows(data?.failedLogins ?? [], 45);
  // Extraido antes do JSX: o lint so entende que a leitura do ref vem de um
  // componente quando a propriedade e acessada fora da arvore.
  const { scrollRef: rlsScrollRef, bodyStyle: rlsBodyStyle, rowStyle: rlsRowStyle, rows: rlsRows } = rlsVirtual;
  const { scrollRef: apiScrollRef, bodyStyle: apiBodyStyle, rowStyle: apiRowStyle, rows: apiRows } = apiVirtual;
  const { scrollRef: slowScrollRef, bodyStyle: slowBodyStyle, rowStyle: slowRowStyle, rows: slowRows } = slowVirtual;
  const { scrollRef: failedScrollRef, bodyStyle: failedBodyStyle, rowStyle: failedRowStyle, rows: failedRows } = failedVirtual;

  useEffect(() => {
    const t = loadThresholds();
    setThresholds(t);
    setDraft(t);
  }, []);

  const windowHours = windowKey === "1h" ? 1 : windowKey === "24h" ? 24 : 168;

  const breaches = useMemo(() => {
    if (!data) return { rls: false, errors: false, slow: false, logins: false, avg: false };
    const perHour = (n: number) => n / windowHours;
    return {
      rls: perHour(data.totals.rls) > thresholds.rlsPerHour,
      errors: perHour(data.totals.apiErrors) > thresholds.errorsPerHour,
      slow: perHour(data.totals.slowQueries) > thresholds.slowPerHour,
      logins: perHour(data.totals.failedLogins) > thresholds.failedLoginsPerHour,
      avg: data.totals.avgQueryMs > thresholds.avgQueryMs,
    };
  }, [data, thresholds, windowHours]);

  const anyBreach = Object.values(breaches).some(Boolean);

  const handleSaveThresholds = () => {
    saveThresholds(draft);
    setThresholds(draft);
    toast.success("Limiares de alerta salvos");
  };

  // Etapa 169: falha de leitura mostrava zero em falha de RLS, erro de API e login,
  // o que se le como "sistema saudavel" justamente quando a medicao nao chegou.
  if (error) {
    return (
      <MainLayout>
        <div className="container mx-auto p-6">
          <EmptyState
            variant="error"
            title="Não foi possível carregar o monitoramento"
            description="A leitura das medições falhou, então os cartões mostrariam zero falha de RLS, zero erro de API e zero bloqueio de login — o que se lê como sistema saudável sem que haja medição. Nada foi alterado: tente novamente."
            action={{ label: "Tentar novamente", onClick: () => { void refetch(); }, icon: <RefreshCwIcon className="h-4 w-4" /> }}
          />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PageHeader
            showBreadcrumbs={false}
            className="flex-1"
            title="Monitoramento do Sistema"
            description="Falhas RLS, erros de API, performance de queries e tentativas de login."
          />
          <div className="flex items-center gap-2">
            <Tabs value={windowKey} onValueChange={(v) => setWindowKey(v as MonitoringWindow)}>
              <TabsList>
                <TabsTrigger value="1h">1h</TabsTrigger>
                <TabsTrigger value="24h">24h</TabsTrigger>
                <TabsTrigger value="7d">7d</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              variant="outline"
              size="icon"
              onClick={() => {
                refetch();
                setRefreshKey((atual) => atual + 1);
              }}
              disabled={isFetching}
              aria-label="Atualizar"
            >
              <RefreshCwIcon className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            </Button>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Configurar limiares">
                  <SettingsIcon className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 space-y-3">
                <p className="font-medium text-sm">Limiares por hora</p>
                {(
                  [
                    ["rlsPerHour", "Falhas RLS/h"],
                    ["errorsPerHour", "Erros de API/h"],
                    ["slowPerHour", "Queries lentas/h"],
                    ["failedLoginsPerHour", "Logins falhos/h"],
                    ["avgQueryMs", "Duração média (ms)"],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="space-y-1">
                    <Label htmlFor={`limiar-${key}`} className="text-xs">{label}</Label>
                    <Input
                      id={`limiar-${key}`}
                      type="number"
                      min={0}
                      value={draft[key]}
                      onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) || 0 })}
                    />
                  </div>
                ))}
                <Button className="w-full" size="sm" onClick={handleSaveThresholds}>
                  Salvar limiares
                </Button>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {anyBreach && (
          <Alert variant="destructive">
            <AlertTriangleIcon className="h-4 w-4" />
            <AlertTitle>Alerta ativo</AlertTitle>
            <AlertDescription>
              Um ou mais indicadores excederam o limiar configurado na janela de {windowKey}.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <StatCard
            title="Falhas RLS"
            value={data?.totals.rls ?? "—"}
            hint={`limite ${thresholds.rlsPerHour}/h`}
            breached={breaches.rls}
            Icon={ShieldAlertIcon}
          />
          <StatCard
            title="Erros de API"
            value={data?.totals.apiErrors ?? "—"}
            hint={`limite ${thresholds.errorsPerHour}/h`}
            breached={breaches.errors}
            Icon={ServerCrashIcon}
          />
          <StatCard
            title="Queries lentas"
            value={data?.totals.slowQueries ?? "—"}
            hint={`limite ${thresholds.slowPerHour}/h`}
            breached={breaches.slow}
            Icon={GaugeIcon}
          />
          <StatCard
            title="Logins falhos"
            value={data?.totals.failedLogins ?? "—"}
            hint={`limite ${thresholds.failedLoginsPerHour}/h`}
            breached={breaches.logins}
            Icon={UserXIcon}
          />
          <StatCard
            title="Duração média"
            value={data ? `${data.totals.avgQueryMs} ms` : "—"}
            hint={`limite ${thresholds.avgQueryMs} ms`}
            breached={breaches.avg}
            Icon={GaugeIcon}
          />
        </div>

        <SystemMetricsCard refreshKey={refreshKey} />

        <CronHealthCard />
        <BackupFreshnessCard />
        <BackupHistoryCard />

        <EdgeHealthCard />

        <CronHealthHistoryCard />
        <CronP95TrendCard />
        <CronEmailPreferenceCard />


        <Card>
          <CardHeader>
            <CardTitle>Timeline por hora</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {isLoading || !data ? (
              <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                Carregando…
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.timeline}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="hour" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 6,
                      fontSize: 12,
                    }}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="errors" stroke="hsl(var(--destructive))" name="Erros API" dot={false} />
                  <Line type="monotone" dataKey="slow" stroke="hsl(var(--primary))" name="Queries lentas" dot={false} />
                  <Line type="monotone" dataKey="rls" stroke="hsl(var(--warning, 38 92% 50%))" name="Falhas RLS" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
            {data && data.timeline.length > 0 && (
              <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
                <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Ver dados em tabela
                </summary>
                <div className="max-h-56 overflow-auto px-3 pb-3">
                  <TableScroll>
                  <table className="w-full text-[10px]">
                    <caption className="sr-only">Erros, queries lentas e falhas RLS por hora</caption>
                    <thead>
                      <tr className="text-left text-muted-foreground uppercase">
                        <th scope="col" className="py-1">Hora</th>
                        <th scope="col" className="py-1 text-right">Erros API</th>
                        <th scope="col" className="py-1 text-right">Queries lentas</th>
                        <th scope="col" className="py-1 text-right">Falhas RLS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.timeline.map((d, i) => (
                        <tr key={`tab-${d.hour}-${i}`} className="border-t border-white/5">
                          <th scope="row" className="py-1 text-left font-bold">{d.hour}</th>
                          <td className="py-1 text-right">{d.errors}</td>
                          <td className="py-1 text-right">{d.slow}</td>
                          <td className="py-1 text-right">{d.rls}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </TableScroll>
                </div>
              </details>
            )}
          </CardContent>
        </Card>

        <FeatureFlagsPanel />

        <Tabs defaultValue="rls">
          <TabsList>
            <TabsTrigger value="rls">Falhas RLS</TabsTrigger>
            <TabsTrigger value="errors">Erros API</TabsTrigger>
            <TabsTrigger value="slow">Queries lentas</TabsTrigger>
            <TabsTrigger value="logins">Logins falhos</TabsTrigger>
          </TabsList>

          <TabsContent value="rls">
            <Card>
              <CardContent className="p-0">
                <div ref={rlsScrollRef} className="h-96 overflow-auto">
                  <TableScroll>
                  <table className="w-full text-sm">
                    <caption className="sr-only">Eventos de auditoria</caption>
                    <thead className="sticky top-0 bg-card border-b">
                      <tr className="text-left">
                        <th className="p-3">Quando</th>
                        <th className="p-3">Evento</th>
                        <th className="p-3">Usuário</th>
                      </tr>
                    </thead>
                    <tbody style={rlsBodyStyle}>
                      {rlsRows.map(({ item: r, ...row }) => (
                        <tr key={r.id} style={rlsRowStyle(row)} className="border-b hover:bg-muted/40 bg-card">
                          <td className="p-3 text-muted-foreground whitespace-nowrap">
                            {format(new Date(r.created_at), "dd/MM HH:mm:ss")}
                          </td>
                          <td className="p-3">
                            <Badge variant="destructive">{r.event_type}</Badge>
                          </td>
                          <td className="p-3">{r.user_email ?? "—"}</td>
                        </tr>
                      ))}
                      {data && data.rlsViolations.length === 0 && (
                        <tr>
                          <td colSpan={3} className="p-6 text-center text-muted-foreground">
                            Sem falhas RLS na janela selecionada.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  </TableScroll>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="errors">
            <Card>
              <CardContent className="p-0">
                <div ref={apiScrollRef} className="h-96 overflow-auto">
                  <TableScroll>
                  <table className="w-full text-sm">
                    <caption className="sr-only">Erros de componente</caption>
                    <thead className="sticky top-0 bg-card border-b">
                      <tr className="text-left">
                        <th className="p-3">Quando</th>
                        <th className="p-3">Componente</th>
                        <th className="p-3">Mensagem</th>
                      </tr>
                    </thead>
                    <tbody style={apiBodyStyle}>
                      {apiRows.map(({ item: r, ...row }) => (
                        <tr key={r.id} style={apiRowStyle(row)} className="border-b hover:bg-muted/40 bg-card">
                          <td className="p-3 text-muted-foreground whitespace-nowrap">
                            {format(new Date(r.created_at), "dd/MM HH:mm:ss")}
                          </td>
                          <td className="p-3 whitespace-nowrap">{r.component_name ?? "—"}</td>
                          <td className="p-3 max-w-md truncate" title={r.message}>
                            {r.message}
                          </td>
                        </tr>
                      ))}
                      {data && data.apiErrors.length === 0 && (
                        <tr>
                          <td colSpan={3} className="p-6 text-center text-muted-foreground">
                            Sem erros de API na janela selecionada.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  </TableScroll>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="slow">
            <Card>
              <CardContent className="p-0">
                <div ref={slowScrollRef} className="h-96 overflow-auto">
                  <TableScroll>
                  <table className="w-full text-sm">
                    <caption className="sr-only">Queries lentas</caption>
                    <thead className="sticky top-0 bg-card border-b">
                      <tr className="text-left">
                        <th className="p-3">Quando</th>
                        <th className="p-3">Operação</th>
                        <th className="p-3">Tabela</th>
                        <th className="p-3 text-right">Duração</th>
                      </tr>
                    </thead>
                    <tbody style={slowBodyStyle}>
                      {slowRows.map(({ item: r, ...row }) => (
                        <tr key={r.id} style={slowRowStyle(row)} className="border-b hover:bg-muted/40 bg-card">
                          <td className="p-3 text-muted-foreground whitespace-nowrap">
                            {format(new Date(r.created_at), "dd/MM HH:mm:ss")}
                          </td>
                          <td className="p-3">{r.operation}</td>
                          <td className="p-3">{r.table_name ?? "—"}</td>
                          <td className="p-3 text-right font-mono">{r.duration_ms} ms</td>
                        </tr>
                      ))}
                      {data && data.slowQueries.length === 0 && (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground">
                            Sem queries lentas na janela selecionada.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  </TableScroll>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="logins">
            <Card>
              <CardContent className="p-0">
                <div ref={failedScrollRef} className="h-96 overflow-auto">
                  <TableScroll>
                  <table className="w-full text-sm">
                    <caption className="sr-only">Falhas de login</caption>
                    <thead className="sticky top-0 bg-card border-b">
                      <tr className="text-left">
                        <th className="p-3">Quando</th>
                        <th className="p-3">Email</th>
                        <th className="p-3">IP</th>
                        <th className="p-3">Motivo</th>
                      </tr>
                    </thead>
                    <tbody style={failedBodyStyle}>
                      {failedRows.map(({ item: r, ...row }) => (
                        <tr key={r.id} style={failedRowStyle(row)} className="border-b hover:bg-muted/40 bg-card">
                          <td className="p-3 text-muted-foreground whitespace-nowrap">
                            {format(new Date(r.created_at), "dd/MM HH:mm:ss")}
                          </td>
                          <td className="p-3">{r.user_email}</td>
                          <td className="p-3 font-mono text-xs">{r.ip_address ?? "—"}</td>
                          <td className="p-3">{r.failure_reason ?? "—"}</td>
                        </tr>
                      ))}
                      {data && data.failedLogins.length === 0 && (
                        <tr>
                          <td colSpan={4} className="p-6 text-center text-muted-foreground">
                            Sem falhas de login na janela selecionada.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  </TableScroll>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
