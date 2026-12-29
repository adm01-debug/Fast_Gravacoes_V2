import { useCallback, useRef, useEffect } from 'react';
import { usePushNotifications } from '@/features/notifications/hooks/usePushNotifications';
import { useNotificationSounds } from '@/features/notifications/hooks/useNotificationSounds';
import { supabase } from '@/integrations/supabase/client';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { MaintenanceAlert } from '@/features/maintenance/hooks/types';
import { toast } from 'sonner';

export interface TPMNotificationPreferences {
  upcomingMaintenance: boolean;
  dueMaintenance: boolean;
  overdueMaintenance: boolean;
  criticalAlerts: boolean;
  soundEnabled: boolean;
}

const DEFAULT_PREFERENCES: TPMNotificationPreferences = {
  upcomingMaintenance: true,
  dueMaintenance: true,
  overdueMaintenance: true,
  criticalAlerts: true,
  soundEnabled: true,
};

const STORAGE_KEY = 'tpm_notification_preferences';

const getPreferences = (): TPMNotificationPreferences => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? { ...DEFAULT_PREFERENCES, ...JSON.parse(stored) } : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
};

export const saveTPMNotificationPreferences = (prefs: Partial<TPMNotificationPreferences>) => {
  const current = getPreferences();
  const updated = { ...current, ...prefs };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)); } catch { /* quota exceeded or private browsing */ }
  return updated;
};

/**
 * O alerta de manutencao deve tocar som? Depende da permissao do navegador e
 * das preferencias (som ligado + aquele tipo de alerta ligado). Fica fora do
 * hook porque `NotificationsPage` pergunta isso ao chegar o evento em tempo
 * real, antes de montar qualquer componente.
 */
export const tpmAlertHasSound = (alertType: string) => {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  const prefs = getPreferences();
  if (!prefs.soundEnabled) return false;
  return (alertType === 'critical' && prefs.criticalAlerts) || (alertType === 'overdue' && prefs.overdueMaintenance);
};

// `NotificationIntegrator` e cada tela que use alertas de manutencao (dashboard
// de TPM, configuracoes) montam este hook. Com o dedup por `useRef`, o mesmo
// alerta virava uma notificacao por tela montada - tres abas abertas, tres
// avisos iguais. O conjunto e compartilhado pelo modulo para que o alerta seja
// avisado uma unica vez, na primeira tela que o receber.
const alertasJaAvisados = new Set<string>();

/** Zera o dedup global (isolamento entre testes). */
export const __resetAlertasJaAvisados = () => alertasJaAvisados.clear();

export const useTPMNotifications = () => {
  const {
    permission,
    isSupported,
    requestPermission,
    sendNotification
  } = usePushNotifications();
  const { playAlertSound } = useNotificationSounds();
  const notifiedAlertsRef = useRef<Set<string>>(new Set());

  // Send maintenance alert notification
  const sendMaintenanceNotification = useCallback((alert: MaintenanceAlert) => {
    const prefs = getPreferences();

    // Check if this alert type is enabled
    const shouldNotify =
      (alert.alert_type === 'upcoming' && prefs.upcomingMaintenance) ||
      (alert.alert_type === 'due' && prefs.dueMaintenance) ||
      (alert.alert_type === 'overdue' && prefs.overdueMaintenance) ||
      (alert.alert_type === 'predictive' && prefs.criticalAlerts) ||
      (alert.alert_type === 'critical' && prefs.criticalAlerts);

    if (!shouldNotify) return null;

    // Don't notify for already notified alerts
    if (notifiedAlertsRef.current.has(alert.id) || alertasJaAvisados.has(alert.id)) return null;
    notifiedAlertsRef.current.add(alert.id);
    alertasJaAvisados.add(alert.id);

    // Play sound for critical and overdue alerts
    if (prefs.soundEnabled && (alert.alert_type === 'critical' || alert.alert_type === 'overdue')) {
      playAlertSound();
    }

    const iconMap: Record<string, string> = {
      upcoming: '📅',
      due: '⚠️',
      overdue: '🔴',
      critical: '🚨',
      predictive: '🧠',
    };

    const titleMap: Record<string, string> = {
      upcoming: 'Manutenção Próxima',
      due: 'Manutenção Vencendo',
      overdue: 'Manutenção Atrasada',
      critical: 'ALERTA CRÍTICO',
      predictive: 'PREDIÇÃO IA: RISCO DE FALHA',
    };

    const machineName = alert.machine?.name || 'Máquina desconhecida';

    return sendNotification({
      title: `${iconMap[alert.alert_type as string]} ${titleMap[alert.alert_type as string]}`,
      body: `${machineName}: ${alert.message}`,
      tag: `tpm-alert-${alert.id}`,
      requireInteraction: alert.alert_type === 'critical' || alert.alert_type === 'overdue',
      data: { route: '/tpm', type: 'maintenance', alertId: alert.id }
    });
  }, [sendNotification, playAlertSound]);

  // Send overdue alert
  const sendOverdueAlert = useCallback((machineName: string, scheduleName: string, daysOverdue: number) => {
    const prefs = getPreferences();
    if (!prefs.overdueMaintenance) return null;

    if (prefs.soundEnabled) {
      playAlertSound();
    }

    return sendNotification({
      title: '🔴 Manutenção Atrasada',
      body: `${machineName} - ${scheduleName}: ${daysOverdue} dias de atraso`,
      tag: `tpm-overdue-${machineName}-${scheduleName}`,
      requireInteraction: true,
      data: { route: '/tpm', type: 'overdue' }
    });
  }, [sendNotification, playAlertSound]);

  // Send critical alert
  const sendCriticalAlert = useCallback((machineName: string, message: string) => {
    const prefs = getPreferences();
    if (!prefs.criticalAlerts) return null;

    if (prefs.soundEnabled) {
      playAlertSound();
    }

    return sendNotification({
      title: '🚨 ALERTA CRÍTICO DE MANUTENÇÃO',
      body: `${machineName}: ${message}`,
      tag: `tpm-critical-${machineName}`,
      requireInteraction: true,
      data: { route: '/tpm', type: 'critical' }
    });
  }, [sendNotification, playAlertSound]);

  // Send maintenance due today notification
  const sendDueTodayAlert = useCallback((machineName: string, scheduleName: string) => {
    const prefs = getPreferences();
    if (!prefs.dueMaintenance) return null;

    return sendNotification({
      title: '⚠️ Manutenção para Hoje',
      body: `${machineName} - ${scheduleName} vence hoje`,
      tag: `tpm-due-${machineName}-${scheduleName}`,
      data: { route: '/tpm', type: 'due' }
    });
  }, [sendNotification]);

  // Send upcoming reminder
  const sendUpcomingReminder = useCallback((machineName: string, scheduleName: string, daysUntilDue: number) => {
    const prefs = getPreferences();
    if (!prefs.upcomingMaintenance) return null;

    return sendNotification({
      title: '📅 Manutenção Próxima',
      body: `${machineName} - ${scheduleName} em ${daysUntilDue} dias`,
      tag: `tpm-upcoming-${machineName}-${scheduleName}`,
      data: { route: '/tpm', type: 'upcoming' }
    });
  }, [sendNotification]);

  // Send test notification
  const sendTestNotification = useCallback(async (machineId: string, channel: 'email' | 'whatsapp' | 'push', forceSend = false): Promise<{ success: boolean; needsValidation?: boolean; recipients: unknown[]; machine?: { name: string; code: string }; reason?: string }> => {
    try {
      const { data: settings } = await supabase
        .from('user_notification_settings')
        .select('*');

      const { data: machine } = await supabase
        .from('machines')
        .select('name, code')
        .eq('id', machineId)
        .single();

      if (!machine) throw new Error('Máquina não encontrada');

      const recipients = settings?.filter(s => {
        const isChannelEnabled =
          (channel === 'email' && s.email_enabled) ||
          (channel === 'whatsapp' && s.whatsapp_enabled) ||
          (channel === 'push' && s.push_enabled);

        const machineFilters = s.machine_filters || [];
        const isMachineAllowed = machineFilters.length === 0 || machineFilters.includes(machineId);

        return isChannelEnabled && isMachineAllowed;
      }) || [];

      if (recipients.length === 0) {
        toast.warning('Nenhum destinatário configurado para este canal e máquina.');
        return { success: false, recipients: [] };
      }

      if (!forceSend) {
        return { success: true, needsValidation: true, recipients, machine };
      }

      const machineName = machine.name;

      // Etapa 223: a trilha tpm_notification_logs so aceita escrita do servidor
      // (service role) - o navegador nao grava mais nada nela. E-mail e WhatsApp
      // passam pela ponte autenticada tpm-notification-test, que resolve o
      // provedor no servidor e devolve sucesso, destinatarios e motivo.
      const destinatarios = recipients.map((r) => r.user_id);

      if (channel === 'email' || channel === 'whatsapp') {
        const { data: resposta, error: bridgeError } = await supabase.functions.invoke(
          'tpm-notification-test',
          { body: { channel, machine_id: machineId, recipient_ids: destinatarios } },
        );

        const motivo = resposta?.ok === false
          ? (resposta.error?.code ?? 'test_request_failed')
          : (resposta?.data?.reason ?? (bridgeError ? 'test_request_failed' : undefined));

        if (bridgeError || resposta?.ok === false || !resposta?.data?.success) {
          toast.error(
            motivo === 'provider_not_configured'
              ? `Canal ${channel} sem provedor de envio configurado - nada foi enviado.`
              : resposta?.data?.error ?? resposta?.error?.message ?? `Nao foi possivel enviar o teste por ${channel}.`,
          );
          return { success: false, recipients, reason: motivo ?? 'test_request_failed' };
        }

        toast.success(`Teste de ${channel} entregue ao provedor para ${resposta.data.sent ?? destinatarios.length} destinatario(s).`);
        return { success: true, recipients };
      }

      const delivered = sendNotification({
        title: '🚨 Teste de Notificação TPM',
        body: `Máquina: ${machineName} - Este é um teste para ${recipients.length} destinatários.`,
        tag: 'tpm-test',
      });

      const { error: logError } = await supabase.functions.invoke('security-alert', {
        body: {
          event_type: 'notification_test',
          machine_id: machineId,
          channel,
          severity: 'low',
          status: delivered ? 'success' : 'failure',
          error_message: delivered ? null : 'Push não entregue (permissão negada ou navegador sem suporte)',
          recipient: `${recipients.length} destinatários`,
          payload: { test: true, machine_name: machineName, recipients: recipients.map(r => r.user_id) },
        },
      });

      if (logError) throw logError;

      if (!delivered) {
        toast.error('Notificação push não entregue: permissão negada ou navegador sem suporte.');
        return { success: false, recipients, reason: 'push_not_delivered' };
      }

      toast.success(`Alerta de teste solicitado via push neste navegador. Os ${recipients.length} destinatários cadastrados não recebem neste teste (envio em massa é da edge function) e a exibição depende do próprio sistema operacional.`);
      return { success: true, recipients };
    } catch {

      toast.error('Erro ao processar notificação de teste');
      return { success: false, recipients: [] };
    }
  }, [sendNotification]);

  // Cleanup old notified alerts periodically
  useEffect(() => {
    const cleanup = setInterval(() => {
      if (notifiedAlertsRef.current.size > 100) {
        const arr = Array.from(notifiedAlertsRef.current);
        notifiedAlertsRef.current = new Set(arr.slice(-50));
      }
      if (alertasJaAvisados.size > 200) {
        const arr = Array.from(alertasJaAvisados);
        alertasJaAvisados.clear();
        arr.slice(-100).forEach((id) => alertasJaAvisados.add(id));
      }
    }, 5 * 60 * 1000);

    return () => clearInterval(cleanup);
  }, []);

  return {
    permission,
    isSupported,
    requestPermission,
    sendMaintenanceNotification,
    sendOverdueAlert,
    sendCriticalAlert,
    sendDueTodayAlert,
    sendUpcomingReminder,
    getPreferences,
    savePreferences: saveTPMNotificationPreferences,
    sendTestNotification,
  };
};

/**
 * Unico assinante dos alertas de manutencao em tempo real: montar so no
 * NotificationIntegrator. Antes vivia dentro de `useTPMNotifications`, que cada
 * tela monta - cada tela registrava o proprio canal e o alerta aparecia varias
 * vezes.
 */
export const useTPMAlertListener = () => {
  const { sendMaintenanceNotification } = useTPMNotifications();
  // O useRealtimeChannel guarda o callback da 1a renderizacao; o ref entrega o atual.
  const notificarRef = useRef(sendMaintenanceNotification);
  useEffect(() => {
    notificarRef.current = sendMaintenanceNotification;
  }, [sendMaintenanceNotification]);

  // So INSERT: resolver ou marcar como lido e' UPDATE e nao pode avisar de novo.
  useRealtimeChannel('tpm-alerts-notifications', [{ table: 'maintenance_alerts' }], async (payload) => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    // UPDATE e DELETE chegam aqui quando o alerta e' resolvido, marcado como
    // lido ou apagado. Avisar nesses casos transformava "marcar como lido" em
    // novo aviso na tela do operador: so' INSERT e' alerta novo.
    if (payload.eventType !== 'INSERT') return;
    const newAlert = payload.new as unknown as MaintenanceAlert;
    if (alertasJaAvisados.has(newAlert.id)) return;

    const { data: machine } = await supabase
      .from('machines')
      .select('id, name, code')
      .eq('id', newAlert.machine_id)
      .single();

    notificarRef.current({ ...newAlert, machine: machine || undefined });
  });
};
