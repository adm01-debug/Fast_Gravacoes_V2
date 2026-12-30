export interface NotificationChannel {
  email: boolean;
  push: boolean;
  inApp: boolean;
}

export interface NotificationCategory {
  id: string;
  label: string;
  enabled: boolean;
  channels: NotificationChannel;
}

export interface DNDSchedule {
  enabled: boolean;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  days: number[]; // 0=Sun, 6=Sat
}

export interface DigestSettings {
  enabled: boolean;
  frequency: 'daily' | 'weekly';
  hour: number;
  day?: number; // 0=Sun for weekly
}

export interface NotificationPreferences {
  categories: NotificationCategory[];
  dnd: DNDSchedule;
  digest: DigestSettings;
  groupSimilar: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  /**
   * Etapa 198 — avisos disparados por tempo real (sino/push fora do React).
   * Viviam num formato paralelo de `localStorage` que o app nunca lia; agora
   * fazem parte da mesma preferência e são lidos por
   * `lib/notificationPreferencesStore`.
   */
  realtimeAlerts: {
    delayedJobs: boolean;
    lowBuffer: boolean;
    criticalBuffer: boolean;
    bottleneck: boolean;
    statusChanges: boolean;
    productionComplete: boolean;
    goalAlerts: boolean;
    oeeAlerts: boolean;
  };
}
