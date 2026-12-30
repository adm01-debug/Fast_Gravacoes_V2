import { describe, expect, it, vi } from 'vitest';
import { buildAllCommands, filterCommandsByRole } from './CommandPaletteCommands';

const args = {
  navigateTo: vi.fn(),
  executeAction: vi.fn(),
  confirmIfDirty: vi.fn((fn: () => void) => fn()),
  theme: 'dark',
  setTheme: vi.fn(),
  signOut: vi.fn(),
  setOpen: vi.fn(),
};

const ids = (role: 'admin' | 'manager' | 'coordinator' | 'operator', commands: ReturnType<typeof buildAllCommands>) =>
  filterCommandsByRole(commands, role).map((c) => c.id);

describe('paleta de comandos por papel (etapa 098)', () => {
  it('operador não vê telas administrativas na busca rápida', () => {
    const visiveis = ids('operator', buildAllCommands(args));

    expect(visiveis).toContain('nav-dashboard');
    expect(visiveis).toContain('nav-kanban');
    expect(visiveis).not.toContain('nav-security');
    expect(visiveis).not.toContain('nav-settings');
    expect(visiveis).not.toContain('nav-operators');
    expect(visiveis).not.toContain('nav-machines');
    expect(visiveis).not.toContain('nav-queue');
  });

  it('coordenador vê as telas de gestão', () => {
    const visiveis = ids('coordinator', buildAllCommands(args));
    expect(visiveis).toContain('nav-security');
    expect(visiveis).toContain('nav-settings');
    expect(visiveis).toContain('nav-queue');
  });

  it('sem papel carregado a lista não é truncada (a rota continua sendo a autoridade)', () => {
    const todos = buildAllCommands(args);
    expect(filterCommandsByRole(todos, null)).toHaveLength(todos.length);
  });
});
