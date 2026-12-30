import { useOfflineSyncContext } from '@/contexts/OfflineSyncContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Wifi,
  WifiOff,
  Cloud,
  CloudOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ListChecks
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '@/components/ui/tooltip';
import { formatDistanceToNow, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { PendingAction } from '@/lib/offline/offlineQueue';

/** A.19.10: o operador precisa ver o que está na fila, não só quantos itens. */
const ROTULO_ACAO: Record<PendingAction['type'], string> = {
  update_job: 'Atualizar OS',
  register_production: 'Registrar produção',
  qr_scan: 'Leitura de QR',
};

const ROTULO_MOTIVO = {
  conflict: 'Conflito com alteração feita por outra pessoa',
  exhausted: 'Tentativas esgotadas',
} as const;

function FilaItem({
  acao,
  estado,
  motivo,
  quando,
  aoDescartar,
  aoReenviar,
}: {
  acao: PendingAction;
  estado: 'aguardando' | 'enviando' | 'falhou';
  motivo?: string;
  quando: string;
  aoDescartar?: () => void;
  aoReenviar?: () => void;
}) {
  const cor = estado === 'falhou' ? 'text-destructive' : estado === 'enviando' ? 'text-primary' : 'text-warning';
  return (
    <li className="flex items-start gap-2 py-1.5 border-b border-border/40 last:border-0" data-estado={estado}>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium truncate">
          {ROTULO_ACAO[acao.type] ?? acao.type}
          <span className={cn('ml-1.5 font-normal', cor)}>· {estado}</span>
        </p>
        <p className="text-[11px] text-muted-foreground">
          {quando}
          {motivo && <span className="block">{motivo}</span>}
        </p>
      </div>
      {aoReenviar && (
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={`Tentar de novo ${ROTULO_ACAO[acao.type] ?? acao.type}`}
          onClick={() => aoReenviar?.()}
        >
          <RefreshCw className="h-3 w-3" />
        </Button>
      )}
      {aoDescartar && (
        <Button
          size="icon-xs"
          variant="ghost"
          className="text-destructive hover:text-destructive"
          aria-label={`Descartar ${ROTULO_ACAO[acao.type] ?? acao.type}`}
          onClick={() => aoDescartar?.()}
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      )}
    </li>
  );
}

interface OfflineSyncIndicatorProps {
  variant?: 'minimal' | 'full';
  className?: string;
}

export function OfflineSyncIndicator({
  variant = 'minimal',
  className
}: OfflineSyncIndicatorProps) {
  const {
    isOnline,
    isSyncing,
    pendingActions,
    pendingActionsCount,
    failedActions,
    failedActionsCount,
    lastSyncedAt,
    forceSync,
    hasCachedData,
    clearFailedActions,
    retryFailedAction
  } = useOfflineSyncContext();

  if (variant === 'minimal') {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={cn('flex items-center gap-1.5', className)}>
            {isOnline ? (
              <Wifi className="w-4 h-4 text-green-500" />
            ) : (
              <WifiOff className="w-4 h-4 text-destructive" />
            )}
            {pendingActionsCount > 0 && (
              <Badge
                variant="secondary"
                className="h-5 px-1.5 text-xs bg-warning/20 text-warning"
              >
                {pendingActionsCount}
              </Badge>
            )}
            {failedActionsCount > 0 && (
              <Badge variant="destructive" className="h-5 px-1.5 text-xs" aria-label={`${failedActionsCount} ação(ões) não sincronizada(s)`}>
                {failedActionsCount}
              </Badge>
            )}
          </div>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-xs">
          <div className="space-y-1">
            <p className="font-medium">
              {isOnline ? 'Conectado' : 'Offline'}
            </p>
            {pendingActionsCount > 0 && (
              <p className="text-sm text-muted-foreground">
                {pendingActionsCount} ação(ões) pendente(s)
              </p>
            )}
            {failedActionsCount > 0 && (
              <p className="text-sm text-destructive">
                {failedActionsCount} não sincronizada(s)
              </p>
            )}
            {lastSyncedAt && (
              <p className="text-xs text-muted-foreground">
                Última sincronização: {formatDistanceToNow(lastSyncedAt, {
                  addSuffix: true,
                  locale: ptBR
                })}
              </p>
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div className={cn(
      'flex flex-wrap items-center gap-3 p-3 rounded-lg border',
      isOnline
        ? 'bg-green-500/5 border-green-500/20'
        : 'bg-warning/5 border-warning/20',
      className
    )}>
      {/* Status Icon */}
      <div className={cn(
        'w-10 h-10 rounded-lg flex items-center justify-center',
        isOnline ? 'bg-green-500/10' : 'bg-warning/10'
      )}>
        {isOnline ? (
          isSyncing ? (
            <RefreshCw className="w-5 h-5 text-green-500 animate-spin" />
          ) : (
            <Cloud className="w-5 h-5 text-green-500" />
          )
        ) : (
          <CloudOff className="w-5 h-5 text-warning" />
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className={cn(
            'font-medium text-sm',
            isOnline ? 'text-green-500' : 'text-warning'
          )}>
            {isOnline ? (isSyncing ? 'Sincronizando...' : 'Conectado') : 'Modo Offline'}
          </p>
          {!isOnline && hasCachedData && (
            <Badge variant="outline" className="text-xs">
              <CheckCircle2 className="w-3 h-3 mr-1" />
              Cache ativo
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {pendingActionsCount > 0 ? (
            <span className="flex items-center gap-1 text-warning">
              <AlertCircle className="w-3 h-3" />
              {pendingActionsCount} ação(ões) pendente(s)
            </span>
          ) : failedActionsCount > 0 ? (
            <span className="flex items-center gap-1 text-destructive">
              <AlertCircle className="w-3 h-3" />
              {failedActionsCount} não sincronizada(s)
            </span>
         ) : (
            <span>Todos os dados sincronizados</span>
          )}

          {lastSyncedAt && (
            <>
              <span>•</span>
              <span>
                Sync: {formatDistanceToNow(lastSyncedAt, {
                  addSuffix: true,
                  locale: ptBR
                })}
              </span>
            </>
          )}
        </div>
      </div>

      {(pendingActions.length > 0 || failedActions.length > 0) && (
        <div className="w-full basis-full" data-testid="fila-offline">
          <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
            <ListChecks className="w-3 h-3" />
            Fila offline
          </div>
          <ul className="max-h-56 overflow-y-auto">
            {pendingActions.map((acao) => (
              <FilaItem
                key={acao.id}
                acao={acao}
                estado={isSyncing ? 'enviando' : 'aguardando'}
                quando={format(new Date(acao.createdAt), 'dd/MM HH:mm')}
              />
            ))}
            {failedActions.map((acao) => (
              <FilaItem
                key={acao.id}
                acao={acao}
                estado="falhou"
                motivo={`${ROTULO_MOTIVO[acao.reason] ?? 'Falhou'} · desde ${format(new Date(acao.failedAt), 'dd/MM HH:mm')}`}
                quando={`criada em ${format(new Date(acao.createdAt), 'dd/MM HH:mm')}`}
                aoReenviar={() => retryFailedAction(acao.id)}
                aoDescartar={() => clearFailedActions(acao.id)}
              />
            ))}
          </ul>
          {failedActionsCount > 1 && (
            <Button size="sm" variant="ghost" className="mt-1 text-xs text-destructive" onClick={() => clearFailedActions()}>
              Descartar todas as {failedActionsCount} não sincronizadas
            </Button>
          )}
        </div>
      )}

      {/* Sync Button */}
      {isOnline && pendingActionsCount > 0 && (
        <Button
          size="sm"
          variant="ghost"
          onClick={forceSync}
          disabled={isSyncing}
          className="shrink-0"
        >
          <RefreshCw className={cn(
            'w-4 h-4',
            isSyncing && 'animate-spin'
          )} />
        </Button>
      )}
    </div>
  );
}
