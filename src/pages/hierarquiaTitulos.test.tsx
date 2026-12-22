import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

/**
 * A.18.70 — hierarquia de titulos (h1 -> h2 -> h3 sem pulos).
 *
 * O que se mede e a TELA, nao o arquivo: um titulo que mora num componente
 * pequeno e so aparece quando o componente e usado (o cartao de metrica de
 * SystemMonitoringPage). Por isso a trava varre cada arquivo de tela e tambem
 * os componentes que ele importa (uma camada de profundidade), e conta os
 * titulos so dos componentes que a tela usa — nada de componentes mortos.
 *
 * A varredura do axe (`tests/e2e/accessibility.spec.ts`) cobre 15 rotas e so
 * roda na `main`; as outras telas nao tinham nenhuma trava. Foi assim que
 * telas como LogisticsPage, MLPredictionsDashboard e ShiftHandoverPage ficaram
 * com h1 seguido direto de h3 (pulo de nivel), e a tela de MFA bloqueada do
 * AuthPage comecava em h3, sem h1 nenhum.
 *
 * Esta trava le o JSX das paginas e reprova: (a) pagina sem titulo e (b) o
 * primeiro titulo da tela nao sendo h1 ou qualquer pulo de nivel na ordem de
 * leitura. A leitura e estatica porque as paginas dependem de hooks de
 * dados/auth: montar as 60 telas no jsdom custaria minutos e o que interessa
 * aqui e a marcacao, nao o dado.
 *
 * Nao se exige um unico h1 no arquivo: telas com estados exclusivos (AuthPage
 * alterna login e MFA; ResetPasswordPage alterna formulario e confirmacao)
 * tem um h1 por estado e nunca dois na tela ao mesmo tempo.
 *
 * `<PageHeader>`, `<CalendarHeader>` e `<BIHeader>` desenham o h1 da pagina e
 * contam como h1. `<CardTitle>` desenha h2 (ou o nivel pedido em `as`): com o
 * h3 fixo de antes, toda tela que abre com PageHeader e segue com um card
 * pulava h1 -> h3.
 */

const RAIZ = path.resolve(__dirname, '../../src');

/** Telas sem titulo de proposito (ex.: redireciona antes de renderizar). */
const SEM_TITULO_PROPOSITAL = new Set<string>([]);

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

/** Comentarios e textos JSX nao contam como titulo. */
function semComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

type Titulo = { nivel: number; onde: string };

function titulosDoArquivo(arquivo: string): Titulo[] {
  const codigo = semComentarios(readFileSync(arquivo, 'utf-8'));
  const titulos: Titulo[] = [];
  // CardTitle com `as="hN"` vale hN; sem `as`, vale h2. `<CardTitle><h1>`
  // (titulo desenhado dentro do card) conta uma vez so, como o h1 interno.
  const marcador =
    /<(h[1-6])\b|<(PageHeader|CalendarHeader|BIHeader|CardTitle)\b(\s+as="(h[1-6])")?/g;
  let achado: RegExpExecArray | null;
  while ((achado = marcador.exec(codigo))) {
    const linha = codigo.slice(0, achado.index).split('\n').length;
    const nivel = achado[1]
      ? Number(achado[1][1])
      : achado[2] === 'CardTitle'
        ? achado[4]
          ? Number(achado[4][1])
          : 2
        : 1;
    titulos.push({ nivel, onde: `${path.basename(arquivo)}:${linha}` });
  }
  return titulos;
}

export type TituloDaTela = Titulo & { arquivo: string };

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

/** Titulos do arquivo + dos componentes que ele importa, na ordem de leitura. */
export function titulosDaTela(arquivo: string): TituloDaTela[] {
  const bruto = readFileSync(arquivo, 'utf-8');
  const importados = [...bruto.matchAll(/from\s+['"]@\/([^'"]+)['"]/g)]
    .map((m) => resolverModulo(m[1]))
    // Hook nao e tela: o titulo de um overlay condicional de hook nao entra na
    // ordem de leitura da pagina (o OfflineOverlay de useNetworkStatus, por ex.).
    .filter(
      (caminho): caminho is string =>
        caminho !== null && caminho !== arquivo && !caminho.includes(`${path.sep}hooks${path.sep}`),
    );

  const doComponente = new Map<string, Titulo[]>();
  for (const modulo of importados) {
    doComponente.set(modulo, titulosDoArquivo(modulo));
  }

  const codigo = semComentarios(bruto);
  const titulos: TituloDaTela[] = [];
  const marcador = /<(h[1-6])\b|<(PageHeader|CalendarHeader|BIHeader|CardTitle)\b(\s+as="(h[1-6])")?|<([A-Z][A-Za-z0-9]*)\b/g;
  let achado: RegExpExecArray | null;
  while ((achado = marcador.exec(codigo))) {
    const linha = codigo.slice(0, achado.index).split('\n').length;
    const onde = `${path.basename(arquivo)}:${linha}`;
    if (achado[1]) {
      titulos.push({ nivel: Number(achado[1][1]), onde, arquivo });
      continue;
    }
    if (achado[2]) {
      // PageHeader/BIHeader/CalendarHeader desenham h1; CardTitle desenha h2
      // (ou o nivel pedido em `as`).
      const nivel = achado[2] === 'CardTitle' ? (achado[4] ? Number(achado[4][1]) : 2) : 1;
      titulos.push({ nivel, onde, arquivo });
      continue;
    }
    const usado = importados.find((modulo) =>
      (doComponente.get(modulo) ?? []).length > 0 &&
      codeDoModulo(modulo).includes(`function ${achado![5]}(`),
    );
    if (usado && doComponente.get(usado)!.some((t) => t.nivel === 1)) {
      // Componente com titulo principal (PageHeader, PageTitle...): a pagina
      // usa esse h1, nada a acrescentar aqui.
      titulos.push({ nivel: 1, onde: `${path.basename(usado)}:h1`, arquivo: usado });
      continue;
    }
    if (usado) {
      for (const titulo of doComponente.get(usado) ?? []) {
        titulos.push({ ...titulo, onde: `${path.basename(usado)}:${titulo.onde.split(':')[1]}`, arquivo: usado });
      }
    }
  }
  return titulos;
}

const cacheCodigo = new Map<string, string>();
function codeDoModulo(arquivo: string): string {
  const emCache = cacheCodigo.get(arquivo);
  if (emCache !== undefined) return emCache;
  const codigo = readFileSync(arquivo, 'utf-8');
  cacheCodigo.set(arquivo, codigo);
  return codigo;
}

/**
 * Nome que a tela (ou o proprio componente) da ao titulo principal: PageHeader,
 * DialogTitle (modais), KioskMode e afins. Sem este mapeamento, "tela comeca em
 * h2" nao e defeito — o h1 so tem outro nome.
 */
const TITULO_PRINCIPAL = new Set(['PageHeader', 'DialogTitle', 'ModalHeader', 'KioskMode']);

function problemas(arquivo: string): string[] {
  const relativo = path.relative(RAIZ, arquivo).split(path.sep).join('/');
  const titulos = titulosDaTela(arquivo);
  if (process.env.DBG) console.log('DBG', path.basename(arquivo), JSON.stringify(titulos.slice(0, 3)));
  // O h1 pode vir de um componente (PageHeader desenha <h1>); basta que exista.
  const temH1 = titulos.some((t) => t.nivel === 1);
  const erros: string[] = [];

  if (titulos.length === 0) {
    erros.push(`${relativo}: pagina sem titulo (h1)`);
    return erros;
  }

  if (!temH1) {
    erros.push(`${relativo}: a tela nao tem h1 (titulo principal)`);
    return erros;
  }

  // O h1 pode vir do PageHeader/DialogTitle (que ja desenham <h1> na pagina
  // real): o primeiro titulo do arquivo entao nao precisa ser o h1.
  // h1 do PageHeader/CardTitle em uso ja entra na composicao como nivel 1.
  if (titulos[0].nivel !== 1) {
    erros.push(`${relativo}: a tela comeca em h${titulos[0].nivel} (${titulos[0].onde}) em vez de h1`);
  }

  let anterior = 0;
  for (const titulo of titulos) {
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

describe('A.18.70 — hierarquia de titulos nas telas', () => {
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
