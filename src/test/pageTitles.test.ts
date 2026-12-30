import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';
import { navGroups } from '@/components/layout/sidebar/sidebarNavConfig';

// Etapa 112: quatro telas tinham titulo em ingles numa interface em portugues
// ("Sustainable Intelligence 10/10", "Hyper-Traceability Ultra", ...) e duas
// carregavam o sufixo interno de desenvolvimento "10/10"/"12/10" na cara do
// usuario. O titulo da pagina tem de ser o mesmo rotulo do menu, que tambem
// alimenta a trilha de navegacao.
const root = path.resolve(__dirname, '../..');

function h1Text(file: string): string {
  const src = readFileSync(path.join(root, 'src/pages', file), 'utf8');
  const match = src.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  if (!match) throw new Error(`<h1> ausente em ${file}`);
  return match[1]
    .replace(/<[^>]*>/g, ' ') // icones e <span> de estilo nao fazem parte do texto
    .replace(/\s+/g, ' ')
    .trim();
}

function menuLabel(href: string): string {
  const item = navGroups.flatMap((g) => g.items).find((i) => i.href === href);
  if (!item) throw new Error(`item de menu ausente para ${href}`);
  return item.label;
}

const PAGES_COM_ROTULO_DO_MENU: Array<[string, string]> = [
  ['EnergyDashboard.tsx', '/energy'],
  ['TraceabilityPage.tsx', '/traceability'],
  ['OperatorProductivityPage.tsx', '/operators/productivity'],
  ['MasterAPIPage.tsx', '/master-api'],
  // Etapa 099: as tres telas que so eram alcancaveis pela URL entraram no menu.
  // A de logistica carregava "Logistica Inteligente 10/10" no titulo — o mesmo
  // sufixo interno que a etapa 112 removeu das outras, e que este guarda nao
  // pegava porque a lista nao a incluia.
  ['LogisticsPage.tsx', '/logistics'],
  ['SimulationDashboard.tsx', '/simulation'],
  ['SystemStatusPage.tsx', '/status'],
];

/** Toda tela publicada no menu precisa de titulo de aba (etapa 099). */
const ROTAS_NOVAS_NO_MENU = ['/logistics', '/simulation', '/status'];

describe('titulos de pagina (Etapa 112)', () => {
  it.each(ROTAS_NOVAS_NO_MENU)('%s tem titulo de aba registrado', (href) => {
    const fonte = readFileSync(path.join(root, 'src/hooks/usePageTitle.ts'), 'utf8');
    expect(fonte).toContain(`'${href}':`);
  });

  it.each(PAGES_COM_ROTULO_DO_MENU)('%s usa o rotulo do menu como titulo', (file, href) => {
    expect(h1Text(file)).toBe(menuLabel(href));
  });

  it.each([...PAGES_COM_ROTULO_DO_MENU.map(([file]) => file), 'DigitalTwin.tsx'])(
    '%s nao mostra sufixo interno de desenvolvimento no titulo',
    (file) => {
      expect(h1Text(file)).not.toMatch(/\d+\/10/);
    },
  );

  it('DigitalTwin.tsx mantem o titulo em portugues', () => {
    expect(h1Text('DigitalTwin.tsx')).toContain('Gêmeo Digital');
  });

  // Demais telas que carregavam a nota interna na cara do usuario. Nao usam o
  // rotulo do menu como titulo, entao a checagem e so do sufixo.
  it.each(['LogisticsPage.tsx', 'SecurityDashboard.tsx', 'MachineComparisonPage.tsx', 'OEEDashboard.tsx'])(
    '%s nao mostra sufixo interno no titulo',
    (file) => {
      expect(h1Text(file)).not.toMatch(/\d+\/\d+/);
    },
  );

  // Varre src inteiro: a lista acima so cobre telas com titulo conhecido, e as
  // notas reapareceram em badges e cabecalhos de componente.
  it('nenhuma pagina ou componente rotula a tela com nota interna N/10', () => {
    const arquivos: string[] = [];
    const varrer = (dir: string) => {
      for (const entrada of readdirSync(dir, { withFileTypes: true })) {
        const completo = path.join(dir, entrada.name);
        if (entrada.isDirectory()) varrer(completo);
        else if (/\.tsx$/.test(entrada.name)) arquivos.push(completo);
      }
    };
    varrer(path.join(root, 'src'));
    const culpados = arquivos.filter((f) => /\d+\/10</.test(readFileSync(f, 'utf8')));
    expect(culpados).toEqual([]);
  });
});
