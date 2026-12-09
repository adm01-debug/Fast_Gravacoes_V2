// Maps de rota -> import dinamico usados pelo prefetch.
// Separado de `prefetch.ts` para que quem so precisa do mapa (ou das
// funcoes de prefetch) nao arraste todas as paginas e nao feche ciclo com
// elas (etapa 120 do plano de QA: ciclos de importacao).
//
// A.18b.3/A.18b.4: as chaves vem de ROUTE_PATHS. Antes `/new-job` nao existia
// aqui e o prefetch por hover do botao "Novo Agendamento" nao baixava nada.

import { ROUTE_PATHS } from '@/routes/routePaths';

const routeModules: Record<string, () => Promise<unknown>> = {
  [ROUTE_PATHS.home]: () => import('@/pages/Index'),
  [ROUTE_PATHS.newJob]: () => import('@/pages/NewJobPage'),
  [ROUTE_PATHS.kanban]: () => import('@/pages/KanbanBoard'),
  [ROUTE_PATHS.pending]: () => import('@/pages/PendingQueue'),
  [ROUTE_PATHS.efficiency]: () => import('@/pages/EfficiencyDashboard'),
  [ROUTE_PATHS.kpis]: () => import('@/pages/KPIDashboard'),
  [ROUTE_PATHS.oee]: () => import('@/pages/OEEDashboard'),
  [ROUTE_PATHS.alerts]: () => import('@/pages/AlertsDashboard'),
  [ROUTE_PATHS.knowledge]: () => import('@/pages/TechnicalKnowledgeBase'),
  [ROUTE_PATHS.documents]: () => import('@/pages/DocumentsPage'),
  [ROUTE_PATHS.operator]: () => import('@/pages/OperatorView'),
  [ROUTE_PATHS.scanner]: () => import('@/pages/QRScannerPage'),
  [ROUTE_PATHS.assistant]: () => import('@/pages/TechnicalAssistantPage'),
  [ROUTE_PATHS.packaging]: () => import('@/pages/PackagingDashboard'),
  [ROUTE_PATHS.kiosk]: () => import('@/pages/KioskPage'),
  [ROUTE_PATHS.archivedJobs]: () => import('@/pages/ArchivedJobsPage'),
  [ROUTE_PATHS.shiftHandover]: () => import('@/pages/ShiftHandoverPage'),
  [ROUTE_PATHS.bi]: () => import('@/pages/BIDashboard'),
  [ROUTE_PATHS.executive]: () => import('@/pages/ExecutiveDashboard'),
  [ROUTE_PATHS.operatorProductivity]: () => import('@/pages/OperatorProductivityPage'),
  [ROUTE_PATHS.machines]: () => import('@/pages/MachinesPage'),
  [ROUTE_PATHS.settings]: () => import('@/pages/SettingsPage'),
  '/calendar/daily': () => import('@/pages/DailyCalendar'),
  '/calendar/weekly': () => import('@/pages/WeeklyCalendar'),
  '/integrations/bitrix24': () => import('@/pages/Bitrix24ConfigPage'),
  '/design-system': () => import('@/pages/DesignSystemPage'),
  '/auth': () => import('@/pages/AuthPage'),
  '/operator-history': () => import('@/pages/OperatorHistoryPage'),
  '/inventory': () => import('@/pages/InventoryPage'),
  '/tpm': () => import('@/pages/TPMDashboard'),
  [ROUTE_PATHS.manutencaoAutonoma]: () => import('@/pages/ManutencaoAutonomaPage'),
  [ROUTE_PATHS.settings]: () => import('@/pages/SettingsPage'),
};

export { routeModules };
