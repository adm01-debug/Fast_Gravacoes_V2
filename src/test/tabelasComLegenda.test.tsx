import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';

// A.18.106: toda tabela precisa de nome acessivel para leitores de tela.
// O componente Table renderiza o prop caption como <caption class="sr-only">.
function arquivosFontes(dir: string): string[] {
  const saida: string[] = [];
  for (const nome of readdirSync(dir)) {
    const p = path.join(dir, nome);
    if (statSync(p).isDirectory()) {
      saida.push(...arquivosFontes(p));
    } else if (/\.tsx$/.test(nome) && !/\.test\.tsx$/.test(nome)) {
      saida.push(p);
    }
  }
  return saida;
}

const raiz = path.join(process.cwd(), 'src');
const semLegenda: string[] = [];
for (const arquivo of arquivosFontes(raiz)) {
  const rel = path.relative(raiz, arquivo).replace(/\\/g, '/');
  if (rel.startsWith('components/ui/') || rel.startsWith('components/design-system/')) continue;
  const fonte = readFileSync(arquivo, 'utf8');
  const regex = /<Table\b[^>]*>/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(fonte)) !== null) {
    const tag = m[0];
    if (/caption=|aria-label=/.test(tag)) continue;
    const seguinte = fonte.slice(m.index + tag.length, m.index + tag.length + 700);
    if (/<TableCaption|<caption/.test(seguinte)) continue;
    semLegenda.push(`${rel}:${fonte.slice(0, m.index).split('\n').length}`);
  }
}

describe('toda tabela do componente Table tem legenda acessivel (A.18.106)', () => {
  it('nenhuma tabela fica sem caption', () => {
    expect(semLegenda).toEqual([]);
  });
});
