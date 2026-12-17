import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollText, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

/**
 * A.9.103: `technical_sheet_versions` (trigger on_technical_sheet_save) e
 * `technical_sheet_audit_logs` (trigger tr_log_technical_sheet_changes) eram
 * gravados em cada save de ficha tecnica e nenhuma tela lia. Aqui ficam
 * visiveis para quem aprova ficha, sem precisar consultar o banco.
 */
const ACTION_LABEL: Record<string, string> = {
  INSERT: 'Criada',
  UPDATE: 'Alterada',
  DELETE: 'Excluída',
};

const ACTION_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  INSERT: 'default',
  UPDATE: 'secondary',
  DELETE: 'destructive',
};

function changesSummary(changes: unknown): string {
  if (!changes || typeof changes !== 'object') return '—';
  const oldData = (changes as { old?: Record<string, unknown> | null }).old;
  const newData = (changes as { new?: Record<string, unknown> | null }).new;
  if (!newData) return oldData ? 'Registro removido' : '—';
  const keys = Array.from(new Set([...Object.keys(oldData ?? {}), ...Object.keys(newData)]))
    .filter((key) => !['updated_at', 'created_at'].includes(key))
    .filter((key) => JSON.stringify(oldData?.[key]) !== JSON.stringify(newData[key]));
  if (keys.length === 0) return 'Sem alteração de campo';
  return keys.slice(0, 5).join(', ') + (keys.length > 5 ? ` +${keys.length - 5}` : '');
}

export function TechnicalSheetAuditSection() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['technical-sheet-audit-feed'],
    queryFn: async () => {
      const [logsRes, versionsRes] = await Promise.all([
        supabase
          .from('technical_sheet_audit_logs')
          .select('id, technical_sheet_id, action, changes, created_at, user_id')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('technical_sheet_versions')
          .select('id, sheet_id, version_number, created_at, created_by')
          .order('created_at', { ascending: false })
          .limit(50),
      ]);
      if (logsRes.error) throw logsRes.error;
      if (versionsRes.error) throw versionsRes.error;
      return { logs: logsRes.data ?? [], versions: versionsRes.data ?? [] };
    },
  });

  if (isLoading) {
    return (
      <Card className="glass-card">
        <CardContent className="pt-6 space-y-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="glass-card border-destructive/20">
        <CardContent className="pt-6 flex items-center gap-2 text-xs text-destructive">
          <AlertTriangle className="h-4 w-4" />
          Não foi possível ler o histórico das fichas técnicas.
        </CardContent>
      </Card>
    );
  }

  const { logs, versions } = data ?? { logs: [], versions: [] };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <ScrollText className="h-4 w-4" />
            Alterações em Fichas Técnicas
          </CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhuma alteração de ficha técnica registrada ainda.
            </p>
          ) : (
            <ul className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {logs.map((log) => (
                <li key={log.id} className="flex items-start justify-between gap-3 p-2 rounded-md bg-muted/30">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">
                      Ficha {(log.technical_sheet_id ?? '').slice(0, 8)}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">{changesSummary(log.changes)}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <Badge variant={ACTION_VARIANT[log.action] ?? 'secondary'} className="text-[10px]">
                      {ACTION_LABEL[log.action] ?? log.action}
                    </Badge>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {log.created_at ? format(new Date(log.created_at), 'dd/MM HH:mm', { locale: ptBR }) : '—'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <ScrollText className="h-4 w-4" />
            Versões Salvas
          </CardTitle>
          <CardDescription className="text-[11px]">
            O número conta os salvamentos da ficha. Não é o selo <strong>v</strong> do cabeçalho da ficha
            técnica, que só muda quando muda um parâmetro vigiado.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {versions.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhuma versão de ficha técnica salva ainda.</p>
          ) : (
            <ul className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {versions.map((version) => (
                <li key={version.id} className="flex items-center justify-between gap-3 p-2 rounded-md bg-muted/30">
                  <span className="text-xs font-semibold">
                    {/* `v{n}` aqui era lido como o selo do cabecalho da ficha, que e outra
                        contagem: `version_number` conta salvamentos (trigger
                        `on_technical_sheet_save`) e `technical_sheets.version` so sobe com
                        campo vigiado (`tr_increment_tech_sheet_version`). */}
                    Ficha {(version.sheet_id ?? '').slice(0, 8)} · salvamento {version.version_number}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {version.created_at ? format(new Date(version.created_at), 'dd/MM HH:mm', { locale: ptBR }) : '—'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
