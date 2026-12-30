import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

/**
 * A.18.70 - hierarquia de titulos (h1 -> h2 -> h3 sem pulos).
 *
 * O que se mede e a TELA, nao o arquivo: um titulo pode morar num componente
 * pequeno (o titulo da coluna do Kanban, o cartao de metrica). Por isso a trava
 * le cada arquivo de tela e tambem os componentes que ele importa e usa, e
 * conta os titulos deles no ponto de uso - componente morto nao conta.
 *
 * A varredura do axe (tests/e2e/accessibility.spec.ts) cobre 15 rotas e so roda
 * na `main`; as demais telas nao tinham trava nenhuma. Foi assim que telas como
 * LogisticsPage, MLPredictionsDashboard e ShiftHandoverPage ficaram com h1
 * seguido direto de h3, e a tela de MFA bloqueada do AuthPage comecava em h3.
 *
 * A trava reprova: (a) tela sem h1 e (b) pulo de nivel na ordem de leitura do
 * documento. Nao se exige h1 unico no arquivo: telas com estados exclusivos
 * (AuthPage alterna login e MFA; ResetPasswordPage alterna formulario e
 * confirmacao) tem um h1 por estado e nunca dois ao mesmo tempo.
 *
 * O que conta como titulo:
 *  - <h1>..<h6> escritos na tela;
 *  - <PageHeader>, <CalendarHeader>, <BIHeader>, <KioskMode>: desenham o h1;
 *  - <CardTitle>: desenha h2 (ou o nivel pedido em `as="hN"`);
 *  - <DialogTitle>/<SheetTitle>/<AlertDialogTitle>/<ModalHeader>: h1 do modal,
 *    que so existe com o modal aberto e por isso nao ordena a leitura da tela;
 *  - componente importado que desenha o proprio h1: conta como o h1 da tela.
 * Hooks (src/hooks) nao entram: o overlay de rede e condicional e nao titula
 * a pagina.
 */

const RAIZ = path.resolve(__dirname, '../../src');

/** Telas sem titulo de proposito (ex.: redireciona antes de renderizar). */
const SEM_TITULO_PROPOSITAL = new Set<string>([]);

const TITULO_PRINCIPAL = new Set(['PageHeader', 'CalendarHeader', 'BIHeader', 'KioskMode']);
const TITULO_DE_MODAL = new Set(['DialogTitle', 'SheetTitle', 'AlertDialogTitle', 'ModalHeader']);
const MARCADOR_TITULOS = new RegExp(
  `<h([1-6])\\b|<(${[
    ...TITULO_PRINCIPAL,
    ...TITULO_DE_MODAL,
    'CardTitle',
  ].join('|')})\\b(\\s+as="(h[1-6])")?`,
  'g',
);

function arquivosTsx(dir: string): string[] {
  const saida: string[] = [];
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const completo = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      saida.push(...arquivosTsx(completo));
    } else if (
      entrada.name.endsWith('.tsx') &&
      !entrada.name.endsWith('.test.tsx') &&
      !entrada.name.includes('.spec.')
    ) {
      saida.push(completo);
    }
  }
  return saida;
}

/** Comentarios nao contam como titulo. */
function semComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

type Titulo = { nivel: number; onde: string; doModal?: boolean };

function nivelDe(nome: string, as: string | undefined): number {
  if (TITULO_PRINCIPAL.has(nome) || TITULO_DE_MODAL.has(nome)) return 1;
  if (nome === 'CardTitle') return as ? Number(as[1]) : 2;
  return Number(nome[1]);
}

function titulosDoArquivo(arquivo: string): Titulo[] {
  const codigo = semComentarios(readFileSync(arquivo, 'utf-8'));
  const titulos: Titulo[] = [];
  const marcador = new RegExp(MARCADOR_TITULOS.source, 'g');
  let achado: RegExpExecArray | null;
  while ((achado = marcador.exec(codigo))) {
    const linha = codigo.slice(0, achado.index).split('\n').length;
    const nome = achado[1] ? `h${achado[1]}` : achado[2];
    titulos.push({
      nivel: nivelDe(nome, achado[4]),
      onde: `${path.basename(arquivo)}:${linha}`,
      doModal: TITULO_DE_MODAL.has(nome) || undefined,
    });
  }
  return titulos;
}

/** `@/components/ui/card` -> `src/components/ui/card.tsx` (ou `/index.tsx`). */
function resolverModulo(importado: string): string | null {
  const base = path.join(RAIZ, importado.replace(/^@\//, ''));
  for (const sufixo of ['.tsx', '.ts', '/index.tsx', '/index.ts']) {
    const candidato = base + sufixo;
    try {
      readFileSync(candidato);
      return candidato;
    } catch {
      // segue para o proximo sufixo
    }
  }
  return null;
}

const cacheCodigo = new Map<string, string>();
function codeDoModulo(arquivo: string): string {
  const emCache = cacheCodigo.get(arquivo);
  if (emCache !== undefined) return emCache;
  const codigo = readFileSync(arquivo, 'utf-8');
  cacheCodigo.set(arquivo, codigo);
  return codigo;
}

/** Titulos do arquivo + dos componentes que ele importa e usa, na ordem de leitura. */
export function titulosDaTela(arquivo: string): Titulo[] {
  const bruto = readFileSync(arquivo, 'utf-8');
  const importados = [...bruto.matchAll(/from\s+['"]@\/([^'"]+)['"]/g)]
    .map((m) => resolverModulo(m[1]))
    .filter(
      (caminho): caminho is string =>
        caminho !== null && caminho !== arquivo && !caminho.includes(`${path.sep}hooks${path.sep}`),
    );

  const doComponente = new Map<string, Titulo[]>();
  for (const modulo of importados) {
    doComponente.set(modulo, titulosDoArquivo(modulo));
  }

  const codigo = semComentarios(bruto);
  const titulos: Titulo[] = [];
  const marcador = new RegExp(MARCADOR_TITULOS.source, 'g');
  let achado: RegExpExecArray | null;
  while ((achado = marcador.exec(codigo))) {
    const linha = codigo.slice(0, achado.index).split('\n').length;
    const nome = achado[1] ? `h${achado[1]}` : achado[2];
    titulos.push({
      nivel: nivelDe(nome, achado[4]),
      onde: `${path.basename(arquivo)}:${linha}`,
      doModal: TITULO_DE_MODAL.has(nome) || undefined,
    });
  }

  // Componentes usados pela tela (o nome precisa estar declarado no modulo).
  const usados = new Set<string>();
  for (const [, nome] of codigo.matchAll(/<([A-Z][A-Za-z0-9]*)\b/g)) usados.add(nome);
  for (const modulo of importados) {
    const titulosDoModulo = doComponente.get(modulo) ?? [];
    if (titulosDoModulo.length === 0) continue;
    const declarado = [...usados].some((nome) => codeDoModulo(modulo).includes(`function ${nome}(`));
    if (!declarado) continue;
    // Componente com titulo principal desenha ele mesmo o h1 da tela.
    const principal = titulosDoModulo.find((t) => t.nivel === 1 && !t.doModal);
    titulos.push(principal ? { nivel: 1, onde: principal.onde } : { nivel: 2, onde: `${path.basename(modulo)}:cartao` });
  }
  return titulos;
}

function problemas(arquivo: string): string[] {
  const relativo = path.relative(RAIZ, arquivo).split(path.sep).join('/');
  const todos = titulosDaTela(arquivo);
  const erros: string[] = [];

  if (todos.length === 0) {
    erros.push(`${relativo}: pagina sem titulo (h1)`);
    return erros;
  }

  if (!todos.some((t) => t.nivel === 1)) {
    erros.push(`${relativo}: a tela nao tem h1 (titulo principal)`);
  }

  // Modais nao ordenam a leitura da tela (so existem abertos).
  const naTela = todos.filter((t) => !t.doModal);
  let anterior = 0;
  for (const titulo of naTela) {
    if (anterior > 0 && titulo.nivel > anterior + 1) {
      erros.push(`${relativo}: pulo de h${anterior} para h${titulo.nivel} em ${titulo.onde}`);
    }
    anterior = titulo.nivel;
  }

  return erros;
}

const PAGINAS = arquivosTsx(path.join(RAIZ, 'pages')).filter(
  (arquivo) => !SEM_TITULO_PROPOSITAL.has(path.relative(RAIZ, arquivo).split(path.sep).join('/')),
);

describe('A.18.70 - hierarquia de titulos nas telas', () => {
  it('encontra as telas do sistema (a trava nao pode passar vazia)', () => {
    expect(PAGINAS.length).toBeGreaterThanOrEqual(50);
  });

  it('toda tela tem h1 e a ordem nao pula nivel', () => {
    const todos = PAGINAS.flatMap(problemas);
    expect(todos).toEqual([]);
  });

  it('CardTitle conta como h2 (ou como o nivel pedido em `as`)', () => {
    const niveis = titulosDoArquivo(
      path.join(RAIZ, 'test', 'fixtures', 'hierarquia-card-titulo.tsx'),
    ).map((t) => t.nivel);
    expect(niveis).toEqual([1, 2, 2, 3]);
  });

  it('detecta pulo de nivel e falta de h1', () => {
    // Guarda da propria trava: sem isto, um regex quebrado deixaria tudo verde.
    expect(problemas(path.join(RAIZ, 'test', 'fixtures', 'hierarquia-pulo.tsx'))).toEqual([
      'test/fixtures/hierarquia-pulo.tsx: pulo de h1 para h3 em hierarquia-pulo.tsx:5',
    ]);
    expect(problemas(path.join(RAIZ, 'test', 'fixtures', 'hierarquia-sem-h1.tsx'))).toEqual([
      'test/fixtures/hierarquia-sem-h1.tsx: a tela nao tem h1 (titulo principal)',
    ]);
  });
});