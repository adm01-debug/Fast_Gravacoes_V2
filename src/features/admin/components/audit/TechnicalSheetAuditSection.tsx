import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollText, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

/**
 * A.9.103: `technical_sheet_versions` (trigger on_technical_sheet_save) era
 * gravado em cada save de ficha tecnica e nenhuma tela lia. Aqui fica visivel
 * para quem aprova ficha, sem precisar consultar o banco.
 *
 * A.20.140: o painel lia `technical_sheet_audit_logs`, cujo gatilho
 * (`tr_log_technical_sheet_changes`) foi removido por duplicar a auditoria
 * (migration 20261206110300): a tabela ficou congelada em 0 linhas e o painel
 * dizia "nenhuma alteracao" mesmo com ficha sendo editada. A trilha viva e
 * `technical_sheet_audit` (gatilho tr_audit_technical_sheets, com
 * previous_data/new_data/change_summary). As linhas antigas de
 * `technical_sheet_audit_logs` continuam sendo lidas e marcadas como legado.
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

/** Linha no formato unico consumido pela lista, venha de qual tabela vier. */
interface AuditFeedRow {
  id: string;
  technical_sheet_id: string | null;
  action: string;
  resumo: string;
  created_at: string | null;
  /** Trilha antiga (`technical_sheet_audit_logs`), congelada desde 20261206. */
  legado: boolean;
}

function montarFeed(
  atuais: Array<{
    id: string;
    technical_sheet_id: string | null;
    action: string;
    change_summary: string | null;
    previous_data: unknown;
    new_data: unknown;
    created_at: string | null;
  }>,
  antigos: Array<{
    id: string;
    technical_sheet_id: string | null;
    action: string;
    changes: unknown;
    created_at: string | null;
  }>,
): AuditFeedRow[] {
  const feed: AuditFeedRow[] = [
    ...atuais.map((row) => ({
      id: row.id,
      technical_sheet_id: row.technical_sheet_id,
      action: row.action,
      resumo: row.change_summary
        ?? changesSummary({ old: row.previous_data, new: row.new_data }),
      created_at: row.created_at,
      legado: false,
    })),
    ...antigos.map((row) => ({
      id: row.id,
      technical_sheet_id: row.technical_sheet_id,
      action: row.action,
      resumo: changesSummary(row.changes),
      created_at: row.created_at,
      legado: true,
    })),
  ];
  return feed.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')).slice(0, 50);
}

export function TechnicalSheetAuditSection() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['technical-sheet-audit-feed'],
    queryFn: async () => {
      const [atuaisRes, legadoRes, versionsRes] = await Promise.all([
        supabase
          .from('technical_sheet_audit')
          .select('id, technical_sheet_id, action, change_summary, previous_data, new_data, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('technical_sheet_audit_logs')
          .select('id, technical_sheet_id, action, changes, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('technical_sheet_versions')
          .select('id, sheet_id, version_number, created_at, created_by')
          .order('created_at', { ascending: false })
          .limit(50),
      ]);
      if (atuaisRes.error) throw atuaisRes.error;
      // A tabela antiga nao e requisito para o painel: sem permissao de leitura
      // nela, o historico vivo continua aparecendo.
      if (versionsRes.error) throw versionsRes.error;
      return {
        logs: montarFeed(atuaisRes.data ?? [], legadoRes.error ? [] : legadoRes.data ?? []),
        versions: versionsRes.data ?? [],
      };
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
                    <p className="text-[11px] text-muted-foreground truncate">{log.resumo}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <Badge variant={ACTION_VARIANT[log.action] ?? 'secondary'} className="text-[10px]">
                      {ACTION_LABEL[log.action] ?? log.action}
                    </Badge>
                    {log.legado && (
                      <p className="text-[10px] text-muted-foreground mt-1" title="Trilha antiga, encerrada em 06/12/2026">
                        registro antigo
                      </p>
                    )}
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
