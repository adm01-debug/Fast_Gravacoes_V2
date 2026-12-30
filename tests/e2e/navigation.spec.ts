import { test, expect, type Locator, type Page } from '@playwright/test';
import { login, expectDirtyGuard } from './helpers/e2e-setup';

/**
 * Suíte de navegação — botão Voltar, dirty-guard, breadcrumbs, modais no
 * histórico e deep-links. Cobre as melhorias do pacote UX de navegação.
 */

test.describe('Botão Voltar', () => {
  test('volta uma entrada do histórico interno', async ({ page }) => {
    await login(page);
    // Navega internamente (botão do sidebar) — goto seria um reload e
    // só exercitaria o fallback, não a pilha de histórico do app.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    await page.getByRole('button', { name: 'Alertas' }).first().click();
    await expect(page).toHaveURL(/\/alerts/);
    await page.waitForTimeout(500);

    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('deep-link sem histórico interno cai no fallback (home, não sai do app)', async ({ page }) => {
    await login(page);
    // Entrada direta na rota — primeira entrada do histórico é 'default'
    await page.goto('/alerts', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('Alt+B navega para trás', async ({ page }) => {
    await login(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    await page.goto('/alerts', { waitUntil: 'domcontentloaded' });
    // O hotkey é registrado pelo MainLayout, que só monta depois do chunk
    // lazy da página resolver — espera o botão Voltar aparecer (prova de
    // que o layout montou) antes de despachar a tecla.
    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().waitFor();

    // Alt+ArrowLeft/Alt+B físicos são capturados pelo próprio Chromium
    // antes de chegar à página — despacha o evento no window para
    // exercitar o mesmo caminho (hotkey → confirmIfDirty → goBack).
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', altKey: true, bubbles: true }));
    });
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('Breadcrumbs', () => {
  test('renderiza trilha com rótulos em pt-BR e aria-current no último item', async ({ page }) => {
    await login(page);
    await page.goto('/alerts', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    const nav = page.locator('nav[aria-label="Trilha de navegação"]').first();
    // O primeiro item é um link ícone "Ir para o início" (rótulo no aria-label)
    await expect(nav.getByRole('link', { name: 'Ir para o início' })).toBeVisible();
    await expect(nav).toContainText('Alertas');
    await expect(nav.locator('[aria-current="page"]')).toHaveText(/Alertas/);
  });

  test('rotas novas têm rótulo (não mostra slug cru)', async ({ page }) => {
    await login(page);
    await page.goto('/admin/monitoring', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    const nav = page.locator('nav[aria-label="Trilha de navegação"]').first();
    await expect(nav).toContainText('Administração');
    await expect(nav).toContainText('Monitoramento');
  });
});

test.describe('Guarda de formulário sujo', () => {
  test('sair de /new-job com campos preenchidos pede confirmação', async ({ page }) => {
    await login(page);
    await page.goto('/new-job', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    await page.fill('#order_number', 'OS-E2E-DIRTY');

    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().click();

    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible({ timeout: 3000 });
    await expect(dialog).toContainText('Descartar alterações não salvas?');

    // "Continuar editando" fica na página
    await dialog.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(page).toHaveURL(/\/new-job/);
    await expect(page.locator('#order_number')).toHaveValue('OS-E2E-DIRTY');
  });

  test('confirmar saída descarta e navega', async ({ page }) => {
    await login(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    await page.goto('/new-job', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    await page.fill('#order_number', 'OS-E2E-DIRTY');
    await page.getByRole('button', { name: 'Voltar para a página anterior' }).first().click();

    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible({ timeout: 3000 });
    await dialog.getByRole('button', { name: 'Sair sem salvar' }).click();
    // Sem histórico interno, o Voltar usa o pai lógico da rota: /new-job →
    // /kanban (src/lib/navHierarchy.ts:42). O que este teste garante é que a
    // saída confirmada realmente descarta e navega para fora do formulário.
    await expect(page).not.toHaveURL(/\/new-job/);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  });

  test('wizard avança só com campos obrigatórios válidos', async ({ page }) => {
    await login(page);
    await page.goto('/new-job', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    await page.getByRole('button', { name: 'Próximo' }).click();
    // Continua na etapa 1 — validação bloqueou
    // A etapa 055 unificou as regras em job.schema.ts, onde a mensagem de
    // order_number é "Número do pedido é obrigatório"; o teste ainda esperava
    // o texto anterior à unificação e falhava na main.
    await expect(page.locator('text=Número do pedido é obrigatório').first()).toBeVisible();
  });
});

test.describe('Ajuda de atalhos', () => {
  test('tecla ? abre o diálogo de atalhos', async ({ page }) => {
    await login(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    await page.keyboard.press('?');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 3000 });
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(dialog).toContainText(/Atalhos de teclado/i);
    await expect(dialog).toContainText('Alt + ←');
  });
});

test.describe('Deep-link com foco', () => {
  test('?modal=batch-qr abre o modal de etiquetas via URL', async ({ page }) => {
    await login(page);
    await page.goto('/inventory?modal=batch-qr', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    await expect(page.getByRole('dialog').first()).toBeVisible({ timeout: 5000 });
  });
});

/** O menu lateral e o foco no h1 são exercitados no layout desktop. */
const DESKTOP = { width: 1280, height: 800 };
const VOLTAR = 'Voltar para a página anterior';

const menuPrincipal = (page: Page) => page.locator('[aria-label="Menu principal"]');

test.describe('Voltar com modal aberto', () => {
  test('o Voltar do navegador fecha o modal e mantém a tela', async ({ page }) => {
    await login(page);
    await page.goto('/logistics', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Novo Envio' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    // A entrada sentinela do DialogHistoryGuard é o que o Voltar consome.
    await page.waitForFunction(() => Boolean(history.state?.['dialog-guard']));

    await page.goBack();

    await expect(modal).toHaveCount(0);
    await expect(page).toHaveURL(/\/logistics$/);
  });
});

test.describe('Voltar preserva filtro e aba', () => {
  test.use({ viewport: DESKTOP });

  test('sair de /operators pelo menu e voltar mantém aba e busca', async ({ page }) => {
    await login(page);
    await page.goto('/operators?tab=matrix&q=zz-e2e', { waitUntil: 'domcontentloaded' });
    const abaMatrix = page.getByRole('tab', { name: 'Matrix de Polivalência' });
    await expect(abaMatrix).toHaveAttribute('aria-selected', 'true');

    await menuPrincipal(page).getByRole('link', { name: 'Kanban', exact: true }).click();
    await expect(page).toHaveURL(/\/kanban/);
    await page.getByRole('button', { name: VOLTAR }).first().click();

    await expect(page).toHaveURL(/\/operators\?/);
    await expect(page).toHaveURL(/tab=matrix/);
    await expect(page).toHaveURL(/q=zz-e2e/);
    await expect(abaMatrix).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: 'Lista de Operadores' }).click();
    // O histórico de auditoria, abaixo da lista, tem um campo de busca igual.
    await expect(
      page.getByRole('tabpanel', { name: 'Lista de Operadores' }).getByPlaceholder('Buscar por nome...'),
    ).toHaveValue('zz-e2e');
  });
});

test.describe('Deep-link de item', () => {
  test('?focus=<id> destaca o item', async ({ page }) => {
    await login(page);
    // A conta E2E tem o papel operator (ver e2e-setup.ts), então a lista tem
    // ao menos um cartão com data-focus-id.
    await page.goto('/operators', { waitUntil: 'domcontentloaded' });
    const id = await page.locator('[data-focus-id]').first().getAttribute('data-focus-id');

    await page.goto(`/operators?focus=${id}`, { waitUntil: 'domcontentloaded' });

    await expect(page.locator(`[data-focus-id="${id}"]`)).toHaveClass(/deeplink-focus-highlight/);
  });
});

test.describe('Fallback de rota-pai', () => {
  test.use({ viewport: DESKTOP });

  // Espelha src/lib/navHierarchy.ts de propósito: importar paiDaRota faria o
  // teste concordar com qualquer mudança errada na tabela.
  const PAIS: Array<[string, string]> = [
    ['/calendar/weekly', '/executive'],
    ['/abc-costing', '/kpis'],
    ['/operator-history', '/operator'],
    ['/shift-handover', '/kanban'],
    ['/pending', '/kanban'],
    ['/efficiency', '/oee'],
    ['/ml-predictions', '/kpis'],
    ['/report-builder', '/bi'],
    ['/knowledge', '/assistant'],
    ['/security', '/settings'],
    ['/master-api', '/settings'],
    ['/machines/compare', '/machines'],
    ['/admin/telemetria', '/admin/monitoring'],
    ['/simulation', '/digital-twin'],
    ['/inventory', '/'],
  ];

  test('entrada direta + Voltar leva ao pai lógico de cada rota', async ({ page }) => {
    test.setTimeout(180_000);
    await login(page);
    for (const [rota, pai] of PAIS) {
      await test.step(`${rota} volta para ${pai}`, async () => {
        await page.goto(rota, { waitUntil: 'domcontentloaded' });
        await page.getByRole('button', { name: VOLTAR }).first().click();
        await expect.poll(() => new URL(page.url()).pathname).toBe(pai);
      });
    }
  });
});

test.describe('Foco no título depois de navegar', () => {
  test.use({ viewport: DESKTOP });

  test('navegar pelo menu move o foco para o h1 da página nova', async ({ page }) => {
    test.setTimeout(90_000);
    await login(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const destinos: Array<[string, string]> = [
      ['Kanban', '/kanban'],
      ['Calendário Semanal', '/calendar/weekly'],
      ['Calendário Mensal', '/calendar/monthly'],
      ['Fila de Espera', '/pending'],
      ['Nova Ordem', '/new-job'],
    ];
    for (const [rotulo, rota] of destinos) {
      // Marca o h1 atual: durante a transição ele ainda está no DOM e focado.
      await page.evaluate(() =>
        document.querySelector('#main-content-scroll h1')?.setAttribute('data-e2e-anterior', ''),
      );
      await menuPrincipal(page).getByRole('link', { name: rotulo, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${rota}$`));
      await expect(page.locator('#main-content-scroll h1:not([data-e2e-anterior])')).toBeFocused();
    }
  });
});

test.describe('Títulos por rota', () => {
  const ROTAS = [
    '/', '/calendar/daily', '/calendar/weekly', '/calendar/monthly', '/pending', '/alerts', '/kanban',
    '/new-job', '/packaging', '/kpis', '/efficiency', '/oee', '/spc', '/executive', '/bi',
    '/report-builder', '/abc-costing', '/tpm', '/manutencao-autonoma', '/ml-predictions',
    '/digital-twin', '/operator', '/operators', '/operator-productivity', '/operator-history',
    '/machines', '/machines/compare', '/energy', '/inventory', '/traceability', '/logistics',
    '/assistant', '/knowledge', '/documents', '/scanner', '/shift-handover', '/gamification',
    '/notifications', '/settings', '/security', '/audit', '/archived-jobs', '/master-api',
    '/admin/telemetria', '/admin/monitoring', '/status', '/simulation',
  ];

  test('cada rota protegida tem um título de aba próprio', async ({ page }) => {
    test.setTimeout(300_000);
    await login(page);
    const rotasPorTitulo = new Map<string, string[]>();
    for (const rota of ROTAS) {
      await page.goto(rota, { waitUntil: 'domcontentloaded' });
      // Layout montado (e sem redirecionamento) antes de ler o título.
      await expect(page.locator('#main-content-scroll')).toBeVisible({ timeout: 15_000 });
      await expect.poll(() => new URL(page.url()).pathname).toBe(rota);
      const titulo = await page.title();
      rotasPorTitulo.set(titulo, [...(rotasPorTitulo.get(titulo) ?? []), rota]);
    }
    expect([...rotasPorTitulo].filter(([, rotas]) => rotas.length > 1)).toEqual([]);
  });
});

test.describe('aria-current único', () => {
  test.use({ viewport: DESKTOP });

  const ROTAS = [
    '/kanban', '/alerts', '/pending', '/machines', '/kpis', '/settings', '/calendar/weekly', '/inventory',
  ];

  test('menu e trilha marcam exatamente um item cada', async ({ page }) => {
    test.setTimeout(120_000);
    await login(page);
    for (const rota of ROTAS) {
      await test.step(rota, async () => {
        await page.goto(rota, { waitUntil: 'domcontentloaded' });
        await expect(menuPrincipal(page).locator('[aria-current]')).toHaveCount(1, { timeout: 15_000 });
        const trilhas = page.locator('nav[aria-label="Trilha de navegação"]');
        await expect(trilhas.first()).toBeVisible();
        for (const trilha of await trilhas.all()) {
          await expect(trilha.locator('[aria-current]')).toHaveCount(1);
        }
      });
    }
  });
});

test.describe('Guarda de formulário sujo em modais', () => {
  test.use({ viewport: DESKTOP });

  const FORMULARIOS: Array<{ nome: string; rota: string; botao: string; campo: (modal: Locator) => Locator }> = [
    { nome: 'embarque', rota: '/logistics', botao: 'Novo Envio', campo: (m) => m.locator('#tracking') },
    { nome: 'operador', rota: '/operators', botao: 'Novo Operador', campo: (m) => m.locator('#full_name') },
    { nome: 'máquina', rota: '/machines', botao: 'Nova máquina', campo: (m) => m.locator('#machine-name') },
    { nome: 'item de estoque', rota: '/inventory', botao: 'Novo Item', campo: (m) => m.getByLabel('Nome') },
  ];

  for (const { nome, rota, botao, campo } of FORMULARIOS) {
    test(`modal de ${nome} preenchido pede confirmação antes de sair`, async ({ page }) => {
      await login(page);
      await page.goto(rota, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: botao }).first().click();
      const modal = page.getByRole('dialog');
      await campo(modal).fill('E2E-DIRTY');

      await expectDirtyGuard(page, campo(modal));
      await expect(modal).toBeVisible();
    });
  }
});

/**
 * A.22.38: o gesto de voltar só vale a partir da borda (A.18.153); arrastar o
 * quadro do Kanban não pode trocar de tela.
 */
test.describe('Swipe no Kanban (mobile)', () => {
  // A config usa reducedMotion 'reduce', que desliga o gesto e faria o teste
  // passar por vazio.
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    contextOptions: { reducedMotion: 'no-preference' },
  });

  /** Arrasta 160px para a direita com eventos de toque reais (CDP). */
  async function arrastarParaDireita(page: Page, x: number, y: number) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let passo = 1; passo <= 8; passo++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + passo * 20, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  }

  const inicios: Array<[string, number]> = [
    ['logo depois da borda', 40],
    ['no meio da tela', 160],
  ];

  for (const [onde, x] of inicios) {
    test(`arrasto para a direita ${onde} não muda a rota`, async ({ page }) => {
      await login(page);
      await page.goto('/kanban', { waitUntil: 'domcontentloaded' });
      const titulo = page.locator('#main-content-scroll h1').first();
      await expect(titulo).toBeVisible({ timeout: 15_000 });
      const caixa = (await titulo.boundingBox())!;
      const y = caixa.y + caixa.height / 2;
      // O toque tem de cair no <main>, que é onde o gesto de voltar escuta.
      expect(
        await page.evaluate(([px, py]) => Boolean(document.elementFromPoint(px, py)?.closest('main')), [x, y]),
      ).toBe(true);

      await arrastarParaDireita(page, x, y);
      await page.waitForTimeout(1000);
      await expect(page).toHaveURL(/\/kanban$/);

      // Controle positivo: na borda o toque sintético tem efeito (abre o menu
      // ou volta), então o caso acima não passou por o gesto estar desligado.
      const abrirMenu = page.getByRole('button', { name: 'Abrir menu de navegação' });
      await expect(abrirMenu).toBeVisible();
      await arrastarParaDireita(page, 10, y);
      await expect
        .poll(async () => !page.url().endsWith('/kanban') || (await abrirMenu.count()) === 0)
        .toBe(true);
    });
  }
});
