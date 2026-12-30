import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Bell, Wrench, Brain, Calendar, AlertTriangle, CheckCircle, Clock, BellOff, Trash2, Check, Server, RefreshCw, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { useNotifications } from '@/features/notifications/hooks/useNotifications';
import { useNotificationPreferences } from '@/features/notifications/hooks/useNotificationPreferences';
import { filterByPreferences } from '@/features/notifications/lib/notificationsListFilter';

interface NotificationItem {
  id: string;
  type: 'maintenance' | 'prediction' | 'summary' | 'personal' | 'alert';
  title: string;
  message: string;
  severity: 'critical' | 'warning' | 'info' | 'success';
  timestamp: string;
  isRead?: boolean;
  isResolved?: boolean;
  metadata?: Record<string, unknown>;
  actionUrl?: string | null;
  actionLabel?: string | null;
}

function getSeverityIcon(severity: string) {
  switch (severity) {
    case 'critical': return <AlertTriangle className="h-4 w-4 text-destructive" />;
    case 'warning': return <Clock className="h-4 w-4 text-warning" />;
    case 'success': return <CheckCircle className="h-4 w-4 text-green-500" />;
    default: return <Bell className="h-4 w-4 text-muted-foreground" />;
  }
}

// Alertas de rotina carregam o tipo `cron_*` em `data.type`. A coleta de saúde
// usa a existência da linha para deduplicar, então a ação aqui é dispensar
// (mantém a linha) e não apagar.
const ALERTA_DE_ROTINA = /^cron_/;

function getTypeIcon(type: string) {
  switch (type) {
    case 'maintenance': return <Wrench className="h-4 w-4" />;
    case 'prediction': return <Brain className="h-4 w-4" />;
    case 'summary': return <Calendar className="h-4 w-4" />;
    case 'personal': return <Bell className="h-4 w-4" />;
    case 'alert': return <Server className="h-4 w-4" />;
    default: return <Bell className="h-4 w-4" />;
  }
}

const TYPE_LABELS: Record<string, string> = {
  maintenance: 'Manutenção',
  prediction: 'ML',
  summary: 'Resumo',
  personal: 'Aviso',
    alert: 'Sistema',
};

interface NotificationsListProps {
  notifications: NotificationItem[];
  isLoading: boolean;
  isError?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}

export function NotificationsList({ notifications, isLoading, isError = false, errorMessage = null, onRetry }: NotificationsListProps) {
  const { markAsRead, markAsUnread, deleteNotification, dismissNotification } = useNotifications();
  const navigate = useNavigate();
  // Etapa 274: o aviso chegava com `action_url` mas a Central nao tinha caminho
  // ate o contexto (job, maquina, alerta). Agora o item inteiro e' clicavel
  // quando ha destino e a rota relativa e' aceita (o href do watcher usa "/").
  const abrir = (notification: NotificationItem) => {
    const destino = notification.actionUrl;
    if (!destino) return;
    if (!notification.isRead) markAsRead(notification.id);
    navigate(destino);
  };
  // Etapa 198 — a preferência por categoria finalmente filtra o que aparece.
  const { preferences } = useNotificationPreferences();
  const visiveis = filterByPreferences(notifications, preferences);
  return (
    <ScrollArea className="h-[500px]">
      {isLoading ? (
        <div className="space-y-3">{[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-20 w-full" />)}</div>
      ) : isError ? (
        <div role="alert" className="flex flex-col items-center justify-center gap-3 py-12 text-center text-muted-foreground">
          <AlertTriangle className="h-10 w-10 text-destructive" />
          <p className="text-lg font-medium text-foreground">Não foi possível carregar as notificações</p>
          <p className="text-sm">{errorMessage ?? 'A consulta falhou.'}</p>
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry} className="gap-2">
              <RefreshCw className="h-4 w-4" />Tentar de novo
            </Button>
          )}
        </div>
      ) : visiveis.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
          <BellOff className="h-12 w-12 mb-4" />
          <p className="text-lg font-medium">Nenhuma notificação encontrada</p>
          <p className="text-sm">
            {notifications.length > 0
              ? 'As categorias exibidas neste navegador estão desligadas nas preferências.'
              : 'Tente ajustar os filtros ou período'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {visiveis.map(notification => (
            <div key={notification.id} className={cn(
              "flex items-start gap-4 p-4 rounded-lg border transition-all relative group",
              notification.severity === 'critical' && "border-destructive/30 bg-destructive/5",
              notification.severity === 'warning' && "border-warning/30 bg-warning/5",
              notification.severity === 'success' && "border-green-500/30 bg-green-500/5",
              !notification.isRead && "border-primary/20",
              notification.isResolved && "opacity-60"
            )}>
              {!notification.isRead && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-l-lg" />}
              {notification.actionUrl && (
                <button
                  type="button"
                  aria-label={`Abrir: ${notification.title}`}
                  className="absolute inset-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={() => abrir(notification)}
                />
              )}
              <div className="flex-shrink-0 mt-0.5">{getSeverityIcon(notification.severity)}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium">{notification.title}</span>
                  <Badge variant="outline" className="gap-1 text-xs">
                    {getTypeIcon(notification.type)}
                    {TYPE_LABELS[notification.type] ?? 'Aviso'}
                  </Badge>
                  {notification.isResolved && <Badge variant="secondary" className="text-xs"><CheckCircle className="h-3 w-3 mr-1" />Resolvido</Badge>}
                </div>
                <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{notification.message}</p>
                <div className="flex items-center justify-between mt-2">
                  <p className="text-[10px] uppercase font-bold tracking-tighter text-muted-foreground/60">
                    {formatDistanceToNow(new Date(notification.timestamp), { addSuffix: true, locale: ptBR })}
                  </p>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    {notification.actionUrl && (
                      <Button variant="ghost" size="sm" className="relative z-10 h-7 gap-1 text-xs hover:bg-primary/10 hover:text-primary" onClick={() => abrir(notification)}>
                        {notification.actionLabel || 'Abrir'}<ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {/* s- (daily_summaries) é registro imutável: sem ações. */}
                    {!notification.isRead && !notification.id.startsWith('s-') && (
                      <Button variant="ghost" size="icon" className="relative z-10 h-7 w-7 hover:bg-primary/10 hover:text-primary" onClick={() => {
                        markAsRead(notification.id);
                        // A.10.12: clique acidental tirava o aviso do sino sem volta.
                        toast.success('Aviso marcado como lido', {
                          action: { label: 'Desfazer', onClick: () => markAsUnread(notification.id) },
                        });
                      }} aria-label={'Marcar como lida'}>
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {/* Lixeira só existe para push_notifications — alertas de
                        manutenção e predições são registros operacionais
                        compartilhados: "excluir" não pode marcá-los como
                        resolvidos/inativos para toda a equipe. */}
                    {notification.id.startsWith('push-') && (
                      <Button variant="ghost" size="icon" className="relative z-10 h-7 w-7 hover:bg-destructive/10 hover:text-destructive" onClick={() => {
                        const tipo = String(notification.metadata?.type ?? '');
                        if (ALERTA_DE_ROTINA.test(tipo)) {
                          dismissNotification({ id: notification.id, metadata: notification.metadata ?? null });
                        } else {
                          deleteNotification(notification.id);
                        }
                      }} aria-label={'Excluir notificação'}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </ScrollArea>
  );
}
