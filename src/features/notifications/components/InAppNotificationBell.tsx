import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, CheckCheck, Trash2, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { useOptionalNotificationsContext, type AppNotification } from '@/contexts/NotificationsContext';

const typeStyles: Record<AppNotification['type'], string> = {
  info: 'border-l-info',
  success: 'border-l-success',
  warning: 'border-l-warning',
  error: 'border-l-destructive',
};

function formatarQuando(iso: string) {
  const minutos = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `${horas} h`;
  return `${Math.floor(horas / 24)} d`;
}

interface Props {
  className?: string;
  /** Limite do badge quando o espaço é pequeno (mobile usa 9+). */
  compactBadge?: boolean;
}

/**
 * A.8.47/A.8.48: `InAppNotificationWatcher` (e os alertas de atraso,
 * capacidade e prioridade) empurravam eventos para o `NotificationsContext`,
 * mas nenhuma tela lia o contexto — o operador nunca via o aviso que acabara
 * de ser gerado. Este sino é o leitor: mostra a contagem, lista os eventos
 * em ordem, marca como lido, abre o destino e permite limpar.
 */
export function InAppNotificationBell({ className, compactBadge = false }: Props) {
  const ctx = useOptionalNotificationsContext();
  const [aberto, setAberto] = useState(false);

  // Sem provider (preview/teste isolado) o sino simplesmente nao aparece:
  // melhor escondido do que derrubar o layout inteiro.
  if (!ctx) return null;
  const { notifications, unreadCount, markAsRead, markAllAsRead, remove, clear } = ctx;

  const limiteBadge = compactBadge ? 9 : 99;
  const rotulo = `Avisos em tempo real${unreadCount > 0 ? ` (${unreadCount} não lidos)` : ''}`;

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className={cn('relative h-11 w-11', className)} aria-label={rotulo}>
          {unreadCount > 0 ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-0.5 -right-0.5 h-5 min-w-[20px] px-1 rounded-full flex items-center justify-center text-[11px] font-bold border-2 border-background"
            >
              {unreadCount > limiteBadge ? `${limiteBadge}+` : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <p className="text-sm font-semibold">Avisos em tempo real</p>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={markAllAsRead}>
                <CheckCheck className="h-3.5 w-3.5 mr-1" />
                Marcar lidos
              </Button>
            )}
            {notifications.length > 0 && (
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={clear}>
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                Limpar
              </Button>
            )}
          </div>
        </div>

        {notifications.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Nada por aqui. Novos avisos aparecem automaticamente.
          </p>
        ) : (
          <ScrollArea className="max-h-[60vh]">
            <ul className="divide-y">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={cn(
                    'flex items-start gap-2 border-l-2 px-3 py-2',
                    typeStyles[n.type],
                    n.read ? 'opacity-60' : 'bg-muted/40',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug">{n.title}</p>
                    <p className="text-xs text-muted-foreground leading-snug break-words">{n.message}</p>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span>{formatarQuando(n.createdAt)}</span>
                      {n.href && (
                        <Link
                          to={n.href}
                          onClick={() => {
                            markAsRead(n.id);
                            setAberto(false);
                          }}
                          className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-foreground"
                        >
                          Abrir <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    {!n.read && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => markAsRead(n.id)}
                        aria-label={`Marcar "${n.title}" como lido`}
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => remove(n.id)}
                      aria-label={`Remover "${n.title}"`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </PopoverContent>
    </Popover>
  );
}