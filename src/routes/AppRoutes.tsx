import React, { Suspense, useState, useEffect } from "react";
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Routes, Route, useLocation, Navigate, useNavigationType } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { RouteErrorBoundary } from "@/components/error/RouteErrorBoundary";
import { type AppRole } from "@/features/auth";
import { PageTransition } from "@/components/layout/PageTransition";
import type { TransitionPreset } from "@/lib/transitions";
import { useRoutePrefetch } from "@/hooks/useRoutePrefetch";
import { ScrollRestoration } from "@/components/navigation/ScrollRestoration";
import { recordLocation, popDirectionFor } from "@/lib/navHistory";
import { ROUTE_PATHS } from '@/routes/routePaths';
import {
  CalendarPageSkeleton,
  KanbanPageSkeleton,
  EfficiencyPageSkeleton,
  AuthPageSkeleton,
  TablePageSkeleton,
  FormPageSkeleton,
  DetailPageSkeleton,
  ChatPageSkeleton,
} from "@/components/loading";
import {
  DesignSystemSkeleton,
  PublicTrackingSkeleton,
  HomeDashboardSkeleton,
  PendingQueueSkeleton,
  AlertsDashboardSkeleton,
  PackagingDashboardSkeleton,
  PackagingKioskSkeleton,
  KPIDashboardSkeleton,
  OEEDashboardSkeleton,
  SPCDashboardSkeleton,
  ExecutiveDashboardSkeleton,
  BIDashboardSkeleton,
  ReportBuilderSkeleton,
  ABCCostingDashboardSkeleton,
  TPMDashboardSkeleton,
  ManutencaoAutonomaSkeleton,
  MLPredictionsSkeleton,
  DigitalTwinSkeleton,
  OperatorViewSkeleton,
  OperatorsPageSkeleton,
  OperatorProductivitySkeleton,
  MachinesPageSkeleton,
  EnergyDashboardSkeleton,
  InventoryPageSkeleton,
  ScannerPageSkeleton,
  ShiftHandoverSkeleton,
  GamificationSkeleton,
  NotificationsPageSkeleton,
  SecurityDashboardSkeleton,
  AuditTrailSkeleton,
  MasterAPISkeleton,
  AdminTelemetriaSkeleton,
  SystemMonitoringSkeleton,
  SystemStatusSkeleton,
  SimulationSkeleton,
  KioskPageSkeleton,
} from '@/components/loading/RouteSkeletons';

// Lazy load all pages
const Index = lazyWithRetry(() => import("@/pages/Index"));
const DailyCalendar = lazyWithRetry(() => import("@/pages/DailyCalendar"));
const WeeklyCalendar = lazyWithRetry(() => import("@/pages/WeeklyCalendar"));
const MonthlyCalendar = lazyWithRetry(() => import("@/pages/MonthlyCalendar"));
const PendingQueue = lazyWithRetry(() => import("@/pages/PendingQueue"));
const PackagingDashboard = lazyWithRetry(() => import("@/pages/PackagingDashboard"));
const PackagingKioskPage = lazyWithRetry(() => import("@/pages/PackagingKioskPage"));
const AlertsDashboard = lazyWithRetry(() => import("@/pages/AlertsDashboard"));
const KanbanBoard = lazyWithRetry(() => import("@/pages/KanbanBoard"));
const KPIDashboard = lazyWithRetry(() => import("@/pages/KPIDashboard"));
const OperatorView = lazyWithRetry(() => import("@/pages/OperatorView"));
const EfficiencyDashboard = lazyWithRetry(() => import("@/pages/EfficiencyDashboard"));
const TechnicalAssistantPage = lazyWithRetry(() => import("@/pages/TechnicalAssistantPage"));
const QRScannerPage = lazyWithRetry(() => import("@/pages/QRScannerPage"));
const CrmPipelinePage = lazyWithRetry(() => import("@/pages/CrmPipelinePage"));
const Bitrix24ConfigPage = lazyWithRetry(() => import("@/pages/Bitrix24ConfigPage"));
const TechnicalKnowledgeBase = lazyWithRetry(() => import("@/pages/TechnicalKnowledgeBase"));
const DesignSystemPage = lazyWithRetry(() => import("@/pages/DesignSystemPage"));
const NewJobPage = lazyWithRetry(() => import("@/pages/NewJobPage"));
const MachinesPage = lazyWithRetry(() => import("@/pages/MachinesPage"));
const InventoryPage = lazyWithRetry(() => import("@/pages/InventoryPage"));
const ReportBuilderPage = lazyWithRetry(() => import("@/pages/ReportBuilderPage"));
const MasterAPIPage = lazyWithRetry(() => import("@/pages/MasterAPIPage"));
const OperatorsPage = lazyWithRetry(() => import("@/pages/OperatorsPage"));
const OperatorProductivityPage = lazyWithRetry(() => import("@/pages/OperatorProductivityPage"));
const OEEDashboard = lazyWithRetry(() => import("@/pages/OEEDashboard"));
const ABCCostingDashboard = lazyWithRetry(() => import("@/pages/ABCCostingDashboard"));
const TPMDashboard = lazyWithRetry(() => import("@/pages/TPMDashboard"));
const ManutencaoAutonomaPage = lazyWithRetry(() => import("@/pages/ManutencaoAutonomaPage"));
const MLPredictionsDashboard = lazyWithRetry(() => import("@/pages/MLPredictionsDashboard"));
const BIDashboard = lazyWithRetry(() => import("@/pages/BIDashboard"));
const NotificationsPage = lazyWithRetry(() => import("@/pages/NotificationsPage"));
const TraceabilityPage = lazyWithRetry(() => import("@/pages/TraceabilityPage"));
const SPCDashboard = lazyWithRetry(() => import("@/pages/SPCDashboard"));
const ShiftHandoverPage = lazyWithRetry(() => import("@/pages/ShiftHandoverPage"));
const ExecutiveDashboard = lazyWithRetry(() => import("@/pages/ExecutiveDashboard"));
const GamificationPage = lazyWithRetry(() => import("@/pages/GamificationPage"));
const EnergyDashboard = lazyWithRetry(() => import("@/pages/EnergyDashboard"));
const DocumentsPage = lazyWithRetry(() => import("@/pages/DocumentsPage"));
const SettingsPage = lazyWithRetry(() => import("@/pages/SettingsPage"));
const MfaEnrollmentPage = lazyWithRetry(() => import("@/pages/MfaEnrollmentPage"));
const SecurityDashboard = lazyWithRetry(() => import("@/pages/SecurityDashboard"));
const AuthPage = lazyWithRetry(() => import("@/pages/AuthPage"));
const ResetPasswordPage = lazyWithRetry(() => import("@/pages/ResetPasswordPage"));
const InstallAppPage = lazyWithRetry(() => import("@/pages/InstallAppPage"));
const KioskPage = lazyWithRetry(() => import("@/pages/KioskPage"));
const MachineComparisonPage = lazyWithRetry(() => import("@/pages/MachineComparisonPage"));
const OperatorHistoryPage = lazyWithRetry(() => import("@/pages/OperatorHistoryPage"));
const AdminTelemetriaPage = lazyWithRetry(() => import("@/pages/AdminTelemetriaPage"));
const SystemMonitoringPage = lazyWithRetry(() => import("@/pages/SystemMonitoringPage"));
const SystemStatusPage = lazyWithRetry(() => import("@/pages/SystemStatusPage"));
const AuditTrailPage = lazyWithRetry(() => import("@/pages/AuditTrailPage"));
const ArchivedJobsPage = lazyWithRetry(() => import("@/pages/ArchivedJobsPage"));
const DigitalTwin = lazyWithRetry(() => import("@/pages/DigitalTwin"));
const LogisticsPage = lazyWithRetry(() => import("@/pages/LogisticsPage"));
const PublicTrackingPage = lazyWithRetry(() => import("@/pages/PublicTrackingPage"));
const SimulationDashboard = lazyWithRetry(() => import("@/pages/SimulationDashboard"));
const NotFound = lazyWithRetry(() => import("@/pages/NotFound"));

// Helper to determine transition direction based on path depth
function getNavigationDirection(prevPath: string, currentPath: string): 'forward' | 'backward' {
  if (!prevPath) return 'forward';
  
  const prevSegments = prevPath.split('/').filter(Boolean).length;
  const currentSegments = currentPath.split('/').filter(Boolean).length;
  
  if (currentSegments > prevSegments) return 'forward';
  if (currentSegments < prevSegments) return 'backward';
  
  // If segments are same, check if it's a sibling or same level
  return currentPath.length >= prevPath.length ? 'forward' : 'backward';
}

// Route-specific transition overrides (path → preset)
const ROUTE_TRANSITIONS: Record<string, TransitionPreset> = {
  '/kiosk': 'fade',
  '/track': 'fade',
  '/auth': 'fade',
  '/reset-password': 'fade',
};

function resolveRoutePreset(pathname: string): TransitionPreset | undefined {
  return ROUTE_TRANSITIONS[pathname];
}

// Helper para rotas protegidas com Suspense
function ProtectedPage({
  children,
  fallback,
  allowedRoles,
  requiredPermission,
  direction = 'forward',
  transitionPreset,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
  allowedRoles?: AppRole[];
  requiredPermission?: string;
  direction?: 'forward' | 'backward';
  transitionPreset?: TransitionPreset;
}) {
  const { pathname } = useLocation();
  const preset = transitionPreset ?? resolveRoutePreset(pathname);
  return (
    <ProtectedRoute allowedRoles={allowedRoles} requiredPermission={requiredPermission}>
      <RouteErrorBoundary resetKey={pathname}>
        <PageTransition direction={direction} preset={preset}>
          <Suspense fallback={fallback}>{children}</Suspense>
        </PageTransition>
      </RouteErrorBoundary>
    </ProtectedRoute>
  );
}

function PublicPage({
  children,
  fallback,
  direction = 'forward',
  transitionPreset,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
  direction?: 'forward' | 'backward';
  transitionPreset?: TransitionPreset;
}) {
  const { pathname } = useLocation();
  const preset = transitionPreset ?? resolveRoutePreset(pathname);
  return (
    <RouteErrorBoundary resetKey={pathname}>
      <PageTransition direction={direction} preset={preset}>
        <Suspense fallback={fallback}>{children}</Suspense>
      </PageTransition>
    </RouteErrorBoundary>
  );
}

export function AnimatedRoutes() {
  const location = useLocation();
  const navType = useNavigationType();
  const [prevPath, setPrevPath] = useState(location.pathname);
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');

  useRoutePrefetch();

  // Registra a profundidade de histórico interno (usado pelo useSmartBack)
  useEffect(() => {
    recordLocation(navType, location.key, location.pathname);
  }, [navType, location.key, location.pathname]);

  // Derived state pattern: compute during render when input changes (React docs recommended)
  if (location.pathname !== prevPath) {
    // POP para trás desliza backward; Forward do browser também chega como
    // POP, mas a pilha mostra que o alvo nunca foi visitado nesta sessão.
    setDirection(
      navType === 'POP' && popDirectionFor(location.key) === 'back'
        ? 'backward'
        : getNavigationDirection(prevPath, location.pathname)
    );
    setPrevPath(location.pathname);
  }






  return (
    <>
      <ScrollRestoration />
      <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        {/* Public routes */}
        <Route path="/auth" element={<PublicPage direction={direction} fallback={<AuthPageSkeleton />}><AuthPage /></PublicPage>} />
        <Route path="/reset-password" element={<PublicPage direction={direction} fallback={<AuthPageSkeleton />}><ResetPasswordPage /></PublicPage>} />
        <Route path="/design-system" element={<ProtectedPage direction={direction} fallback={<DesignSystemSkeleton />}><DesignSystemPage /></ProtectedPage>} />
        <Route path="/install" element={<PublicPage direction={direction} fallback={<DetailPageSkeleton />}><InstallAppPage /></PublicPage>} />
        <Route path="/track" element={<PublicPage direction={direction} fallback={<PublicTrackingSkeleton />}><PublicTrackingPage /></PublicPage>} />

        {/* Dashboard - Accessible by all roles, but useOperatorDashboardData filters content */}
        <Route path="/" element={<ProtectedPage direction={direction} fallback={<HomeDashboardSkeleton />}><Index /></ProtectedPage>} />

        {/* Calendar */}
        <Route path="/calendar/daily" element={<ProtectedPage direction={direction} fallback={<CalendarPageSkeleton />} allowedRoles={['coordinator', 'manager']}><DailyCalendar /></ProtectedPage>} />
        <Route path="/calendar/weekly" element={<ProtectedPage direction={direction} fallback={<CalendarPageSkeleton />} allowedRoles={['coordinator', 'manager']}><WeeklyCalendar /></ProtectedPage>} />
        <Route path="/calendar/monthly" element={<ProtectedPage direction={direction} fallback={<CalendarPageSkeleton />} allowedRoles={['coordinator', 'manager']}><MonthlyCalendar /></ProtectedPage>} />

        {/* Operations */}
        <Route path="/pending" element={<ProtectedPage direction={direction} fallback={<PendingQueueSkeleton />} allowedRoles={['coordinator']}><PendingQueue /></ProtectedPage>} />
        <Route path="/alerts" element={<ProtectedPage direction={direction} fallback={<AlertsDashboardSkeleton />} requiredPermission="alerts:read"><AlertsDashboard /></ProtectedPage>} />
        <Route path="/kanban" element={<ProtectedPage direction={direction} fallback={<KanbanPageSkeleton />} allowedRoles={['coordinator', 'manager', 'operator']}><KanbanBoard /></ProtectedPage>} />
        <Route path={ROUTE_PATHS.newJob} element={<ProtectedPage direction={direction} fallback={<FormPageSkeleton />} allowedRoles={['coordinator', 'manager']}><NewJobPage /></ProtectedPage>} />
        <Route path="/packaging" element={<ProtectedPage direction={direction} fallback={<PackagingDashboardSkeleton />} allowedRoles={['coordinator', 'manager', 'operator']}><PackagingDashboard /></ProtectedPage>} />
        <Route path="/packaging/kiosk" element={<ProtectedPage direction={direction} fallback={<PackagingKioskSkeleton />} allowedRoles={['coordinator', 'manager', 'operator']}><PackagingKioskPage /></ProtectedPage>} />

        {/* KPIs & Analytics */}
        <Route path="/kpis" element={<ProtectedPage direction={direction} fallback={<KPIDashboardSkeleton />} allowedRoles={['coordinator', 'manager']}><KPIDashboard /></ProtectedPage>} />
        <Route path="/efficiency" element={<ProtectedPage direction={direction} fallback={<EfficiencyPageSkeleton />} allowedRoles={['coordinator', 'manager']}><EfficiencyDashboard /></ProtectedPage>} />
        <Route path="/oee" element={<ProtectedPage direction={direction} fallback={<OEEDashboardSkeleton />} allowedRoles={['coordinator', 'manager']}><OEEDashboard /></ProtectedPage>} />
        <Route path="/spc" element={<ProtectedPage direction={direction} fallback={<SPCDashboardSkeleton />} allowedRoles={['coordinator', 'manager']} requiredPermission="spc:read"><SPCDashboard /></ProtectedPage>} />
        <Route path="/executive" element={<ProtectedPage direction={direction} fallback={<ExecutiveDashboardSkeleton />} allowedRoles={['manager', 'coordinator']}><ExecutiveDashboard /></ProtectedPage>} />
        <Route path="/bi" element={<ProtectedPage direction={direction} fallback={<BIDashboardSkeleton />} allowedRoles={['manager', 'coordinator']}><BIDashboard /></ProtectedPage>} />
        <Route path="/report-builder" element={<ProtectedPage direction={direction} fallback={<ReportBuilderSkeleton />} allowedRoles={['manager', 'coordinator']}><ReportBuilderPage /></ProtectedPage>} />

        {/* ABC Costing — canonical + alias */}
        <Route path="/abc-costing" element={<ProtectedPage direction={direction} fallback={<ABCCostingDashboardSkeleton />} allowedRoles={['coordinator', 'manager']}><ABCCostingDashboard /></ProtectedPage>} />
        <Route path="/abc" element={<Navigate to="/abc-costing" replace />} />

        {/* TPM & ML */}
        <Route path="/tpm" element={<ProtectedPage direction={direction} fallback={<TPMDashboardSkeleton />} allowedRoles={['coordinator', 'manager']}><TPMDashboard /></ProtectedPage>} />
        {/* A.4.62: o checklist de manutencao autonoma e a rotina do OPERADOR, entao
            esta rota aceita o papel que /tpm nao aceita. */}
        <Route path="/manutencao-autonoma" element={<ProtectedPage direction={direction} fallback={<ManutencaoAutonomaSkeleton />} allowedRoles={['coordinator', 'manager', 'operator', 'admin']}><ManutencaoAutonomaPage /></ProtectedPage>} />
        <Route path="/ml-predictions" element={<ProtectedPage direction={direction} fallback={<MLPredictionsSkeleton />} allowedRoles={['coordinator', 'manager']}><MLPredictionsDashboard /></ProtectedPage>} />
        <Route path="/digital-twin" element={<ProtectedPage direction={direction} fallback={<DigitalTwinSkeleton />} allowedRoles={['coordinator', 'manager']}><DigitalTwin /></ProtectedPage>} />

        {/* Operators */}
        <Route path="/operator" element={<ProtectedPage direction={direction} fallback={<OperatorViewSkeleton />}><OperatorView /></ProtectedPage>} />
        <Route path="/operators" element={<ProtectedPage direction={direction} fallback={<OperatorsPageSkeleton />} allowedRoles={['coordinator', 'manager']}><OperatorsPage /></ProtectedPage>} />
        <Route path="/operator-productivity" element={<ProtectedPage direction={direction} fallback={<OperatorProductivitySkeleton />} allowedRoles={['coordinator', 'manager']}><OperatorProductivityPage /></ProtectedPage>} />
        <Route path="/operator-history" element={<ProtectedPage direction={direction} fallback={<TablePageSkeleton />} allowedRoles={['coordinator', 'manager']}><OperatorHistoryPage /></ProtectedPage>} />
        <Route path="/operators/productivity" element={<Navigate to="/operator-productivity" replace />} />

        {/* Resources */}
        <Route path="/machines" element={<ProtectedPage direction={direction} fallback={<MachinesPageSkeleton />} allowedRoles={['coordinator', 'manager']}><MachinesPage /></ProtectedPage>} />
        <Route path="/machines/compare" element={<ProtectedPage direction={direction} fallback={<TablePageSkeleton />} allowedRoles={['coordinator', 'manager']}><MachineComparisonPage /></ProtectedPage>} />
        <Route path="/energy" element={<ProtectedPage direction={direction} fallback={<EnergyDashboardSkeleton />} allowedRoles={['coordinator', 'manager']} requiredPermission="energy:read"><EnergyDashboard /></ProtectedPage>} />
        <Route path="/inventory" element={<ProtectedPage direction={direction} fallback={<InventoryPageSkeleton />} allowedRoles={['coordinator', 'manager']} requiredPermission="inventory:read"><InventoryPage /></ProtectedPage>} />

        {/* Quality & Traceability */}
        <Route path="/traceability" element={<ProtectedPage direction={direction} fallback={<TablePageSkeleton />} allowedRoles={['coordinator', 'manager']}><TraceabilityPage /></ProtectedPage>} />
        <Route path="/logistics" element={<ProtectedPage direction={direction} fallback={<TablePageSkeleton />} allowedRoles={['coordinator', 'manager']}><LogisticsPage /></ProtectedPage>} />

        {/* Knowledge & Documents */}
        <Route path="/assistant" element={<ProtectedPage direction={direction} fallback={<ChatPageSkeleton />}><TechnicalAssistantPage /></ProtectedPage>} />
        <Route path="/knowledge" element={<ProtectedPage direction={direction} fallback={<TablePageSkeleton />}><TechnicalKnowledgeBase /></ProtectedPage>} />
        <Route path="/documents" element={<ProtectedPage direction={direction} fallback={<TablePageSkeleton />} allowedRoles={['coordinator', 'manager', 'admin']}><DocumentsPage /></ProtectedPage>} />

        {/* Tools */}
        <Route path="/scanner" element={<ProtectedPage direction={direction} fallback={<ScannerPageSkeleton />}><QRScannerPage /></ProtectedPage>} />
        <Route path="/shift-handover" element={<ProtectedPage direction={direction} fallback={<ShiftHandoverSkeleton />} requiredPermission="shifts:read"><ShiftHandoverPage /></ProtectedPage>} />
        <Route path="/gamification" element={<ProtectedPage direction={direction} fallback={<GamificationSkeleton />} requiredPermission="gamification:read"><GamificationPage /></ProtectedPage>} />
        <Route path="/notifications" element={<ProtectedPage direction={direction} fallback={<NotificationsPageSkeleton />}><NotificationsPage /></ProtectedPage>} />

        {/* CRM */}
        <Route path="/crm" element={<ProtectedPage direction={direction} fallback={<TablePageSkeleton />} allowedRoles={['coordinator', 'manager']}><CrmPipelinePage /></ProtectedPage>} />

        {/* Admin */}
        <Route path="/mfa-enrollment" element={<ProtectedPage direction={direction} fallback={<FormPageSkeleton />}><MfaEnrollmentPage /></ProtectedPage>} />
        <Route path="/settings" element={<ProtectedPage direction={direction} fallback={<FormPageSkeleton />} allowedRoles={['coordinator', 'manager']}><SettingsPage /></ProtectedPage>} />
        <Route path="/security" element={<ProtectedPage direction={direction} fallback={<SecurityDashboardSkeleton />} allowedRoles={['coordinator', 'manager']} requiredPermission="security:read"><SecurityDashboard /></ProtectedPage>} />
        <Route path="/audit" element={<ProtectedPage direction={direction} fallback={<AuditTrailSkeleton />} allowedRoles={['coordinator', 'manager']} requiredPermission="audit:read"><AuditTrailPage /></ProtectedPage>} />
        <Route path="/archived-jobs" element={<ProtectedPage direction={direction} fallback={<TablePageSkeleton />} allowedRoles={['coordinator', 'manager']}><ArchivedJobsPage /></ProtectedPage>} />
        <Route path="/master-api" element={<ProtectedPage direction={direction} fallback={<MasterAPISkeleton />} allowedRoles={['coordinator', 'manager']}><MasterAPIPage /></ProtectedPage>} />
        {/* Configuracao da sincronizacao Bitrix24 (Bitrix24SyncPanel + historico +
            mapeamento). A tela existia pronta e sem rota: o painel, o historico e o
            dialogo de mapeamento so eram alcancaveis por import direto. Fica ao lado
            do Master API porque ambos tratam credencial de integracao. */}
        <Route path="/integracoes/bitrix24" element={<ProtectedPage direction={direction} fallback={<MasterAPISkeleton />} allowedRoles={['coordinator', 'manager']}><Bitrix24ConfigPage /></ProtectedPage>} />
        <Route path="/admin/telemetria" element={<ProtectedPage direction={direction} fallback={<AdminTelemetriaSkeleton />} allowedRoles={['coordinator', 'manager']}><AdminTelemetriaPage /></ProtectedPage>} />
        <Route path="/admin/monitoring" element={<ProtectedPage direction={direction} fallback={<SystemMonitoringSkeleton />} allowedRoles={['coordinator', 'manager']}><SystemMonitoringPage /></ProtectedPage>} />
        <Route path="/status" element={<ProtectedPage direction={direction} fallback={<SystemStatusSkeleton />}><SystemStatusPage /></ProtectedPage>} />
        <Route path="/simulation" element={<ProtectedPage direction={direction} fallback={<SimulationSkeleton />} allowedRoles={['coordinator', 'manager']}><SimulationDashboard /></ProtectedPage>} />

        {/* Kiosk */}
        <Route path="/kiosk" element={<ProtectedPage direction={direction} fallback={<KioskPageSkeleton />}><KioskPage /></ProtectedPage>} />

        {/* 404 */}
        <Route path="*" element={<PublicPage direction={direction} fallback={<AuthPageSkeleton />}><NotFound /></PublicPage>} />
      </Routes>
      </AnimatePresence>
    </>
  );
}
