import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { analisarTracker, problemas } from './check-tracker.mjs';

const etapa = (n, marca = ' ') => `- [${marca}] ${String(n).padStart(3, '0')} — etapa ${n} — onda 1`;
const umaEtapa = (n) => `- [x] ${String(n).padStart(3, '0')} — etapa ${n} — onda 1`;

/**
 * Tracker mínimo válido: 300 etapas, uma seção por faixa. `extra` entra numa
 * seção própria no fim, para não alterar a contagem das seções já fechadas.
 */
function trackerLimpo(extra = '') {
  const linhas = [];
  for (let inicio = 1; inicio <= 300; inicio += 100) {
    linhas.push(`## Onda ${inicio} — faixa (100 etapas)`);
    for (let n = inicio; n < inicio + 100; n += 1) linhas.push(etapa(n, 'x'));
  }
  if (extra) linhas.push('## Extra (1 etapa)', extra);
  return linhas.join('\n');
}

describe('portão do tracker', () => {
  it('tracker completo e sem conflito passa', () => {
    assert.deepEqual(problemas(analisarTracker(trackerLimpo())), []);
  });

  it('marcador de conflito de merge reprova, e diz em que linha', () => {
    // O conflito entra numa seção própria para não mexer na contagem das demais.
    const bloqueado = [
      '## Conflito (1 etapa)',
      '<<<<<<< HEAD',
      umaEtapa(1),
      '=======',
      umaEtapa(1),
      '>>>>>>> abc123 (x)',
    ].join('\n');
    const texto = trackerLimpo(bloqueado);
    const achados = problemas(analisarTracker(texto));
    assert.ok(achados.length >= 1, achados.join(' | '));
    assert.match(achados[0], /conflito de merge nas linhas \d+, \d+, \d+/);
  });

  it('a mesma etapa em duas linhas reprova — a contagem passaria a mentir', () => {
    const texto = trackerLimpo(etapa(7, 'x'));
    const achados = problemas(analisarTracker(texto));
    assert.equal(achados.length, 1);
    assert.match(achados[0], /etapa 7 aparece em mais de uma linha/);
  });

  it('etapa que só aponta para a canônica não é tratada como duplicata', () => {
    const texto = trackerLimpo(etapa(7, 'x') + ' — ver a linha canônica na seção de origem');
    assert.deepEqual(problemas(analisarTracker(texto)), []);
  });

  it('etapa faltando reprova — foi assim que a 053 ficou invisível', () => {
    const texto = trackerLimpo()
      .split('\n')
      .filter((l) => !l.startsWith('- [x] 053 '))
      .join('\n');
    const achados = problemas(analisarTracker(texto));
    assert.ok(achados.some((a) => /faltam as etapas 53 /.test(a)), achados.join(' | '));
  });

  it('seção com menos linhas que o cabeçalho declara reprova', () => {
    const texto = '## Onda 9 — quebrada (3 etapas)\n' + etapa(1, 'x') + '\n' + trackerLimpo();
    const achados = problemas(analisarTracker(texto));
    assert.ok(achados.some((a) => /declara 3 etapas.*mas tem 1 linha/.test(a)), achados.join(' | '));
  });
});
