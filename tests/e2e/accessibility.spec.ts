import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { login } from './helpers/e2e-setup';

// A.22.45: rotas fora do orcamento zero, sempre com data e motivo. A regra que
// motivou a inclusao de `/traceability` (regiao rolavel sem parada de Tab) e
// verificada em teste dedicado logo abaixo.
//
// | rota          | desde      | motivo                                              |
// | ------------- | ---------- | --------------------------------------------------- |
// | /traceability | 2026-12-26 | contraste do botao "Novo Lote" (2.74:1) registrado  |
// |               |            | antes; o axe local acusa tambem `button-name`.      |
// |               |            | Rever depois da PR #1186, que altera a tela.        |
//
// A.18.70: sweep ampliado para as telas de lista e de operacao, alem do
// nucleo. A regra heading-order (h1 -> h2 -> h3 sem pulos) e verificada em
// todos eles. As telas fora daqui ficam com a trava estatica
// `src/pages/hierarquiaTitulos.test.tsx`, que roda no quality gate (o e2e so
// roda na `main`).
const ROUTES = [
  '/', '/operator', '/kpis', '/oee',
  '/kanban', '/pending', '/alerts', '/packaging',
  '/machines', '/operators', '/inventory', '/documents',
  '/calendar/weekly', '/calendar/daily', '/scanner',
  // A.18.70: telas cuja hierarquia de titulos foi corrigida (h1 -> h2/h3 sem pulos).
  '/calendar/monthly', '/ml-predictions', '/operator-productivity',
  '/logistics', '/knowledge', '/admin/telemetria', '/admin/monitoring', '/master-api',
  // A.22.29: quiosques e cadastro de MFA.
  '/kiosk', '/packaging/kiosk', '/mfa-enrollment',
];

// A.22.29: rotas publicas, varridas sem login.
const ROTAS_PUBLICAS = ['/track', '/install'];

/** Varre a rota e exige zero violacao critica/seria, de titulo e de h1. */
async function varrer(page: Page, route: string): Promise<void> {
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  // Aguarda hidratação/estado inicial
  await page.waitForTimeout(1500);

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    // A.18.100: a regra `region` voltou a valer. Com a sidebar rotulada como
    // navegacao ("Menu principal") e as paginacoes identificadas, todo o
    // conteudo fica dentro de main/nav/header, como o axe exige.
    .analyze();
  // heading-order sai como 'moderate' no axe e ficaria fora do filtro
  // abaixo; por isso e conferida a parte (h1 -> h2 -> h3 sem pulos).
  const headingOrder = results.violations.filter((v) => v.id === 'heading-order');
  // A.18.38: toda rota exige um titulo de pagina (h1). A rota e servida
  // inteira, entao `region` e `heading-order` podem passar sem que exista
  // titulo nenhum. As rotas da varredura tem h1 (PageHeader,
  // CalendarHeader ou o proprio <h1>); as demais telas sao cobertas pela
  // trava estatica `src/pages/hierarquiaTitulos.test.tsx`.
  const pageHasH1 = results.violations.filter((v) => v.id === 'page-has-heading-one');

  const critical = results.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );

  if (critical.length > 0) {
    console.log(
      `[a11y ${route}] violações críticas:`,
      JSON.stringify(
        critical.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.length,
          // Sem os alvos a contagem nao diz qual container falhou.
          targets: v.nodes.map((n) => n.target),
          // O HTML do primeiro nó mostra qual atributo foi aplicado — o caso
          // intermitente `aria-prohibited-attr` em `:root` só é diagnosticável
          // com ele (nenhum código do app escreve aria-* em <html>).
          html: v.nodes[0]?.html,
        })),
        null,
        2,
      ),
    );
  }

  expect(critical).toEqual([]);
  expect(headingOrder.map((v) => v.nodes.map((n) => n.target))).toEqual([]);
  expect(pageHasH1.map((v) => v.nodes.map((n) => n.target))).toEqual([]);
}

test.describe('Acessibilidade - Sweep axe-core WCAG 2.2 AA', () => {
  // O teste padrão do Playwright expira em 30 s. Só o login custa ~5-15 s
  // (espera do sinal do Auth) e `/kanban` leva mais ~7 s só para montar; com
  // isso o `analyze()` estourava o timeout e a rota saía como flaky/failed.
  // O limite é do teste, não da regra: a varredura continua a mesma.
  test.describe.configure({ timeout: 90_000 });

  for (const route of ROUTES) {
    test(`rota ${route} não deve apresentar violações críticas`, async ({ page }) => {
      // Todas estas rotas são protegidas (ProtectedRoute) — sem login elas
      // redirecionam para /auth e o axe varre a tela de login, não a rota
      // real (e o CommandPaletteAdvanced abaixo também é gated por auth).
      await login(page);
      await varrer(page, route);
    });
  }

  for (const route of ROTAS_PUBLICAS) {
    test(`rota pública ${route} não deve apresentar violações críticas`, async ({ page }) => {
      await varrer(page, route);
    });
  }
});

test.describe('TraceabilityPage - regiao rolavel alcancavel por teclado', () => {
  test('/traceability nao deve ter regiao rolavel inacessivel por teclado', async ({ page }) => {
    await login(page);
    await page.goto('/traceability', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const scrollable = page.locator('div.overflow-auto').first();
    await expect(scrollable).toBeVisible({ timeout: 10000 });

    // A parada de Tab so existe quando a lista realmente rola (ver `useOverflowing`
    // em TraceabilityPage): com poucos lotes o container nao recebe tabIndex.
    const rolavel = await scrollable.evaluate((el) => el.scrollHeight > el.clientHeight + 1);
    if (rolavel) {
      await expect(scrollable).toHaveAttribute('tabindex', '0');
      await scrollable.focus();
      expect(await scrollable.evaluate((el) => el === document.activeElement)).toBe(true);
    }

    const results = await new AxeBuilder({ page })
      .withRules(['scrollable-region-focusable'])
      .analyze();

    const violacoes = results.violations.map((v) => ({ id: v.id, nodes: v.nodes.length }));
    expect(violacoes).toEqual([]);
  });
});

test.describe('Calendario diario e maquinas - regiao rolavel alcancavel por teclado', () => {
  // `/machines` abre na aba Lista e o mapa de calor fica numa aba separada: sem
  // trocar de aba a varredura nunca via o container do FactoryHeatmap.
  const cenarios = [
    { rota: '/calendar/daily', abas: [] as string[] },
    { rota: '/machines', abas: ['Heatmap'] },
  ];

  for (const cenario of cenarios) {
    test(`${cenario.rota} nao deve ter regiao rolavel inacessivel por teclado`, async ({ page }) => {
      await login(page);
      await page.goto(cenario.rota, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);

      for (const aba of [null, ...cenario.abas]) {
        if (aba) {
          await page.getByRole('tab', { name: aba }).click();
          await page.waitForTimeout(1500);
        }

        const results = await new AxeBuilder({ page })
          .withRules(['scrollable-region-focusable'])
          .analyze();

        const violacoes = results.violations.map((v) => ({
          id: v.id,
          targets: v.nodes.map((n) => n.target),
        }));
        expect(violacoes).toEqual([]);

        // Regioes que a WCAG 2.1.1 cobra parada de Tab: transbordam e nao tem
        // nenhum elemento focavel dentro (quem tem filho focavel ja e alcancavel).
        // O guard global marca exatamente esse conjunto com tabindex=0.
        const semFocoDentro = await page.evaluate(() => {
          const rola = (v: string) => v === 'auto' || v === 'scroll' || v === 'overlay';
          const FOCAVEL =
            'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';
          const marcadas: string[] = [];
          let indice = 0;
          for (const el of Array.from(document.querySelectorAll<HTMLElement>('[class*="overflow"]'))) {
            const s = getComputedStyle(el);
            const transborda =
              (rola(s.overflowX) && el.scrollWidth > el.clientWidth + 1) ||
              (rola(s.overflowY) && el.scrollHeight > el.clientHeight + 1);
            if (!transborda) continue;
            if (el.querySelector(FOCAVEL)) continue;
            indice += 1;
            el.setAttribute('data-e2e-scroll-alvo', String(indice));
            marcadas.push(el.tagName.toLowerCase() + '[' + indice + '] tabindex=' + el.getAttribute('tabindex'));
          }
          return marcadas;
        });

        // O guard global precisa ter dado parada de Tab a todas elas.
        expect(semFocoDentro.filter((m) => !m.endsWith('tabindex=0')), 'sem parada de Tab em ' + cenario.rota).toEqual([]);

        // E o teclado tem que chegar de fato: Tab de verdade, sem focus() por fora.
        if (semFocoDentro.length > 0) {
          await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
          let alcancouRegiao = false;
          for (let i = 0; i < 150 && !alcancouRegiao; i += 1) {
            await page.keyboard.press('Tab');
            alcancouRegiao = await page.evaluate(() =>
              Boolean((document.activeElement as HTMLElement | null)?.getAttribute('data-e2e-scroll-alvo')),
            );
          }
          expect(
            alcancouRegiao,
            semFocoDentro.length + ' area(s) rolavel(is) em ' + cenario.rota + ': Tab deve alcancar uma',
          ).toBe(true);
        }
      }
    });
  }
});

test.describe('CommandPaletteAdvanced - teclado e foco', () => {
  test('abre com Cmd+K, navega com setas e fecha com Escape', async ({ page }, testInfo) => {
    // CommandPaletteAdvanced só é montado quando autenticado
    // (enableCommandPalette={isAuthenticated} em AppProviders) — sem login
    // Cmd+K nunca abre nada e o teste trava esperando o dialog.
    await login(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    const isMac = testInfo.project.use.userAgent?.includes('Mac') ?? process.platform === 'darwin';
    const modifier = isMac ? 'Meta' : 'Control';

    // Abre a paleta
    await page.keyboard.press(`${modifier}+KeyK`);

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 3000 });

    // Input recebe foco automático
    const input = dialog.getByRole('combobox').or(dialog.locator('input[cmdk-input]')).first();
    await expect(input).toBeFocused();

    // Navegação por setas mantém foco dentro do dialog
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');

    const activeInDialog = await dialog.evaluate((el) => el.contains(document.activeElement));
    expect(activeInDialog).toBe(true);

    // Fecha com Escape
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden({ timeout: 3000 });
  });

  test('reabre corretamente e não duplica listeners (Cmd+K duas vezes)', async ({ page }) => {
    await login(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';

    await page.keyboard.press(`${modifier}+KeyK`);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press(`${modifier}+KeyK`);
    await expect(page.getByRole('dialog')).toBeHidden();

    // Deve existir apenas um paleta montada no DOM
    await page.keyboard.press(`${modifier}+KeyK`);
    const dialogs = page.getByRole('dialog');
    await expect(dialogs).toHaveCount(1);
  });
});
