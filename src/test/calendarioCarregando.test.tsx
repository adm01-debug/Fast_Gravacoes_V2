import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

/**
 * Etapas 199/215 — "carregando" deixou de ser confundido com "vazio" nos três
 * calendários.
 *
 * `useSchedulingData()` expõe `isLoadingJobs` (`useSchedulingData.ts:289`), mas
 * as três páginas desestruturavam o hook **sem** esse campo. Enquanto a
 * consulta corria, `jobs` vinha vazio, e por isso:
 *   - `DailyCalendar.tsx` caía em `dayJobs.length === 0` → `CalendarEmptyState`
 *   - `MonthlyCalendar.tsx` idem
 * ou seja, a tela afirmava que o dia/mês não tinha nenhuma ordem quando apenas
 * não havia carregado ainda. É a mesma classe de defeito da etapa 294 (a fila
 * de embalagem mostrava "Fila zerada" com visto verde quando a leitura falhava).
 *
 * O `CalendarSkeleton` já existia no repositório, pronto e sem nenhum
 * consumidor — era um dos itens do inventário de órfãos.
 */
const raiz = path.resolve(__dirname, '../..');
const PAGINAS = [
  'src/pages/DailyCalendar.tsx',
  'src/pages/WeeklyCalendar.tsx',
  'src/pages/MonthlyCalendar.tsx',
];

const fonte = (p: string) => readFileSync(path.join(raiz, p), 'utf8');

describe('calendários distinguem carregando de vazio (etapas 199/215)', () => {
  it.each(PAGINAS)('%s pega isLoadingJobs do hook', (p) => {
    expect(fonte(p)).toMatch(/isLoadingJobs/);
  });

  it.each(PAGINAS)('%s renderiza o CalendarSkeleton enquanto carrega', (p) => {
    const s = fonte(p);
    expect(s).toContain("import { CalendarSkeleton }");
    expect(s).toMatch(/if \(isLoadingJobs\) \{[\s\S]{0,200}<CalendarSkeleton\b/);
  });

  it.each(PAGINAS)('%s decide o carregando ANTES do erro e do estado vazio', (p) => {
    const s = fonte(p);
    const iCarregando = s.indexOf('if (isLoadingJobs)');
    const iErro = s.indexOf('if (schedulingError)');
    expect(iCarregando).toBeGreaterThan(-1);
    expect(iErro).toBeGreaterThan(-1);
    // Carregando primeiro: com a consulta em curso, nem erro nem vazio são verdade.
    expect(iCarregando).toBeLessThan(iErro);
    const iVazio = s.indexOf('CalendarEmptyState');
    if (iVazio > -1) expect(iCarregando).toBeLessThan(s.lastIndexOf('CalendarEmptyState'));
  });

  it.each(PAGINAS)('%s dá um h1 acessível ao esqueleto e ao erro (etapa 17)', (p) => {
    const s = fonte(p);
    // Enquanto carrega, o esqueleto anuncia a página para leitor de tela e
    // para o foco pós-navegação do MainLayout (`#main-content-scroll h1`).
    for (const bloco of s.match(/<CalendarSkeleton[^>]*>/g) ?? []) {
      expect(bloco).toMatch(/title="[^"]+"/);
    }
    expect(s).toMatch(/variant="error"[\s\S]{0,120}titleAs="h1"/);
  });

  it('o CalendarSkeleton deixou de ser órfão', () => {
    const consumidores = PAGINAS.filter((p) => fonte(p).includes('CalendarSkeleton'));
    expect(consumidores).toHaveLength(3);
  });
});
