import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = path.join(process.cwd(), 'src');
const IGNORAR = ['/components/ui/', '/kiosk/', '/test/', '/__tests__/'];

function arquivosTsx(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const completo = path.join(dir, nome);
    if (statSync(completo).isDirectory()) return arquivosTsx(completo);
    if (!nome.endsWith('.tsx') || nome.includes('.test.') || nome.includes('.spec.')) return [];
    const rel = completo.replace(/\\/g, '/');
    return IGNORAR.some((trecho) => rel.includes(trecho)) ? [] : [completo];
  });
}

/** Recorta a tag <Button ...> respeitando strings e chaves dentro dos atributos. */
function tagsButton(fonte: string): { tag: string; conteudo: string }[] {
  const tags: { tag: string; conteudo: string }[] = [];
  let pos = 0;
  for (;;) {
    const inicio = fonte.indexOf('<Button', pos);
    if (inicio < 0) break;
    let i = inicio + 7;
    const seguinte = fonte[i];
    if (seguinte && /[A-Za-z0-9_]/.test(seguinte)) {
      pos = i;
      continue;
    }
    let profundidade = 0;
    let aspa: string | null = null;
    for (; i < fonte.length; i += 1) {
      const c = fonte[i];
      if (aspa) {
        if (c === '\\') i += 1;
        else if (c === aspa) aspa = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') aspa = c;
      else if (c === '{') profundidade += 1;
      else if (c === '}') profundidade -= 1;
      else if (c === '>' && profundidade === 0) {
        i += 1;
        break;
      }
    }
    const fim = fonte.indexOf('</Button>', i);
    tags.push({ tag: fonte.slice(inicio, i), conteudo: fim >= 0 ? fonte.slice(i, fim) : '' });
    pos = i;
  }
  return tags;
}

function semNomeAcessivel(tag: string, conteudo: string): boolean {
  if (!/size=\{?["']icon["']\}?/.test(tag)) return false;
  if (/aria-label=|aria-labelledby=|title=/.test(tag)) return false;
  // asChild entrega os atributos ao filho, que pode carregar o rotulo no proprio link.
  if (/\basChild\b/.test(tag) && /aria-label=/.test(conteudo)) return false;
  return true;
}

describe('botoes que so tem icone tem nome para leitor de tela', () => {
  const arquivos = arquivosTsx(RAIZ);

  it('varre a interface (fora de ui, kiosk e testes)', () => {
    expect(arquivos.length).toBeGreaterThan(100);
  });

  it('nenhum botao de icone fica sem aria-label ou title', () => {
    const pendentes: string[] = [];
    for (const arquivo of arquivos) {
      for (const { tag, conteudo } of tagsButton(readFileSync(arquivo, 'utf8'))) {
        if (semNomeAcessivel(tag, conteudo)) {
          pendentes.push(`${path.relative(process.cwd(), arquivo).replace(/\\/g, '/')}: ${tag.replace(/\s+/g, ' ').slice(0, 120)}`);
        }
      }
    }
    expect(pendentes).toEqual([]);
  });
});
