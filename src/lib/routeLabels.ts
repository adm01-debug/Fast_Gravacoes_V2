import { ROUTE_PATHS } from '@/routes/routePaths';

/**
 * A.18.33: o nome de cada tela estava em dois dicionários independentes —
 * `usePageTitle.ts` (aba do navegador, chave pela rota inteira) e
 * `Breadcrumbs.tsx` (migalhas, chave pelo segmento). Renomear uma tela
 * exigia mudar os dois, e havia divergência real ("Fábrica Autônoma" vs
 * "Dashboard Executivo", "Master API" vs "API Mestre").
 *
 * Aqui fica a fonte única: rota → rótulo oficial. Os segmentos das migalhas
 * são derivados dela (o último segmento da rota casa por sufixo), e quem tem
 * nome próprio no meio do caminho continua no dicionário de segmentos.
 */

/** Rótulo oficial de cada rota declarada em src/routes/AppRoutes.tsx. */
export const ROUTE_LABELS: Record<string, string> = {
  '/': 'Dashboard',
  '/auth': 'Login',
  '/reset-password': 'Redefinir Senha',
  '/calendar/daily': 'Calendário Diário',
  '/calendar/weekly': 'Calendário Semanal',
  '/calendar/monthly': 'Calendário Mensal',
  '/pending': 'Fila de Espera',
  '/alerts': 'Alertas',
  '/kanban': 'Kanban',
  [ROUTE_PATHS.newJob]: 'Nova Ordem',
  '/kpis': 'KPIs',
  '/efficiency': 'Eficiência',
  '/oee': 'OEE',
  '/spc': 'SPC',
  '/executive': 'Dashboard Executivo',
  '/bi': 'Business Intelligence',
  '/abc-costing': 'Custeio ABC',
  '/abc': 'Custeio ABC',
  '/tpm': 'TPM',
  '/manutencao-autonoma': 'Manutenção Autônoma',
  '/logistics': 'Logística',
  '/simulation': 'Simulador de Stress e Webhooks',
  '/status': 'Status do Sistema',
  '/ml-predictions': 'Predições ML',
  '/operator': 'Painel do Operador',
  '/operators': 'Operadores',
  '/operator-productivity': 'Produtividade',
  '/operators/productivity': 'Produtividade',
  '/operator-history': 'Histórico do Operador',
  '/machines': 'Máquinas',
  '/machines/compare': 'Comparação de Máquinas',
  '/energy': 'Energia',
  '/traceability': 'Rastreabilidade',
  '/assistant': 'Assistente Técnico',
  '/knowledge': 'Base de Conhecimento',
  '/documents': 'Documentos',
  '/scanner': 'QR Scanner',
  '/shift-handover': 'Passagem de Turno',
  '/gamification': 'Gamificação',
  '/notifications': 'Notificações',
  '/crm': 'CRM / Negócios',
  '/settings': 'Configurações',
  '/security': 'Segurança',
  '/admin/telemetria': 'Telemetria',
  '/admin/monitoring': 'Monitoramento',
  '/kiosk': 'Kiosk',
  '/install': 'Instalar App',
  '/design-system': 'Design System',
  '/archived-jobs': 'Ordens Arquivadas',
  '/audit': 'Auditoria',
  '/digital-twin': 'Gêmeo Digital',
  '/inventory': 'Estoque',
  '/master-api': 'API Mestre',
  '/integracoes/bitrix24': 'Integração Bitrix24',
  '/mfa-enrollment': 'Configurar MFA',
  '/packaging': 'Embalagem',
  '/packaging/kiosk': 'Quiosque de Embalagem',
  '/report-builder': 'Construtor de Relatórios',
  '/track': 'Rastreamento',
};

/**
 * Rótulo de um segmento isolado (usado nas migalhas). O primeiro segmento
 * que casa com uma rota conhecida decide o nome; senão, capitaliza o slug.
 */
const LABELS_POR_SEGMENTO: Record<string, string> = (() => {
  const mapa: Record<string, string> = {};
  for (const [rota, rotulo] of Object.entries(ROUTE_LABELS)) {
    if (rota === '/') continue;
    const segmentos = rota.split('/').filter(Boolean);
    const ultimo = segmentos[segmentos.length - 1];
    if (!mapa[ultimo]) mapa[ultimo] = rotulo;
  }
  // Nomes de segmento intermediário que não são rota própria.
  Object.assign(mapa, {
    dashboard: 'Dashboard',
    jobs: 'Jobs',
    'new-job': 'Nova Ordem',
    'operator-view': 'Visão Operador',
    productivity: 'Produtividade',
    weekly: 'Semanal',
    daily: 'Diário',
    calendar: 'Calendário',
    monthly: 'Mensal',
    integrations: 'Integrações',
    crm: 'CRM',
    admin: 'Administração',
    compare: 'Comparação',
    telemetria: 'Telemetria',
    monitoring: 'Monitoramento',
    'operator-history': 'Histórico do Operador',
    'operator-productivity': 'Produtividade do Operador',
    'abc-costing': 'Custeio ABC',
    'design-system': 'Design System',
    'reset-password': 'Redefinir Senha',
    'track': 'Rastreio Público',
    'mfa-enrollment': 'Ativar MFA',
  });
  return mapa;
})();

export function segmentLabel(segmento: string): string {
  if (!segmento) return 'Início';
  const conhecido = LABELS_POR_SEGMENTO[segmento];
  if (conhecido) return conhecido;
  return segmento.charAt(0).toUpperCase() + segmento.slice(1).replace(/-/g, ' ');
}

/** Rótulo da tela pela rota; `undefined` = rota sem entrada (ex.: /jobs/123). */
export function routeLabel(pathname: string): string | undefined {
  const semBarra = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTE_LABELS[semBarra];
}
