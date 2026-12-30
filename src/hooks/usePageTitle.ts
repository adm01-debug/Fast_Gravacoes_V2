import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLiveAnnounce } from '@/components/accessibility/AccessibilityProvider';

const APP_NAME = 'FAST GRAVAÇÕES';

/**
 * Map of route paths to page titles.
 * Supports exact and prefix matching.
 */
const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/auth': 'Login',
  '/reset-password': 'Redefinir Senha',
  '/calendar/daily': 'Calendário Diário',
  '/calendar/weekly': 'Calendário Semanal',
  '/pending': 'Fila de Espera',
  '/alerts': 'Alertas',
  '/kanban': 'Kanban',
  '/new-job': 'Nova Ordem',
  '/kpis': 'KPIs',
  '/efficiency': 'Eficiência',
  '/oee': 'OEE',
  '/spc': 'SPC',
  '/executive': 'Dashboard Executivo',
  '/bi': 'Business Intelligence',
  '/abc-costing': 'Custeio ABC',
  '/tpm': 'TPM',
  // Etapa 099: as tres telas ganharam entrada no menu; sem isto a aba do
  // navegador mostraria so o nome do sistema.
  '/logistics': 'Logística',
  '/simulation': 'Simulador de Stress e Webhooks',
  '/status': 'Status do Sistema',
  '/ml-predictions': 'Predições ML',
  '/operator': 'Painel do Operador',
  '/operators': 'Operadores',
  '/operator-productivity': 'Produtividade',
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
  '/integrations/bitrix24': 'Integração Bitrix24',
  '/settings': 'Configurações',
  '/security': 'Segurança',
  '/admin/telemetria': 'Telemetria',
  '/kiosk': 'Kiosk',
  '/install': 'Instalar App',
  '/design-system': 'Design System',
  // N57: rotas que existiam em AppRoutes sem entrada aqui — a aba do
  // navegador mostrava so o nome do sistema.
  '/abc': 'Custeio ABC',
  '/admin/monitoring': 'Monitoramento',
  '/archived-jobs': 'Ordens Arquivadas',
  '/audit': 'Auditoria',
  '/calendar/monthly': 'Calendário Mensal',
  '/digital-twin': 'Gêmeo Digital',
  '/inventory': 'Estoque',
  '/master-api': 'API Mestre',
  '/mfa-enrollment': 'Configurar MFA',
  '/operators/productivity': 'Produtividade dos Operadores',
  '/packaging': 'Embalagem',
  '/packaging/kiosk': 'Quiosque de Embalagem',
  '/report-builder': 'Construtor de Relatórios',
  '/track': 'Rastreamento',
};

/**
 * Sets document.title based on current route.
 * Usage: call once in AppRoutes or in a layout component.
 */
export function usePageTitle(customTitle?: string) {
  const location = useLocation();
  // Etapa 199: o AccessibilityProvider ja estava montado em main.tsx e
  // renderizava as duas live regions, mas NENHUM arquivo chamava `announce` —
  // ou seja, o sistema nao anunciava nada para leitor de tela. Numa aplicacao
  // de pagina unica a troca de rota nao recarrega a pagina, entao o leitor nao
  // percebe que a tela mudou; so o <title> muda, e titulo nao e anunciado.
  // Este e o unico ponto global que roda a cada troca de rota e ja sabe o nome
  // da tela (chamado uma vez, em MainLayout.tsx). Toast nao entra aqui: o
  // Toaster do sonner tem a propria regiao aria-live.
  const announce = useLiveAnnounce();

  useEffect(() => {
    const nome = customTitle ?? ROUTE_TITLES[location.pathname];
    document.title = nome ? `${nome} | ${APP_NAME}` : APP_NAME;
    if (nome) announce(nome);
  }, [location.pathname, customTitle, announce]);
}
