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
  showShortcutsHelp: vi.fn(),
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

describe('N63: entrada da paleta que não faz nada não é oferecida', () => {
  it('"Ver Atalhos de Teclado" abre o diálogo em vez de só fechar a paleta', () => {
    const entrada = buildAllCommands(args).find((c) => c.id === 'settings-shortcuts');

    expect(entrada).toBeDefined();
    entrada?.action();

    expect(args.showShortcutsHelp).toHaveBeenCalled();
    expect(args.setOpen).toHaveBeenCalledWith(false);
  });

  it('não oferece "Exportar Dados" (nunca existiu)', () => {
    const ids = buildAllCommands(args).map((c) => c.id);
    expect(ids).not.toContain('action-export');
  });

  // "Abrir Filtros" saiu desta lista: deixou de ser botao sem acao e passou a
  // navegar para o Kanban com os filtros aplicados. Comportamento detalhado em
  // CommandPaletteCommands.filtros.test.tsx.
  it('"Abrir Filtros" existe e leva para o Kanban', () => {
    const entrada = buildAllCommands(args).find((c) => c.id === 'action-filter');
    expect(entrada).toBeDefined();
    entrada?.action();
    expect(args.navigateTo).toHaveBeenCalledWith(expect.stringContaining('/kanban?filtros=1'), 'action-filter');
  });

  // A.18b.16: as tres entradas abaixo existiam fechando a paleta e nada mais.
  // Agora cada uma leva a uma tela que aceita o gatilho pela URL.
  it.each([
    ['action-customize-dashboard', '/?editar=1'],
    ['action-add-operator', '/operators?novo=1'],
    ['action-collapse-columns', '/kanban?editar=1'],
  ])('"%s" leva para %s em vez de so fechar a paleta', (id, destino) => {
    const entrada = buildAllCommands(args).find((c) => c.id === id);
    expect(entrada).toBeDefined();
    entrada?.action();
    expect(args.navigateTo).toHaveBeenCalledWith(destino, id);
  });
});

// A.18b.16 (continuação): "Criar Nova Ordem" navega para /new-job, rota restrita
// a coordenação/gestão, mas a entrada não declarava papel — o operador recebia
// um atalho que a própria rota ia barrar.
describe('paleta — criar ordem respeita o papel da rota', () => {
  it('operador não recebe "Criar Nova Ordem"', () => {
    expect(ids('operator', buildAllCommands(args))).not.toContain('action-new-job');
  });

  it('coordenação e gestão recebem "Criar Nova Ordem"', () => {
    expect(ids('coordinator', buildAllCommands(args))).toContain('action-new-job');
    expect(ids('manager', buildAllCommands(args))).toContain('action-new-job');
  });
});
