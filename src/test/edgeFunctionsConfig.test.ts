/**
 * A.16.64 — toda function tem entrada em supabase/config.toml, e health-check
 * nao entrega mais o corpo detalhado para quem nao e chamador interno.
 *
 * Medicao que originou o arquivo (npm run audit, regra `edge-sem-config`):
 * excel-export, image-optimizer e validate-login-ip existiam em
 * supabase/functions/ e NAO tinham secao `[functions.x]` no config.toml. Sem a
 * secao, o `verify_jwt` fica no default do CLI, nao no que o repo decidiu, e um
 * `supabase functions deploy` muda a camada 1 sem ninguem revisar.
 *
 * A guarda do health-check veio da regra `edge-sem-autenticacao` do mesmo
 * audit: o endpoint devolvia latencia do banco, tamanho de fila, NOME de
 * segredo faltando e a mensagem crua de erro do Postgres a qualquer portador
 * de JWT — e a anon key, que e publica no bundle, e um JWT valido.
 *
 * Por que teste de texto e nao do handler: todas estas functions chamam
 * `Deno.serve` no topo do modulo e importam `npm:@supabase/supabase-js`, que o
 * vitest nao resolve (ha alias so para `npm:zod`, vite.config.ts). O
 * comportamento de `requireCronSecret` em si ja tem teste no job Deno da CI
 * (supabase/functions/_shared/cronAuth.test.ts). O que este arquivo trava e a
 * configuracao voltar a ficar fora do repo e o corpo detalhado voltar a sair
 * sem o segredo.
 *
 * A.13.78 / A.13.79: o README das functions (`supabase/functions/README.md`)
 * e o inventario que a proxima decisao de seguranca le — dizia "33 functions"
 * com 38 pastas, omitia 5 delas da tabela e afirmava que nenhuma precisava de
 * `verify_jwt = false` quando ha tres. Agora o README e conferido contra o
 * disco e contra o config.toml: function nova sem linha na tabela ou excecao
 * nao declarada quebram o teste em vez de envelhecer em silencio.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

const raiz = path.resolve(__dirname, '../..');
const CONFIG = readFileSync(path.join(raiz, 'supabase/config.toml'), 'utf8');
const HEALTH_CHECK = readFileSync(
  path.join(raiz, 'supabase/functions/health-check/index.ts'),
  'utf8',
);
const README = readFileSync(path.join(raiz, 'supabase/functions/README.md'), 'utf8');
const HEALTH_MONITOR = readFileSync(
  path.join(raiz, 'supabase/functions/health-monitor/index.ts'),
  'utf8',
);

/** Nome de cada pasta de function (exclui _shared e os arquivos soltos). */
function pastasDeFunction(): string[] {
  return readdirSync(path.join(raiz, 'supabase/functions'), { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== '_shared')
    .map((e) => e.name)
    .sort();
}

/** Valor de verify_jwt declarado na secao `[functions.<nome>]`, se houver. */
function verifyJwtDe(nome: string): string | null {
  const cabecalho = `[functions.${nome}]`;
  const inicio = CONFIG.indexOf(cabecalho);
  if (inicio === -1) return null;
  // Da secao ate o proximo cabecalho `[...]` em comeco de linha, ou o fim do
  // arquivo (a ultima secao do config.toml nao tem cabecalho depois dela).
  const resto = CONFIG.slice(inicio + cabecalho.length);
  const proximo = resto.search(/^\[/m);
  const bloco = proximo === -1 ? resto : resto.slice(0, proximo);
  const valor = bloco.match(/^\s*verify_jwt\s*=\s*(true|false)\s*$/m);
  return valor ? valor[1] : null;
}

describe('supabase/config.toml — nenhuma function sem entrada', () => {
  it('as 3 functions que o audit apontou agora tem secao com verify_jwt = true', () => {
    expect(verifyJwtDe('excel-export')).toBe('true');
    expect(verifyJwtDe('image-optimizer')).toBe('true');
    expect(verifyJwtDe('validate-login-ip')).toBe('true');
  });

  it('toda pasta de function tem secao [functions.x] com verify_jwt explicito', () => {
    const semEntrada = pastasDeFunction().filter((nome) => verifyJwtDe(nome) === null);
    expect(semEntrada).toEqual([]);
  });

  it('cada uma das 3 secoes novas vem com comentario explicando a escolha', () => {
    for (const nome of ['excel-export', 'image-optimizer', 'validate-login-ip']) {
      const antes = CONFIG.slice(0, CONFIG.indexOf(`[functions.${nome}]`));
      const ultimasLinhas = antes.trimEnd().split('\n').slice(-6).join('\n');
      expect(ultimasLinhas, `secao ${nome} sem comentario`).toMatch(/^\s*#/m);
    }
  });
});

/** Nomes citados na primeira coluna da tabela de inventario do README. */
function functionsNoReadme(): string[] {
  return [...README.matchAll(/^\|\s*([a-z0-9][a-z0-9-]*)\s*\|/gm)]
    .map((m) => m[1])
    .filter((nome) => nome !== 'Function')
    .sort();
}

describe('supabase/functions/README.md — inventario bate com o disco', () => {
  it('a contagem declarada no topo e a de pastas de function', () => {
    const total = pastasDeFunction().length;
    expect(README).toContain(`${total} functions em \`supabase/functions/\``);
  });

  it('toda pasta de function tem linha na tabela (e nenhuma linha sobra)', () => {
    expect(functionsNoReadme()).toEqual(pastasDeFunction());
  });

  it('as excecoes de verify_jwt = false no topo sao exatamente as do config.toml', () => {
    const semJwt = pastasDeFunction().filter((nome) => verifyJwtDe(nome) === 'false');
    expect(semJwt.sort()).toEqual([
      'auth-hooks-password-verification',
      'bitrix24-sync',
      'csp-report',
      'eventos-despachante',
      'eventos-inbox',
    ]);
    const topo = README.slice(0, README.indexOf('## Sobre `verify_jwt = false`'));
    for (const nome of semJwt) {
      expect(topo, `${nome} nao citada no topo do README`).toContain('`' + nome + '`');
    }
    expect(topo).toMatch(/exceto cinco:/);
  });
});

describe('health-check/index.ts — corpo detalhado so para chamador interno', () => {
  it('usa requireCronSecret como predicado (Response descartada, nada e rejeitado)', () => {
    expect(HEALTH_CHECK).toContain('from "../_shared/cronAuth.ts"');
    expect(HEALTH_CHECK).toMatch(
      /const chamadaInterna = requireCronSecret\(req, \{ failClosed: true \}\) === null;/,
    );
  });

  it('monta um resumo sem observedValue e sem output', () => {
    const resumo = HEALTH_CHECK.match(/const checksResumidos =[\s\S]*?\);/);
    expect(resumo).not.toBeNull();
    expect(resumo![0]).toContain('status: c.status');
    expect(resumo![0]).not.toContain('observedValue');
    expect(resumo![0]).not.toContain('output');
  });

  it('o corpo da resposta escolhe entre detalhado e resumido pelo segredo', () => {
    expect(HEALTH_CHECK).toMatch(/const body = chamadaInterna\s*\n?\s*\?/);
    // Ramo publico: sem releaseId, sem responseTime, com checks resumidos.
    const publico = HEALTH_CHECK.slice(HEALTH_CHECK.indexOf('const body = chamadaInterna'));
    const ramoPublico = publico.slice(publico.indexOf('    : {'));
    expect(ramoPublico).toContain('checks: checksResumidos');
    expect(ramoPublico).not.toContain('releaseId');
    expect(ramoPublico).not.toContain('responseTime');
  });
});

describe('health-monitor/index.ts — continua recebendo o corpo detalhado', () => {
  it('encaminha o x-cron-secret na chamada ao health-check', () => {
    const chamada = HEALTH_MONITOR.match(
      /fetch\(`\$\{supabaseUrl\}\/functions\/v1\/health-check`[\s\S]*?\}\);/,
    );
    expect(chamada).not.toBeNull();
    expect(chamada![0]).toContain('"x-cron-secret": Deno.env.get("CRON_SECRET")');
    expect(chamada![0]).toContain('Authorization: `Bearer ${serviceRoleKey}`');
  });

  it('o proprio monitor exige o segredo antes de chamar (fail closed)', () => {
    expect(HEALTH_MONITOR).toMatch(/requireCronSecret\(req, \{ failClosed: true/);
  });
});

describe('validate-login-ip/index.ts — usa o CRON_SECRET canônico (A.21.2/QA.019)', () => {
  const VALIDATE_LOGIN_IP = readFileSync(
    path.join(raiz, 'supabase/functions/validate-login-ip/index.ts'),
    'utf8',
  );

  it('exige requireCronSecret com failClosed (não compara com chaves inexistentes)', () => {
    expect(VALIDATE_LOGIN_IP).toContain('from "../_shared/cronAuth.ts"');
    expect(VALIDATE_LOGIN_IP).toMatch(/requireCronSecret\(req, \{\s*failClosed: true/);
    // Comparar com chave que não existe nos secrets = 401 em toda chamada.
    expect(VALIDATE_LOGIN_IP).not.toMatch(/Deno\.env\.get\(['"](WEBHOOK_API_KEY|CRON_API_KEY)['"]\)/);
  });

  it('devolve o 401 do guard antes de tocar no banco', () => {
    const guarda = VALIDATE_LOGIN_IP.indexOf('requireCronSecret(req');
    const banco = VALIDATE_LOGIN_IP.indexOf('createClient(supabaseUrl, supabaseServiceKey)');
    expect(guarda).toBeGreaterThan(-1);
    expect(banco).toBeGreaterThan(guarda);
    expect(VALIDATE_LOGIN_IP).toMatch(/if \(semSegredo\) return semSegredo;/);
  });
});
