#!/usr/bin/env node
/**
 * A.22.32 — verificação automatizada de contraste dos tokens de cor.
 *
 * Lê `src/index.css`, extrai os tokens HSL dos temas claro (`:root`) e escuro
 * (`.dark`) e calcula o contraste WCAG de cada par texto/fundo. Falha (exit 1)
 * quando algum par fica abaixo do mínimo — hoje o mínimo é AA para texto
 * normal (4,5:1), seguindo o que A.18.63/A.18.64 já corrigiram à mão.
 *
 * Uso: node scripts/check-contrast.mjs [--verbose]
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const verbose = process.argv.includes('--verbose');

export const MINIMO = 4.5;

/** Pares que precisam de contraste: [texto, fundo]. */
export const PARES = [
  ['foreground', 'background'],
  ['card-foreground', 'card'],
  ['popover-foreground', 'popover'],
  ['primary-foreground', 'primary'],
  ['secondary-foreground', 'secondary'],
  ['accent-foreground', 'accent'],
  ['muted-foreground', 'muted'],
  ['muted-foreground', 'background'],
  ['destructive-foreground', 'destructive'],
];

/** Extrai `--token: H S% L%` do bloco que começa no seletor informado. */
export function tokensDoBloco(css, seletor) {
  const inicio = css.indexOf(seletor);
  if (inicio < 0) return {};
  const fim = css.indexOf('}', inicio);
  const trecho = css.slice(inicio, fim < 0 ? undefined : fim);
  const tokens = {};
  for (const m of trecho.matchAll(/--([\w-]+):\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/g)) {
    tokens[m[1]] = { h: Number(m[2]), s: Number(m[3]) / 100, l: Number(m[4]) / 100 };
  }
  return tokens;
}

function hslParaRgb({ h, s, l }) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] :
    h < 120 ? [x, c, 0] :
    h < 180 ? [0, c, x] :
    h < 240 ? [0, x, c] :
    h < 300 ? [x, 0, c] :
    [c, 0, x];
  return [r + m, g + m, b + m];
}

function luminancia(cor) {
  const [r, g, b] = hslParaRgb(cor).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste WCAG entre dois tokens HSL. */
export function razaoContraste(texto, fundo) {
  const a = luminancia(texto);
  const b = luminancia(fundo);
  const [maior, menor] = a > b ? [a, b] : [b, a];
  return (maior + 0.05) / (menor + 0.05);
}

/** Mede todos os pares de um bloco e devolve só os que reprovam. */
export function pioresPares(tokens, minimo = MINIMO) {
  const falhas = [];
  for (const [texto, fundo] of PARES) {
    if (!tokens[texto] || !tokens[fundo]) continue;
    const razao = razaoContraste(tokens[texto], tokens[fundo]);
    if (razao < minimo) falhas.push({ texto, fundo, razao });
  }
  return falhas;
}

function principal() {
  const css = readFileSync(path.join(raiz, 'src/index.css'), 'utf8');
  let reprovado = false;
  for (const [tema, seletor] of [['claro', ':root'], ['escuro', '.dark']]) {
    const tokens = tokensDoBloco(css, seletor);
    const falhas = pioresPares(tokens);
    if (verbose) console.log(`tema ${tema}: ${Object.keys(tokens).length} tokens`);
    if (falhas.length === 0) {
      console.log(`✔ tema ${tema}: todos os ${PARES.length} pares >= ${MINIMO}:1`);
      continue;
    }
    reprovado = true;
    for (const f of falhas) {
      console.error(`✖ tema ${tema}: --${f.texto} sobre --${f.fundo} = ${f.razao.toFixed(2)}:1 (minimo ${MINIMO}:1)`);
    }
  }
  process.exit(reprovado ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
