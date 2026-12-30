import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ResponsiveTable } from '@/components/ui/responsive-table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { History, CheckCircle, XCircle, ShieldAlert, Shield, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface LoginAuditEntry {
  id: string;
  user_id: string | null;
  user_email: string;
  ip_address: string | null;
  user_agent: string | null;
  login_status: string;
  failure_reason: string | null;
  created_at: string;
}

const statusConfig: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: typeof CheckCircle }> = {
  success: { label: 'Sucesso', variant: 'default', icon: CheckCircle },
  failed: { label: 'Falhou', variant: 'destructive', icon: XCircle },
  blocked_ip: { label: 'IP Bloqueado', variant: 'destructive', icon: ShieldAlert },
  mfa_required: { label: 'MFA Pendente', variant: 'secondary', icon: Shield },
  mfa_failed: { label: 'MFA Falhou', variant: 'destructive', icon: Shield },
};

export function LoginAuditLog() {
  const { isCoordinator, isManager } = useAuth();

  const { data: auditLog = [], isLoading } = useQuery({
    queryKey: ['login-audit'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('login_audit')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as LoginAuditEntry[];
    },
    enabled: isCoordinator || isManager,
  });

  if (!isCoordinator && !isManager) {
    return null;
  }

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="h-5 w-5 text-primary" />
          Histórico de Login
        </CardTitle>
        <CardDescription>
          Últimas 100 tentativas de login no sistema
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : auditLog.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <History className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>Nenhum registro de login ainda</p>
          </div>
        ) : (
          <ScrollArea className="h-[400px]">
            {/* 5 colunas espremidas no celular: vira cartao por registro. */}
            <ResponsiveTable
              data={auditLog}
              keyExtractor={(entry) => entry.id}
              columns={[
                {
                  key: 'when',
                  header: 'Data/Hora',
                  render: (entry) => (
                    <span className="text-sm">
                      {format(new Date(entry.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                    </span>
                  ),
                },
                {
                  key: 'email',
                  header: 'Email',
                  render: (entry) => <span className="font-medium">{entry.user_email}</span>,
                },
                {
                  key: 'ip',
                  header: 'IP',
                  hideMobile: true,
                  render: (entry) => <span className="font-mono text-xs">{entry.ip_address || '-'}</span>,
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (entry) => {
                    const config = statusConfig[entry.login_status] || statusConfig.failed;
                    const Icon = config.icon;
                    return (
                      <Badge variant={config.variant} className="gap-1">
                        <Icon className="h-3 w-3" />
                        {config.label}
                      </Badge>
                    );
                  },
                },
                {
                  key: 'detail',
                  header: 'Detalhes',
                  render: (entry) => (
                    <span className="text-sm text-muted-foreground max-w-[200px] truncate block">
                      {entry.failure_reason || '-'}
                    </span>
                  ),
                },
              ]}
              mobileCard={(entry) => {
                const config = statusConfig[entry.login_status] || statusConfig.failed;
                const Icon = config.icon;
                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate">{entry.user_email}</span>
                      <Badge variant={config.variant} className="gap-1 shrink-0">
                        <Icon className="h-3 w-3" />
                        {config.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(entry.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      {entry.ip_address ? ` · ${entry.ip_address}` : ''}
                    </p>
                    {entry.failure_reason && (
                      <p className="text-xs text-muted-foreground line-clamp-2">{entry.failure_reason}</p>
                    )}
                  </div>
                );
              }}
            />
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
