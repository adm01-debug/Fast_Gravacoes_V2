import { describe, it, expect } from 'vitest';
import { routeParent, routeWithParent, commandParentLabel, COMMAND_PATHS } from './routeHierarchy';

describe('routeParent (A.18.143)', () => {
  it('encontra o grupo do menu lateral', () => {
    expect(routeParent('/oee')).toEqual({ label: 'Analytics' });
    expect(routeParent('/kanban')).toEqual({ label: 'Planejamento' });
  });

  it('ignora query string e hash', () => {
    expect(routeParent('/oee?aba=hoje#topo')).toEqual({ label: 'Analytics' });
  });

  it('rotas administrativas ficam sob Administração', () => {
    expect(routeParent('/admin/monitoring')).toEqual({ label: 'Administração' });
  });

  it('rota desconhecida nao tem pai', () => {
    expect(routeParent('/nao-existe')).toBeNull();
    expect(routeWithParent('Tela', '/nao-existe')).toBe('Tela');
  });

  it('monta o rotulo com o grupo', () => {
    expect(routeWithParent('OEE', '/oee')).toBe('Analytics · OEE');
  });
});

describe('commandParentLabel (A.18.143)', () => {
  it('rotula o comando com o grupo da tela', () => {
    expect(commandParentLabel('nav-oee')).toBe('Analytics');
    expect(commandParentLabel('action-new-job')).toBe('Planejamento');
  });

  it('comando sem navegacao nao tem pai', () => {
    expect(commandParentLabel('settings-theme')).toBeNull();
  });

  it('todo caminho mapeado existe na hierarquia', () => {
    for (const [id, path] of Object.entries(COMMAND_PATHS)) {
      expect(routeParent(path), id).not.toBeNull();
    }
  });
});
