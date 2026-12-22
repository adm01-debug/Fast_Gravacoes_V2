import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

/**
 * A.18.70 — hierarquia de titulos (h1 -> h2 -> h3 sem pulos).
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
 * contam como h1.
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
  const marcador = /<(h[1-6])\b|<(PageHeader|CalendarHeader|BIHeader)\b/g;
  let achado: RegExpExecArray | null;
  while ((achado = marcador.exec(codigo))) {
    const linha = codigo.slice(0, achado.index).split('\n').length;
    const nivel = achado[1] ? Number(achado[1][1]) : 1;
    titulos.push({ nivel, onde: `${path.basename(arquivo)}:${linha}` });
  }
  return titulos;
}

function problemas(arquivo: string): string[] {
  const relativo = path.relative(RAIZ, arquivo).split(path.sep).join('/');
  const titulos = titulosDoArquivo(arquivo);
  const erros: string[] = [];

  if (titulos.length === 0) {
    erros.push(`${relativo}: pagina sem titulo (h1)`);
    return erros;
  }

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

  it('detecta pulo de nivel e falta de h1', () => {
    // Guarda da propria trava: sem isto, um regex quebrado deixaria tudo verde.
    expect(problemas(path.join(RAIZ, 'test', 'fixtures', 'hierarquia-pulo.tsx'))).toEqual([
      'test/fixtures/hierarquia-pulo.tsx: pulo de h1 para h3 em hierarquia-pulo.tsx:5',
    ]);
    expect(problemas(path.join(RAIZ, 'test', 'fixtures', 'hierarquia-sem-h1.tsx'))).toEqual([
      'test/fixtures/hierarquia-sem-h1.tsx: a tela comeca em h2 (hierarquia-sem-h1.tsx:2) em vez de h1',
    ]);
  });
});
