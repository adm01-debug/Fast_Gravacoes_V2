#!/usr/bin/env node
/**
 * Gate de navegacao (etapa 299, achados NAV-01/NAV-03).
 *
 * Falha quando:
 *  1. uma rota protegida de `src/routes/AppRoutes.tsx` nao tem entrada no menu
 *     (`src/components/layout/sidebar/sidebarNavConfig.ts`);
 *  2. um destino de navegacao escrito no codigo (`to="/x"`, `navigate('/x')`,
 *     `href="/x"`) ou declarado no menu (`href: '/x'`) aponta para uma rota
 *     que nao existe.
 *
 * A extracao das rotas reaproveita `scripts/inventario/gerar-rotas.mjs`
 * (`lerUrls`) — nao ha um segundo parser de `AppRoutes.tsx`.
 *
 * Excecoes explicitas ficam nas listas abaixo; incluir uma rota la e a unica
 * forma de liberar o gate, entao cada excecao fica visivel no diff.
 *
 * Uso: node scripts/check-navigation.mjs   (exit 1 quando ha problema)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerUrls } from './inventario/gerar-rotas.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MENU_REL = 'src/components/layout/sidebar/sidebarNavConfig.ts';
const SRC_REL = 'src';

/**
 * Rotas que por desenho nao aparecem no menu: alcancadas por redirecionamento,
 * link contextual ou pagina publica. Cada excecao diz por onde a tela e
 * alcancada — rota listada aqui sem entrada nenhuma nao pode passar em branco.
 */
export const ROTAS_SEM_MENU = new Set([
  '/install', // PWA: aberta pelo prompt de instalacao
  '/track', // tracking publico enviado ao cliente
  '/kiosk',
  '/packaging/kiosk',
  '/packaging/dashboard',
  '/operator',
  '/onboarding',
  '/acesso-negado',
  '/mfa-enrollment', // ProtectedRoute redireciona quem precisa ativar MFA
  '/operator-productivity', // destino do link "/operators/productivity"
  '/abc-costing', // alcancada por "/abc" (Navigate replace) e pelo painel de custeio
  '/new-job', // botao "Novo" do AppSidebar + QuickActions do dashboard
  '/security', // push notification de alerta de seguranca
]);

/** Destinos que nao passam pelo React Router (servico externo, ancora, e-mail, arquivo). */
const DESTINO_EXTERNO = /^(https?:|mailto:|tel:|#|\$|javascript:)/;
/** Destino que e arquivo baixado/aberto pelo navegador, nao rota do app. */
const DESTINO_ARQUIVO = /\.[a-z0-9]{2,5}$/i;

const normalizar = (valor) => {
  const semQuery = valor.split('?')[0].split('#')[0];
  if (semQuery.length > 1 && semQuery.endsWith('/')) return semQuery.slice(0, -1);
  return semQuery;
};

/** Caminhos de navegacao escritos no codigo, com arquivo de origem. */
export function lerDestinos(raiz) {
  const destinos = new Map();
  const arquivos = [];
  const varrer = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) varrer(abs);
      else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) arquivos.push(abs);
    }
  };
  varrer(path.join(raiz, SRC_REL));

  const padroes = [
    /\bto=["'](\/[^"'`]*)["']/g,
    /\bnavigate\(\s*["'](\/[^"'`]*)["']/g,
    /\bnavigate\(\s*`(\/[^`$]*)`/g,
    /\bhref=["'](\/[^"'`]*)["']/g,
    /\bredirectTo=["'](\/[^"'`]*)["']/g,
  ];

  for (const arquivo of arquivos) {
    const texto = fs.readFileSync(arquivo, 'utf8');
    const rel = path.relative(raiz, arquivo).split(path.sep).join('/');
    // Comentario que cita "<a href="/...">" descrevia o padrao e virava
    // destino falso; o gate so olha codigo.
    const codigo = texto
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((linha) => !linha.trim().startsWith('//'))
      .join('\n');
    for (const padrao of padroes) {
      for (const m of codigo.matchAll(padrao)) {
        const destino = m[1];
        if (DESTINO_EXTERNO.test(destino)) continue;
        if (DESTINO_ARQUIVO.test(destino)) continue;
        if (!destinos.has(normalizar(destino))) destinos.set(normalizar(destino), new Set());
        destinos.get(normalizar(destino)).add(rel);
      }
    }
  }
  return destinos;
}

/** `href` declarados no menu. */
export function lerMenu(raiz) {
  const texto = fs.readFileSync(path.join(raiz, MENU_REL), 'utf8');
  return new Set([...texto.matchAll(/href:\s*["']([^"']+)["']/g)].map((m) => normalizar(m[1])));
}

/**
 * Uma rota do app casa com um destino quando o padrao do rota e igual, ou
 * quando o destino fica dentro da rota parametrizada (`/jobs/:id` casa
 * `/jobs/123`).
 */
function casarRota(rota, destino) {
  if (rota === destino) return true;
  if (!rota.includes(':')) return false;
  const regex = new RegExp(
    '^' + rota.split('/').map((parte) => (parte.startsWith(':') ? '[^/]+' : parte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/') + '$',
  );
  return regex.test(destino);
}

export function verificarNavegacao(raiz = RAIZ) {
  const rotas = lerUrls(raiz).map((u) => normalizar(u.caminho));
  const menu = lerMenu(raiz);
  const destinos = lerDestinos(raiz);

  const rotasProtegidas = lerUrls(raiz).filter((u) => u.protegida).map((u) => normalizar(u.caminho));
  const semMenu = rotasProtegidas.filter((rota) => !menu.has(rota) && !ROTAS_SEM_MENU.has(rota));

  // Item de menu (`href: '/x'`) tambem e destino: os padroes de `lerDestinos`
  // so casam `href=`, entao menu apontando para rota inexistente passava.
  for (const href of menu) {
    if (DESTINO_EXTERNO.test(href) || DESTINO_ARQUIVO.test(href)) continue;
    if (!destinos.has(href)) destinos.set(href, new Set());
    destinos.get(href).add(MENU_REL);
  }

  const semRota = [];
  for (const [destino, origens] of destinos) {
    if (rotas.some((rota) => casarRota(rota, destino))) continue;
    semRota.push({ destino, origens: [...origens].sort() });
  }
  semRota.sort((a, b) => a.destino.localeCompare(b.destino));

  return { rotas, menu: [...menu].sort(), semMenu: semMenu.sort(), semRota };
}

const executadoDiretamente = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoDiretamente) {
  const { rotas, menu, semMenu, semRota } = verificarNavegacao();

  if (semMenu.length === 0 && semRota.length === 0) {
    console.log(`# Navegacao OK: ${rotas.length} rotas, ${menu.length} entradas de menu, 0 problemas.`);
    process.exit(0);
  }

  if (semMenu.length > 0) {
    console.error('\n# Rota protegida sem entrada no menu:');
    for (const rota of semMenu) console.error(`  ${rota}`);
    console.error(`# Corrija ${MENU_REL} ou declare a rota em ROTAS_SEM_MENU (scripts/check-navigation.mjs).`);
  }
  if (semRota.length > 0) {
    console.error('\n# Destino de navegacao sem rota correspondente:');
    for (const { destino, origens } of semRota) console.error(`  ${destino}  <- ${origens.join(', ')}`);
    console.error('# Corrija o destino ou registre a rota em src/routes/AppRoutes.tsx.');
  }
  process.exit(1);
}