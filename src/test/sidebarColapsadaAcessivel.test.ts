import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.18.97: o botao que recolhe a sidebar nao dizia ao leitor de tela se o menu
// estava aberto nem qual regiao ele controla. O alvo tem que ser o mesmo id
// do <aside role="navigation">.
const fonte = readFileSync(
  path.resolve(__dirname, '../components/layout/AppSidebar.tsx'),
  'utf8',
);

describe('botão de recolher a sidebar', () => {
  it('expõe aria-expanded e aponta para a navegação', () => {
    const botao = fonte.match(/<Button[^>]*onClick=\{\(\) => setCollapsed\(!collapsed\)\}[^>]*>/);
    expect(botao).not.toBeNull();
    expect(botao![0]).toContain('aria-expanded={!collapsed}');
    expect(botao![0]).toContain('aria-controls="main-navigation"');
    expect(fonte).toMatch(/<aside[\s\S]*?id="main-navigation"/);
  });
});
