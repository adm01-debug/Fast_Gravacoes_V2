import { ROUTE_PATHS } from '@/routes/routePaths';

/**
 * Hierarquia de rotas para o botao Voltar.
 *
 * G24: `BackButton` caia sempre em `/` quando nao havia entrada interna
 * (deep-link, QR, notificacao). Quem abria
 * /operators/productivity ou /machines/compare vinha de fora do app e o
 * "Voltar" levava ao painel inicial, perdendo o contexto — parecia que o
 * botao "nao voltava".
 *
 * A tabela e declarativa: da rota aberta, qual e o "pai" logico. O primeiro
 * prefixo que casa vence, do mais especifico para o mais geral, entao a ordem
 * importa. Todo destino aqui existe em src/routes/AppRoutes.tsx — apontar
 * para rota inexistente cairia no 404 e seria pior que o painel inicial.
 */

const PAIS: ReadonlyArray<readonly [string, string]> = [
  // Filhas antes das maes.
  ['/operators/productivity', '/operators'],
  ['/operators', '/'],

  ['/machines/compare', '/machines'],
  ['/machines', '/'],

  ['/calendar/daily', '/executive'],
  ['/calendar/weekly', '/executive'],
  ['/calendar/monthly', '/executive'],

  ['/packaging/kiosk', '/packaging'],
  ['/packaging', '/'],

  ['/mfa-enrollment', '/security'],
  ['/admin/telemetria', '/admin/monitoring'],
  ['/admin/monitoring', '/'],

  ['/abc-costing', '/kpis'],
  ['/operator-history', '/operator'],
  ['/shift-handover', '/kanban'],
  ['/archived-jobs', '/kanban'],
  ['/pending', '/kanban'],
  [ROUTE_PATHS.newJob, '/kanban'],
  ['/efficiency', '/oee'],
  ['/simulation', '/digital-twin'],
  ['/digital-twin', '/'],
  ['/ml-predictions', '/kpis'],
  ['/report-builder', '/bi'],
  ['/knowledge', '/assistant'],
  ['/traceability', '/'],
  ['/security', '/settings'],
  ['/master-api', '/settings'],
  ['/integracoes/bitrix24', '/settings'],
  ['/documents', '/'],
  ['/logistics', '/'],
  ['/inventory', '/'],
  ['/energy', '/'],
  ['/spc', '/'],
  ['/assistant', '/'],
  ['/notifications', '/'],
  ['/audit', '/'],
  ['/bi', '/'],
  ['/kpis', '/'],
  ['/executive', '/'],
  ['/gamification', '/'],
  ['/oee', '/'],
  ['/alerts', '/'],
  ['/tpm', '/'],
  ['/design-system', '/'],
];

/**
 * Pai logico de `pathname`. Rota sem pai declarado cai no painel inicial,
 * mesmo comportamento anterior.
 */
export function paiDaRota(pathname: string): string {
  const semQuery = (pathname || '/').split('?')[0].split('#')[0];
  if (!semQuery || semQuery === '/') return '/';

  for (const [prefixo, pai] of PAIS) {
    if (semQuery === prefixo || semQuery.startsWith(`${prefixo}/`)) {
      // Pai igual ao proprio caminho viraria "voltar" inerte.
      return pai === semQuery ? '/' : pai;
    }
  }
  return '/';
}