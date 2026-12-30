import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { useDirtyGuard } from "@/contexts/DirtyFormContext";
import { useUserPreferences } from "@/contexts/UserPreferencesContext";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Keyboard } from "lucide-react";
import { ROUTE_PATHS } from '@/routes/routePaths';
import { useAuth } from '@/features/auth';
import { getRouteRoles } from '@/components/navigation/CommandPaletteCommands';

interface Shortcut {
  keys: string[];
  description: string;
  action: () => void;
  category: "navigation" | "actions" | "view" | "help";
  /** Rota de destino, quando o atalho navega. O papel vem dela (A.18.92). */
  href?: string;
}

interface KeyboardShortcutsContextValue {
  showHelp: () => void;
  registerShortcut: (shortcut: Shortcut) => void;
  unregisterShortcut: (keys: string[]) => void;
}

const KeyboardShortcutsContext = React.createContext<KeyboardShortcutsContextValue | null>(null);

// Atalhos tratados no MainLayout (Alt+…) — só exibidos na ajuda.
const GLOBAL_NAV_SHORTCUTS: Array<{ keys: string; description: string }> = [
  { keys: "Alt + ←", description: "Voltar para a página anterior" },
  { keys: "Alt + B", description: "Voltar para a página anterior" },
  { keys: "Alt + H", description: "Ir para o início" },
  { keys: "Alt + N", description: "Abrir notificações" },
  { keys: "Alt + S", description: "Abrir busca global" },
  { keys: "Alt + R", description: "Recarregar dados" },
];

export function useKeyboardShortcuts() {
  const context = React.useContext(KeyboardShortcutsContext);
  if (!context) {
    throw new Error("useKeyboardShortcuts must be used within KeyboardShortcutsProvider");
  }
  return context;
}

const CAMADAS_ABERTAS = '[role="dialog"], [role="alertdialog"], [role="menu"], [data-radix-popper-content-wrapper]';

/**
 * Fecha a camada mais alta aberta (dialog, alertdialog, menu, popover),
 * disparando o Esc no proprio elemento para o Radix executar o `onOpenChange`.
 * Devolve `true` quando havia algo para fechar.
 */
function fecharCamadaAberta() {
  if (typeof document === 'undefined') return false;
  const camadas = Array.from(document.querySelectorAll<HTMLElement>(CAMADAS_ABERTAS)).filter(
    (el) => !el.hasAttribute('data-state') || el.getAttribute('data-state') === 'open'
  );
  if (camadas.length === 0) return false;

  const alvo = camadas[camadas.length - 1];
  const evt = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
  // Imita o evento de uma tecla real. Importante: `stopPropagation` no proprio
  // alvo impede o evento de voltar para o handler global deste provider
  // (que escuta em `window`) e reagir em loop.
  const parar = (e: Event) => e.stopPropagation();
  alvo.addEventListener('keydown', parar);
  (document.activeElement as HTMLElement | null)?.blur?.();
  alvo.dispatchEvent(evt);
  alvo.removeEventListener('keydown', parar);
  return true;
}

export function KeyboardShortcutsProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const { confirmIfDirty } = useDirtyGuard();
  const { theme, setTheme } = useTheme();
  const [isHelpOpen, setIsHelpOpen] = React.useState(false);
  const [shortcuts, setShortcuts] = React.useState<Shortcut[]>([]);

  // Default shortcuts
  const defaultShortcuts: Shortcut[] = React.useMemo(
    () => [
      // Navigation
      { keys: ["g", "h"], description: "Ir para Dashboard", action: () => navigate("/"), category: "navigation", href: "/" },
      { keys: ["g", "k"], description: "Ir para Kanban", action: () => navigate("/kanban"), category: "navigation", href: "/kanban" },
      { keys: ["g", "c"], description: "Ir para Calendário", action: () => navigate("/calendar/daily"), category: "navigation", href: "/calendar/daily" },
      { keys: ["g", "o"], description: "Ir para Operadores", action: () => navigate("/operators"), category: "navigation", href: "/operators" },
      { keys: ["g", "m"], description: "Ir para Máquinas", action: () => navigate("/machines"), category: "navigation", href: "/machines" },
      { keys: ["g", "s"], description: "Ir para Configurações", action: () => navigate("/settings"), category: "navigation", href: "/settings" },

      // Actions
      { keys: ["n"], description: "Nova Ordem", action: () => navigate(ROUTE_PATHS.newJob), category: "actions", href: ROUTE_PATHS.newJob },
      { keys: ["s"], description: "Abrir Scanner", action: () => navigate("/scanner"), category: "actions", href: "/scanner" },

      // View
      { keys: ["t"], description: "Alternar Tema", action: () => setTheme(theme === "dark" ? "light" : "dark"), category: "view" },
      // A.18.91/A.18b.1: era `action: () => {}` — a ajuda prometia fechar o
      // modal e o Esc nao fazia nada. Fecha o dialogo/popover/menu aberto no
      // topo da pilha (Radix escuta Esc so no proprio conteudo, entao quando o
      // foco esta fora dele nada acontecia).
      { keys: ["Escape"], description: "Fechar Modal/Dialog", action: fecharCamadaAberta, category: "view" },

      // Help
      { keys: ["?"], description: "Mostrar Atalhos", action: () => setIsHelpOpen(true), category: "help" },
    ],
    [navigate, theme, setTheme]
  );

  // A.18.92/A.3.17: o atalho que navega só existe para quem pode abrir a rota.
  // O papel vem do mapa do menu lateral (getRouteRoles), não de uma lista
  // paralela que envelhece — antes o operador via "g o", "g m", "g s" e "n"
  // (Nova Ordem) e caía numa tela proibida. Sem papel carregado a lista não é
  // truncada: a rota continua sendo a autoridade.
  const { role } = useAuth();
  const allShortcuts = React.useMemo(
    () =>
      [...defaultShortcuts, ...shortcuts].filter((s) => {
        if (!role || !s.href) return true;
        const papeis = getRouteRoles(s.href);
        return !papeis || papeis.includes(role);
      }),
    [defaultShortcuts, shortcuts, role]
  );

  // A.18.109: com os atalhos desligados nas preferências, só a ajuda "?"
  // continua respondendo — ninguém fica sem descobrir como religar.
  const { preferences } = useUserPreferences();
  const atalhosEmUso = React.useMemo(
    () => (preferences.shortcutsEnabled ? allShortcuts : allShortcuts.filter((s) => s.category === 'help')),
    [allShortcuts, preferences.shortcutsEnabled]
  );

  // Track key sequence for multi-key shortcuts
  const [keySequence, setKeySequence] = React.useState<string[]>([]);
  const sequenceTimeout = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore when typing in inputs
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target as HTMLElement).isContentEditable
      ) {
        return;
      }

      // Combinações com Alt/Ctrl/Meta (Alt+N, ⌘K…) são tratadas por
      // useNavigationHotkeys/paleta; teclas modificadoras sozinhas (Shift
      // antes do "?") não entram na sequência.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(e.key)) return;

      const key = e.key.toLowerCase();

      // Esc fecha a camada aberta e nao entra na sequencia de teclas
      // (senao ficaria "escaping" o buffer do proximo atalho g+…).
      if (key === 'escape' && fecharCamadaAberta()) {
        e.preventDefault();
        setKeySequence([]);
        return;
      }

      // Clear timeout and add key to sequence
      if (sequenceTimeout.current) {
        clearTimeout(sequenceTimeout.current);
      }

      const newSequence = [...keySequence, key];
      setKeySequence(newSequence);

      // Check for matching shortcut
      const matchingShortcut = atalhosEmUso.find((s) =>
        s.keys.every((k, i) => k.toLowerCase() === newSequence[i]?.toLowerCase())
      );

      if (matchingShortcut && matchingShortcut.keys.length === newSequence.length) {
        e.preventDefault();
        // Atalhos que saem da página respeitam o dirty-guard (formulário
        // com dados não salvos pergunta antes); "view"/"help" ficam diretos.
        if (matchingShortcut.category === 'navigation' || matchingShortcut.category === 'actions') {
          confirmIfDirty(() => matchingShortcut.action());
        } else {
          matchingShortcut.action();
        }
        setKeySequence([]);
        return;
      }

      // Check if current sequence could lead to a valid shortcut
      const possibleMatch = atalhosEmUso.some((s) =>
        s.keys.slice(0, newSequence.length).every(
          (k, i) => k.toLowerCase() === newSequence[i]?.toLowerCase()
        )
      );

      if (!possibleMatch) {
        setKeySequence([]);
      } else {
        // Set timeout to reset sequence
        sequenceTimeout.current = setTimeout(() => {
          setKeySequence([]);
        }, 1000);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [keySequence, atalhosEmUso, confirmIfDirty]);

  const contextValue: KeyboardShortcutsContextValue = React.useMemo(
    () => ({
      showHelp: () => setIsHelpOpen(true),
      registerShortcut: (shortcut: Shortcut) => {
        setShortcuts((prev) => [...prev.filter((s) => s.keys.join("") !== shortcut.keys.join("")), shortcut]);
      },
      unregisterShortcut: (keys: string[]) => {
        setShortcuts((prev) => prev.filter((s) => s.keys.join("") !== keys.join("")));
      },
    }),
    []
  );

  const categorizedShortcuts = React.useMemo(() => {
    const categories: Record<string, Shortcut[]> = {
      navigation: [],
      actions: [],
      view: [],
      help: [],
    };

    allShortcuts.forEach((s) => {
      categories[s.category].push(s);
    });

    return categories;
  }, [allShortcuts]);

  const categoryLabels: Record<string, string> = {
    navigation: "Navegação",
    actions: "Ações",
    view: "Visualização",
    help: "Ajuda",
  };

  return (
    <KeyboardShortcutsContext.Provider value={contextValue}>
      {children}

      {/* Key sequence indicator */}
      {keySequence.length > 0 && (
        {/* A.14.8: o indicador de sequencia de atalhos nao pode sair na impressao. */}
        <div className="print-hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2 px-4 py-2 rounded-lg bg-card border shadow-lg">
          <Keyboard className="h-4 w-4 text-muted-foreground" />
          {keySequence.map((key, i) => (
            <Badge key={i} variant="secondary">
              {key}
            </Badge>
          ))}
        </div>
      )}

      {/* Help dialog */}
      <Dialog open={isHelpOpen} onOpenChange={setIsHelpOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Keyboard className="h-5 w-5" />
               Atalhos de Teclado
            </DialogTitle>
            <DialogDescription className="sr-only">
              Lista de atalhos de teclado disponíveis para navegação e ações rápidas no sistema.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-medium text-muted-foreground mb-3">Navegação global</h3>
              <div className="space-y-2">
                {GLOBAL_NAV_SHORTCUTS.map(({ keys, description }) => (
                  <div
                    key={keys}
                    className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-muted/50"
                  >
                    <span className="text-sm">{description}</span>
                    <kbd className="px-2 py-1 text-xs font-mono bg-muted rounded border">{keys}</kbd>
                  </div>
                ))}
              </div>
            </div>
            {Object.entries(categorizedShortcuts).map(([category, items]) => (
              items.length > 0 && (
                <div key={category}>
                  <h3 className="text-sm font-medium text-muted-foreground mb-3">
                    {categoryLabels[category]}
                  </h3>
                  <div className="space-y-2">
                    {items.map((shortcut) => (
                      <div
                        key={shortcut.keys.join("")}
                        className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-muted/50"
                      >
                        <span className="text-sm">{shortcut.description}</span>
                        <div className="flex items-center gap-1">
                          {shortcut.keys.map((key, i) => (
                            <React.Fragment key={i}>
                              {i > 0 && <span className="text-muted-foreground">+</span>}
                              <kbd className="px-2 py-1 text-xs font-mono bg-muted rounded border">
                                {key === "?" ? "Shift + /" : key}
                              </kbd>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            ))}
          </div>

          <div className="mt-4 pt-4 border-t">
            <p className="text-xs text-muted-foreground text-center">
              Pressione <kbd className="px-1.5 py-0.5 text-xs text-foreground bg-muted rounded border mx-1">Cmd</kbd>
              <kbd className="px-1.5 py-0.5 text-xs text-foreground bg-muted rounded border">K</kbd> para abrir a busca rápida
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </KeyboardShortcutsContext.Provider>
  );
}

// Hook for registering component-specific shortcuts
/**
 * Contexto opcional: componentes que usam atalhos tambem sao montados fora do
 * provider (testes, telas isoladas). Sem provider, registrar nao tem efeito.
 */
function useOptionalKeyboardShortcuts() {
  return React.useContext(KeyboardShortcutsContext);
}

export function useRegisterShortcutList(shortcuts: Shortcut[]) {
  const context = useOptionalKeyboardShortcuts();

  // Assinatura das chaves: re-registra so quando a lista de teclas muda.
  const signature = shortcuts.map((s) => s.keys.join("|")).join(",");
  const actionsRef = React.useRef<Shortcut[]>(shortcuts);

  React.useEffect(() => {
    actionsRef.current = shortcuts;
  });

  React.useEffect(() => {
    if (!context) return;
    const list = signature ? actionsRef.current : [];
    list.forEach(context.registerShortcut);
    return () => list.forEach((sc) => context.unregisterShortcut(sc.keys));
  }, [signature, context]);
}

export function useRegisterShortcut(shortcut: Shortcut) {
  const context = useOptionalKeyboardShortcuts();

  // O objeto `shortcut` costuma ser criado inline no componente. Se fosse
  // dependencia do efeito, cada render registraria e desregistraria o atalho.
  // A acao e a unica parte que precisa estar sempre atualizada, entao ela vive
  // num efeito proprio e o registro depende apenas de teclas/descricao/categoria.
  const { keys, description, category, action } = shortcut;
  const keysSignature = keys.join("|");
  const actionRef = React.useRef(action);

  React.useEffect(() => {
    actionRef.current = action;
  }, [action]);

  React.useEffect(() => {
    if (!context) return;
    const keyList = keysSignature.split("|");
    context.registerShortcut({
      keys: keyList,
      description,
      category,
      action: () => actionRef.current(),
    });
    return () => context.unregisterShortcut(keyList);
  }, [keysSignature, description, category, context]);
}
