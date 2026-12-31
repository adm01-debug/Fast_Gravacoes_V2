/**
 * Trava a E470 no ponto que ainda citava o Bitrix: o manifesto de embalagem
 * devolvia a constante 'Consultar Bitrix24' como endereco de entrega.
 *
 * A integracao foi descomissionada (BX-01 e BX-02), entao a tela de embalagem
 * mostrava uma instrucao que nao existe mais. A regra da etapa e "endereco real
 * OU vazio": como `jobs` nao guarda endereco e nao ha tabela de clientes com
 * endereco, a funcao devolve NULL.
 *
 * O teste falha se alguem voltar a fixar texto pedindo para consultar o
 * Bitrix24 no manifesto, se a migration perder o NULL, ou se as permissoes
 * forem para PUBLIC/anon no caminho.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const raiz = path.resolve(__dirname, '../..');
const MIGRATION = path.join(
  raiz,
  'supabase/migrations/20261231214000_e470_manifesto_sem_bitrix.sql',
);
const DESFAZER = path.join(
  raiz,
  'supabase/rollbacks/20261231214000_e470_manifesto_volta_ao_bitrix.sql',
);

const migration = readFileSync(MIGRATION, 'utf8');
const desfazer = readFileSync(DESFAZER, 'utf8');
const corpoDoManifesto = (sql: string) => {
  const i = sql.indexOf('CREATE OR REPLACE FUNCTION public.get_packaging_manifest');
  expect(i).toBeGreaterThan(-1);
  return sql.slice(i);
};

describe('E470 ? manifesto de embalagem sem Bitrix24', () => {
  it('a funcao devolve endereco vazio em vez de texto sobre o Bitrix', () => {
    const corpo = corpoDoManifesto(migration);
    expect(corpo).not.toMatch(/Consultar Bitrix24/i);
    expect(corpo).toMatch(/NULL::text/);
  });

  it('mantem o tipo de retorno e nao abre a funcao para visitante', () => {
    expect(migration).toMatch(/shipping_address text/);
    expect(migration).toMatch(/REVOKE ALL ON FUNCTION public\.get_packaging_manifest\(uuid\[\]\) FROM PUBLIC;/);
    expect(migration).toMatch(/GRANT EXECUTE ON FUNCTION public\.get_packaging_manifest\(uuid\[\]\) TO authenticated;/);
    expect(migration).not.toMatch(/GRANT EXECUTE ON FUNCTION public\.get_packaging_manifest\(uuid\[\]\) TO (anon|PUBLIC)/);
  });

  it('a migration e o desfazer rodam dentro de BEGIN/COMMIT', () => {
    for (const sql of [migration, desfazer]) {
      expect(sql).toMatch(/^BEGIN;/m);
      expect(sql).toMatch(/^COMMIT;/m);
    }
  });

  it('o desfazer repoe exatamente o que esta em producao', () => {
    expect(corpoDoManifesto(desfazer)).toMatch(/'Consultar Bitrix24'::text/);
  });
});