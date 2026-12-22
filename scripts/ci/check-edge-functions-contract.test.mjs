import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  conferir,
  funcoesDoOpenapi,
  funcoesDoRegistry,
  functionsComTesteQueImportaIndex,
  functionsSemGuardaServe,
  verificar,
} from './check-edge-functions-contract.mjs';

const OPENAPI = [
  'paths:',
  '  # comentario',
  '  /functions/v1/create-operator:',
  '    post:',
  '      summary: Cria operador',
  '  /functions/v1/webhook-dispatch:',
  '    post:',
  '      summary: Entrega webhooks',
  '',
].join('\n');

const REGISTRY = [
  '## Tabela',
  '',
  '| Function | Gatilho | Versionado onde | Validacao de entrada |',
  '|---|---|---|---|',
  '| create-operator | frontend | src/ | zod |',
  '| webhook-dispatch | db-trigger | migration | propria |',
  '',
  '## Orfas',
  '',
  '| Function | Decisao |',
  '|---|---|',
  '| rate-limit-check | removida |',
  '',
].join('\n');

describe('check-edge-functions-contract (A.24.59/A.24.43)', () => {
  it('extrai os paths do OpenAPI ignorando comentario', () => {
    assert.deepEqual(funcoesDoOpenapi(OPENAPI), ['create-operator', 'webhook-dispatch']);
  });

  it('extrai so a tabela principal do REGISTRY, nao a secao de orfas', () => {
    assert.deepEqual(funcoesDoRegistry(REGISTRY), ['create-operator', 'webhook-dispatch']);
  });

  it('passa quando as tres listas batem', () => {
    assert.deepEqual(
      conferir({
        funcoes: ['create-operator', 'webhook-dispatch'],
        openapi: ['create-operator', 'webhook-dispatch'],
        registry: ['create-operator', 'webhook-dispatch'],
      }),
      [],
    );
  });

  it('reprova function sem path no OpenAPI e sem linha no REGISTRY', () => {
    const problemas = conferir({
      funcoes: ['create-operator', 'nova-function'],
      openapi: ['create-operator'],
      registry: ['create-operator'],
    });
    assert.equal(problemas.length, 2);
    assert.match(problemas[0], /nova-function.*nao tem path/);
    assert.match(problemas[1], /nova-function.*nao tem linha/);
  });

  it('reprova path e linha apontando para function que nao existe', () => {
    const problemas = conferir({
      funcoes: ['create-operator'],
      openapi: ['create-operator', 'fantasma'],
      registry: ['create-operator', 'fantasma'],
    });
    assert.equal(problemas.length, 2);
    assert.match(problemas[0], /fantasma.*nao existe/);
    assert.match(problemas[1], /fantasma.*nao existe/);
  });

  it('o repositorio real esta em dia', () => {
    const { funcoes, openapi, registry, problemas } = verificar();
    assert.ok(funcoes.length >= 30, `so ${funcoes.length} functions encontradas`);
    assert.ok(openapi.length >= 30, `so ${openapi.length} paths no OpenAPI`);
    assert.ok(registry.length >= 30, `so ${registry.length} linhas no REGISTRY`);
    assert.deepEqual(problemas, []);
  });
});

describe('guarda import.meta.main nos testes de edge function (A.22b.39)', () => {
  it('nenhuma function com teste que importa o index sobe servidor fora da guarda', () => {
    const testadas = functionsComTesteQueImportaIndex();
    const semGuarda = functionsSemGuardaServe().filter((nome) => testadas.includes(nome));
    assert.deepEqual(semGuarda, [], `serve() fora da guarda em: ${semGuarda.join(', ')}`);
  });

  it('a lista de functions testadas pelo index inclui as que ja quebraram a suite', () => {
    const testadas = functionsComTesteQueImportaIndex();
    assert.ok(testadas.includes('send-loss-risk-alert'));
    assert.ok(testadas.includes('check-login-lockout'));
  });
});
