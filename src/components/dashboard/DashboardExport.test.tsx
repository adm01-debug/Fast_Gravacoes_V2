import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';

// Etapa 181: html2canvas e jspdf nao podem entrar no pacote da rota inicial.
// `vi.mock` so executa a factory quando o modulo e importado de verdade, entao
// `loads` conta o momento da avaliacao: 0 enquanto ninguem clicou em exportar.
const { loads, pdfSave, html2canvasSpy } = vi.hoisted(() => ({
  loads: { html2canvas: 0, jspdf: 0 },
  pdfSave: vi.fn(),
  html2canvasSpy: vi.fn(),
}));

vi.mock('html2canvas', () => {
  loads.html2canvas += 1;
  return {
    default: (...args: unknown[]) => {
      html2canvasSpy(...args);
      return Promise.resolve({ toDataURL: () => 'data:image/png;base64,Zm9v' });
    },
  };
});

vi.mock('jspdf', () => {
  loads.jspdf += 1;
  class FakeJsPDF {
    internal = { pageSize: { getWidth: () => 210 } };
    getImageProperties() {
      return { width: 100, height: 50 };
    }
    addImage() {}
    save = pdfSave;
  }
  return { default: FakeJsPDF };
});

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DropdownMenuContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DropdownMenuItem: (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} />,
}));

import { DashboardExport } from './DashboardExport';

const repoRoot = path.resolve(__dirname, '../../..');
const lerFonte = (relativo: string) => readFileSync(path.join(repoRoot, relativo), 'utf-8');

// A factory de `vi.mock` roda uma unica vez por arquivo de teste (o modulo fica
// em cache depois do primeiro import), por isso os contadores NAO sao zerados
// entre os casos: eles crescem de 0 a 1 na ordem em que os cliques acontecem.
describe('DashboardExport — bibliotecas pesadas fora do carregamento inicial', () => {
  beforeEach(() => {
    pdfSave.mockClear();
    html2canvasSpy.mockClear();
    document.body.innerHTML = '<main><div class="no-export">barra</div></main>';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('nao carrega html2canvas nem jspdf ao renderizar', () => {
    render(<DashboardExport />);
    expect(screen.getByRole('button', { name: 'Exportar dashboard' })).toBeInTheDocument();
    expect(loads).toEqual({ html2canvas: 0, jspdf: 0 });
  });

  it('carrega html2canvas so no clique e ainda gera a imagem', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<DashboardExport />);

    await act(async () => {
      screen.getByText('Imagem (PNG)').click();
    });

    expect(click).toHaveBeenCalledTimes(1);
    expect(loads.html2canvas).toBe(1);
    expect(loads.jspdf).toBe(0);
    expect(html2canvasSpy).toHaveBeenCalledWith(
      document.querySelector('main'),
      expect.objectContaining({ scale: 2 }),
    );
    const escondido = document.querySelector('main .no-export') as HTMLElement;
    expect(escondido.style.display).toBe('');
  });

  it('carrega jspdf so no clique e ainda salva o PDF', async () => {
    render(<DashboardExport />);

    await act(async () => {
      screen.getByText('Documento (PDF)').click();
    });

    expect(pdfSave).toHaveBeenCalledTimes(1);
    expect(pdfSave.mock.calls[0][0]).toMatch(/^dashboard-fastgravacoes-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(loads.jspdf).toBe(1);
    const escondido = document.querySelector('main .no-export') as HTMLElement;
    expect(escondido.style.display).toBe('');
  });
});

describe('Etapa 181 — importacao estatica das bibliotecas pesadas', () => {
  it('DashboardExport nao importa html2canvas/jspdf no topo do modulo', () => {
    const fonte = lerFonte('src/components/dashboard/DashboardExport.tsx');
    expect(fonte).not.toMatch(/^import .*from '(html2canvas|jspdf)';$/m);
    expect(fonte).toMatch(/await import\('html2canvas'\)/);
    expect(fonte).toMatch(/import\('jspdf'\)/);
  });

  it('Index carrega DashboardExport de forma preguicosa', () => {
    const fonte = lerFonte('src/pages/Index.tsx');
    expect(fonte).not.toMatch(/^import \{ DashboardExport \}/m);
    expect(fonte).toMatch(
      /const DashboardExport = lazyWithRetry\(\(\) => import\('@\/components\/dashboard\/DashboardExport'\)/,
    );
  });

  it('TPMReports nao importa jspdf nem jspdf-autotable no topo do modulo', () => {
    const fonte = lerFonte('src/features/maintenance/components/TPMReports.tsx');
    expect(fonte).not.toMatch(/^import .*'jspdf(-autotable)?';$/m);
    expect(fonte).toMatch(/import\('jspdf'\)/);
    expect(fonte).toMatch(/import\('jspdf-autotable'\)/);
  });

  // Sem isto o helper `__vitePreload` (que nao mora em node_modules) era
  // absorvido pelo primeiro manual chunk que o alcancava — o lib-pdf — e todo
  // chunk preguicoso, a rota `/` inclusive, importava lib-pdf ESTATICAMENTE so
  // pelo helper: as libs saiam do codigo mas continuavam baixando na home.
  // (Nao da para importar vite.config.ts aqui: ele puxa o esbuild, que nao
  // roda sob jsdom. A ordem no fonte e o que decide o resultado do build.)
  it('vite.config da chunk proprio ao helper de preload antes do corte por node_modules', () => {
    const fonte = lerFonte('vite.config.ts');
    const doHelper = fonte.search(/if \(id\.includes\('vite\/preload-helper'\)\) return '[^']+';/);
    const doCorte = fonte.indexOf("if (!id.includes('node_modules')) return undefined;");

    expect(doHelper).toBeGreaterThan(-1);
    expect(doCorte).toBeGreaterThan(-1);
    // Depois do corte o helper cairia no `return undefined` e o rollup voltaria
    // a anexa-lo ao lib-pdf.
    expect(doHelper).toBeLessThan(doCorte);
  });
});
