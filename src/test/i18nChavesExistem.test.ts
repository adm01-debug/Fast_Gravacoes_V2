import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import ptBR from '@/i18n/locales/pt-BR.json';
import { JOB_STATUSES } from '@/constants';

/**
 * Chave de tradução que não existe e não tem `defaultValue` aparece **crua** na
 * tela: o usuário lê "jobs.viewDetailsAndManage" no lugar da frase. Foi o que
 * aconteceu em `JobDetailsModal` (descrição do diálogo) e em `RecentJobsTable`
 * (toast de status, que passava `{ status }` sem `defaultValue`, e portanto
 * também não tinha queda).
 *
 * Regra que este teste trava: todo `t('chave.pontuada')` do `src` **ou** existe
 * no dicionário pt-BR **ou** traz `defaultValue`. Chave dinâmica (com `${`) é
 * ignorada — não dá para resolver sem executar.
 */
const raiz = path.resolve(__dirname, '../..');

function existe(chave: string): boolean {
  let atual: unknown = ptBR;
  for (const parte of chave.split('.')) {
    if (typeof atual !== 'object' || atual === null || !(parte in atual)) return false;
    atual = (atual as Record<string, unknown>)[parte];
  }
  return true;
}

function arquivosFonte(dir: string, acc: string[] = []): string[] {
  for (const nome of readdirSync(dir)) {
    const p = path.join(dir, nome);
    if (statSync(p).isDirectory()) {
      if (nome !== 'node_modules') arquivosFonte(p, acc);
    } else if (/\.tsx?$/.test(nome) && !nome.includes('.test.')) {
      acc.push(p);
    }
  }
  return acc;
}

interface Chamada { chave: string; args: string[]; arquivo: string; linha: number }

/** Separa os argumentos de topo de uma chamada (respeita strings, parênteses e chaves). */
function argumentos(corpo: string): string[] {
  const partes: string[] = [];
  let atual = '';
  let prof = 0;
  let citacao: string | null = null;
  for (let i = 0; i < corpo.length; i++) {
    const c = corpo[i];
    if (citacao) {
      atual += c;
      if (c === citacao && corpo[i - 1] !== '\\') citacao = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { citacao = c; atual += c; continue; }
    if (c === '(' || c === '{' || c === '[') prof++;
    if (c === ')' || c === '}' || c === ']') prof--;
    if (c === ',' && prof === 0) { partes.push(atual.trim()); atual = ''; continue; }
    atual += c;
  }
  if (atual.trim()) partes.push(atual.trim());
  return partes;
}

/** Tem queda quando existe `defaultValue` ou quando o 2º argumento é uma string (i18next trata assim). */
function temQueda(args: string[]): boolean {
  const segundo = args[1];
  return !!segundo && !segundo.startsWith('{');
}

/** Argumentos completos de cada `t('chave' ...)`, respeitando parênteses e strings. */
function chamadas(src: string, arquivo: string): Chamada[] {
  const out: Chamada[] = [];
  const re = /\bt\(\s*['"]([\w.-]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    let i = re.lastIndex;
    let prof = 1;
    let citacao: string | null = null;
    for (; i < src.length; i++) {
      const c = src[i];
      if (citacao) {
        if (c === citacao && src[i - 1] !== '\\') citacao = null;
        continue;
      }
      if (c === '"' || c === "'" || c === '`') { citacao = c; continue; }
      if (c === '(') prof++;
      else if (c === ')') { prof--; if (prof === 0) break; }
    }
    // `src.slice` começa em `t(`; os argumentos ficam entre o primeiro parêntese e o último.
    const corpo = src.slice(m.index, i + 1);
    const abre = corpo.indexOf('(');
    const args = argumentos(corpo.slice(abre + 1, corpo.length - 1));
    out.push({
      chave: m[1],
      args,
      arquivo,
      linha: src.slice(0, m.index).split('\n').length,
    });
  }
  return out;
}

describe('chaves de tradução usadas existem no dicionário', () => {
  const fontes = arquivosFonte(path.join(raiz, 'src'));

  it('nenhum t() mostra a chave crua na tela', () => {
    const cruas: string[] = [];
    for (const arq of fontes) {
      const src = readFileSync(arq, 'utf8');
      for (const c of chamadas(src, arq)) {
        if (existe(c.chave)) continue;
        if (temQueda(c.args) || c.args.join(',').includes('defaultValue')) continue;
        cruas.push(`${path.relative(raiz, arq)}:${c.linha} -> ${c.chave}`);
      }
    }
    expect(cruas, `chave sem tradução e sem defaultValue:\n${cruas.join('\n')}`).toEqual([]);
  });

  it('as chaves que apareceram cruas na tela estão no dicionário', () => {
    for (const chave of ['jobs.statusUpdated', 'jobs.viewDetailsAndManage']) {
      expect(existe(chave), `${chave} fora do pt-BR`).toBe(true);
    }
  });

  it('as três línguas têm o mesmo conjunto de chaves de jobs', () => {
    const chaves = (loc: string) => {
      const d = JSON.parse(readFileSync(path.join(raiz, `src/i18n/locales/${loc}.json`), 'utf8'));
      return Object.keys(d.jobs ?? {}).sort();
    };
    expect(chaves('en-US')).toEqual(chaves('pt-BR'));
    expect(chaves('es-ES')).toEqual(chaves('pt-BR'));
  });

  it('todo status de job tem rotulo em jobs.statuses nas tres linguas', () => {
    const valores = Object.values(JOB_STATUSES);
    for (const loc of ['pt-BR', 'en-US', 'es-ES']) {
      const d = JSON.parse(readFileSync(path.join(raiz, `src/i18n/locales/${loc}.json`), 'utf8'));
      const rotulos: Record<string, string> = d.jobs?.statuses ?? {};
      const faltando = valores.filter((v) => typeof rotulos[v] !== 'string' || rotulos[v].trim() === '');
      expect(faltando, `${loc} sem rotulo para: ${faltando.join(', ')}`).toEqual([]);
    }
  });
});