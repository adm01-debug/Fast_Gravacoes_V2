import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

/**
 * Etapa 211 — nenhuma verificação de ponta a ponta pode aceitar, como sucesso,
 * tanto a tela carregada quanto "acesso negado".
 *
 * Era assim em 11 arquivos: `expect(heading.or(denied).first()).toBeVisible()`
 * seguido de `if (await denied.isVisible()) return;`, ou o helper
 * `expectContentOrDenied`, que devolvia `true/false` para o spec decidir se
 * seguia. Com isso, se a conta de teste perdesse a permissão — ou se uma regra
 * de acesso quebrasse — a suíte continuava verde: exatamente o cenário que ela
 * deveria denunciar.
 *
 * A conta da suíte tem os papéis operator E coordinator
 * (`tests/e2e/helpers/e2e-setup.ts`, `helpers/credentials.ts`), e coordinator
 * alcança toda rota protegida da aplicação. Sob esse login, negação nunca é
 * resultado legítimo. Quando a intenção for testar o papel que NÃO deve ver,
 * use `expectDenied`, que exige a negação.
 */
const raizE2e = path.resolve(__dirname, '../../tests/e2e');

/** Formas que tornam a asserção tolerante aos dois resultados. */
const PROIBIDOS: Array<{ re: RegExp; porque: string }> = [
  {
    re: /\.or\(\s*(denied|negado|isDenied)\s*\)/,
    porque: 'aceita conteúdo OU negação na mesma asserção',
  },
  {
    re: /expectContentOrDenied/,
    porque: 'helper tolerante removido na etapa 211; use expectContent ou expectDenied',
  },
  {
    re: /expect\(\s*isDenied\s*\)\s*\.toBe\(\s*true\s*\)/,
    porque: 'trata negação como sucesso do caso que deveria ver a tela',
  },
  {
    re: /if\s*\(\s*await\s+(denied|negado)\s*\.isVisible\(\)[^)]*\)\s*return/,
    porque: 'encerra o teste como sucesso quando a tela foi negada',
  },
];

function specs(): string[] {
  return readdirSync(raizE2e)
    .filter((f) => f.endsWith('.spec.ts'))
    .map((f) => path.join(raizE2e, f));
}

describe('suíte de ponta a ponta não aceita negação como sucesso (etapa 211)', () => {
  it('existem specs para examinar', () => {
    expect(specs().length).toBeGreaterThan(10);
  });

  it('nenhum spec usa uma forma tolerante', () => {
    const achados: string[] = [];
    for (const arq of specs()) {
      const linhas = readFileSync(arq, 'utf8').split('\n');
      linhas.forEach((linha, i) => {
        // O comentário que explica a etapa cita os nomes; só código conta.
        const semComentario = linha.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
        for (const { re, porque } of PROIBIDOS) {
          if (re.test(semComentario)) {
            achados.push(`${path.basename(arq)}:${i + 1} — ${porque}`);
          }
        }
      });
    }
    expect(achados, `Verificação tolerante a acesso negado:\n${achados.join('\n')}`).toEqual([]);
  });

  // O papel sem permissão é o único caso em que a negação é o resultado certo.
  // Se o spec usa a conta de operador e não cita `expectDenied`, voltou a aceitar
  // o regex frouxo (ou a não verificar nada), que era o defeito da etapa 211.
  it('quem testa a conta de operador exige a negação explicitamente', () => {
    const achados: string[] = [];
    for (const arq of specs()) {
      const texto = readFileSync(arq, 'utf8');
      if (!/E2E_OPERATOR_EMAIL/.test(texto)) continue;
      if (!/expectDenied\(/.test(texto)) {
        achados.push(`${path.basename(arq)} usa a conta de operador sem expectDenied`);
      }
    }
    expect(achados, achados.join('\n')).toEqual([]);
  });

  it('o helper estrito existe e não há variante tolerante exportada', () => {
    const helper = readFileSync(path.join(raizE2e, 'helpers/e2e-setup.ts'), 'utf8');
    expect(helper).toContain('export async function expectContent(');
    expect(helper).toContain('export async function expectDenied(');
    expect(helper).not.toMatch(/export async function expectContentOrDenied/);
  });

  // O título do simulador aparece no spec e no cabeçalho da tela; se
  // divergirem, o teste procura um texto que a tela não mostra e falha por
  // motivo errado. Foi o que aconteceu ao renomear "&" para "e" na etapa 099.
  // (Menu lateral, breadcrumb e título da aba não repetem esse texto.)
  it('o spec do simulador procura o mesmo título que a tela mostra', () => {
    const raiz = path.resolve(__dirname, '../..');
    const titulo = 'Simulador de Stress e Webhooks';
    for (const arq of [
      'tests/e2e/simulation.spec.ts',
      'src/pages/SimulationDashboard.tsx',
    ]) {
      expect(readFileSync(path.join(raiz, arq), 'utf8'), `${arq} não cita "${titulo}"`)
        .toContain(titulo);
    }
  });
});
