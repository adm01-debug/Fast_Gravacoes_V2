/* eslint-disable react-hooks/immutability, react-hooks/exhaustive-deps -- Padrões intencionais: sync com sistemas externos, memoização manual por performance, integração com libs (dnd-kit, framer-motion, supabase realtime). */
/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { createAppError } from '@/lib/errorHandling';
import { navigateTo } from '@/lib/navigation';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth';
import { logger } from '@/lib/logger';
import { registrarAssinaturaPush } from '../lib/registrarAssinaturaPush';

const PUSH_NOTIFICATIONS_ERROR_CONTEXT = {
  requestPermission: { entity: 'push_notifications', operation: 'request_permission' },
  sendNotification: { entity: 'push_notifications', operation: 'send' },
  subscribe: { entity: 'push_notifications', operation: 'subscribe' },
};

interface NotificationOptions {
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  requireInteraction?: boolean;
  data?: Record<string, unknown>;
}

export const usePushNotifications = () => {
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [isSupported, setIsSupported] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth();

  useEffect(() => {
    // Check if notifications are supported
    const supported = 'Notification' in window && 'serviceWorker' in navigator;
    setIsSupported(supported);

    if (supported) {
      setPermission(Notification.permission);

      // Check if already subscribed
      if (user) {
        checkSubscription();
      } else {
        setIsLoading(false);
      }
    } else {
      setIsLoading(false);
    }
  }, [user]);

  const checkSubscription = async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }

    try {
      // Um usuário pode ter múltiplas subscriptions (ex: vários dispositivos/endpoints).
      // Então NÃO podemos usar .single() aqui (vira 406 quando há 0 ou >1 registros).
      const { data, error } = await supabase
        .from('push_subscriptions')
        .select('id')
        .eq('user_id', user.id)
        .limit(1);

      if (error) throw error;

      setIsSubscribed((data?.length ?? 0) > 0);
    } catch {
      setIsSubscribed(false);
    } finally {
      setIsLoading(false);
    }
  };

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!isSupported) {
      toast.error("Notificações não suportadas", { description: "Seu navegador não suporta notificações push." });
      return false;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result === 'granted') {
        if (!user) {
          toast("Notificações ativadas", { description: "Você receberá alertas críticos em tempo real." });
          return true;
        }

        // Permissão concedida não basta: sem a inscrição salva o servidor não
        // tem para onde enviar. Se o endpoint não gravar, avisamos em vez de
        // prometer um alerta que nunca chega.
        let assinou = false;
        try {
          assinou = await registrarAssinaturaPush(user.id);
        } catch (error) {
          logger.warn('Falha ao registrar inscrição de push', error, 'usePushNotifications');
        }

        if (assinou) {
          setIsSubscribed(true);
          toast("Notificações ativadas", { description: "Você receberá alertas críticos em tempo real." });
          return true;
        }

        toast.error("Permissão liberada, mas o aparelho não foi registrado", { description: "Ative as notificações em Configurações › Notificações para este dispositivo." });
        return true;
      } else if (result === 'denied') {
        toast.error("Notificações bloqueadas", { description: "Por favor, habilite nas configurações do navegador." });
        return false;
      }
      return false;
    } catch (error) {
      const appError = createAppError(error, PUSH_NOTIFICATIONS_ERROR_CONTEXT.requestPermission);
      logger.warn('Falha ao pedir permissao de push', appError, 'usePushNotifications');
      return false;
    }
  }, [isSupported, toast, user]);

  const sendNotification = useCallback((options: NotificationOptions) => {
    // `isSupported`/`permission` são estado lido na montagem. Quem libera o
    // aviso no pop-up do navegador depois de a tela abrir só passaria a
    // receber notificação no próximo carregamento; por isso o envio confere o
    // valor atual em vez do que foi capturado.
    const suportadoAgora =
      typeof Notification !== 'undefined' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    if (!suportadoAgora) {
      return null;
    }

    const permitidoAgora = typeof Notification !== 'undefined' ? Notification.permission : permission;
    if (permitidoAgora !== 'granted') {
      return null;
    }

    try {
      const notification = new Notification(options.title, {
        body: options.body,
        icon: options.icon || '/favicon.ico',
        tag: options.tag,
        requireInteraction: options.requireInteraction || false,
        data: options.data
      });

      notification.onclick = () => {
        window.focus();
        notification.close();

        // Navigate to specific page if data contains a route
        // Using navigateTo helper for React Router integration
        if (options.data?.route && typeof options.data.route === 'string') {
          navigateTo(options.data.route);
        }
      };

      return notification;
    } catch (error) {
      const appError = createAppError(error, PUSH_NOTIFICATIONS_ERROR_CONTEXT.sendNotification);
      logger.warn('Falha ao disparar notificacao push', appError, 'usePushNotifications');
      return null;
    }
  }, [isSupported, permission]);

  // Notification types for different alert scenarios
  const sendDelayedJobAlert = useCallback((jobInfo: { orderNumber: string; product: string; client: string }) => {
    return sendNotification({
      title: '⚠️ Job Atrasado',
      body: `${jobInfo.orderNumber} - ${jobInfo.product} (${jobInfo.client})`,
      tag: `delayed-${jobInfo.orderNumber}`,
      requireInteraction: true,
      data: { route: '/alerts', type: 'delayed' }
    });
  }, [sendNotification]);

  const sendLowBufferAlert = useCallback((technique: string, count: number) => {
    return sendNotification({
      title: '🔴 Buffer Baixo',
      body: `${technique}: apenas ${count} jobs "no jeito"`,
      tag: `buffer-${technique}`,
      requireInteraction: true,
      data: { route: '/alerts', type: 'buffer' }
    });
  }, [sendNotification]);

  const sendBottleneckAlert = useCallback((technique: string, occupancy: number) => {
    return sendNotification({
      title: '⚡ Gargalo Detectado',
      body: `${technique}: ${occupancy}% de ocupação`,
      tag: `bottleneck-${technique}`,
      requireInteraction: true,
      data: { route: '/efficiency', type: 'bottleneck' }
    });
  }, [sendNotification]);

  const sendStatusChangeAlert = useCallback((jobInfo: { orderNumber: string; oldStatus: string; newStatus: string }) => {
    return sendNotification({
      title: '🔄 Status Alterado',
      body: `${jobInfo.orderNumber}: ${jobInfo.oldStatus} → ${jobInfo.newStatus}`,
      tag: `status-${jobInfo.orderNumber}`,
      data: { route: '/kanban', type: 'status' }
    });
  }, [sendNotification]);

  const sendProductionCompleteAlert = useCallback((jobInfo: { orderNumber: string; product: string; operator: string }) => {
    return sendNotification({
      title: '✅ Produção Finalizada',
      body: `${jobInfo.orderNumber} - ${jobInfo.product} por ${jobInfo.operator}`,
      tag: `complete-${jobInfo.orderNumber}`,
      data: { route: '/', type: 'complete' }
    });
  }, [sendNotification]);

  // Unsubscribe from push notifications
  const unsubscribe = useCallback(async (): Promise<boolean> => {
    if (!user) return false;

    setIsLoading(true);
    try {
      await supabase
        .from('push_subscriptions')
        .delete()
        .eq('user_id', user.id);

      setIsSubscribed(false);
      toast("Notificações desativadas", { description: "Você não receberá mais alertas push." });
      return true;
    } catch (error) {
      const appError = createAppError(error, PUSH_NOTIFICATIONS_ERROR_CONTEXT.subscribe);
      logger.warn('Falha ao cancelar inscricao de push', appError, 'usePushNotifications');
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  return {
    permission,
    isSupported,
    isSubscribed,
    isLoading,
    requestPermission,
    unsubscribe,
    sendNotification,
    // Specific alert types
    sendDelayedJobAlert,
    sendLowBufferAlert,
    sendBottleneckAlert,
    sendStatusChangeAlert,
    sendProductionCompleteAlert
  };
};
