import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verificarNavegacao } from './check-navigation.mjs';

/**
 * O gate de navegacao (etapa 299) precisa reprovar o cenario defeituoso —
 * foi assim que rotas sem menu e links quebrados passaram batido — e aprovar
 * o corrigido. Roda com `node --test scripts/check-navigation.test.mjs`
 * (entra em `npm run test:scripts`).
 */
const ROTAS = `import { Route, Routes } from 'react-router-dom';
export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ProtectedPage><Dashboard /></ProtectedPage>} />
      <Route path="/jobs" element={<ProtectedPage><Jobs /></ProtectedPage>} />
      <Route path="/jobs/:id" element={<ProtectedPage><JobDetail /></ProtectedPage>} />
      <Route path="/privada" element={<ProtectedPage><Privada /></ProtectedPage>} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/kiosk" element={<ProtectedPage><Kiosk /></ProtectedPage>} />
    </Routes>
  );
}`;

const MENU = `export const navGroups = [
  { id: 'home', label: 'Principal', items: [
    { icon: Home, label: 'Dashboard', href: '/' },
    { icon: List, label: 'Jobs', href: '/jobs' },
    { icon: List, label: 'Detalhe', href: '/jobs/:id' },
  ] },
];`;

let raiz;

function montarApp({ rotas, menu, extra = {} } = {}) {
  fs.mkdirSync(path.join(raiz, 'src/routes'), { recursive: true });
  fs.mkdirSync(path.join(raiz, 'src/components/layout/sidebar'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'src/routes/AppRoutes.tsx'), rotas ?? ROTAS);
  fs.writeFileSync(path.join(raiz, 'src/components/layout/sidebar/sidebarNavConfig.ts'), menu ?? MENU);
  for (const [relativo, conteudo] of Object.entries(extra)) {
    const abs = path.join(raiz, 'src', relativo);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, conteudo);
  }
}

beforeEach(() => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'nav-gate-'));
});

afterEach(() => {
  fs.rmSync(raiz, { recursive: true, force: true });
});

describe('check-navigation', () => {
  it('reprova rota protegida sem entrada no menu', () => {
    montarApp({});
    assert.deepEqual(verificarNavegacao(raiz).semMenu, ['/privada']);
  });

  it('aprova quando a rota tem entrada no menu ou esta na lista de excecoes', () => {
    montarApp({
      menu: MENU + "\nexport const extra = [{ icon: List, label: 'Privada', href: '/privada' }];\n",
    });
    const r = verificarNavegacao(raiz);
    assert.deepEqual(r.semMenu, []);
    // /kiosk e excecao explicita (ROTAS_SEM_MENU) e nao pode virar erro.
    assert.ok(r.rotas.includes('/kiosk'));
  });

  it('reprova destino de navegacao sem rota', () => {
    montarApp({ extra: { 'pages/Alguma.tsx': `export const A = () => <Link to="/nao-existe">x</Link>;` } });
    const r = verificarNavegacao(raiz);
    assert.deepEqual(r.semRota.map((d) => d.destino), ['/nao-existe']);
    assert.deepEqual(r.semRota[0].origens, ['src/pages/Alguma.tsx']);
  });

  it('reprova item de menu que aponta para rota inexistente', () => {
    montarApp({
      menu: MENU + "\nexport const extra = [{ icon: List, label: 'Fantasma', href: '/fantasma?aba=1' }];\n",
    });
    const r = verificarNavegacao(raiz);
    assert.deepEqual(r.semRota, [
      { destino: '/fantasma', origens: ['src/components/layout/sidebar/sidebarNavConfig.ts'] },
    ]);
  });

  it('aprova destino parametrizado, ancora, arquivo e link externo', () => {
    montarApp({
      extra: {
        'pages/Ok.tsx': [
          `export const A = () => <Link to="/jobs/123">x</Link>;`,
          `export const B = () => <a href="/docs/MANUAL.md">doc</a>;`,
          `export const C = () => <a href="https://exemplo.dev/x">fora</a>;`,
          `export const D = () => <Link to="/auth?next=/x">login</Link>;`,
          `// comentario cita <a href="/comentado"> e nao e navegacao`,
        ].join('\n'),
      },
    });
    assert.deepEqual(verificarNavegacao(raiz).semRota, []);
  });
});