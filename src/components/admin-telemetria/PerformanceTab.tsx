import { format } from "date-fns";
import { Activity, CalendarIcon, Monitor } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TabsContent } from "@/components/ui/tabs";
import { useVirtualRows } from "@/hooks/useVirtualRows";
import {
  attrNum,
  attrStr,
  summarizePerformanceTraces,
  type ErrorLog,
  type PerformanceTrace,
} from "@/lib/telemetrySummary";
import type { WebVitalsPeriod } from "@/hooks/useWebVitals";
import { cn } from "@/lib/utils";
import { WebVitalsCard } from "./WebVitalsCard";

interface PerformanceTabProps {
  performanceRows: PerformanceTrace[];
  errorRows: ErrorLog[];
  period: WebVitalsPeriod;
}

export function PerformanceTab({ performanceRows, errorRows, period }: PerformanceTabProps) {
  const perfSummary = summarizePerformanceTraces(performanceRows);
  const performanceVirtual = useVirtualRows(performanceRows, 96);
  const { scrollRef: perfScrollRef, bodyStyle: perfBodyStyle, rowStyle: perfRowStyle } = performanceVirtual;

  return (
    <TabsContent value="performance" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Monitor className="h-4 w-4" />
              Métricas de Browser & Silent Errors
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-muted/50 rounded-xl border">
                  <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-1">Avisos de Console (Silent)</p>
                  <p className="text-2xl font-black text-warning">
                    {errorRows.filter(e => attrStr(e.metadata, 'level') === 'warn').length}
                  </p>
                </div>
                <div className="p-4 bg-muted/50 rounded-xl border">
                  <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-1">Falhas Críticas UI</p>
                  <p className="text-2xl font-black text-destructive">
                    {errorRows.filter(e => attrStr(e.metadata, 'level') === 'critical').length}
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <p className="text-xs font-bold uppercase tracking-wider mb-4">Tempos de Renderização & Fetch (Frontend)</p>
                <div ref={perfScrollRef} className="h-[400px] overflow-auto">
                  <div className="space-y-4" style={perfBodyStyle}>
                    {performanceRows.length > 0 ? (
                      performanceVirtual.rows.map(({ item: p, ...row }) => (
                        <div key={p.id} style={perfRowStyle(row)} className="p-4 border rounded-xl flex items-center justify-between hover:border-primary/30 transition-colors bg-card/50 bg-background">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm">{p.name}</span>
                              <Badge variant="outline" className="text-[11px] uppercase tracking-tighter">
                                {attrStr(p.attributes, 'type', 'trace')}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground flex items-center gap-2">
                              <CalendarIcon className="h-3 w-3" />
                              {format(new Date(p.created_at ?? 0), 'dd/MM/yyyy HH:mm:ss')}
                              <span className="text-primary/40">•</span>
                              {attrStr(p.attributes, 'url', '/')}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className={cn(
                              "text-xl font-bold font-mono tracking-tighter",
                              (p.duration_ms ?? 0) > 100 ? "text-destructive" : (p.duration_ms ?? 0) > 32 ? "text-warning" : "text-green-500"
                            )}>
                              {(p.duration_ms ?? 0).toFixed(1)}ms
                            </p>
                            {attrNum(p.attributes, 'reFetchCount') > 0 && (
                              <p className="text-xs font-bold text-primary">
                                {attrNum(p.attributes, 'reFetchCount')} Re-fetches
                              </p>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground gap-3">
                        <Activity className="h-10 w-10 opacity-20" />
                        <p className="text-sm">Nenhum dado de performance capturado ainda.</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="bg-primary/5 border-primary/20">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-black uppercase tracking-widest text-primary">Tempos Capturados (Frontend)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {perfSummary.total > 0 ? (
                <>
                  <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                    <span className="text-sm">Traços no período</span>
                    <span className="font-bold font-mono">{perfSummary.total}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                    <span className="text-sm">Render médio ({perfSummary.renderCount})</span>
                    <span className="font-bold font-mono">
                      {perfSummary.renderCount > 0 ? `${perfSummary.renderAvgMs.toFixed(1)}ms` : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                    <span className="text-sm">Fetch médio ({perfSummary.fetchCount})</span>
                    <span className="font-bold font-mono">
                      {perfSummary.fetchCount > 0 ? `${perfSummary.fetchAvgMs.toFixed(1)}ms` : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                    <span className="text-sm">Traço mais lento</span>
                    <span className="font-bold font-mono">{perfSummary.slowestMs.toFixed(1)}ms</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-tight pt-2">
                    Calculado sobre os traços de telemetry_traces no período selecionado.
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nenhum traço de performance no período selecionado.
                </p>
              )}
            </CardContent>
          </Card>

          <WebVitalsCard {...period} />
        </div>
      </div>
    </TabsContent>
  );
}
