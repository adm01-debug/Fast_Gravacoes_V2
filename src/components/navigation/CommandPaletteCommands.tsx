import * as React from "react";
import type { AppRole } from "@/features/auth";
import { navGroups } from "@/components/layout/sidebar/sidebarNavConfig";
import { ROUTE_PATHS } from '@/routes/routePaths';
import {
  LayoutDashboard, Calendar, Kanban, BarChart3, Users, Settings, Clock, FileText,
  Shield, Factory, ScanLine, Bell, Gauge, TrendingUp, Sparkles,
  Moon, Sun, LogOut, Plus, RefreshCw, Filter,
  Keyboard, HelpCircle, Activity, Package, Layers } from "lucide-react";

export type CommandCategory = "navigation" | "actions" | "settings" | "recent" | "contextual" | "jobs" | "search";

export interface CommandItemType {
  id: string;
  name: string;
  description?: string;
  icon: React.ReactNode;
  shortcut?: string;
  action: () => void;
  category: CommandCategory;
  keywords?: string[];
  priority?: number;
  badge?: string;
  badgeVariant?: "default" | "secondary" | "destructive" | "outline";
  // Etapa 098: papéis que enxergam o item. Ausente = todos. A fonte é o menu
  // lateral (sidebarNavConfig), para a paleta não oferecer tela que a rota
  // vai barrar.
  allowedRoles?: AppRole[];
}

// Caminho → papéis, montado do menu lateral. Itens sem "allowedRoles" lá
// também ficam sem restrição aqui.
const ROUTE_ROLES: Record<string, AppRole[]> = navGroups
  .flatMap((group) => group.items)
  .filter((item) => Array.isArray(item.allowedRoles))
  .reduce<Record<string, AppRole[]>>((acc, item) => {
    acc[item.href] = item.allowedRoles as AppRole[];
    return acc;
  }, {});

export function getRouteRoles(path: string): AppRole[] | undefined {
  return ROUTE_ROLES[path];
}

export function filterCommandsByRole<T extends CommandItemType>(
  commands: T[],
  role: AppRole | null,
): T[] {
  if (!role) return commands;
  return commands.filter((command) => {
    if (command.allowedRoles) return command.allowedRoles.includes(role);
    return true;
  });
}

interface BuildCommandsArgs {
  navigateTo: (path: string, commandId: string) => void;
  executeAction: (commandId: string, action: () => void) => void;
  confirmIfDirty: (navigate: () => void) => void;
  theme: string | undefined;
  setTheme: (t: string) => void;
  signOut: () => void;
  setOpen: (open: boolean) => void;
  /** N63: abre o dialogo de atalhos que ja existe em KeyboardShortcutsProvider. */
  showShortcutsHelp: () => void;
}

/**
 * N63: le os filtros do Kanban salvos pelo proprio KanbanBoard
 * (localStorage) para montar a query string do "Abrir Filtros".
 * Se nada estiver salvo, abre o Kanban limpo — a barra de filtros esta la.
 */
function filtrosSalvos(): string {
  try {
    const ler = (k: string) => localStorage.getItem(k) || 'all';
    const tecnica = ler('kanban-filter-technique');
    const prioridade = ler('kanban-filter-priority');
    const maquina = ler('kanban-filter-machine');
    const partes: string[] = [];
    if (tecnica !== 'all') partes.push('tecnica=' + encodeURIComponent(tecnica));
    if (prioridade !== 'all') partes.push('prioridade=' + encodeURIComponent(prioridade));
    if (maquina !== 'all') partes.push('maquina=' + encodeURIComponent(maquina));
    return partes.map((p) => '&' + p).join('');
  } catch {
    return '';
  }
}

export function buildAllCommands({
  navigateTo, executeAction, confirmIfDirty, theme, setTheme, signOut, setOpen, showShortcutsHelp
}: BuildCommandsArgs): CommandItemType[] {
  return [
    { id: "nav-dashboard", name: "Dashboard", description: "Visão geral do sistema", icon: <LayoutDashboard className="h-4 w-4" />, shortcut: "⌘D", action: () => navigateTo("/", "nav-dashboard"), allowedRoles: ["coordinator", "manager", "operator", "admin"], category: "navigation", keywords: ["home", "início", "painel", "principal"], priority: 100 },
    { id: "nav-calendar-daily", name: "Calendário Diário", description: "Programação do dia", icon: <Calendar className="h-4 w-4" />, action: () => navigateTo("/calendar/daily", "nav-calendar-daily"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["agenda", "programação", "dia", "hoje"], priority: 90 },
    { id: "nav-calendar-weekly", name: "Calendário Semanal", description: "Programação da semana", icon: <Calendar className="h-4 w-4" />, action: () => navigateTo("/calendar/weekly", "nav-calendar-weekly"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["agenda", "semana", "semanal"], priority: 89 },
    { id: "nav-kanban", name: "Kanban Board", description: "Quadro de tarefas visual", icon: <Kanban className="h-4 w-4" />, action: () => navigateTo("/kanban", "nav-kanban"), allowedRoles: ["coordinator", "manager", "operator", "admin"], category: "navigation", keywords: ["board", "tarefas", "cards", "visual"], priority: 95 },
    { id: "nav-kpis", name: "KPIs Dashboard", description: "Indicadores de performance", icon: <BarChart3 className="h-4 w-4" />, action: () => navigateTo("/kpis", "nav-kpis"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["métricas", "indicadores", "performance", "dados"], priority: 85 },
    { id: "nav-oee", name: "OEE Dashboard", description: "Overall Equipment Effectiveness", icon: <Gauge className="h-4 w-4" />, action: () => navigateTo("/oee", "nav-oee"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["eficiência", "máquinas", "equipamentos", "oee"], priority: 84 },
    { id: "nav-efficiency", name: "Eficiência Operacional", description: "Análise de eficiência", icon: <TrendingUp className="h-4 w-4" />, action: () => navigateTo("/efficiency", "nav-efficiency"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["produtividade", "análise", "rendimento"], priority: 83 },
    { id: "nav-operators", name: "Gestão de Operadores", description: "Equipe e produtividade", icon: <Users className="h-4 w-4" />, action: () => navigateTo("/operators", "nav-operators"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["equipe", "funcionários", "pessoas", "time"], priority: 80 },
    { id: "nav-machines", name: "Gestão de Máquinas", description: "Equipamentos e manutenção", icon: <Factory className="h-4 w-4" />, action: () => navigateTo("/machines", "nav-machines"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["equipamentos", "ativos", "manutenção"], priority: 79 },
    { id: "nav-queue", name: "Fila de Espera", description: "Jobs pendentes", icon: <Layers className="h-4 w-4" />, action: () => navigateTo("/pending", "nav-queue"), allowedRoles: ["coordinator", "admin"], category: "navigation", keywords: ["pendentes", "aguardando", "buffer"], priority: 78 },
    { id: "nav-scanner", name: "Scanner QR Code", description: "Leitura de códigos", icon: <ScanLine className="h-4 w-4" />, action: () => navigateTo("/scanner", "nav-scanner"), allowedRoles: ["coordinator", "manager", "operator", "admin"], category: "navigation", keywords: ["qrcode", "leitura", "código", "scan"], priority: 70 },
    { id: "nav-notifications", name: "Central de Notificações", description: "Alertas e avisos", icon: <Bell className="h-4 w-4" />, action: () => navigateTo("/notifications", "nav-notifications"), allowedRoles: ["coordinator", "manager", "operator", "admin"], category: "navigation", keywords: ["alertas", "avisos", "mensagens"], priority: 75 },
    { id: "nav-gamification", name: "Gamificação", description: "Rankings e conquistas", icon: <Sparkles className="h-4 w-4" />, action: () => navigateTo("/gamification", "nav-gamification"), allowedRoles: ["coordinator", "manager", "operator", "admin"], category: "navigation", keywords: ["pontos", "ranking", "conquistas", "xp"], priority: 65 },
    { id: "nav-documents", name: "Documentos Técnicos", description: "Gestão documental", icon: <FileText className="h-4 w-4" />, action: () => navigateTo("/documents", "nav-documents"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["arquivos", "pdfs", "manuais"], priority: 60 },
    { id: "nav-traceability", name: "Rastreabilidade", description: "Tracking de lotes", icon: <Package className="h-4 w-4" />, action: () => navigateTo("/traceability", "nav-traceability"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["lotes", "tracking", "histórico"], priority: 55 },
    { id: "nav-shift", name: "Passagem de Turno", description: "Handover entre turnos", icon: <RefreshCw className="h-4 w-4" />, action: () => navigateTo("/shift-handover", "nav-shift"), allowedRoles: ["coordinator", "manager", "operator", "admin"], category: "navigation", keywords: ["turno", "handover", "passagem"], priority: 50 },
    { id: "nav-tpm", name: "TPM Dashboard", description: "Total Productive Maintenance", icon: <Clock className="h-4 w-4" />, action: () => navigateTo("/tpm", "nav-tpm"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["manutenção", "preventiva", "tpm"], priority: 45 },
    { id: "nav-spc", name: "SPC Dashboard", description: "Controle Estatístico", icon: <Activity className="h-4 w-4" />, action: () => navigateTo("/spc", "nav-spc"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["estatística", "controle", "qualidade"], priority: 44 },
    { id: "nav-bi", name: "Business Intelligence", description: "Análises avançadas", icon: <BarChart3 className="h-4 w-4" />, action: () => navigateTo("/bi", "nav-bi"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["bi", "analytics", "relatórios"], priority: 43 },
    { id: "nav-archived-jobs", name: "OS Arquivadas", description: "Histórico de ordens finalizadas e arquivadas", icon: <Package className="h-4 w-4" />, action: () => navigateTo("/archived-jobs", "nav-archived-jobs"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["arquivadas", "histórico", "finalizadas"], priority: 45 },
    { id: "nav-security", name: "Segurança", description: "Dashboard de segurança", icon: <Shield className="h-4 w-4" />, action: () => navigateTo("/security", "nav-security"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["auditoria", "logs", "acessos"], priority: 40 },
    { id: "nav-settings", name: "Configurações", description: "Configurações do sistema", icon: <Settings className="h-4 w-4" />, shortcut: "⌘,", action: () => navigateTo("/settings", "nav-settings"), allowedRoles: ["coordinator", "manager", "admin"], category: "navigation", keywords: ["preferências", "opções", "config"], priority: 35 },
    { id: "action-new-job", name: "Criar Nova Ordem", description: "Nova ordem de produção", icon: <Plus className="h-4 w-4 text-success" />, shortcut: "⌘N", action: () => navigateTo(ROUTE_PATHS.newJob, "action-new-job"), allowedRoles: getRouteRoles(ROUTE_PATHS.newJob), category: "actions", keywords: ["criar", "adicionar", "ordem", "nova"], priority: 100, badge: "Ação", badgeVariant: "default" },
    { id: "action-refresh", name: "Atualizar Dados", description: "Recarregar informações", icon: <RefreshCw className="h-4 w-4 text-blue-400" />, shortcut: "⌘R", action: () => executeAction("action-refresh", () => { setOpen(false); confirmIfDirty(() => window.location.reload()); }), category: "actions", keywords: ["refresh", "reload", "atualizar"], priority: 90 },
    // N63: levava a lugar nenhum. Agora abre o Kanban (onde vivem os filtros)
    // ja com os filtros salvos aplicados pela URL — o usuario nao precisa
    // refazer tecnica/prioridade/maquina toda vez.
    { id: "action-filter", name: "Abrir Filtros", description: "Kanban com os filtros salvos aplicados", icon: <Filter className="h-4 w-4" />, shortcut: "⌘F", action: () => navigateTo("/kanban?filtros=1" + filtrosSalvos(), "action-filter"), category: "actions", keywords: ["filtros", "filter", "filtrar", "tecnica", "prioridade", "maquina"], priority: 88 },
    { id: "settings-theme", name: theme === "dark" ? "Ativar Modo Claro" : "Ativar Modo Escuro", description: "Alternar tema do sistema", icon: theme === "dark" ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4 text-primary" />, shortcut: "⌘T", action: () => executeAction("settings-theme", () => { setTheme(theme === "dark" ? "light" : "dark"); setOpen(false); }), category: "settings", keywords: ["tema", "dark", "light", "escuro", "claro"], priority: 60 },
    // N63: o dialogo ja existia (KeyboardShortcutsProvider.showHelp) mas a entrada so fechava a paleta.
    { id: "settings-shortcuts", name: "Ver Atalhos de Teclado", description: "Lista de atalhos", icon: <Keyboard className="h-4 w-4" />, shortcut: "⌘/", action: () => { setOpen(false); showShortcutsHelp(); }, category: "settings", keywords: ["keyboard", "atalhos", "teclas"], priority: 55 },
    { id: "settings-help", name: "Central de Ajuda", description: "Documentação e suporte", icon: <HelpCircle className="h-4 w-4" />, action: () => navigateTo("/knowledge", "settings-help"), category: "settings", keywords: ["ajuda", "help", "suporte", "docs"], priority: 50 },
    { id: "settings-logout", name: "Sair do Sistema", description: "Encerrar sessão", icon: <LogOut className="h-4 w-4 text-destructive" />, action: () => executeAction("settings-logout", () => { setOpen(false); confirmIfDirty(() => signOut()); }), category: "settings", keywords: ["logout", "desconectar", "sair"], priority: 10 },
    // A.18b.16: estas quatro entradas existiam so com `setOpen(false)`. Voltam
    // agora com destino de verdade: ?editar=1 nas telas que expoem o gatilho.
    { id: "action-customize-dashboard", name: "Personalizar Dashboard", description: "Abrir o painel no modo de edicao", icon: <LayoutDashboard className="h-4 w-4" />, action: () => navigateTo("/?editar=1", "action-customize-dashboard"), allowedRoles: ["coordinator", "manager", "admin"], category: "actions", keywords: ["personalizar", "widgets", "layout", "editar"], priority: 87 },
    { id: "action-add-operator", name: "Adicionar Operador", description: "Cadastrar um novo operador", icon: <Users className="h-4 w-4 text-success" />, action: () => navigateTo("/operators?novo=1", "action-add-operator"), allowedRoles: ["coordinator", "manager", "admin"], category: "actions", keywords: ["operador", "novo", "cadastrar", "equipe"], priority: 86 },
    { id: "action-collapse-columns", name: "Recolher Todas as Colunas", description: "Kanban com todas as colunas recolhidas", icon: <Layers className="h-4 w-4" />, action: () => navigateTo("/kanban?editar=1", "action-collapse-columns"), allowedRoles: ["coordinator", "manager", "operator", "admin"], category: "actions", keywords: ["kanban", "colunas", "recolher", "compactar"], priority: 84 },
  ];
}

/**
 * A.18b.16: "Personalizar Dashboard", "Recolher Todas as Colunas" e "Adicionar
 * Operador" voltaram para a lista principal ligadas de verdade: cada tela
 * aceita o gatilho pela URL (?editar=1 no painel, ?editar=1 no Kanban,
 * ?novo=1 em Operadores). "Adicionar Coluna" continua fora porque as colunas
 * do Kanban sao os status do enum `job_status` no banco — criar coluna nova
 * seria mudanca de modelagem de dados, nao de interface.
 */
export function buildContextualCommands(_pathname: string, _setOpen: (o: boolean) => void): CommandItemType[] {
  return [];
}

export function fuzzyMatch(pattern: string, str: string): { match: boolean; score: number } {
  if (!pattern) return { match: true, score: 0 };
  const patternLower = pattern.toLowerCase();
  const strLower = str.toLowerCase();
  if (strLower.includes(patternLower)) return { match: true, score: 100 - strLower.indexOf(patternLower) };
  let patternIdx = 0, score = 0, consecutiveMatches = 0;
  for (let i = 0; i < strLower.length && patternIdx < patternLower.length; i++) {
    if (strLower[i] === patternLower[patternIdx]) { patternIdx++; consecutiveMatches++; score += consecutiveMatches * 2; } else { consecutiveMatches = 0; }
  }
  const match = patternIdx === patternLower.length;
  return { match, score: match ? score : 0 };
}

export function searchCommands(commands: CommandItemType[], query: string): CommandItemType[] {
  if (!query) return commands;
  return commands
    .map(cmd => {
      const nameMatch = fuzzyMatch(query, cmd.name);
      const descMatch = cmd.description ? fuzzyMatch(query, cmd.description) : { match: false, score: 0 };
      const keywordMatches = (cmd.keywords || []).map(k => fuzzyMatch(query, k));
      const bestKeywordScore = Math.max(0, ...keywordMatches.map(m => m.score));
      const totalScore = Math.max(nameMatch.score * 2, descMatch.score, bestKeywordScore) + (cmd.priority || 0);
      const match = nameMatch.match || descMatch.match || keywordMatches.some(m => m.match);
      return { cmd, score: totalScore, match };
    })
    .filter(r => r.match)
    .sort((a, b) => b.score - a.score)
    .map(r => r.cmd);
}
