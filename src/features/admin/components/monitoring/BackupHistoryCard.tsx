import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { History } from "lucide-react";
import { format } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// A.4.15: as execucoes diarias do backup por tabela ficam em `backup_logs`
// (uma linha por execucao, gravada pelo cron com service role). O card de
// frescor mostra so a ultima; este mostra o historico, que e o que a tela de
// configuracoes prometia ao mandar o gestor para ca.
const LIMITE_HISTORICO = 10;

type LinhaBackupLog = {
  id: string;
  backup_id: string;
  tables_backed_up: Record<string, unknown> | null;
  created_at: string;
};

export function BackupHistoryCard() {
  const { data: linhas, isLoading, error } = useQuery({
    queryKey: ['backup-history'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('backup_logs')
        .select('id, backup_id, tables_backed_up, created_at')
        .order('created_at', { ascending: false })
        .limit(LIMITE_HISTORICO);
      if (error) throw error;
      return (data ?? []) as LinhaBackupLog[];
    },
    staleTime: 5 * 60_000,
    retry: 0,
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <History className="h-4 w-4" /> Histórico de backups
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading && <Skeleton className="h-20 w-full" />}

        {error && (
          <p className="text-sm text-muted-foreground">
            Não foi possível ler o histórico (acesso restrito a coordenadores e gestores).
          </p>
        )}

        {!isLoading && !error && (linhas?.length ?? 0) === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhuma execução registrada ainda. O backup diário roda às 06:30 UTC.
          </p>
        )}

        {!isLoading && !error && (linhas?.length ?? 0) > 0 && (
          <ul className="divide-y">
            {(linhas ?? []).map((linha) => {
              const tabelas = linha.tables_backed_up
                ? Object.keys(linha.tables_backed_up).length
                : 0;
              return (
                <li key={linha.id} className="flex items-center justify-between gap-2 py-1 text-sm">
                  <span>{format(new Date(linha.created_at), "dd/MM/yyyy HH:mm")}</span>
                  <span className="text-xs text-muted-foreground">
                    {tabelas > 0 ? `${tabelas} tabela(s)` : "sem detalhe por tabela"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
