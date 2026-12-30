import {
  Calendar, CalendarDays, CalendarRange, LayoutGrid, List, AlertTriangle, Users, Home,
  BarChart3, Gauge, Coins, Wrench, Brain, Code2, Zap, Bot, QrCode,
  BookOpen, Palette, Download, Bell, ArrowRightLeft, Package, Activity,
  Trophy, BatteryCharging, FileText, Cog, TrendingUp, Cpu, UserCircle, ShieldCheck, Archive,
  Factory, PackageCheck, FlaskConical, Truck, Plus, Shield, ClipboardCheck, Settings, Handshake
} from 'lucide-react';
import { NavGroup } from './NavGroupComponent';
import { NavItem } from './NavButton';
import { type AppRole } from '@/features/auth';
import { ROUTE_PATHS } from '@/routes/routePaths';
import { ROUTE_LABELS } from '@/lib/routeLabels';

// Define common role sets
const ALL_ROLES: AppRole[] = ['coordinator', 'manager', 'operator', 'admin'];
const STAFF_ONLY: AppRole[] = ['coordinator', 'manager', 'admin'];
const COORD_ONLY: AppRole[] = ['coordinator', 'admin'];

export const navGroups: NavGroup[] = [
  {
    id: 'home',
    icon: Home,
    label: 'Principal',
    items: [
      { icon: Home, label: ROUTE_LABELS['/'], href: '/', allowedRoles: ALL_ROLES }
    ],
    defaultOpen: true
  },
  {
    id: 'planning',
    icon: Calendar,
    label: 'Planejamento',
    items: [
<<<<<<< HEAD
      { icon: Calendar, label: ROUTE_LABELS['/calendar/daily'], href: '/calendar/daily', allowedRoles: STAFF_ONLY },
      { icon: CalendarDays, label: ROUTE_LABELS['/calendar/weekly'], href: '/calendar/weekly', allowedRoles: STAFF_ONLY },
      { icon: CalendarRange, label: ROUTE_LABELS['/calendar/monthly'], href: '/calendar/monthly', allowedRoles: STAFF_ONLY },
      { icon: LayoutGrid, label: ROUTE_LABELS['/kanban'], href: '/kanban', allowedRoles: ALL_ROLES },
      { icon: List, label: ROUTE_LABELS['/pending'], href: '/pending', allowedRoles: COORD_ONLY },
      { icon: Plus, label: ROUTE_LABELS[ROUTE_PATHS.newJob], href: ROUTE_PATHS.newJob, allowedRoles: STAFF_ONLY },
=======
      { icon: Calendar, label: 'Calendário Diário', href: '/calendar/daily', allowedRoles: STAFF_ONLY },
      { icon: CalendarDays, label: 'Calendário Semanal', href: '/calendar/weekly', allowedRoles: STAFF_ONLY },
      { icon: CalendarRange, label: 'Calendário Mensal', href: '/calendar/monthly', allowedRoles: STAFF_ONLY },
      { icon: LayoutGrid, label: 'Kanban', href: '/kanban', allowedRoles: ALL_ROLES },
      { icon: List, label: 'Pendências', href: '/pending', allowedRoles: COORD_ONLY },
      { icon: Plus, label: 'Novo Job', href: ROUTE_PATHS.newJob, allowedRoles: STAFF_ONLY },
      { icon: Handshake, label: ROUTE_LABELS['/crm'], href: '/crm', allowedRoles: STAFF_ONLY },
>>>>>>> 1a39751dcd (feat(crm): resgata o CRM nativo da PR #1002 (substituto do Bitrix24))
    ]
  },
  {
    id: 'analytics',
    icon: BarChart3,
    label: 'Analytics',
    items: [
      { icon: BarChart3, label: ROUTE_LABELS['/bi'], href: '/bi', allowedRoles: STAFF_ONLY },
      { icon: Factory, label: ROUTE_LABELS['/executive'], href: '/executive', allowedRoles: STAFF_ONLY },
      { icon: FileText, label: ROUTE_LABELS['/report-builder'], href: '/report-builder', allowedRoles: STAFF_ONLY },
      { icon: TrendingUp, label: ROUTE_LABELS['/kpis'], href: '/kpis', allowedRoles: STAFF_ONLY },
      { icon: Gauge, label: ROUTE_LABELS['/oee'], href: '/oee', allowedRoles: STAFF_ONLY },
      { icon: Zap, label: ROUTE_LABELS['/efficiency'], href: '/efficiency', allowedRoles: STAFF_ONLY },
      { icon: Activity, label: ROUTE_LABELS['/spc'], href: '/spc', allowedRoles: STAFF_ONLY, flag: 'spcDashboard' },
      { icon: Coins, label: ROUTE_LABELS['/abc-costing'], href: '/abc-costing', allowedRoles: STAFF_ONLY },
    ]
  },
  {
    id: 'operations',
    icon: Wrench,
    label: 'Operações',
    items: [
      { icon: Wrench, label: ROUTE_LABELS['/tpm'], href: '/tpm', allowedRoles: STAFF_ONLY },
      // A.4.62: tela do checklist autonomo aceita operador, ao contrario de /tpm.
      { icon: ClipboardCheck, label: ROUTE_LABELS['/manutencao-autonoma'], href: '/manutencao-autonoma', allowedRoles: ALL_ROLES },
      { icon: Cpu, label: ROUTE_LABELS['/machines'], href: '/machines', allowedRoles: STAFF_ONLY },
      { icon: ArrowRightLeft, label: ROUTE_LABELS['/machines/compare'], href: '/machines/compare', allowedRoles: STAFF_ONLY },
      { icon: BatteryCharging, label: ROUTE_LABELS['/energy'], href: '/energy', allowedRoles: STAFF_ONLY, flag: 'energyDashboard' },
      { icon: PackageCheck, label: ROUTE_LABELS['/packaging'], href: '/packaging', allowedRoles: ALL_ROLES },
      { icon: Package, label: ROUTE_LABELS['/inventory'], href: '/inventory', allowedRoles: STAFF_ONLY },
      { icon: Package, label: ROUTE_LABELS['/traceability'], href: '/traceability', allowedRoles: STAFF_ONLY },
      { icon: Truck, label: ROUTE_LABELS['/logistics'], href: '/logistics', allowedRoles: STAFF_ONLY },
    ]
  },
  {
    id: 'team',
    icon: Users,
    label: 'Equipe',
    items: [
      { icon: Users, label: ROUTE_LABELS['/operators'], href: '/operators', allowedRoles: STAFF_ONLY },
      { icon: TrendingUp, label: ROUTE_LABELS['/operators/productivity'], href: '/operators/productivity', allowedRoles: STAFF_ONLY },
      { icon: Activity, label: ROUTE_LABELS['/operator-history'], href: '/operator-history', allowedRoles: STAFF_ONLY },
      { icon: Trophy, label: ROUTE_LABELS['/gamification'], href: '/gamification', allowedRoles: ALL_ROLES, flag: 'gamification' },
      { icon: ArrowRightLeft, label: ROUTE_LABELS['/shift-handover'], href: '/shift-handover', allowedRoles: ALL_ROLES },
      { icon: UserCircle, label: ROUTE_LABELS['/operator'], href: '/operator', allowedRoles: ALL_ROLES },
    ]
  },
  {
    id: 'intelligence',
    icon: Brain,
    label: 'Inteligência',
    items: [
      { icon: Brain, label: ROUTE_LABELS['/ml-predictions'], href: '/ml-predictions', allowedRoles: STAFF_ONLY, flag: 'mlPredictions' },
      { icon: Cpu, label: ROUTE_LABELS['/digital-twin'], href: '/digital-twin', allowedRoles: STAFF_ONLY },
      { icon: Bot, label: ROUTE_LABELS['/assistant'], href: '/assistant', allowedRoles: ALL_ROLES },
      { icon: BookOpen, label: ROUTE_LABELS['/knowledge'], href: '/knowledge', allowedRoles: ALL_ROLES },
      { icon: FileText, label: ROUTE_LABELS['/documents'], href: '/documents', allowedRoles: STAFF_ONLY },
    ]
  },
  {
    id: 'system',
    icon: Cog,
    label: 'Sistema',
    items: [
      { icon: AlertTriangle, label: ROUTE_LABELS['/alerts'], href: '/alerts', allowedRoles: ALL_ROLES },
      { icon: Bell, label: ROUTE_LABELS['/notifications'], href: '/notifications', allowedRoles: ALL_ROLES },
      { icon: ShieldCheck, label: ROUTE_LABELS['/audit'], href: '/audit', allowedRoles: STAFF_ONLY },
      // A RLS de archived_jobs libera leitura só para gerente/admin; o menu
      // segue a mesma regra para não oferecer tela que responde lista vazia.
      { icon: Archive, label: ROUTE_LABELS['/archived-jobs'], href: '/archived-jobs', allowedRoles: STAFF_ONLY },
      { icon: Shield, label: ROUTE_LABELS['/security'], href: '/security', allowedRoles: STAFF_ONLY },
      { icon: QrCode, label: ROUTE_LABELS['/scanner'], href: '/scanner', allowedRoles: ALL_ROLES, flag: 'qrScanner' },
      { icon: Code2, label: ROUTE_LABELS['/master-api'], href: '/master-api', allowedRoles: STAFF_ONLY },
      // Etapa 099: a rota /status nao restringe papel, entao entra para todos.
      // Mostra so agregados; o detalhe fica em /admin/monitoring, ja no menu.
      { icon: Activity, label: ROUTE_LABELS['/status'], href: '/status', allowedRoles: ALL_ROLES },
      { icon: Settings, label: ROUTE_LABELS['/settings'], href: '/settings', allowedRoles: STAFF_ONLY },
    ]
  },
];

export const adminNavItems: NavItem[] = [
  { icon: Gauge, label: ROUTE_LABELS['/admin/monitoring'], href: '/admin/monitoring', allowedRoles: STAFF_ONLY },
  { icon: Activity, label: ROUTE_LABELS['/admin/telemetria'], href: '/admin/telemetria', allowedRoles: STAFF_ONLY },
  // Dispara milhares de chamadas reais à edge function webhook-handler (que não
  // tem modo de simulação), por isso fica restrito ao coordenador.
  { icon: FlaskConical, label: ROUTE_LABELS['/simulation'], href: '/simulation', allowedRoles: STAFF_ONLY },
  { icon: Palette, label: ROUTE_LABELS['/design-system'], href: '/design-system', allowedRoles: ALL_ROLES },
  { icon: Download, label: ROUTE_LABELS['/install'], href: '/install', allowedRoles: ALL_ROLES },
];

/**
 * Item do menu aparece quando o papel permite E a feature flag do item esta
 * ligada. Flag ausente na tabela conta como ligada: a tela continua no ar ate
 * alguem desligar de proposito no painel de flags.
 */
export function itemDoMenuVisivel(
  item: NavItem,
  papel: string | null | undefined,
  flagLigada: (flag: string, padrao?: boolean) => boolean,
): boolean {
  if (item.allowedRoles && !(papel && item.allowedRoles.includes(papel))) return false;
  if (item.flag && !flagLigada(item.flag, true)) return false;
  return true;
}

/**
 * A.18.112: a barra só pode ficar recolhida quando o rótulo ainda é alcançável.
 * Recolhida, cada item mostra apenas o ícone — o nome só aparece em tooltip,
 * que no tablet (toque, sem hover) nunca abre. Por isso: recolhida só no
 * desktop; mobile e tablet ficam sempre com os nomes à vista.
 */
export function sidebarDeveRecolher(collapsed: boolean, isMobile: boolean, isTablet: boolean): boolean {
  return collapsed && !isMobile && !isTablet;
}

/**
 * A.18.93: o nome da tela estava em tres lugares — migalha e titulo da aba leem
 * `routeLabels.ts`, e o menu tinha o proprio texto. Resultado: `/kpis` dizia
 * "KPIs" na migalha e "KPIs e Ocupacao" no menu, e o mesmo valia para outras
 * telas. O menu passa a ler a fonte unica; `item.label` fica so como fallback
 * para rota ainda nao declarada em `ROUTE_LABELS`.
 */
export function rotuloDoMenu(item: Pick<NavItem, 'href' | 'label'>): string {
  return ROUTE_LABELS[item.href] ?? item.label;
}
