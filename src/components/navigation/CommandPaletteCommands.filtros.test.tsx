import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildAllCommands } from './CommandPaletteCommands';

const args = {
  navigateTo: vi.fn(),
  executeAction: vi.fn(),
  confirmIfDirty: vi.fn(),
  theme: 'light',
  setTheme: vi.fn(),
  signOut: vi.fn(),
  setOpen: vi.fn(),
  showShortcutsHelp: vi.fn(),
};

function acharFiltro() {
  const cmd = buildAllCommands(args).find((c) => c.id === 'action-filter');
  if (!cmd) throw new Error('comando action-filter ausente');
  return cmd;
}

describe('paleta — Abrir Filtros (N63)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('abre o Kanban limpo quando nao ha filtro salvo', () => {
    acharFiltro().action();
    expect(args.navigateTo).toHaveBeenCalledWith('/kanban?filtros=1', 'action-filter');
  });

  it('leva os filtros salvos do Kanban na URL', () => {
    localStorage.setItem('kanban-filter-technique', 'tec-1');
    localStorage.setItem('kanban-filter-priority', 'alta');
    acharFiltro().action();
    expect(args.navigateTo).toHaveBeenCalledWith(
      '/kanban?filtros=1&tecnica=tec-1&prioridade=alta',
      'action-filter',
    );
  });
});
