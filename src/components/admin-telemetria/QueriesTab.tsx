import { format } from "date-fns";
import { AlertTriangle, Clock, Database, Layout, Zap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TabsContent } from "@/components/ui/tabs";
import { TableScroll } from "@/components/ui/table-scroll";
import { TelemetryCharts } from "@/features/admin/components/telemetry/TelemetryCharts";
import { useVirtualRows } from "@/hooks/useVirtualRows";
import type { TelemetryRow } from "@/lib/telemetrySummary";
import { cn } from "@/lib/utils";

export type SeverityFilter = "all" | "slow" | "very_slow" | "error";

interface QueriesTabProps {
  queryRows: TelemetryRow[];
  severityFilter: SeverityFilter;
  onSeverityFilterChange: (severity: SeverityFilter) => void;
  timeFilter: string;
}

export function QueriesTab({ queryRows, severityFilter, onSeverityFilterChange, timeFilter }: QueriesTabProps) {
  const verySlow = queryRows.filter(r => r.severity === "very_slow").length;
  const slow = queryRows.filter(r => r.severity === "slow").length;
  const errorsCount = queryRows.filter(r => r.severity === "error").length;

  // Etapa 154 (A.19.41): as consultas trazem ate 500 linhas; so as visiveis viram DOM.
  const queryVirtual = useVirtualRows(queryRows, 41);
  // Extraido antes do JSX: o lint so reconhece o uso do ref quando a propriedade
  // e lida fora da arvore de elementos.
  const { scrollRef: queryScrollRef, bodyStyle: queryBodyStyle, rowStyle: queryRowStyle, rows: queryVirtuais } = queryVirtual;

  return (
    <TabsContent value="queries" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="overflow-hidden border-destructive/20 bg-destructive/5">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-destructive/10 text-destructive">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <p className="text-3xl font-bold tracking-tight text-destructive">{verySlow}</p>
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">Críticas (&gt;8s)</p>
            </div>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-warning/20 bg-warning/5">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-warning/10 text-warning">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <p className="text-3xl font-bold tracking-tight text-warning-foreground">{slow}</p>
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">Lentas (&gt;3s)</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-primary/10 text-primary">
              <Zap className="h-6 w-6" />
            </div>
            <div>
              <p className="text-3xl font-bold tracking-tight">{errorsCount}</p>
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">Erros SQL</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5 flex items-center gap-4">
            <div className="p-3 rounded-xl bg-indigo-500/10 text-indigo-500">
              <Database className="h-6 w-6" />
            </div>
            <div>
              <p className="text-3xl font-bold tracking-tight">{queryRows.length}</p>
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">Total Queries</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <TelemetryCharts rows={queryRows} timeFilter={timeFilter} />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Layout className="h-4 w-4" />
            Histórico de Execução (SQL)
          </CardTitle>
          <Select value={severityFilter} onValueChange={(v) => onSeverityFilterChange(v as SeverityFilter)}>
            <SelectTrigger className="w-[120px] h-8 text-xs">
              <SelectValue placeholder="Severidade" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              <SelectItem value="slow">Lentas</SelectItem>
              <SelectItem value="very_slow">Muito Lentas</SelectItem>
              <SelectItem value="error">Erros</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          <TableScroll>
            <div ref={queryScrollRef} className="h-[400px] overflow-auto">
            <table className="w-full text-xs">
              <caption className="sr-only">Operacoes registradas por hora</caption>
              <thead className="bg-muted sticky top-0 z-10">
                <tr>
                  <th className="p-3 text-left">Hora</th>
                  <th className="p-3 text-left">Operação</th>
                  <th className="p-3 text-left">Objeto</th>
                  <th className="p-3 text-right">Duração</th>
                  <th className="p-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={queryBodyStyle}>
                {queryVirtuais.map(({ item: r, ...row }) => (
                  <tr key={r.id} style={queryRowStyle(row)} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3 text-muted-foreground whitespace-nowrap">{format(new Date(r.created_at), 'HH:mm:ss')}</td>
                    <td className="p-3 font-mono font-bold">{r.operation}</td>
                    <td className="p-3 text-muted-foreground truncate max-w-[150px]">{r.rpc_name || r.table_name || '-'}</td>
                    <td className="p-3 text-right font-mono font-bold">
                      <span className={cn(
                        r.duration_ms > 3000 ? "text-warning" : 
                        r.duration_ms > 8000 ? "text-destructive" : 
                        "text-muted-foreground"
                      )}>
                        {r.duration_ms.toFixed(0)}ms
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      {r.severity === "very_slow" && <Badge className="bg-destructive/10 text-destructive border-destructive/20">Crítico</Badge>}
                      {r.severity === "slow" && <Badge className="bg-warning/10 text-warning border-warning/20">Lento</Badge>}
                      {r.severity === "error" && <Badge className="bg-destructive/10 text-destructive border-destructive/20">Erro</Badge>}
                      {r.severity === "normal" && <Badge variant="outline" className="opacity-50">OK</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            </TableScroll>
        </CardContent>
      </Card>
    </TabsContent>
  );
}
