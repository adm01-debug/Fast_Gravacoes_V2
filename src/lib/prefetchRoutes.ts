// Maps de rota -> import dinamico usados pelo prefetch.
// Separado de `prefetch.ts` para que quem so precisa do mapa (ou das
// funcoes de prefetch) nao arraste todas as paginas e nao feche ciclo com
// elas (etapa 120 do plano de QA: ciclos de importacao).

const routeModules: Record<string, () => Promise<unknown>> = {
  '/': () => import('@/pages/Index'),
  '/calendar/daily': () => import('@/pages/DailyCalendar'),
  '/calendar/weekly': () => import('@/pages/WeeklyCalendar'),
  '/kanban': () => import('@/pages/KanbanBoard'),
  '/pending': () => import('@/pages/PendingQueue'),
  '/efficiency': () => import('@/pages/EfficiencyDashboard'),
  '/kpis': () => import('@/pages/KPIDashboard'),
  '/alerts': () => import('@/pages/AlertsDashboard'),
  '/knowledge': () => import('@/pages/TechnicalKnowledgeBase'),
  '/operator': () => import('@/pages/OperatorView'),
  '/scanner': () => import('@/pages/QRScannerPage'),
  '/assistant': () => import('@/pages/TechnicalAssistantPage'),
  '/integrations/bitrix24': () => import('@/pages/Bitrix24ConfigPage'),
  '/design-system': () => import('@/pages/DesignSystemPage'),
  '/auth': () => import('@/pages/AuthPage'),
  '/operator-productivity': () => import('@/pages/OperatorProductivityPage'),
  '/operator-history': () => import('@/pages/OperatorHistoryPage'),
  '/machines': () => import('@/pages/MachinesPage'),
  '/inventory': () => import('@/pages/InventoryPage'),
  '/tpm': () => import('@/pages/TPMDashboard'),
  '/manutencao-autonoma': () => import('@/pages/ManutencaoAutonomaPage'),
  '/settings': () => import('@/pages/SettingsPage'),
};

export { routeModules };
