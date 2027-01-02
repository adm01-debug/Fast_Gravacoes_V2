import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// #1225 pos a aba na URL com uma lista de abas validas, mas esqueceu abas que a
// tela tem. Fora da lista, o hook devolve a aba padrao: em Passagem de Turno,
// clicar em Pendentes, Ocorrencias ou Modelos nao fazia nada.
const PAGINAS = join(__dirname, '../pages');

/** Abas aceitas por todas as chamadas do hook na tela; null = a tela nao usa o hook. */
function abasDeclaradas(fonte: string): string[] | null {
  const chamadas = [...fonte.matchAll(/useTab(?:Param|Default)(?:<[^(]*>)?\(\s*['"][^'"]+['"],\s*(\[[^\]]*\]|[A-Z_]+)/g)];
  if (chamadas.length === 0) return null;
  return chamadas.flatMap(([, alvo]) => {
    const lista = alvo.startsWith('[')
      ? alvo
      : fonte.match(new RegExp(`const ${alvo}[^=]*=\\s*(\\[[^\\]]*\\])`))?.[1] ?? '';
    return [...lista.matchAll(/['"]([\w-]+)['"]/g)].map((m) => m[1]);
  });
}

/** A lista de botoes pode morar num componente `*TabsList` importado pela tela. */
function comListaDeAbas(fonte: string): string {
  const listas = [...fonte.matchAll(/from '@\/([^']*\w+TabsList)'/g)];
  return listas.reduce((s, [, m]) => s + readFileSync(join(PAGINAS, '..', `${m}.tsx`), 'utf8'), fonte);
}

const telas = readdirSync(PAGINAS)
  .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
  .map((arquivo) => ({ arquivo, fonte: comListaDeAbas(readFileSync(join(PAGINAS, arquivo), 'utf8')) }))
  .map(({ arquivo, fonte }) => ({
    arquivo,
    declaradas: abasDeclaradas(fonte),
    botoes: [...fonte.matchAll(/<TabsTrigger\s+(?:key=\S+\s+)?value="([\w-]+)"/g)].map((m) => m[1]),
  }))
  .filter((t): t is typeof t & { declaradas: string[] } => t.declaradas !== null && t.botoes.length > 0);

describe('abas na URL', () => {
  it('encontra as telas que guardam a aba em ?tab=', () => {
    expect(telas.map((t) => t.arquivo)).toEqual(
      expect.arrayContaining(['ShiftHandoverPage.tsx', 'SecurityDashboard.tsx', 'TPMDashboard.tsx', 'MasterAPIPage.tsx']),
    );
  });

  it.each(telas)('$arquivo aceita na URL toda aba que tem botao', ({ declaradas, botoes }) => {
    expect(botoes.filter((b) => !declaradas.includes(b))).toEqual([]);
  });
});
