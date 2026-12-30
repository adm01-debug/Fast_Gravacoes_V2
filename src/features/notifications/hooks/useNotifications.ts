import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { AuthService } from '@/features/auth/services/authService';
import { publicarAtualizacao } from '@/lib/crossTabSync';

import { Notification } from '../types';

const EMPTY_NOTIFICATIONS: Notification[] = [];

// Marcador de dedupe que o servidor grava em `push_notifications` para nao
// reenviar o mesmo e-mail. Nao e' aviso ao usuario: nao entra na lista, no
// contador nem em pop-up.
const MARCADOR_INTERNO = 'cron_email_sent';

// O hook e' chamado por varias instancias simultaneas (MainLayout, AppSidebar,
// MobileNavigation, EfficiencyNotificationProvider, lista e pagina). Cada uma
// recebe o mesmo INSERT pelo canal compartilhado, entao sem este guarda o mesmo
// aviso abria um pop-up por instancia montada.
const notifiedPushIds = new Set<string>();
const NOTIFIED_PUSH_IDS_LIMIT = 200;

function notifyPushOnce(id: string | undefined, title: string, body: string) {
  if (!id) {
    toast.info(title, { description: body });
    return;
  }
  if (notifiedPushIds.has(id)) return;
  notifiedPushIds.add(id);
  if (notifiedPushIds.size > NOTIFIED_PUSH_IDS_LIMIT) {
    const oldest = notifiedPushIds.values().next().value;
    if (oldest) notifiedPushIds.delete(oldest);
  }
  toast.info(title, { description: body });
}

export function useNotifications(options?: { limit?: number; unreadOnly?: boolean }) {
  const { limit = 50, unreadOnly = false } = options ?? {};
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    AuthService.getUser()
      .then((user) => {
        if (mounted) setUserId(user?.id ?? null);
      })
      .catch(() => {
        if (mounted) setUserId(null);
      });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_evt, session) => {
      if (mounted) setUserId(session?.user?.id ?? null);
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Escopo de conta: sem o id na chave, o cache do historico sobrevive a um
  // logout/login no mesmo navegador e o proximo usuario veria os avisos do anterior.
  // A.10.48: o erro sobe (nao vira lista vazia) e a Central usa `isError`/`error`
  // para mostrar o erro e "Tentar de novo" em vez de "nenhuma notificação".
  const { data: notifications = [], isLoading, isError, error } = useQuery({
    queryKey: ['notifications', { limit, unreadOnly, userId }],
    enabled: !!userId,
    queryFn: async () => {
      try {
        if (!userId) return EMPTY_NOTIFICATIONS;

        const { data, error: pushError } = await supabase
          .from('push_notifications')
          .select('*')
          .eq('user_id', userId)
          // `cron_email_sent` é marcador de dedupe do servidor (impede o reenvio
          // do e-mail), não aviso ao usuário; linhas sem `data` são avisos normais,
          // por isso o `is.null` no `or`. Filtrar no banco, antes do limite, evita
          // que os marcadores ocupem vagas das notificações reais do período.
          .or('data->>type.is.null,data->>type.neq.cron_email_sent')
          // Aviso dispensado pelo usuário continua no banco (dedupe da coleta),
          // mas não volta para a lista.
          .is('data->>dismissed_at', null)
          .order('created_at', { ascending: false })
          .limit(limit);

        if (pushError) {
          throw pushError;
        }

        // Lista vazia NAO e erro: a conta pode simplesmente nao ter aviso.
        if (!data || data.length === 0) {
          return EMPTY_NOTIFICATIONS;
        }

        return data.map(n => {
          const metadata = (n.data as Record<string, unknown> | null) || {};
          const severity = metadata.severity as string | undefined;
          const notificationType: Notification['type'] =
            severity === 'critical' ? 'urgent' :
            severity === 'warning' ? 'warning' :
            severity === 'success' ? 'success' : 'info';
          return {
            id: `push-${n.id}`,
            title: n.title,
            message: n.body,
            type: notificationType,
            category: (metadata.type as string) || null,
            source_system: (metadata.source as string) || 'push',
            is_read: n.status === 'read',
            read_at: n.status === 'read' ? n.created_at : null,
            action_url: (metadata.route as string) || (metadata.url as string) || null,
            action_label: (metadata.action_label as string) || null,
            priority: (metadata.priority as number) || 1,
            group_count: 1,
            is_grouped: false,
            created_at: n.created_at,
            // `data` cru: a Central usa `type`/`jobid` para dispensar alerta de
            // rotina preservando o registro de dedupe da coleta de saude.
            metadata,
          };
        });
      } catch (erro) {
        // A.10.48: engolir a falha aqui fazia `isError` nunca ficar true e a
        // Central mostrar "nenhuma notificação" em vez de "Tentar de novo".
        logger.error('Erro ao carregar notificações', erro, 'useNotifications');
        throw erro;
      }
    },
  });

  // A.10.38: a Central lista tres fontes com estado de leitura (push,
  // maintenance_alerts e machine_predictions); o badge contava so push, entao
  // alerta de manutencao e predicao apareciam na lista sem acender o numero.
  // Resumos diarios (s-) ficam de fora: sao imutaveis, nao tem "nao lido".
  const { data: unreadCount = 0 } = useQuery({
    queryKey: ['notifications', 'unread-count', userId],
    enabled: !!userId,
    queryFn: async () => {
      try {
        if (!userId) return 0;

        const [push, alerts, predictions] = await Promise.all([
          supabase
            .from('push_notifications')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', userId)
            .neq('status', 'read')
            // `cron_email_sent` só existe para impedir reenvio do e-mail; não é
            // aviso ao usuário e não aparece na Central. Linhas sem `data` são
            // avisos normais, por isso o `is.null` no `or`.
            .or('data->>type.is.null,data->>type.neq.cron_email_sent')
            // Aviso dispensado continua no banco (registro de dedupe da
            // coleta) mas nao pode inflar o sino, que o lista como lido.
            .is('data->>dismissed_at', null),
          supabase
            .from('maintenance_alerts')
            .select('*', { count: 'exact', head: true })
            .eq('is_read', false),
          supabase
            .from('machine_predictions')
            .select('*', { count: 'exact', head: true })
            .is('acknowledged_at', null)
            .eq('is_active', true),
        ]);

        // Falha de uma fonte nao zera as outras: o badge mostra o que deu para
        // contar em vez de sumir por causa de uma tabela indisponivel.
        return (push.count || 0) + (alerts.count || 0) + (predictions.count || 0);
      } catch {
        return 0;
      }
    },
  });

  // A.10.12: leitura otimista e desfazer compartilham a mesma chave de lista e
  // a mesma atualização de caches — antes o clique só aparecia depois de um
  // round-trip e a invalidação era repetida em cada mutation.
  const chaveLista = ['notifications', { limit, unreadOnly, userId }];
  const chaveContador = ['notifications', 'unread-count', userId];

  const invalidarAvisos = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['maintenance-alerts-history'] });
    queryClient.invalidateQueries({ queryKey: ['ml-predictions-history'] });
    // A Central lista as mesmas linhas de `push_notifications`; sem esta
    // invalidação o histórico por período fica com o estado anterior.
    queryClient.invalidateQueries({ queryKey: ['push-notifications-history'] });
    // A.10.13: o badge do sino nas outras abas tambem precisa cair.
    publicarAtualizacao([
      'notifications',
      'maintenance-alerts-history',
      'ml-predictions-history',
      'push-notifications-history',
    ]);
  };

  // A página sintetiza ids por fonte: m- (maintenance_alerts),
  // p- (machine_predictions), s- (daily_summaries) e push- (push_notifications).
  const markAsRead = useMutation({
    mutationFn: async (id: string) => {
      const user = await AuthService.getUser();
      if (!user) throw new Error('Not authenticated');
      // 'push-' tem 5 caracteres — checar antes de fatiar o prefixo de 2.
      let error;
      let rows: unknown[] | null = null;
      if (id.startsWith('push-')) {
        ({ error } = await supabase
          .from('push_notifications')
          .update({ status: 'read' })
          .eq('id', id.slice(5))
          .eq('user_id', user.id));
      } else if (id.startsWith('m-')) {
        // .select('id') expõe falha silenciosa de RLS (update sem permissão
        // afeta 0 linhas sem erro) — sem isso a UI fingia sucesso.
        ({ data: rows, error } = await supabase.from('maintenance_alerts').update({ is_read: true }).eq('id', id.slice(2)).select('id'));
      } else if (id.startsWith('p-')) {
        ({ data: rows, error } = await supabase.from('machine_predictions').update({ acknowledged_at: new Date().toISOString(), acknowledged_by: user.id } as never).eq('id', id.slice(2)).select('id'));
      } else if (id.startsWith('s-')) {
        return; // resumos diários são registros imutáveis, sem estado de leitura
      } else {
        ({ error } = await supabase
          .from('push_notifications')
          .update({ status: 'read' })
          .eq('id', id)
          .eq('user_id', user.id));
      }
      if (error) throw error;
      if (rows !== null && rows.length === 0) throw new Error('Sem permissão ou registro inexistente');
    },
    // A.10.12: marca na hora (lista + sino). Resumos diários são imutáveis:
    // não têm estado de leitura para antecipar.
    onMutate: async (id: string) => {
      if (id.startsWith('s-')) return {};
      await queryClient.cancelQueries({ queryKey: chaveLista });
      const anterior = queryClient.getQueryData<Notification[]>(chaveLista);
      if (anterior) {
        queryClient.setQueryData<Notification[]>(
          chaveLista,
          anterior.map((n) =>
            n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n,
          ),
        );
      }
      const contadorAnterior = queryClient.getQueryData<number>(chaveContador);
      if (typeof contadorAnterior === 'number' && contadorAnterior > 0) {
        queryClient.setQueryData<number>(chaveContador, contadorAnterior - 1);
      }
      return { anterior, contadorAnterior };
    },
    onSuccess: () => {
      invalidarAvisos();
    },
    onError: (error, _id, contexto) => {
      // Rollback: a lista volta ao estado anterior em vez de ficar "lida" numa
      // escrita que o banco recusou (RLS, registro inexistente).
      const { anterior, contadorAnterior } = (contexto ?? {}) as {
        anterior?: Notification[];
        contadorAnterior?: number;
      };
      if (anterior) queryClient.setQueryData<Notification[]>(chaveLista, anterior);
      if (typeof contadorAnterior === 'number') {
        queryClient.setQueryData<number>(chaveContador, contadorAnterior);
      }
      logger.error('Erro ao marcar notificação como lida', error, 'useNotifications');
      toast.error('Erro ao marcar notificação como lida');
    },
  });

  // A.10.12: desfazer da leitura. Sem isto um clique acidental tirava o aviso
  // do sino para sempre — cada fonte reverte o próprio campo de leitura.
  const markAsUnread = useMutation({
    mutationFn: async (id: string) => {
      const user = await AuthService.getUser();
      if (!user) throw new Error('Not authenticated');
      let error;
      let rows: unknown[] | null = null;
      if (id.startsWith('push-')) {
        ({ error } = await supabase
          .from('push_notifications')
          .update({ status: 'unread' })
          .eq('id', id.slice(5))
          .eq('user_id', user.id));
      } else if (id.startsWith('m-')) {
        ({ data: rows, error } = await supabase
          .from('maintenance_alerts')
          .update({ is_read: false })
          .eq('id', id.slice(2))
          .select('id'));
      } else if (id.startsWith('p-')) {
        ({ data: rows, error } = await supabase
          .from('machine_predictions')
          .update({ acknowledged_at: null, acknowledged_by: null } as never)
          .eq('id', id.slice(2))
          .select('id'));
      } else if (id.startsWith('s-')) {
        return; // resumos diários são registros imutáveis, sem estado de leitura
      } else {
        ({ error } = await supabase
          .from('push_notifications')
          .update({ status: 'unread' })
          .eq('id', id)
          .eq('user_id', user.id));
      }
      if (error) throw error;
      if (rows !== null && rows.length === 0) throw new Error('Sem permissão ou registro inexistente');
    },
    onMutate: async (id: string) => {
      if (id.startsWith('s-')) return {};
      await queryClient.cancelQueries({ queryKey: chaveLista });
      const anterior = queryClient.getQueryData<Notification[]>(chaveLista);
      if (anterior) {
        queryClient.setQueryData<Notification[]>(
          chaveLista,
          anterior.map((n) => (n.id === id ? { ...n, is_read: false, read_at: null } : n)),
        );
      }
      const contadorAnterior = queryClient.getQueryData<number>(chaveContador);
      if (typeof contadorAnterior === 'number') {
        queryClient.setQueryData<number>(chaveContador, contadorAnterior + 1);
      }
      return { anterior, contadorAnterior };
    },
    onSuccess: () => {
      invalidarAvisos();
    },
    onError: (error, _id, contexto) => {
      const { anterior, contadorAnterior } = (contexto ?? {}) as {
        anterior?: Notification[];
        contadorAnterior?: number;
      };
      if (anterior) queryClient.setQueryData<Notification[]>(chaveLista, anterior);
      if (typeof contadorAnterior === 'number') {
        queryClient.setQueryData<number>(chaveContador, contadorAnterior);
      }
      logger.error('Erro ao desfazer leitura da notificação', error, 'useNotifications');
      toast.error('Não foi possível desfazer a leitura');
    },
  });

  // A Central lista quatro fontes, mas `s-` (resumos diários) é imutável por
  // desenho. Marcar todas como lidas precisa cobrir as outras três: antes só
  // `push_notifications` era atualizada e o botão prometia "todas" deixando
  // alertas de manutenção e predições ainda não lidos na lista.
  const markAllAsRead = useMutation({
    mutationFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const [push, alerts, predictions] = await Promise.all([
        supabase
          .from('push_notifications')
          .update({ status: 'read' })
          .eq('user_id', user.id)
          .neq('status', 'read'),
        supabase
          .from('maintenance_alerts')
          .update({ is_read: true })
          .eq('is_read', false),
        supabase
          .from('machine_predictions')
          .update({ acknowledged_at: new Date().toISOString(), acknowledged_by: user.id } as never)
          .is('acknowledged_at', null)
          .eq('is_active', true),
      ]);

      // Só o primeiro erro é reportado: mensagem única na tela é melhor que
      // três toasts seguidos quando o Supabase está fora.
      if (push.error) throw push.error;
      if (alerts.error) throw alerts.error;
      if (predictions.error) throw predictions.error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['push-notifications-history'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-alerts-history'] });
      queryClient.invalidateQueries({ queryKey: ['ml-predictions-history'] });
      publicarAtualizacao([
        'notifications',
        'push-notifications-history',
        'maintenance-alerts-history',
        'ml-predictions-history',
      ]);
      toast.success('Todas as notificações marcadas como lidas');
    },
    onError: (error) => {
      logger.error('Erro ao marcar todas as notificações como lidas', error, 'useNotifications');
      toast.error('Erro ao marcar notificações como lidas');
    },
  });

  // "Excluir" só existe para push_notifications (registro pessoal do usuário).
  // Alertas de manutenção e predições são operacionais e compartilhados:
  // dispensá-los exigiria alterar is_resolved/is_active para toda a equipe —
  // isso é decisão de quem resolve a manutenção, não de quem limpa a central.
  const deleteNotification = useMutation({
    mutationFn: async (id: string) => {
      if (!id.startsWith('push-')) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('push_notifications')
        .delete()
        .eq('id', id.slice(5))
        .eq('user_id', user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['maintenance-alerts-history'] });
      queryClient.invalidateQueries({ queryKey: ['ml-predictions-history'] });
            queryClient.invalidateQueries({ queryKey: ['push-notifications-history'] });
      publicarAtualizacao([
        'notifications',
        'maintenance-alerts-history',
        'ml-predictions-history',
        'push-notifications-history',
      ]);
    },
    onError: (error) => {
      logger.error('Erro ao excluir notificação', error, 'useNotifications');
      toast.error('Erro ao excluir notificação');
    },
  });

  // Alertas de rotina (`cron_*`) também servem de registro de deduplicação para
    // a coleta de saúde: apagar a linha faz o mesmo alerta voltar no próximo
    // ciclo (a Central recria aviso já dispensado). Dispensar mantém o registro
  // no banco e tira o item da lista e do contador.
  const dismissNotification = useMutation({
    mutationFn: async (payload: { id: string; metadata?: Record<string, unknown> | null }) => {
      if (!payload.id.startsWith('push-')) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      const { error } = await supabase
        .from('push_notifications')
        .update({
          status: 'read',
          data: { ...(payload.metadata ?? {}), dismissed_at: new Date().toISOString() } as never,
        })
        .eq('id', payload.id.slice(5))
        .eq('user_id', user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['push-notifications-history'] });
      publicarAtualizacao(['notifications', 'push-notifications-history']);
    },
    onError: (error) => {
      logger.error('Erro ao dispensar notificação', error, 'useNotifications');
      toast.error('Erro ao dispensar notificação');
    },
  });

  // Realtime via useRealtimeChannel — handles StrictMode double-mount and userId
  // changes correctly. Channel name includes userId so each session is isolated.
  useRealtimeChannel(
    () => userId ? `notifications-realtime-${userId}` : 'notifications-pending',
    userId ? [{ event: 'INSERT', schema: 'public', table: 'push_notifications', filter: `user_id=eq.${userId}` }] : [],
    (payload) => {
      const notif = payload.new as {
        id?: string; title: string; body: string;
        data?: { type?: string } | null;
      };
      // O marcador de dedupe do e-mail tambem chega por INSERT: nao e' aviso ao
      // usuario, entao nao abre pop-up nem invalida a lista/contador.
      if (notif.data?.type === MARCADOR_INTERNO) return;
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      notifyPushOnce(notif.id, notif.title, notif.body);
    },
  );

  return {
    notifications, unreadCount, isLoading,
    isError,
    error: isError ? (error as Error).message || 'Falha ao carregar notificações' : null,
    markAsRead: markAsRead.mutate, markAsUnread: markAsUnread.mutate,
    markAllAsRead: markAllAsRead.mutate,
    deleteNotification: deleteNotification.mutate,
    dismissNotification: dismissNotification.mutate,
  };
}

// Helper function for status change notifications
export function notifyStatusChange(clientName: string, oldStatus: string, newStatus: string) {
  if (process.env.NODE_ENV === 'development') {
    logger.info(`Status changed for ${clientName}: ${oldStatus} -> ${newStatus}`, { clientName, oldStatus, newStatus }, 'Status Notification');
  }
}
