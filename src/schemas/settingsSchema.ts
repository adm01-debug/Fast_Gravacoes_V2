import { z } from 'zod';

export const settingsSchema = z.object({
  language: z.enum(['pt-BR', 'en-US', 'es-ES']).default('pt-BR'),
  dateFormat: z.string().default('dd/MM/yyyy'),
  timeFormat: z.enum(['12h', '24h']).default('24h'),
  notificationsEnabled: z.boolean().default(true),
  soundEnabled: z.boolean().default(true),
  hapticEnabled: z.boolean().default(true),
  shortcutsEnabled: z.boolean().default(true),
  highContrastEnabled: z.boolean().default(false),
  compactMode: z.boolean().default(false),
  /** A.18.95: escala do texto base do sistema (index.css troca o rem). */
  fontScale: z.enum(['padrao', 'grande', 'maior']).default('padrao'),
  autoTheme: z.boolean().default(false),
  sessionTimeout: z.number().int().min(5).max(120).default(30),
});

export type SettingsData = z.infer<typeof settingsSchema>;
