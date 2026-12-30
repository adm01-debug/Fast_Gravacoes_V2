/**
 * A.22.48 — o que uma aba faz tem de aparecer na outra.
 *
 * O Supabase é simulado no próprio spec (`context.route`), sem segredo e sem
 * tocar o banco: o que se testa é o que roda no navegador (BroadcastChannel do
 * app e do supabase-js). O canal não atravessa contextos, então as duas abas
 * ficam no mesmo contexto e um segundo contexto serve de controle de isolamento.
 * O WebSocket de tempo real fica mudo — se a outra aba mudar, não foi por ele.
 */
import { test, expect, type Browser, type BrowserContext, type Page, type Route } from '@playwright/test';

const USUARIO_ID = '00000000-0000-4000-8000-000000000001';
const USUARIO = {
  id: USUARIO_ID,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'multiaba@exemplo.test',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  factors: [],
  created_at: '2026-01-01T00:00:00Z',
};
const PERFIL = { id: USUARIO_ID, full_name: 'Operadora Multi Aba', email: USUARIO.email, is_active: true };

/** Estado do "servidor", compartilhado pelos contextos de um mesmo teste. */
interface Servidor {
  avisosNaoLidos: number;
}

function tokenDeAcesso(): string {
  const parte = (dados: object) => Buffer.from(JSON.stringify(dados)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${parte({ alg: 'HS256', typ: 'JWT' })}.${parte({ sub: USUARIO_ID, role: 'authenticated', aal: 'aal1', exp })}.assinatura`;
}

function avisos(quantos: number) {
  return Array.from({ length: quantos }, (_, i) => ({
    id: `aviso-${i + 1}`,
    user_id: USUARIO_ID,
    title: `Aviso ${i + 1}`,
    body: 'Aviso de teste',
    status: 'sent',
    data: null,
    created_at: new Date(Date.now() - i * 60_000).toISOString(),
  }));
}

async function responder(route: Route, corpo: unknown, status = 200, extras: Record<string, string> = {}) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'content-range',
      ...extras,
    },
    body: route.request().method() === 'HEAD' ? '' : JSON.stringify(corpo),
  });
}

async function simularSupabase(context: BrowserContext, servidor: Servidor) {
  await context.routeWebSocket(/\/realtime\/v1\//, () => {});
  await context.route('https://api.ipify.org/**', (route) => responder(route, { ip: '203.0.113.1' }));

  await context.route('**/auth/v1/**', (route) => {
    const caminho = new URL(route.request().url()).pathname;
    if (caminho.endsWith('/token')) {
      return responder(route, {
        access_token: tokenDeAcesso(),
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: 'refresh-de-teste',
        user: USUARIO,
      });
    }
    if (caminho.endsWith('/user')) return responder(route, USUARIO);
    return responder(route, {});
  });

  await context.route('**/functions/v1/**', (route) => responder(route, { locked: false }));

  await context.route('**/rest/v1/**', (route) => {
    const pedido = route.request();
    const tabela = new URL(pedido.url()).pathname.split('/rest/v1/')[1];
    const umObjeto = (pedido.headers()['accept'] ?? '').includes('vnd.pgrst.object');
    const unico = (linha: object) => responder(route, umObjeto ? linha : [linha]);

    if (tabela === 'profiles') return unico(PERFIL);
    if (tabela === 'user_roles') return unico({ role: 'operator' });
    if (tabela === 'push_notifications') {
      if (pedido.method() === 'PATCH') {
        servidor.avisosNaoLidos = 0;
        return responder(route, []);
      }
      const total = servidor.avisosNaoLidos;
      return responder(route, avisos(total), 200, { 'content-range': total ? `0-${total - 1}/${total}` : '*/0' });
    }
    if (umObjeto) return responder(route, { code: 'PGRST116', message: 'sem linha' }, 406);
    return responder(route, [], 200, { 'content-range': '*/0' });
  });
}

/** Contexto próprio (como outro navegador), já com o Supabase simulado. */
async function abrirNavegador(browser: Browser, servidor: Servidor): Promise<BrowserContext> {
  // O service worker responderia do cache e passaria por fora do `context.route`.
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await simularSupabase(context, servidor);
  return context;
}

/** A sessão mora no sessionStorage, então cada aba entra com a própria senha. */
async function abrirAbaLogada(context: BrowserContext, destino: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto('/auth');
  await page.fill('#login-email', USUARIO.email);
  await page.fill('#login-password', 'senha-de-teste');
  await page.click('form button[type="submit"]');
  await expect(page).not.toHaveURL(/\/auth/, { timeout: 20_000 });
  if (destino !== '/') await page.goto(destino);
  return page;
}

const sino = (page: Page, naoLidas: number) =>
  page.getByRole('link', { name: `Notificações (${naoLidas} não lidas)` }).first();

test.describe('Sincronização entre abas', () => {
  test.skip(({ isMobile }) => isMobile, 'O menu e o sino conferidos aqui são os do desktop.');
  // Cada cenário faz até três logins com o app inteiro: 30s não bastam em máquina carregada.
  test.describe.configure({ timeout: 90_000 });

  test('sair em uma aba leva a outra para o login, sem afetar outro navegador', async ({ browser }) => {
    const servidor: Servidor = { avisosNaoLidos: 0 };
    const navegador = await abrirNavegador(browser, servidor);
    const outroNavegador = await abrirNavegador(browser, servidor);
    try {
      const abaQueSai = await abrirAbaLogada(navegador, '/');
      const outraAba = await abrirAbaLogada(navegador, '/notifications');
      const controle = await abrirAbaLogada(outroNavegador, '/notifications');
      await expect(outraAba.getByRole('heading', { name: 'Central de Notificações' })).toBeVisible();

      await abaQueSai.getByRole('button', { name: /^(sair|logout)$/i }).click();

      await expect(abaQueSai).toHaveURL(/\/auth/);
      await expect(outraAba).toHaveURL(/\/auth/);
      await expect(outraAba.getByText('Sessão encerrada em outra aba')).toBeVisible();
      await expect(controle).toHaveURL(/\/notifications/);
    } finally {
      await navegador.close();
      await outroNavegador.close();
    }
  });

  test('a segunda aba do mesmo quiosque é avisada de que a bancada está em uso', async ({ browser }) => {
    const servidor: Servidor = { avisosNaoLidos: 0 };
    const navegador = await abrirNavegador(browser, servidor);
    const outroNavegador = await abrirNavegador(browser, servidor);
    const AVISO = /Esta bancada já está aberta em outra aba/;
    try {
      const primeira = await abrirAbaLogada(navegador, '/packaging/kiosk');
      await expect(primeira.getByRole('heading', { name: 'Manuseio e Embalagem' })).toBeVisible();
      await expect(primeira.getByText(AVISO)).toBeHidden();

      const segunda = await abrirAbaLogada(navegador, '/packaging/kiosk');
      await expect(segunda.getByText(AVISO)).toBeVisible();

      const controle = await abrirAbaLogada(outroNavegador, '/packaging/kiosk');
      await expect(controle.getByRole('heading', { name: 'Manuseio e Embalagem' })).toBeVisible();
      await expect(controle.getByText(AVISO)).toBeHidden();

      // Assumir de propósito troca a posse: o aviso passa para a primeira aba.
      await segunda.getByRole('button', { name: 'Assumir aqui' }).click();
      await expect(segunda.getByText(AVISO)).toBeHidden();
      await expect(primeira.getByText(AVISO)).toBeVisible();
    } finally {
      await navegador.close();
      await outroNavegador.close();
    }
  });

  test('marcar como lidas em uma aba zera o sino da outra', async ({ browser }) => {
    const servidor: Servidor = { avisosNaoLidos: 3 };
    const navegador = await abrirNavegador(browser, servidor);
    const outroNavegador = await abrirNavegador(browser, servidor);
    try {
      const abaDoSino = await abrirAbaLogada(navegador, '/packaging');
      await expect(sino(abaDoSino, 3)).toBeVisible();
      const controle = await abrirAbaLogada(outroNavegador, '/packaging');
      await expect(sino(controle, 3)).toBeVisible();
      const central = await abrirAbaLogada(navegador, '/notifications');
      await expect(sino(central, 3)).toBeVisible();

      await central.getByRole('button', { name: 'Marcar lidas' }).click();

      await expect(sino(central, 3)).toBeHidden();
      await expect(sino(abaDoSino, 3)).toBeHidden();
      // Controle: o servidor já está zerado, mas sem o canal ninguém foi avisado.
      await expect(sino(controle, 3)).toBeVisible();
    } finally {
      await navegador.close();
      await outroNavegador.close();
    }
  });
});
