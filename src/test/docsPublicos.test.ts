import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = process.cwd();
const PUBLIC = path.join(RAIZ, 'public');

function varrer(dir: string, saida: string[] = []): string[] {
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    const completo = path.join(dir, entrada.name);
    if (entrada.isDirectory()) varrer(completo, saida);
    else saida.push(completo);
  }
  return saida;
}

/**
 * A.18b.101: o link "Documentacao completa" da pagina de hooks apontava para
 * `/docs/HOOKS_API.md`, que nao existia em `public/` — abria 404. Este teste
 * falha se qualquer `href="/docs/..."` voltar a apontar para arquivo ausente.
 */
describe('links de documentacao publica', () => {
  it('todo href /docs/<arquivo> aponta para um arquivo em public/', () => {
    const quebrados: string[] = [];
    const vistos: string[] = [];

    for (const arquivo of varrer(path.join(RAIZ, 'src'))) {
      if (!/\.(ts|tsx)$/.test(arquivo) || /\.test\.(ts|tsx)$/.test(arquivo)) continue;
      const conteudo = fs.readFileSync(arquivo, 'utf8');
      for (const achado of conteudo.matchAll(/href="(\/docs\/[^"#?]+)"/g)) {
        vistos.push(achado[1]);
        const alvo = path.join(PUBLIC, achado[1].replace(/^\//, ''));
        if (!fs.existsSync(alvo)) {
          quebrados.push(`${path.relative(RAIZ, arquivo)} -> ${achado[1]}`);
        }
      }
    }

    // O teste so vale se realmente achou link para conferir.
    expect(vistos).toContain('/docs/HOOKS_API.md');
    expect(quebrados).toEqual([]);
  });
});