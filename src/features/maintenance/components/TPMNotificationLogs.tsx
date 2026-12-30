import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertTriangle, CheckCircle2, XCircle, Search, FileSpreadsheet } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export function TPMNotificationLogs() {
  const [searchTerm, setSearchTerm] = useState('');

  const { data: logs, isLoading } = useQuery({
    queryKey: ['tpm-notification-logs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tpm_notification_logs')
        .select(`
          *,
          machine:machines(name, code)
        `)
        .order('sent_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    }
  });

  // Etapa 132: sem destinatario configurado a rotina do banco nao enfileira nada.
  // Sem este aviso o painel mostrava apenas "nenhum log" e o gestor nao tinha como
  // saber que faltava configuracao -- a fila parecia quebrada.
  const { data: destinatarios } = useQuery({
    queryKey: ['tpm-notification-recipients'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('business_config')
        .select('value')
        .eq('key', 'tpm_notification_recipients')
        .maybeSingle();
      if (error) throw error;
      const valor = data?.value;
      return Array.isArray(valor) ? valor.length : 0;
    },
  });

  const filteredLogs = logs?.filter(log =>
    log.machine?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.machine?.code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.severity.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.channel.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleExportCSV = () => {
    if (!filteredLogs || filteredLogs.length === 0) return;

    const headers = ['Data/Hora', 'Máquina', 'Canal', 'Severidade', 'Status', 'Destinatário', 'Erro'];
    const csvContent = [
      headers.join(','),
      ...filteredLogs.map(log => [
        log.sent_at ? format(new Date(log.sent_at), 'dd/MM/yyyy HH:mm') : '',
        log.machine?.name || '',
        log.channel,
        log.severity,
        log.status,
        log.recipient || '',
        log.error_message || ''
      ].map(field => `"${field}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `tpm_notifications_${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.click();
    toast.success('Log exportado com sucesso');
  };

  if (isLoading) return <div className="p-8 text-center">Carregando logs...</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Filtrar por máquina, severidade ou canal..."
            className="pl-9 h-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <Button variant="outline" size="sm" onClick={handleExportCSV} className="h-9">
          <FileSpreadsheet className="h-4 w-4 mr-2" /> Exportar CSV
        </Button>
      </div>

      {destinatarios === 0 && (
        <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
          <AlertTriangle className="h-4 w-4 text-warning mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">Nenhum destinat?rio de manuten??o configurado</p>
            <p className="text-muted-foreground">
              A rotina di?ria n?o enfileira avisos enquanto n?o houver destinat?rio. Configure a chave
              {' '}<code className="text-xs">tpm_notification_recipients</code> em Configura??es do Neg?cio
              {' '}com a lista de e-mails/telefones que devem receber os avisos.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data/Hora</TableHead>
              <TableHead>Máquina</TableHead>
              <TableHead>Canal</TableHead>
              <TableHead>Severidade</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Destinatário</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredLogs?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  Nenhum log encontrado
                </TableCell>
              </TableRow>
            ) : (
              filteredLogs?.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="whitespace-nowrap">
                    {log.sent_at ? format(new Date(log.sent_at), 'dd/MM/yyyy HH:mm', { locale: ptBR }) : '-'}
                  </TableCell>
                  <TableCell>
                    <span className="font-medium">{log.machine?.name}</span>
                    <span className="text-xs text-muted-foreground block">{log.machine?.code}</span>
                  </TableCell>
                  <TableCell className="capitalize">
                    <div className="flex flex-col">
                      <span className="capitalize">{log.channel}</span>
                      {log.severity === 'correction' && (
                        <Badge variant="outline" className="text-[11px] h-4 px-1 w-fit bg-warning/10 text-warning border-warning uppercase">
                          Correção
                        </Badge>
                      )}
                      {log.severity === 'critical_approved' && (
                        <Badge variant="outline" className="text-[11px] h-4 px-1 w-fit bg-success/10 text-success border-success uppercase">
                          Crítico Aprovado
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={
                      log.severity === 'critical' || log.severity === 'critical_approved' ? 'destructive' :
                      log.severity === 'overdue' || log.severity === 'correction' ? 'secondary' :
                      log.severity === 'due' ? 'outline' : 'secondary'
                    } className="capitalize">
                      {log.severity.replace('_', ' ')}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {log.status === 'success' ? (
                      <div className="flex items-center text-success gap-1">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Sucesso</span>
                      </div>
                    ) : log.status === 'provider_not_configured' ? (
                      <div className="flex items-center text-warning gap-1" title={log.error_message || undefined}>
                        <AlertTriangle className="h-4 w-4" />
                        <span>Sem provedor</span>
                      </div>
                    ) : (
                      <div className="flex items-center text-destructive gap-1" title={log.error_message || undefined}>
                        <XCircle className="h-4 w-4" />
                        <span>Falha</span>
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-sm font-mono">{log.recipient || '-'}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
