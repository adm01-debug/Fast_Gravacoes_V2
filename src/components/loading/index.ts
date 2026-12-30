// ============= LOADING SYSTEM - CENTRALIZED EXPORTS =============

// Skeleton components
export {
  Shimmer,
  StatsCardSkeleton,
  TableRowSkeleton,
  TableSkeleton,
  CardSkeleton,
  ChartSkeleton,
  FormSkeleton,
  ListSkeleton,
  KanbanSkeleton,
  DashboardSkeleton,
  ProgressiveSkeleton,
  PageSkeleton,
  HeaderSkeleton,
  TimelineSkeleton,
  DashboardPageSkeleton,
  FormPageSkeleton,
  DetailPageSkeleton,
  ChatPageSkeleton,
  CalendarPageSkeleton,
  KanbanPageSkeleton,
  ListPageSkeleton,
  TablePageSkeleton,
  KPIPageSkeleton,
  EfficiencyPageSkeleton,
  AuthPageSkeleton,
} from './SkeletonLibrary';

// Spinner and loader components
export {
  Spinner,
  DotsLoader,
  PulseLoader,
  ProgressLoader,
  PageLoader,
  InlineLoader,
  ButtonLoader,
  ShimmerSkeleton,
  AvatarSkeleton,
  TextSkeleton,
} from './LoadingSpinner';

// Transition components
export {
  ContentTransition,
  StaggeredList,
  FadeTransition,
  ScaleFade,
  SlideTransition,
  LoadingOverlay,
} from './ContentTransition';

// Re-export base Skeleton from shadcn
export { Skeleton } from '@/components/ui/skeleton';

// A.18.57: esqueletos com a forma de cada tela de rota
export {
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
} from './RouteSkeletons';
