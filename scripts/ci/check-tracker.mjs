#!/usr/bin/env node
/**
 * Portão do tracker de execução (`docs/qa/05-PROGRESSO.md`).
 *
 * O arquivo já foi commitado com marcador de conflito de merge dentro
 * (`<<<<<<< HEAD` / `=======` / `>>>>>>>`) e com a mesma etapa em duas
 * linhas. Os dois defeitos fazem a contagem mentir: etapas fechadas viram
 * duplicata, e conflito não resolvido esconde linhas do `grep`.
 *
 * Falha quando:
 *   - existe marcador de conflito;
 *   - o mesmo número de etapa aparece em várias linhas (o plano vai de 1 a 300);
 *   - falta número entre 1 e 300;
 *   - o total de linhas marcadas de uma seção não bate com o cabeçalho dela.
 *
 * A única duplicata aceita é uma linha que apenas aponta para a canônica,
 * dizendo "ver a linha canônica" ou "segunda linha da mesma etapa".
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TRACKER_PATH = 'docs/qa/05-PROGRESSO.md';
const MARCADOR = /^(<{7} |={7}$|>{7} )/;
// A legenda do tracker (`docs/qa/05-PROGRESSO.md`) usa `[A]` para etapa com PR
// aberta aguardando o dono: é uma linha real, não uma referência.
const ETAPA = /^- \[[ x~A]\] (\d+) /;
const SECAO = /^## (.+?) \((\d+) etapas?[^)]*\)/;
const APONTA_PARA_CANONICA = /ver a linha can[oô]nica|segunda linha da mesma etapa/;

/** @param {string} texto */
export function lerLinhas(texto) {
  return texto.split(/\r?\n/);
}

/**
 * @param {string} texto
 * @returns {{conflito:number[],duplicadas:object[],faltando:number[],totais:object[]}}
 */
export function analisarTracker(texto) {
  const linhas = lerLinhas(texto);
  const conflito = [];
  /** @type {Map<number,{linha:number,aponta:boolean}[]>} */
  const porNumero = new Map();
  const totais = [];
  let secao = null;

  linhas.forEach((linha, i) => {
    if (MARCADOR.test(linha)) conflito.push(i + 1);

    const sec = SECAO.exec(linha);
    if (sec) {
      secao = { nome: sec[1], declarado: Number(sec[2]), linhas: 0 };
      totais.push(secao);
      return;
    }
    // Qualquer outro `##` fecha a onda: `## Backlog (além das 300)` não casa com
    // SECAO, e sem isto as linhas do backlog passavam a contar na última onda.
    if (/^## /.test(linha)) {
      secao = null;
      return;
    }

    const etapa = ETAPA.exec(linha);
    if (!etapa) return;
    if (secao) secao.linhas += 1;
    const numero = Number(etapa[1]);
    const registro = porNumero.get(numero) ?? [];
    registro.push({ linha: i + 1, aponta: APONTA_PARA_CANONICA.test(linha) });
    porNumero.set(numero, registro);
  });

  const duplicadas = [];
  for (const [numero, ocorrencias] of porNumero) {
    if (ocorrencias.length < 2) continue;
    // Uma linha que aponta para a canônica não é duplicata: é referência.
    const reais = ocorrencias.filter((o) => !o.aponta);
    if (reais.length > 1) duplicadas.push({ numero, linhas: reais.map((o) => o.linha) });
  }

  const faltando = [];
  for (let n = 1; n <= 300; n += 1) if (!porNumero.has(n)) faltando.push(n);

  const totaisErrados = totais
    .filter((t) => t.linhas !== t.declarado)
    .map((t) => ({ secao: t.nome, declarado: t.declarado, encontrado: t.linhas }));

  return { conflito, duplicadas, faltando, totais: totaisErrados };
}

/**
 * @param {ReturnType<typeof analisarTracker>} r
 * @returns {string[]}
 */
export function problemas(r) {
  const saida = [];
  if (r.conflito.length) {
    saida.push(`marcador de conflito de merge nas linhas ${r.conflito.join(', ')} — o tracker foi commitado sem resolver o conflito.`);
  }
  for (const d of r.duplicadas) {
    saida.push(`etapa ${d.numero} aparece em mais de uma linha (${d.linhas.join(', ')}) — a contagem passa a mentir.`);
  }
  if (r.faltando.length) {
    saida.push(`faltam as etapas ${r.faltando.join(', ')} de 1 a 300 — etapa apagada por engano?`);
  }
  for (const t of r.totais) {
    saida.push(`a seção "${t.secao}" declara ${t.declarado} etapas no cabeçalho mas tem ${t.encontrado} linhas.`);
  }
  return saida;
}

/** @param {string[]} args */
export function main(args = []) {
  const caminho = args.find((a) => !a.startsWith('-')) ?? TRACKER_PATH;
  let texto;
  try {
    texto = readFileSync(caminho, 'utf8');
  } catch {
    console.error(`[check-tracker] não encontrei ${caminho} (rode da raiz do repositório).`);
    return 1;
  }
  const erros = problemas(analisarTracker(texto));
  if (erros.length) {
    console.error(`[check-tracker] ${erros.length} problema(s) em ${caminho}:`);
    for (const e of erros) console.error(`  - ${e}`);
    return 1;
  }
  console.log(`[check-tracker] ${caminho} consistente: 300 etapas, uma linha cada, sem conflito.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = main(process.argv.slice(2));
}
