// A.18b.4: registro unico dos enderecos de tela. Antes o mesmo caminho estava
// escrito a mao em navegacao, sidebar, atalhos, comandos e prefetch — renomear
// uma rota exigia cacar strings em varios arquivos.
export const ROUTE_PATHS = {
  newJob: '/new-job',
  kanban: '/kanban',
  pending: '/pending',
  assistant: '/assistant',
  machines: '/machines',
  knowledge: '/knowledge',
  documents: '/documents',
  scanner: '/scanner',
  packaging: '/packaging',
  kiosk: '/kiosk',
  alerts: '/alerts',
  gamification: '/gamification',
  settings: '/settings',
  archivedJobs: '/archived-jobs',
} as const;

export type RoutePath = (typeof ROUTE_PATHS)[keyof typeof ROUTE_PATHS];
export type RouteRole = 'coordinator' | 'manager' | 'operator' | 'admin';

export interface RouteMeta {
  /** Nome que aparece para o usuario. */
  label: string;
  /** Papeis que a rota aceita em AppRoutes (mesma regra do ProtectedPage). */
  allowedRoles?: RouteRole[];
  /** Tela grande que vale baixar o chunk no hover do link. */
  prefetch?: boolean;
}

export const ROUTE_META: Record<keyof typeof ROUTE_PATHS, RouteMeta> = {
  newJob: { label: 'Nova ordem', allowedRoles: ['coordinator', 'manager'], prefetch: true },
  kanban: { label: 'Kanban', allowedRoles: ['coordinator', 'manager', 'operator'], prefetch: true },
  pending: { label: 'Fila pendente', allowedRoles: ['coordinator'], prefetch: true },
  assistant: { label: 'Assistente tecnico', prefetch: true },
  machines: { label: 'Maquinas', allowedRoles: ['coordinator', 'manager'] },
  knowledge: { label: 'Base de conhecimento', prefetch: true },
  documents: { label: 'Documentos', allowedRoles: ['coordinator', 'manager', 'admin'] },
  scanner: { label: 'Leitor de QR' },
  packaging: { label: 'Embalagem', allowedRoles: ['coordinator', 'manager', 'operator'] },
  kiosk: { label: 'Quiosque' },
  alerts: { label: 'Alertas' },
  gamification: { label: 'Gamificacao' },
  settings: { label: 'Configuracoes', allowedRoles: ['coordinator', 'manager'] },
  archivedJobs: { label: 'OS arquivadas', allowedRoles: ['coordinator', 'manager'] },
};
