// A.8.9: tipos do painel "Atividade Recente". Antes vinham de
// `features/admin/hooks/useActivityLog`, um hook de estado em memória que era
// código morto (ninguém chamava addEntry); a trilha real é `useRecentActivity`.
export type ActivityType =
  | "create"
  | "update"
  | "delete"
  | "view"
  | "login"
  | "logout"
  | "settings"
  | "error"
  | "success"
  | "warning";

export interface ActivityLogEntry {
  id: string;
  type: ActivityType;
  title: string;
  description?: string;
  user?: {
    name: string;
    avatar?: string;
  };
  timestamp: Date;
  metadata?: Record<string, unknown>;
  changes?: {
    field: string;
    from?: string;
    to?: string;
  }[];
}
