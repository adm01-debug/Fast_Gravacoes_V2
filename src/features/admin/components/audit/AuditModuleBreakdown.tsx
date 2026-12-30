import { Settings2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuditSideModules } from '@/features/admin/hooks/useAuditSideModules';
import { auditEntityLabel } from '@/features/admin/lib/auditEntities';
import type { AuditFilters, AuditLogEntry } from '@/lib/schemas/auditLog';

interface AuditModuleBreakdownProps {
  entries: AuditLogEntry[];
  filters: AuditFilters;
}

/**
 * Barras por modulo somadas do que o banco realmente audita: os entity_type que
 * chegam ao public.audit_log (lidos das proprias linhas, nunca de lista fixa) e
 * as trilhas de maquina e ficha tecnica, que ficam em tabelas separadas.
 */
export function AuditModuleBreakdown({ entries, filters }: AuditModuleBreakdownProps) {
  const { data: lateral, isLoading, error } = useAuditSideModules(filters);

  const porEntidade = new Map<string, number>();
  for (const entrada of entries) {
    porEntidade.set(entrada.entity_type, (porEntidade.get(entrada.entity_type) ?? 0) + 1);
  }

  const modulos = [
    ...Array.from(porEntidade, ([entityType, count]) => ({ entityType, count })),
    ...(lateral ?? []),
  ]
    .filter((modulo) => modulo.count > 0)
    .sort((a, b) => b.count - a.count);

  const total = modulos.reduce((soma, modulo) => soma + modulo.count, 0);

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <Settings2 className="h-4 w-4" />
          Alterações por Módulo
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {modulos.map((modulo) => {
            const percentage = total ? (modulo.count / total) * 100 : 0;
            return (
              <div key={modulo.entityType} className="space-y-1">
                <div className="flex justify-between text-xs font-medium uppercase tracking-tight">
                  <span>{auditEntityLabel(modulo.entityType)}</span>
                  <span>{modulo.count} eventos</span>
                </div>
                <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${percentage}%` }} />
                </div>
              </div>
            );
          })}

          {isLoading && (
            <p className="text-xs text-muted-foreground">
              Somando a trilha de máquina e de ficha técnica...
            </p>
          )}

          {error && (
            <p className="text-xs text-destructive">
              Não foi possível somar a trilha de máquina e de ficha técnica.
            </p>
          )}

          {modulos.length === 0 && !isLoading && (
            <p className="text-xs text-muted-foreground">
              Nenhum módulo com alteração no período filtrado.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
