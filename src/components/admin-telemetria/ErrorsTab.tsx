import { format } from "date-fns";
import { AlertTriangle, Bug, Monitor } from "lucide-react";
import { StackTrace } from "@/components/error/StackTrace";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TabsContent } from "@/components/ui/tabs";
import { useVirtualRows } from "@/hooks/useVirtualRows";
import { logger } from "@/lib/logger";
import { attrStr, type ErrorLog } from "@/lib/telemetrySummary";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function ErrorsTab({ errorRows }: { errorRows: ErrorLog[] }) {
  const errorVirtual = useVirtualRows(errorRows, 320);
  const { scrollRef: errorScrollRef, bodyStyle: errorBodyStyle, rowStyle: errorRowStyle } = errorVirtual;

  return (
    <TabsContent value="errors" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Bug className="h-4 w-4" />
            Log Detalhado de Erros & Exceções
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div ref={errorScrollRef} className="h-[600px] overflow-auto">
            <div className="space-y-4" style={errorBodyStyle}>
              {errorRows.length > 0 ? (
                errorVirtual.rows.map(({ item: err, ...row }) => (
                  <div key={err.id} style={errorRowStyle(row)} className="border rounded-xl overflow-hidden bg-card/50 bg-background">
                    <div className="p-4 bg-muted/30 border-b flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className={cn(
                          "p-2 rounded-lg",
                          attrStr(err.metadata, 'level') === 'critical' ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-warning"
                        )}>
                          <AlertTriangle className="h-4 w-4" />
                        </div>
                        <div className="space-y-1">
                          <h2 className="text-sm font-bold tracking-tight">{err.message}</h2>
                          <p className="text-xs text-muted-foreground flex items-center gap-2">
                            <Monitor className="h-3 w-3" />
                            {err.component_name || 'Componente Global'} 
                            <span className="text-muted-foreground/30">|</span>
                            {format(new Date(err.created_at), 'dd/MM/yy HH:mm:ss')}
                          </p>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[11px] bg-background">
                        {attrStr(err.metadata, 'level', 'error')}
                      </Badge>
                    </div>
                    <div className="p-4 space-y-3">
                      {err.stack && (
                        <div className="bg-muted/30 p-3 rounded-lg border">
                          <p className="text-xs font-black uppercase tracking-widest text-muted-foreground mb-2">Stack Trace</p>
                          <StackTrace text={err.stack} />
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono text-muted-foreground truncate max-w-[300px]">{err.url}</span>
                        <Button variant="link" size="sm" className="h-auto p-0 text-xs font-bold" onClick={() => {
                          logger.info('Error log metadata inspected', err.metadata, 'AdminTelemetriaPage');
                          toast.info('Metadata registrado nos logs para depuração');
                        }}>
                          Ver Metadata
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground gap-3">
                  <Bug className="h-10 w-10 opacity-20" />
                  <p className="text-sm">Nenhum erro crítico registrado no período.</p>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </TabsContent>
  );
}
