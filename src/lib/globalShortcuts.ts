export type GlobalShortcutAction = 'voltar' | 'inicio' | 'notificacoes' | 'busca' | 'atualizar';

export interface GlobalShortcutDefinition {
  action: GlobalShortcutAction;
  /** Teclas fisicas (event.key) combinadas com Alt. */
  keys: readonly string[];
  /** Rotulos exibidos na ajuda de teclado. */
  display: readonly string[];
  description: string;
}

/**
 * A.18.92: fonte unica dos atalhos globais (Alt+...). O handler
 * (use-navigation-hotkeys) e a ajuda (KeyboardShortcuts) leem este mapa;
 * antes a ajuda era uma lista manual que podia divergir do que e tratado.
 */
export const GLOBAL_NAV_SHORTCUTS: readonly GlobalShortcutDefinition[] = [
  {
    action: 'voltar',
    keys: ['ArrowLeft', 'b'],
    display: ['Alt + ←', 'Alt + B'],
    description: 'Voltar para a página anterior',
  },
  { action: 'inicio', keys: ['h'], display: ['Alt + H'], description: 'Ir para o início' },
  { action: 'notificacoes', keys: ['n'], display: ['Alt + N'], description: 'Abrir notificações' },
  { action: 'busca', keys: ['s'], display: ['Alt + S'], description: 'Abrir busca global' },
  { action: 'atualizar', keys: ['r'], display: ['Alt + R'], description: 'Recarregar dados' },
];

export function matchGlobalShortcut(
  event: Pick<KeyboardEvent, 'altKey' | 'key'>,
): GlobalShortcutDefinition | undefined {
  if (!event.altKey) return undefined;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  return GLOBAL_NAV_SHORTCUTS.find((shortcut) => shortcut.keys.includes(key));
}
