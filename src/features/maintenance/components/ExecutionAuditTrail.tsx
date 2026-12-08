import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { History, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

/**
 * Trilha de auditoria de uma execucao TPM.
 *
 * A tabela `tpm_execution_audit_logs` e preenchida pelo trigger
 * `trigger_audit_tpm_execution` desde 2026-05-08, mas nenhuma tela lia: quem
 * aprovava ou pedia correcao nao tinha como saber o que mudou nem por quem.
 * Fica aqui, ao lado das outras secoes da execucao.
 */
interface ExecutionAuditTrailProps {
  recordId: string;
}

const FIELD_LABEL: Record<string, string> = {
  notes: 'Observações',
  status: 'Status',
};

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  approved: 'Aprovada',
  correction_requested: 'Correção solicitada',
  cancelled: 'Cancelada',
};

function formatValue(field: string, value: string | null): string {
  if (value === null || value === '') return '—';
  if (field === 'status') return STATUS_LABEL[value] ?? value;
  return value;
}

export function ExecutionAuditTrail({ recordId }: ExecutionAuditTrailProps) {
  const { data: logs, isLoading, error } = useQuery({
    queryKey: ['tpm-execution-audit', recordId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tpm_execution_audit_logs')
        .select('id, field_name, old_value, new_value, created_at, changed_by')
        .eq('execution_id', recordId)
        .order('created_at', { ascending: false })
        // Teto explicito: uma execucao corrigida varias vezes acumula linhas.
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(recordId),
  });

  if (isLoading) {
    return <div className="h-16 rounded-lg bg-muted/40 animate-pulse" />;
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/5 border border-destructive/20 text-xs text-destructive">
        <AlertCircle className="h-4 w-4" />
        Não foi possível ler a trilha de alterações desta execução.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <History className="h-4 w-4 text-primary" />
        <h4 className="text-xs font-bold uppercase text-title">Trilha de Alterações</h4>
      </div>

      {!logs || logs.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nenhuma alteração registrada. A trilha começa a crescer quando o status ou as
          observações desta execução mudarem.
        </p>
      ) : (
        <ol className="space-y-2 border-l border-border/60 pl-4">
          {logs.map((log) => (
            <li key={log.id} className="relative text-xs">
              <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-primary" />
              <p className="font-semibold text-foreground">
                {FIELD_LABEL[log.field_name] ?? log.field_name}
              </p>
              <p className="text-muted-foreground">
                <span className="line-through">{formatValue(log.field_name, log.old_value)}</span>
                {' → '}
                <span className="text-foreground">{formatValue(log.field_name, log.new_value)}</span>
              </p>
              <p className="text-[10px] text-muted-foreground/80">
                {log.created_at
                  ? format(new Date(log.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })
                  : '—'}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
