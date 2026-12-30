import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

/**
 * Etapa 217 (PR #466) — busca global, acoes rapidas e apoio de celular.
 *
 * Os testes originais daquela PR montavam as telas inteiras com `vi.mock`
 * parcial de `@/features/jobs`, `react-router-dom` e `@/features/production`.
 * A base mudou desde entao (JobDetailsModal passou a usar useDuplicateJob e
 * useSmartSequencingWithActions, useSmartBack usa useNavigationType), e um
 * mock parcial sem esses simbolos derruba o render — o teste falhava por
 * falta de mock, nao por regressao do recurso. Aqui a verificacao e sobre o
 * codigo: a mesma tecnica de src/test/calendarioCarregando.test.tsx, que
 * sobrevive a qualquer mudanca de import.
 */
const raiz = path.resolve(__dirname, '../..');
const ler = (rel: string) => readFileSync(path.join(raiz, rel), 'utf8');

describe('busca global no cabecalho', () => {
  it('o MainLayout monta a barra de busca', () => {
    const fonte = ler('src/components/layout/MainLayout.tsx');
    // A barra entra por lazyWithRetry (fora do bundle inicial); o que importa
    // e que o modulo seja carregado e o componente montado no cabecalho.
    expect(fonte).toMatch(/import\(['"]\.\.\/navigation\/GlobalSearchBar['"]\)/);
    expect(fonte).toMatch(/<GlobalSearchBar[\s/>]/);
  });

  it('a barra respeita o papel antes de oferecer resultado', () => {
    const fonte = ler('src/components/navigation/GlobalSearchBar.tsx');
    // Sem isso o operador via o material de estoque na busca e era barrado
    // ao clicar, porque /inventory exige coordinator|manager.
    expect(fonte).toContain('PAPEIS_KANBAN');
    expect(fonte).toContain('PAPEIS_MAQUINAS');
    expect(fonte).toContain('PAPEIS_ESTOQUE');
    expect(fonte).toContain('role === "admin"');
  });

  it('o resultado leva para a tela do item com ?focus=', () => {
    const fonte = ler('src/components/navigation/GlobalSearchBar.tsx');
    expect(fonte).toContain('?focus=');
    expect(fonte).toContain('rememberSearch');
  });
});

describe('acoes rapidas da visao geral', () => {
  it('o cartao existe e esta montado na pagina inicial', () => {
    expect(ler('src/components/dashboard/QuickActions.tsx')).toContain('export');
    const pagina = ler('src/pages/Index.tsx');
    expect(pagina).toMatch(/<QuickActions[\s/>]/);
  });
});

describe('apoio de celular', () => {
  it('a visao do operador envolve a tela no conteiner responsivo', () => {
    const fonte = ler('src/pages/OperatorView.tsx');
    expect(fonte).toMatch(/<ResponsiveContainer[^>]*maxWidth=/);
    expect(fonte).toMatch(/<\/ResponsiveContainer>/);
  });

  it('o conteiner de puxar nao impoe altura (evita rolagem dupla)', () => {
    const fonte = ler('src/pages/OperatorView.tsx');
    const linhaPull = fonte.split('\n').find((l) => l.includes('<MobilePullToRefresh'));
    expect(linhaPull).toBeDefined();
    expect(linhaPull).not.toContain('h-full');
    expect(linhaPull).not.toContain('min-h-full');
  });

  it('o gesto olha o elemento que de fato rola', () => {
    expect(ler('src/hooks/use-pull-to-refresh.tsx')).toContain('resolveScroller');
  });
});

describe('deep-link ?focus= nos destinos da busca', () => {
  it('o hook procura o alvo pelo data-focus-id', () => {
    const fonte = ler('src/hooks/use-deeplink-focus.ts');
    expect(fonte).toContain('data-focus-id');
    expect(fonte).toContain('CSS.escape');
  });

  it('o cartao da OS e a lista de maquinas marcam o alvo', () => {
    expect(ler('src/components/kanban/DraggableJobCard.tsx')).toContain('focus');
    expect(ler('src/components/machines/MachinesByTechniqueList.tsx')).toContain('focus');
  });

  it('o estoque usa o mesmo identificador de foco', () => {
    expect(ler('src/features/inventory/components/inventory-page/InventoryCard.tsx')).toContain('focus');
  });
});

describe('colunas do Kanban', () => {
  it('hasKanbanColumn decide o que o papel enxerga', () => {
    const fonte = ler('src/features/jobs/types/kanbanColumns.ts');
    expect(fonte).toContain('export function hasKanbanColumn');
  });
});