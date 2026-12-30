import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  conferir,
  tabelasAssinadas,
  tabelasPublicadasPorMigrations,
  ISENTAS,
} from './check-realtime-publication.mjs';

describe('check-realtime-publication (etapa 298)', () => {
  it('acha as tabelas que o app assina de verdade', () => {
    const assinadas = tabelasAssinadas();
    assert.ok(assinadas.length > 0, 'nenhuma tabela encontrada: o regex perdeu o padrao');
    assert.ok(assinadas.includes('security_events'));
    assert.ok(!assinadas.some((t) => t.includes('test')), 'testes nao deveriam entrar');
  });

  it('passa quando todas as assinaturas estao publicadas', () => {
    const assinadas = ['profiles', 'security_events'];
    assert.deepEqual(conferir(assinadas, ['profiles', 'security_events'], new Map()), []);
  });

  it('reprova assinatura sem publicacao (a falha de 26 de 27 mortas)', () => {
    const problemas = conferir(['profiles', 'daily_summaries'], ['profiles'], new Map());
    assert.equal(problemas.length, 1);
    assert.match(problemas[0], /daily_summaries/);
    assert.match(problemas[0], /nunca entrega evento/);
  });

  it('respeita a lista de isencas', () => {
    const isentas = new Map([['eventos_alta_frequencia', 'volume de UPDATE em massa']]);
    assert.deepEqual(conferir(['eventos_alta_frequencia'], ['profiles'], isentas), []);
  });

  it('reprova isencao que virou publicacao, para a lista nao virar deposito', () => {
    const isentas = new Map([['eventos_alta_frequencia', 'volume de UPDATE em massa']]);
    const problemas = conferir(['profiles'], ['profiles', 'eventos_alta_frequencia'], isentas);
    assert.equal(problemas.length, 1);
    assert.match(problemas[0], /eventos_alta_frequencia.*isenta/);
  });

  it('a lista de isencas diz por que cada tabela esta fora', () => {
    for (const [tabela, motivo] of ISENTAS) {
      assert.ok(motivo && motivo.length > 10, `${tabela} sem motivo registrado`);
    }
  });

  it('toda assinatura do codigo esta publicada por alguma migration', () => {
    const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
    const publicadas = tabelasPublicadasPorMigrations(raiz);

    // A etapa 041 republicou ~24 tabelas; se a leitura regredir, o gate diria
    // "ok" sem lista nenhuma.
    assert.ok(publicadas.length >= 20, `lista de publicadas suspeita: ${publicadas.length}`);
    assert.deepEqual(conferir(tabelasAssinadas(raiz), publicadas), []);
  });
});