import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { navGroups, adminNavItems, sidebarDeveRecolher, itemDoMenuVisivel, rotuloDoMenu } from './sidebarNavConfig';
import { ROUTE_LABELS } from '@/lib/routeLabels';

// Etapa 099 / NAV-03: tela registrada no roteador precisa de porta de entrada
// na interface. O teste lê o roteador de verdade para não depender de uma
// cópia dos papéis.
const ROTEADOR = readFileSync(resolve(process.cwd(), 'src/routes/AppRoutes.tsx'), 'utf8');

const TELAS = ['/logistics', '/simulation', '/status', '/admin/monitoring'] as const;

/** Papéis que a rota exige, lidos de AppRoutes.tsx. `null` = qualquer papel. */
function papeisDaRota(href: string): string[] | null {
  const linha = ROTEADOR.split('\n').find((l) => l.includes(`path="${href}"`));
  expect(linha, `rota ${href} não existe mais em AppRoutes.tsx`).toBeTruthy();
  const match = /allowedRoles=\{\[([^\]]*)\]\}/.exec(linha as string);
  if (!match) return null;
  return match[1].split(',').map((r) => r.trim().replace(/^'|'$/g, '')).filter(Boolean);
}

const itensDoMenu = [...navGroups.flatMap((g) => g.items), ...adminNavItems];

describe('entradas de menu das telas acessíveis só por URL (etapa 099)', () => {
  it.each(TELAS)('%s tem item de menu', (href) => {
    expect(itensDoMenu.map((i) => i.href)).toContain(href);
  });

  it.each(TELAS)('%s não aparece para papel que a rota barra', (href) => {
    const item = itensDoMenu.find((i) => i.href === href);
    expect(item, `sem item de menu para ${href}`).toBeTruthy();
    expect(item?.allowedRoles, `${href} sem allowedRoles no menu`).toBeTruthy();

    const daRota = papeisDaRota(href);
    if (!daRota) return; // rota aberta a qualquer papel autenticado
    // 'admin' passa por bypass em ProtectedRoute.tsx:169, então não é barrado.
    const barrados = (item?.allowedRoles ?? []).filter(
      (r) => r !== 'admin' && !daRota.includes(r),
    );
    expect(barrados, `${href} ofereceria a tela a ${barrados.join(', ')}`).toEqual([]);
  });
});

// A.18.112: recolher no tablet esconderia os nomes atras de tooltip inalcancavel
// por toque; mobile e tablet precisam manter os rotulos.
describe('sidebarDeveRecolher', () => {
  it('no desktop recolhe quando pedido', () => {
    expect(sidebarDeveRecolher(true, false, false)).toBe(true);
    expect(sidebarDeveRecolher(false, false, false)).toBe(false);
  });

  it('no tablet nunca recolhe', () => {
    expect(sidebarDeveRecolher(true, false, true)).toBe(false);
  });

  it('no mobile nunca recolhe', () => {
    expect(sidebarDeveRecolher(true, true, false)).toBe(false);
  });
});

describe('itemDoMenuVisivel (A.17.38)', () => {
  const energial = navGroups
    .flatMap((g) => g.items)
    .find((i) => i.href === '/energy')!;

  it('esconde a tela quando a feature flag esta desligada', () => {
    expect(itemDoMenuVisivel(energial, 'admin', (f) => (f === 'energyDashboard' ? false : true))).toBe(false);
  });

  it('mostra a tela quando a flag esta ligada ou nem existe na tabela', () => {
    expect(itemDoMenuVisivel(energial, 'admin', (_f, padrao) => padrao ?? false)).toBe(true);
  });

  it('papel sem permissao continua escondido mesmo com a flag ligada', () => {
    expect(itemDoMenuVisivel(energial, 'operator', () => true)).toBe(false);
  });
});

// A.18.93: menu, migalha e titulo da aba precisam dizer o mesmo nome para a
// mesma tela; antes o menu mantinha o proprio texto ('KPIs e Ocupacao' contra
// 'KPIs' na migalha).
describe('rotuloDoMenu (A.18.93)', () => {
  const itens = navGroups.flatMap((g) => g.items);

  it('o menu usa o mesmo nome da migalha e do titulo da aba', () => {
    const divergentes = itens
      .filter((i) => ROUTE_LABELS[i.href] && rotuloDoMenu(i) !== ROUTE_LABELS[i.href])
      .map((i) => `${i.href}: menu "${rotuloDoMenu(i)}" vs routeLabels "${ROUTE_LABELS[i.href]}"`);
    expect(divergentes).toEqual([]);
  });

  it('a tela de KPIs passa a se chamar igual em todo lugar', () => {
    const kpis = itens.find((i) => i.href === '/kpis')!;
    expect(rotuloDoMenu(kpis)).toBe('KPIs');
  });

  it('rota fora de ROUTE_LABELS conserva o rotulo declarado no menu', () => {
    expect(rotuloDoMenu({ href: '/rota-inexistente', label: 'Tela Nova' })).toBe('Tela Nova');
  });
});
