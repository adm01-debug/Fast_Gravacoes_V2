import { navGroups, adminNavItems } from '@/components/layout/sidebar/sidebarNavConfig';
import { ROUTE_PATHS } from '@/routes/routePaths';

interface RouteParent {
  label: string;
  href?: string;
}

function montarHierarquia(): Record<string, RouteParent> {
  const mapa: Record<string, RouteParent> = {};
  for (const grupo of navGroups) {
    const pai: RouteParent = { label: grupo.label };
    for (const item of grupo.items) mapa[item.href] = pai;
  }
  for (const item of adminNavItems) mapa[item.href] = { label: 'Administração' };
  return mapa;
}

const HIERARQUIA = montarHierarquia();

/**
 * A.18.143: rota-pai de uma tela, com o nome do grupo no menu lateral
 * ("Analytics", "Operações"…). Serve para o resultado da busca dizer onde
 * a tela mora — telas com o mesmo nome não ficam indistinguíveis.
 */
export function routeParent(path: string): RouteParent | null {
  const limpo = path.split('?')[0].split('#')[0];
  return HIERARQUIA[limpo] ?? null;
}

/** Texto pronto para o resultado: "Analytics · OEE". */
export function routeWithParent(name: string, path: string): string {
  const pai = routeParent(path);
  return pai ? `${pai.label} · ${name}` : name;
}

/**
 * Tela para onde cada comando de navegação leva. Só serve para mostrar a
 * rota-pai no resultado da busca — comandos que não navegam ficam de fora.
 */
export const COMMAND_PATHS: Record<string, string> = {
  'nav-dashboard': '/',
  'nav-calendar-daily': '/calendar/daily',
  'nav-calendar-weekly': '/calendar/weekly',
  'nav-kanban': '/kanban',
  'nav-kpis': '/kpis',
  'nav-oee': '/oee',
  'nav-efficiency': '/efficiency',
  'nav-operators': '/operators',
  'nav-machines': '/machines',
  'nav-queue': '/pending',
  'nav-scanner': '/scanner',
  'nav-notifications': '/notifications',
  'nav-gamification': '/gamification',
  'nav-documents': '/documents',
  'nav-traceability': '/traceability',
  'nav-shift': '/shift-handover',
  'nav-tpm': '/tpm',
  'nav-spc': '/spc',
  'nav-bi': '/bi',
  'nav-archived-jobs': '/archived-jobs',
  'nav-security': '/security',
  'nav-settings': '/settings',
  'settings-help': '/knowledge',
  'action-new-job': ROUTE_PATHS.newJob,
  'action-filter': '/kanban',
};

/** Rota-pai do resultado da busca a partir do id do comando. */
export function commandParentLabel(commandId: string): string | null {
  const path = COMMAND_PATHS[commandId];
  return path ? routeParent(path)?.label ?? null : null;
}
