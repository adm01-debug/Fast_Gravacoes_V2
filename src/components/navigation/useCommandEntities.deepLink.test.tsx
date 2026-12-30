import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A.18.144 — a busca global (e o command palette) abre o REGISTRO, nao a
 * lista: OS pelo detalhe compartilhavel, maquina pela ficha e material
 * pelo formulario de edicao. Guarda de ligacao ponta a ponta (nao prova
 * execucao: o comportamento de cada destino tem teste proprio).
 */
const ler = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('A.18.144 — busca global abre o registro e nao a lista', () => {
  const entidades = ler('src/components/navigation/useCommandEntities.tsx');

  it('OS da busca abre o detalhe via ?modal=job&id=', () => {
    expect(entidades).toMatch(/jobDeepLinkUrl\('\/kanban', job\.id\)/);
    expect(entidades).not.toMatch(/action: \(\) => navigateTo\('\/kanban'\)/);
  });

  it('maquina da busca leva ?focus=<id> para a tela de maquinas', () => {
    const ocorrencias = entidades.match(/navigateTo\(`\/machines\?focus=\$\{encodeURIComponent\(machine\.id\)\}`\)/g) ?? [];
    expect(ocorrencias.length).toBeGreaterThanOrEqual(2);
    expect(entidades).not.toMatch(/navigateTo\('\/machines'\)/);
  });

  it('material da busca leva ?focus=<id> para o estoque', () => {
    expect(entidades).toMatch(/navigateTo\(`\/inventory\?focus=\$\{encodeURIComponent\(item\.id\)\}`\)/);
    expect(entidades).not.toMatch(/navigateTo\('\/inventory'\)/);
  });

  it('MachinesPage abre a ficha (perfil) quando chega ?focus=<id>', () => {
    const pagina = ler('src/pages/MachinesPage.tsx');
    expect(pagina).toMatch(/searchParams\.get\('focus'\)/);
    expect(pagina).toMatch(/setSelectedMachine\(maquinaFocada\)/);
    expect(pagina).toMatch(/<MachineProfileDialog[\s\S]{0,80}machine=\{selectedMachine\}/);
  });

  it('InventoryPage abre o formulario do material quando chega ?focus=<id>', () => {
    const pagina = ler('src/pages/InventoryPage.tsx');
    expect(pagina).toMatch(/searchParams\.get\('focus'\)/);
    expect(pagina).toMatch(/setEditingItem\(itemFocado\)[\s\S]{0,80}setIsNewItemModalOpen\(true\)/);
  });
});
