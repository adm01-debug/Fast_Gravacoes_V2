import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { PendingJobsView } from './PendingJobsView';

vi.mock('@/features/jobs', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSchedulingData: () => ({ getTechniqueById: () => undefined, getMachineById: () => undefined }),
}));

const ALTURA = 52;
const jobs = Array.from({ length: 40 }, (_, i) => ({
  id: `j${i}`,
  order_number: `PED-${i}`,
  client: 'Cliente',
  product: 'Caneta',
  quantity: 10,
  status: 'queue',
  priority: 'medium',
  technique_id: 't1',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}));

// jsdom não calcula layout: a janela virtualizada vem pronta (linhas `de`..`ate`).
function renderTabela(de: number, ate: number) {
  const itens = Array.from({ length: ate - de + 1 }, (_, i) => ({
    index: de + i,
    start: (de + i) * ALTURA,
    end: (de + i + 1) * ALTURA,
    size: ALTURA,
  }));
  const props = {
    viewMode: 'table',
    filteredJobs: jobs,
    rowVirtualizer: {
      getVirtualItems: () => itens,
      getTotalSize: () => jobs.length * ALTURA,
      measureElement: () => {},
    },
    tableContainerRef: { current: null },
    selectedJobs: new Set<string>(),
    jobsInOptimizedSequence: new Set<string>(),
    jobsWithBalancingSuggestion: new Map<string, string>(),
    onJobClick: vi.fn(),
    onSelectJob: vi.fn(),
    onSelectAll: vi.fn(),
    onSort: vi.fn(),
    sortField: 'priority',
    sortDirection: 'asc',
  } as unknown as ComponentProps<typeof PendingJobsView>;
  return render(<PendingJobsView {...props} />);
}

const linhaDe = (os: string) => screen.getByText(os).closest('tr') as HTMLTableRowElement;

describe('PendingJobsView - visão em tabela', () => {
  it('as linhas ficam na mesma tabela do cabeçalho, no fluxo normal', () => {
    renderTabela(0, 4);

    const cabecalho = screen.getByRole('columnheader', { name: /^OS/ });
    const linha = linhaDe('PED-0');
    // Uma tabela só: as colunas não têm como desalinhar.
    expect(linha.closest('table')).toBe(cabecalho.closest('table'));
    // Linha absoluta não dá altura ao invólucro da tabela, que a recorta inteira.
    expect(linha.style.position).not.toBe('absolute');
    // `display:flex` no <td> tira a célula do layout de tabela.
    expect(linha.querySelectorAll('td.flex')).toHaveLength(0);
    expect(linha.cells).toHaveLength(screen.getAllByRole('columnheader').length);
  });

  it('as linhas fora da janela viram espaço acima e abaixo', () => {
    const { container } = renderTabela(10, 20);

    const alturas = Array.from(container.querySelectorAll<HTMLElement>('tbody tr[aria-hidden] td'))
      .map((td) => td.style.height);
    expect(alturas).toEqual([`${10 * ALTURA}px`, `${19 * ALTURA}px`]);
  });

  it('o listrado segue o número da linha, não a posição na janela', () => {
    for (const de of [10, 11]) {
      const { unmount } = renderTabela(de, 20);
      const posicao = (os: string) => linhaDe(os).sectionRowIndex;
      expect(posicao('PED-12') % 2).toBe(1);
      expect(posicao('PED-13') % 2).toBe(0);
      unmount();
    }
  });
});
