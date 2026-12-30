// A.18b.4: registro unico dos enderecos de tela. Antes o mesmo caminho estava
// escrito a mao em navegacao, sidebar, atalhos, comandos e prefetch — renomear
// uma rota exigia cacar strings em varios arquivos.
export const ROUTE_PATHS = {
  home: '/',
  efficiency: '/efficiency',
  operator: '/operator',
  kpis: '/kpis',
  oee: '/oee',
  operatorProductivity: '/operator-productivity',
  shiftHandover: '/shift-handover',
  bi: '/bi',
  executive: '/executive',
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
  digitalTwin: '/digital-twin',
  manutencaoAutonoma: '/manutencao-autonoma',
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
  home: { label: 'Painel', prefetch: true },
  efficiency: { label: 'Eficiencia', allowedRoles: ['coordinator', 'manager'], prefetch: true },
  operator: { label: 'Vista do operador', prefetch: true },
  kpis: { label: 'Indicadores', allowedRoles: ['coordinator', 'manager'], prefetch: true },
  oee: { label: 'OEE', allowedRoles: ['coordinator', 'manager'] },
  operatorProductivity: { label: 'Produtividade por operador', allowedRoles: ['coordinator', 'manager'] },
  shiftHandover: { label: 'Passagem de turno' },
  bi: { label: 'BI', allowedRoles: ['coordinator', 'manager'] },
  executive: { label: 'Painel executivo', allowedRoles: ['coordinator', 'manager'] },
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
  digitalTwin: { label: 'Gemeo digital', allowedRoles: ['coordinator', 'manager'] },
  // A.4.62: o checklist de manutencao autonoma e rotina do OPERADOR.
  manutencaoAutonoma: { label: 'Manutenção Autônoma', allowedRoles: ['coordinator', 'manager', 'operator', 'admin'], prefetch: true },
};
