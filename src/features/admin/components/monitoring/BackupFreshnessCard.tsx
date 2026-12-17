import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { DatabaseBackup as DatabaseBackupIcon, AlertTriangle } from "lucide-react";
import { format } from "date-fns";
import { useBackupFreshness } from "@/features/analytics/hooks/useBackupFreshness";

// A.4.15/A.4.16: o backup por tabela roda todo dia às 06:30 UTC e grava em
// `backup_logs`. O card existe para a rotina não parar em silêncio: sem linha
// nova há 2 dias, aparece "atrasado". Etapa 116: a execução também pode sair
// incompleta (tabelas que bateram o teto de páginas), e nesse caso o card não
// pode mostrar só "em dia" — mostra quais tabelas ficaram de fora.
export function BackupFreshnessCard() {
  const { data, isLoading, error } = useBackupFreshness();

  const tabelasIncompletas = data?.tabelas_incompletas ?? null;
  const tabelasForaDoBackup =
    tabelasIncompletas && tabelasIncompletas.length > 0 ? tabelasIncompletas : null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <DatabaseBackupIcon className="h-4 w-4" /> Backup das tabelas
        </CardTitle>
        {data && data.status !== "em_dia" && <Badge variant="destructive">{data.status}</Badge>}
        {data && data.status === "em_dia" && tabelasForaDoBackup && (
          <Badge variant="destructive">em dia, mas incompleto</Badge>
        )}
        {data && data.status === "em_dia" && !tabelasForaDoBackup && (
          <Badge variant="outline">em dia</Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-1">
        {isLoading && <Skeleton className="h-8 w-full" />}

        {error && (
          <p className="text-sm text-muted-foreground">
            Não foi possível ler o último backup (acesso restrito a coordenadores e gestores).
          </p>
        )}

        {data && !error && (
          <>
            <p className="text-sm">
              {data.ultimo_backup
                ? `Último: ${format(new Date(data.ultimo_backup), "dd/MM/yyyy HH:mm")}`
                : "Nenhum backup registrado"}
            </p>
            <p className="text-xs text-muted-foreground">
              {data.idade_dias != null
                ? `há ${data.idade_dias} dia(s) · diário às 06:30 UTC · retenção 30 dias`
                : "a rotina diária ainda não gravou nenhuma execução"}
            </p>
            {data.ultimo_backup &&
              (tabelasForaDoBackup ? (
                <p className="text-xs text-destructive flex items-start gap-1">
                  <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    Cópia incompleta: {tabelasForaDoBackup.length} tabela(s) ficaram de fora —{" "}
                    {tabelasForaDoBackup.join(", ")}
                  </span>
                </p>
              ) : tabelasIncompletas !== null ? (
                <p className="text-xs text-muted-foreground">
                  Cópia completa: nenhuma tabela ficou de fora.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Não foi possível verificar se a cópia saiu completa.
                </p>
              ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
