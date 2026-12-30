/* eslint-disable react-hooks/immutability, react-hooks/exhaustive-deps -- Padrões intencionais: sync com sistemas externos, memoização manual por performance, integração com libs (dnd-kit, framer-motion, supabase realtime). */
/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useState, useEffect, useCallback } from 'react';
import { useToast } from '@/hooks/use-toast';
import { createAppError } from '@/lib/errorHandling';
import { logger } from '@/lib/logger';
import { navigateTo } from '@/lib/navigation';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth';

// Chave publica VAPID. Sem ela o navegador nao assina e o push nunca chega.
const DEFAULT_VAPID_PUBLIC_KEY = 'BNqegy2GmfICoO05Urf9cuBPcEBFBUXhZSQQbQUvT0xta8hOQU3iZOwUnLh4ahv0qA5hELrJCkPf7xE4B99psuo';
const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) || DEFAULT_VAPID_PUBLIC_KEY;

const urlBase64ToUint8Array = (base64String: string): Uint8Array => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) output[i] = rawData.charCodeAt(i);
  return output;
};

const PUSH_NOTIFICATIONS_ERROR_CONTEXT = {
  requestPermission: { entity: 'push_notifications', operation: 'request_permission' },
  sendNotification: { entity: 'push_notifications', operation: 'send' },
  subscribe: { entity: 'push_notifications', operation: 'subscribe' },
  unsubscribe: { entity: 'push_notifications', operation: 'unsubscribe' },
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
  const { toast } = useToast();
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

  const registrarSubscription = useCallback(async (): Promise<boolean> => {
    if (!user) return false;
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();

      const current = subscription || await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as unknown as BufferSource,
      });

      const json = current.toJSON();
      if (!json.keys?.p256dh || !json.keys?.auth) {
        createAppError(new Error('Subscription keys not available'), PUSH_NOTIFICATIONS_ERROR_CONTEXT.subscribe);
        return false;
      }

      const { error } = await supabase.from('push_subscriptions').upsert({
        user_id: user.id,
        endpoint: current.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      }, { onConflict: 'user_id,endpoint' });

      if (error) {
        createAppError(error, PUSH_NOTIFICATIONS_ERROR_CONTEXT.subscribe);
        return false;
      }
      return true;
    } catch (error) {
      createAppError(error, PUSH_NOTIFICATIONS_ERROR_CONTEXT.subscribe);
      return false;
    }
  }, [user]);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!isSupported) {
      toast({
        title: "Notificações não suportadas",
        description: "Seu navegador não suporta notificações push.",
        variant: "destructive"
      });
      return false;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result === 'granted') {
        // Pedir permissao nao entrega nada: quem envia le push_subscriptions.
        // Sem assinar o Web Push e gravar o endpoint, o usuario via "ativado"
        // e nao recebia nenhum alerta.
        const registrado = await registrarSubscription();
        if (!registrado) {
          toast({
            title: "Notificações parcialmente ativas",
            description: "Permissão concedida, mas não foi possível registrar este aparelho. Recarregue e tente de novo.",
            variant: "destructive"
          });
          return false;
        }
        setIsSubscribed(true);
        toast({
          title: "Notificações ativadas",
          description: "Você receberá alertas críticos em tempo real."
        });
        return true;
      } else if (result === 'denied') {
        toast({
          title: "Notificações bloqueadas",
          description: "Por favor, habilite nas configurações do navegador.",
          variant: "destructive"
        });
        return false;
      }
      return false;
    } catch (error) {
      const appError = createAppError(error, PUSH_NOTIFICATIONS_ERROR_CONTEXT.requestPermission);
     logger.warn(appError.message, appError, 'usePushNotifications');
      return false;
    }
  }, [isSupported, toast, registrarSubscription]);

  const sendNotification = useCallback((options: NotificationOptions) => {
    if (!isSupported) {
      return null;
    }

    if (permission !== 'granted') {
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
     logger.warn(appError.message, appError, 'usePushNotifications');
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
      // Desassinar no navegador tambem: apagar so a linha do banco deixava o
      // aparelho inscrito e um push antigo voltava a aparecer.
      try {
        const registration = await navigator.serviceWorker.ready;
        const sub = await registration.pushManager.getSubscription();
        if (sub) await sub.unsubscribe();
      } catch (error) {
        createAppError(error, PUSH_NOTIFICATIONS_ERROR_CONTEXT.subscribe);
      }

      // A.10.49: engolir o erro do delete deixava a linha viva no banco e o
      // push voltava a chegar logo depois de "desativar".
      const { error: erroDelete } = await supabase
        .from('push_subscriptions')
        .delete()
        .eq('user_id', user.id);

      if (erroDelete) {
        const appError = createAppError(erroDelete, PUSH_NOTIFICATIONS_ERROR_CONTEXT.unsubscribe);
       logger.warn(appError.message, appError, 'usePushNotifications');
        toast({
          title: "Não foi possível desativar no servidor",
          description: "As notificações push continuam ativas. Tente novamente.",
          variant: "destructive"
        });
        return false;
      }

      setIsSubscribed(false);
      toast({
        title: "Notificações desativadas",
        description: "Você não receberá mais alertas push."
      });
      return true;
    } catch (error) {
      const appError = createAppError(error, PUSH_NOTIFICATIONS_ERROR_CONTEXT.subscribe);
     logger.warn(appError.message, appError, 'usePushNotifications');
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
