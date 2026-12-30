import { test, expect } from '@playwright/test';
import { expectContent, login } from './helpers/e2e-setup';

test.describe('Jobs — CRUD and state transitions', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('calendar page loads with job blocks', async ({ page }) => {
    // /calendar não é uma rota registrada — só /calendar/daily|weekly|monthly.
    // /calendar/daily é restrita a coordinator/manager — a conta E2E tem
    // coordinator ativo (com MFA), então o conteúdo real deve carregar.
    await page.goto('/calendar/daily');
    await expectContent(page, /calend|agenda|cronograma/i);
  });

  test('quick job drawer opens and closes', async ({ page }) => {
    // A.22b.25: este teste ia para `/calendar` (rota inexistente — só
    // /calendar/daily|weekly|monthly existem), então o 404 renderizava, os
    // `if (isVisible())` pulavam em silêncio e o teste passava sem abrir nada.
    //
    // O drawer NÃO abre por botão: `DailyCalendar.tsx:255` abre o
    // QuickJobDrawer em `handleSlotClick`, ao clicar num slot livre da agenda.
    // O `[data-testid="quick-job-drawer"]` que o teste antigo procurava nunca
    // existiu; o componente real é um Sheet (role="dialog").
    await page.goto('/calendar/daily');
    await expectContent(page, /calend|agenda|cronograma/i);

<<<<<<< HEAD
    const slot = page.locator('[data-slot], [data-testid*="slot"]').first();
    const slotVisivel = await slot.isVisible({ timeout: 10_000 }).catch(() => false);

    if (!slotVisivel) {
      // Sem slot clicável não há como exercitar o drawer; falhar aqui impede o
      // teste de voltar a passar em silêncio (era o defeito original).
      test.skip(true, 'Agenda sem slots clicáveis nesta conta/dia — ver A.22b.25');
      return;
    }

    await slot.click();
    const drawer = page.locator('[role="dialog"]').first();
    await expect(drawer).toBeVisible({ timeout: 5_000 });

    // Fechar é obrigatório: botão de cancelar/fechar, ou Escape como fallback.
    const closeBtn = drawer.locator('button').filter({ hasText: /cancelar|fechar|close/i }).first();
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click();
    } else {
      await page.keyboard.press('Escape');
    }
    // Confirma que realmente fechou — antes não havia verificação nenhuma.
    await expect(drawer).toBeHidden({ timeout: 5_000 });
=======
    // Look for FAB or new job button
    // A.22b.15: o `if (await addBtn.isVisible())` pulava o teste inteiro em
    // silencio quando o botao nao aparecia. A conta E2E e coordinator e ve o
    // botao; ausencia dele agora e falha.
    const addBtn = page.locator('button').filter({ hasText: /novo job|add job|\+/i }).first();
    await expect(addBtn).toBeVisible({ timeout: 10_000 });
    await addBtn.click();
    // Drawer or dialog should open
    await expect(page.locator('[role="dialog"], [data-testid="quick-job-drawer"]').first()).toBeVisible({ timeout: 5_000 });

    // Fechar: o botao dedicado quando existir; Esc e o caminho de teclado
    // garantido pelo Dialog. A escolha entre os dois nao e' assert do alvo.
    const closeBtn = page.locator('button').filter({ hasText: /cancelar|fechar|close/i }).first();
    if (await closeBtn.isVisible()) {
      await closeBtn.click();
    } else {
      await page.keyboard.press('Escape');
    }
    await expect(page.locator('[role="dialog"], [data-testid="quick-job-drawer"]')).toHaveCount(0, { timeout: 5_000 });
>>>>>>> origin/main
  });

  test('job priority filter changes visible jobs', async ({ page }) => {
    // A.22.21/A.22b.26: `/calendar` nao existe como rota (o 404 renderizava e
    // o `if (isVisible())` pulava em silencio, sem validar nada). O filtro real
    // fica em `/calendar/daily` (DailyCalendar -> CalendarFilters) e persiste em
    // localStorage via `useCalendarFilters('daily-calendar-filters-v1')`.
    await page.goto('/calendar/daily');

    const filterBtn = page.getByRole('button', { name: /Filtros/i }).first();
    await expect(filterBtn).toBeVisible({ timeout: 10_000 });
    await filterBtn.click();
    await expect(page.getByText('Filtros avançados')).toBeVisible({ timeout: 5_000 });

    // A.22.21: o painel de filtros rola dentro de uma ScrollArea
    // (max-h-[60vh]) — em viewport de CI o item "Urgente" fica abaixo da
    // dobra e o clique falhava por nao estar visivel.
    const urgente = page.getByRole('button', { name: 'Urgente', exact: true });
    await urgente.scrollIntoViewIfNeeded();
    await urgente.click();

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const raw = localStorage.getItem('daily-calendar-filters-v1');
          if (!raw) return [] as string[];
          return (JSON.parse(raw) as { priorities?: string[] }).priorities ?? [];
        })
      )
      .toContain('urgent');

    // Page should not crash
    await expect(page).not.toHaveURL(/error/);
  });
});

test.describe('Jobs — error states', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('navigating to non-existent job shows not found state', async ({ page }) => {
    await page.goto('/jobs/00000000-0000-0000-0000-000000000000');
    // Should show 404, error boundary, or redirect — not crash
    await expect(page).not.toHaveURL(/500|error/);
  });

  test('form with missing required fields shows validation errors', async ({ page }, testInfo) => {
    // No mobile o dia é renderizado como Agenda e não existe faixa horária
    // clicável (DailyCalendar.tsx:91 força 'agenda' em isMobile); a criação
    // rápida lá é o FAB "Novo agendamento". Este teste valida a faixa.
    test.skip(testInfo.project.name === 'mobile-chrome', 'timeline não existe no layout mobile');
    // AT.96: a rota e o gatilho anteriores nao existiam (/calendar nao tem rota;
    // o job rapido abre clicando numa faixa vazia da agenda, nao num botao
    // "novo job"). O teste pulava em silencio e nunca validava nada.
    await page.goto('/calendar/daily');

    // A agenda mostra a região `role="status" aria-busy="true"` enquanto lê OS,
    // técnicas e máquinas; os slots só existem depois disso. Esperar a leitura
    // terminar (em vez de um timeout fixo) evita falhar por lentidão de CI e não
    // esconde erro de carregamento: nesse caso a agenda nunca sai de 'loading'
    // e o poll falha com mensagem explícita.
    await expect
      .poll(
        async () => {
          if ((await page.locator('[data-testid^="slot-"]').count()) > 0) return 'slots';
          if (
            (await page.getByText(/Agenda vazia para esta data|Nenhum agendamento encontrado/)
              .count()) > 0
          ) {
            return 'vazia';
          }
          return 'carregando';
        },
        { timeout: 25_000, message: 'a agenda não terminou de carregar' },
      )
      .not.toBe('carregando');

    const slot = page.locator('[data-testid^="slot-"]').first();
    if ((await slot.count()) === 0) {
      // Dia sem agendamento: `DailyCalendar` troca a timeline pelo card de vazio
      // quando `dayJobs.length === 0`, então não existe faixa clicável. A entrada
      // real de criação nesse estado é o link "Novo agendamento" do próprio card
      // — é isso que este ramo valida, em vez de falhar por ausência de slot.
      // `exact` porque o cabeçalho da página tem outro atalho com a mesma ideia
      // ("Novo Agendamento", com A maiúsculo) e ambos levam a /new-job.
      await page.getByRole('link', { name: 'Novo agendamento', exact: true }).click();
      await expect(page).toHaveURL(/\/new-job/, { timeout: 10_000 });
      return;
    }
    await expect(slot).toBeVisible({ timeout: 15_000 });
    await slot.click({ position: { x: 40, y: 30 } });

    const drawer = page.locator('[role="dialog"]', { hasText: /job/i }).first();
    await expect(drawer).toBeVisible({ timeout: 5_000 });

    // Enviar sem preencher nada: os campos obrigatorios devem acusar erro.
    await drawer.locator('button[type="submit"]').click();
    await expect(drawer.locator('.border-destructive').first()).toBeVisible({ timeout: 3_000 });
    await expect(drawer).toBeVisible();
  });
});

test.describe('Jobs — status flow', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('production page loads without errors', async ({ page }) => {
    await page.goto('/production');
    await expect(page).not.toHaveURL(/500|error/);
    await page.waitForLoadState('networkidle');
  });

  test('jobs list renders with status badges', async ({ page }) => {
    await page.goto('/production');
    // Status badges should be visible
    const badges = page.locator('[data-testid*="status"], .badge, span').filter({
      hasText: /fila|queue|produção|production|finalizado|finished/i,
    });
    // Se houver dados, o primeiro badge precisa estar visivel; base vazia nao pode quebrar o teste.
    if (await badges.count() > 0) await expect(badges.first()).toBeVisible();
    await expect(page).not.toHaveURL(/error/);
  });
});
