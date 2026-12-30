import { memo, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Webhook } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useWebhookLogs, type WebhookLog } from '@/features/admin/hooks/useWebhookLogs';

const formatarRecebimento = (valor: string | null) =>
  valor ? format(new Date(valor), "dd/MM/yyyy 'às' HH:mm:ss", { locale: ptBR }) : '—';

/** Payload em uma linha, truncado: o detalhe completo fica no title. */
const resumirPayload = (payload: WebhookLog['payload']) => {
  if (payload === null || payload === undefined) return '—';
  const texto = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return texto.length > 80 ? `${texto.slice(0, 77)}…` : texto;
};

const textoCompleto = (payload: WebhookLog['payload']) => {
  if (payload === null || payload === undefined) return '';
  return typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
};

/**
 * Historico dos webhooks que o ERP/CRM enviou (`public.webhook_logs`, gravado
 * pela edge function `webhook-handler`). Antes desta tabela a aba de logs
 * afirmava que a API nao guardava historico por requisicao, e nao havia como
 * conferir se o pedido do sistema externo chegou.
 */
const WebhookLogsPanelComponent = () => {
  const [fonte, setFonte] = useState('todas');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [pagina, setPagina] = useState(0);

  const { logs, total, fontes, porPagina, totalPaginas, isLoading, error, podeLer } = useWebhookLogs({
    source: fonte === 'todas' ? '' : fonte,
    de,
    ate,
    pagina,
  });

  // Mudar filtro com a paginacao avancada deixaria a tela numa pagina que o
  // novo recorte nao tem (lista vazia sem motivo aparente).
  const trocarFonte = (valor: string) => {
    setPagina(0);
    setFonte(valor);
  };
  const trocarDe = (valor: string) => {
    setPagina(0);
    setDe(valor);
  };
  const trocarAte = (valor: string) => {
    setPagina(0);
    setAte(valor);
  };

  const temFiltro = fonte !== 'todas' || de !== '' || ate !== '';

  return (
    <Card className="glass-card">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
          <Webhook className="h-4 w-4 text-primary" />
          Webhooks recebidos
        </CardTitle>
        <CardDescription>
          Requisições que o ERP/CRM enviou para a função <code>webhook-handler</code> e passaram pela
          validação de assinatura (public.webhook_logs, retenção de 30 dias).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="webhook-fonte" className="text-xs">Fonte</Label>
            <Select value={fonte} onValueChange={trocarFonte} disabled={!podeLer}>
              <SelectTrigger id="webhook-fonte">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas</SelectItem>
                {fontes.map((valor) => (
                  <SelectItem key={valor} value={valor}>{valor}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="webhook-de" className="text-xs">De</Label>
            <Input
              id="webhook-de"
              type="date"
              value={de}
              disabled={!podeLer}
              onChange={(evento) => trocarDe(evento.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="webhook-ate" className="text-xs">Até</Label>
            <Input
              id="webhook-ate"
              type="date"
              value={ate}
              disabled={!podeLer}
              onChange={(evento) => trocarAte(evento.target.value)}
            />
          </div>
        </div>

        {!podeLer ? (
          <p className="text-sm text-muted-foreground">
            Sem permissão para ver os webhooks recebidos: a leitura é restrita ao papel manager.
          </p>
        ) : error ? (
          <p className="text-sm text-muted-foreground">
            Não foi possível carregar os webhooks recebidos: {error.message}
          </p>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando webhooks recebidos…</p>
        ) : logs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {temFiltro
              ? 'Nenhum webhook recebido com esses filtros.'
              : 'Nenhum webhook recebido ainda.'}
          </p>
        ) : (
          <>
            <ScrollArea className="max-h-80">
              <Table caption="Registros de webhooks recebidos">
                <TableHeader>
                  <TableRow>
                    <TableHead>Recebido em</TableHead>
                    <TableHead>Fonte</TableHead>
                    <TableHead>Evento</TableHead>
                    <TableHead>Resultado</TableHead>
                    <TableHead>Payload</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatarRecebimento(log.created_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[10px] uppercase">{log.source}</Badge>
                      </TableCell>
                      <TableCell className="text-xs font-bold">{log.event}</TableCell>
                      <TableCell className="text-xs">
                        {log.error_message
                          ? log.error_message
                          : log.status_code !== null
                            ? String(log.status_code)
                            : 'Recebido'}
                      </TableCell>
                      <TableCell
                        className="text-[11px] font-mono text-muted-foreground"
                        title={textoCompleto(log.payload)}
                      >
                        {resumirPayload(log.payload)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                Página {pagina + 1} de {totalPaginas} · {total}{' '}
                {total === 1 ? 'webhook' : 'webhooks'}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagina === 0}
                  onClick={() => setPagina((atual) => Math.max(0, atual - 1))}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={total <= (pagina + 1) * porPagina}
                  onClick={() => setPagina((atual) => atual + 1)}
                >
                  Próxima
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export const WebhookLogsPanel = memo(WebhookLogsPanelComponent);
