import type { UserNotificationSettings } from '../hooks/useNotificationSettings';

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'urgent';
  category: string | null;
  source_system: string;
  is_read: boolean;
  read_at: string | null;
  action_url: string | null;
  action_label: string | null;
  priority: number;
  group_count: number;
  is_grouped: boolean;
  created_at: string;
    /** `data` cru do push: a Central usa `type`/`jobid` para dispensar alerta de rotina sem perder o registro de dedupe. */
    metadata?: Record<string, unknown>;
}

/**
 * A.8.45: este tipo descrevia uma tabela `notification_settings` que nunca
 * existiu em nenhuma migration. O nome continua exportado (ha codigo e teste
 * importando do barrel), mas agora aponta para o formato real da tabela
 * `user_notification_settings`, declarado em `hooks/useNotificationSettings`.
 */
export type NotificationSettings = UserNotificationSettings;
