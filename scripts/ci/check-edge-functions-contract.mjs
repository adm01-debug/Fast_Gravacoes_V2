#!/usr/bin/env node
/**
 * Trava o contrato das edge functions (A.24.59 / A.24.43).
 *
 * O OpenAPI dos endpoints (`docs/operacoes/openapi-edge-functions.yaml`) e o
 * REGISTRY (`supabase/functions/REGISTRY.md`) so contam a verdade enquanto
 * acompanham as pastas de `supabase/functions/`. Quando uma function nova
 * entra sem documentacao — ou uma sai e o documento fica apontando para ela —
 * o consumidor descobre quebrando em producao. Este script compara as tres
 * listas e reprova a divergencia, com o diff no log.
 *
 * Leitura sem dependencia: os dois formatos interessantes aqui sao planos (um
 * path por linha do OpenAPI, uma function por linha da tabela do REGISTRY), e
 * parser de YAML completo so traria mais superficie para o mesmo resultado.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const PASTA_FUNCTIONS = join('supabase', 'functions');
const OPENAPI = join('docs', 'operacoes', 'openapi-edge-functions.yaml');
const REGISTRY = join('supabase', 'functions', 'REGISTRY.md');
const BASELINE_SEM_TESTE = join('scripts', 'ci', 'edge-functions-sem-teste.json');

const REGEX_PATH = /^\s{2}\/functions\/v1\/([A-Za-z0-9_-]+):\s*$/;
const REGEX_LINHA_TABELA = /^\|\s*([a-z0-9][a-z0-9-]*)\s*\|/;
const REGEX_SEPARADOR = /^\|[\s:|-]+\|$/;
const REGEX_TITULO_TABELA = /^\|\s*Function\s*\|/i;

/**
 * Functions com algum `*.test.ts` que importa o proprio `index.ts`. O job
 * "Edge Functions (Deno)" roda `supabase/functions/*&#47;*.test.ts`; ao
 * importar, o `serve(...)` de modulo executa a menos que esteja atras de
 * `import.meta.main`. Uma function dessa lista sem a guarda derrubava a suite
 * inteira com `NotCapable: Requires net access`.
 */
export function functionsComTesteQueImportaIndex(raiz = RAIZ) {
  const base = join(raiz, PASTA_FUNCTIONS);
  return readdirSync(base)
    .filter((nome) => !nome.startsWith('_') && !nome.startsWith('.'))
    .filter((nome) => {
      try {
        return readdirSync(join(base, nome))
          .filter((arquivo) => arquivo.endsWith('.test.ts'))
          .some((arquivo) =>
            /from\s+['"][^'"]*\/index\.ts['"]/.test(
              readFileSync(join(base, nome, arquivo), 'utf8'),
            ),
          );
      } catch {
        return false;
      }
    })
    .sort();
}

/** Functions que sobem o servidor fora da guarda `import.meta.main`. */
export function functionsSemGuardaServe(raiz = RAIZ) {
  const base = join(raiz, PASTA_FUNCTIONS);
  return funcoesDoRepo(raiz).filter((nome) => {
    let texto;
    try {
      texto = readFileSync(join(base, nome, 'index.ts'), 'utf8');
    } catch {
      return false;
    }
    const sobeServidor = /^\s*(?:await\s+)?(?:Deno\.serve|serve)\s*\(/m.test(texto);
    return sobeServidor && !texto.includes('import.meta.main');
  });
}

/**
 * Functions sem nenhum `*.test.ts` na propria pasta nem em `_shared/<nome>.test.ts`
 * (as do kit promo-tarefas ficam ali: a pasta delas e copia travada). O baseline
 * (`scripts/ci/edge-functions-sem-teste.json`) congela a divida que ja existia:
 * function nova fora dele sem teste reprova o CI, e function que ganhou teste
 * precisa sair do baseline (o arquivo so encolhe).
 */
export function functionsSemTeste(raiz = RAIZ) {
  const base = join(raiz, PASTA_FUNCTIONS);
  return funcoesDoRepo(raiz).filter((nome) => {
    if (existsSync(join(base, '_shared', `${nome}.test.ts`))) return false;
    try {
      return !readdirSync(join(base, nome)).some((arquivo) => arquivo.endsWith('.test.ts'));
    } catch {
      return true;
    }
  });
}

/** Pastas de function: tudo em `supabase/functions/` que nao comeca com `_`. */
export function funcoesDoRepo(raiz = RAIZ) {
  const base = join(raiz, PASTA_FUNCTIONS);
  return readdirSync(base)
    .filter((nome) => !nome.startsWith('_') && !nome.startsWith('.'))
    .filter((nome) => {
      try {
        return statSync(join(base, nome)).isDirectory();
      } catch {
        return false;
      }
    })
    .sort();
}

/** Paths `/functions/v1/<nome>` documentados no OpenAPI. */
export function funcoesDoOpenapi(texto) {
  const nomes = new Set();
  for (const linha of texto.split('\n')) {
    const m = linha.match(REGEX_PATH);
    if (m) nomes.add(m[1]);
  }
  return [...nomes].sort();
}

/** Functions listadas na tabela principal do REGISTRY (ate o proximo `## `). */
export function funcoesDoRegistry(texto) {
  const nomes = new Set();
  let dentro = false;
  for (const linha of texto.split('\n')) {
    if (/^##\s*Tabela\s*$/.test(linha)) {
      dentro = true;
      continue;
    }
    if (/^#{1,2}\s/.test(linha)) {
      dentro = false;
      continue;
    }
    if (!dentro) continue;
    if (REGEX_TITULO_TABELA.test(linha) || REGEX_SEPARADOR.test(linha)) continue;
    const m = linha.match(REGEX_LINHA_TABELA);
    if (m) nomes.add(m[1]);
  }
  return [...nomes].sort();
}

function faltando(lista, referencia) {
  return lista.filter((item) => !referencia.includes(item));
}

/**
 * Compara as tres fontes e devolve a lista de problemas (vazia = contrato em
 * dia). Cada problema diz o que falta, onde, e o que fazer.
 */
export function conferir({
  funcoes,
  openapi,
  registry,
  comTesteQueImporta = [],
  semGuardaServe = [],
  semTeste = [],
  baselineSemTeste = [],
}) {
  const problemas = [];

  for (const nome of semTeste) {
    if (!baselineSemTeste.includes(nome)) {
      problemas.push(
        `${nome}: function sem nenhum *.test.ts em ${PASTA_FUNCTIONS}/${nome}/. Escreva o teste (padrao: index.test.ts importando o handler) ou, se for divida antiga, registre no baseline ${BASELINE_SEM_TESTE} com justificativa na PR.`,
      );
    }
  }
  for (const nome of baselineSemTeste) {
    if (!funcoes.includes(nome)) {
      problemas.push(
        `${BASELINE_SEM_TESTE}: lista "${nome}", que nao existe mais em ${PASTA_FUNCTIONS}/. Remova a entrada.`,
      );
    } else if (!semTeste.includes(nome)) {
      problemas.push(
        `${BASELINE_SEM_TESTE}: "${nome}" agora tem teste. Remova a entrada para o baseline so encolher.`,
      );
    }
  }

  for (const nome of faltando(funcoes, openapi)) {
    problemas.push(
      `${nome}: existe em ${PASTA_FUNCTIONS}/ mas nao tem path /functions/v1/${nome} em ${OPENAPI}. Documente o contrato (metodo, auth, respostas) ou remova a function.`,
    );
  }
  for (const nome of faltando(openapi, funcoes)) {
    problemas.push(
      `${OPENAPI}: documenta /functions/v1/${nome}, que nao existe em ${PASTA_FUNCTIONS}/. Remova o path morto ou recrie a function.`,
    );
  }
  for (const nome of faltando(funcoes, registry)) {
    problemas.push(
      `${nome}: existe em ${PASTA_FUNCTIONS}/ mas nao tem linha na tabela de ${REGISTRY}. Registre quem chama (frontend, pg_cron, db-webhook, trigger, externo, interno) e como a entrada e validada.`,
    );
  }
  for (const nome of comTesteQueImporta) {
    if (semGuardaServe.includes(nome)) {
      problemas.push(
        `${nome}: ${PASTA_FUNCTIONS}/${nome}/um teste importa o index.ts, mas o serve() roda fora da guarda "import.meta.main". A CI importa esse teste e a suite inteira morre com NotCapable: Requires net access. Envolva a chamada de serve com if (import.meta.main) { ... }.`,
      );
    }
  }
  for (const nome of faltando(registry, funcoes)) {
    problemas.push(
      `${REGISTRY}: lista "${nome}", que nao existe em ${PASTA_FUNCTIONS}/. Remova a linha ou recrie a function.`,
    );
  }
  return problemas;
}

export function verificar(raiz = RAIZ) {
  const funcoes = funcoesDoRepo(raiz);
  const openapi = funcoesDoOpenapi(readFileSync(join(raiz, OPENAPI), 'utf8'));
  const registry = funcoesDoRegistry(readFileSync(join(raiz, REGISTRY), 'utf8'));
  const comTesteQueImporta = functionsComTesteQueImportaIndex(raiz);
  const semGuardaServe = functionsSemGuardaServe(raiz);
  const semTeste = functionsSemTeste(raiz);
  const baselineSemTeste = JSON.parse(readFileSync(join(raiz, BASELINE_SEM_TESTE), 'utf8'));
  return {
    funcoes,
    openapi,
    registry,
    comTesteQueImporta,
    semGuardaServe,
    semTeste,
    baselineSemTeste,
    problemas: conferir({
      funcoes,
      openapi,
      registry,
      comTesteQueImporta,
      semGuardaServe,
      semTeste,
      baselineSemTeste,
    }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { funcoes, openapi, registry, problemas } = verificar();
  if (funcoes.length < 30) {
    // Se o parser perder o padrao, nao pode dar verde por engano.
    console.error(
      `::error::so ${funcoes.length} function(s) encontrada(s) em ${PASTA_FUNCTIONS}/: o parser provavelmente perdeu o padrao.`,
    );
    process.exit(1);
  }
  for (const p of problemas) console.error(`::error::${p}`);
  if (problemas.length) {
    console.error(
      `\n${problemas.length} divergencia(s) entre ${funcoes.length} functions, ${openapi.length} paths no OpenAPI e ${registry.length} linhas no REGISTRY.`,
    );
    process.exit(1);
  }
  console.log(
    `Contrato das edge functions OK: ${funcoes.length} functions documentadas no OpenAPI e no REGISTRY.`,
  );
}