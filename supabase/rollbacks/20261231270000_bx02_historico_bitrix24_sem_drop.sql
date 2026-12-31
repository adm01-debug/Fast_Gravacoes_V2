-- Volta da 20261231270000. Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Desfaz SO o fechamento de acesso: as tabelas e linhas nunca sairam.
--
-- O QUE A PRODUCAO TEM (lido em 2026-12-31 via information_schema/relacl, projeto uoujzvpecohinketylud):
--   anon:           SELECT, REFERENCES, TRIGGER, MAINTAIN (sem INSERT/UPDATE/DELETE/TRUNCATE)
--   authenticated:  SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER, MAINTAIN
--   PUBLIC:         NENHUM privilegio (nao ha entrada de PUBLIC no relacl)
--   servico:        service_role e postgres ficam com os privilegios de sempre (nao sao tocados pelo REVOKE).
--
-- LOGICA (recado 11256): devolver exatamente o que ha na producao; se algo la for acesso de
-- visitante, nao devolver e escrever isso no arquivo. Em producao anon tem apenas leitura
-- (SELECT) e os privilegios de DDL/referencia, nao tem escrita. Nao ha PUBLIC. Portanto o
-- desfazer NAO da GRANT ALL a anon nem a PUBLIC: devolve os mesmos privilegios medidos acima.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'bitrix24_sync_history',
    'bitrix24_oauth_states',
    'bitrix24_oauth_tokens',
    'bitrix24_field_mappings'
  ]
  LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated, PUBLIC', t);
      EXECUTE format('GRANT SELECT, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.%I TO anon', t);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.%I TO authenticated', t);
      EXECUTE format('COMMENT ON TABLE public.%I IS NULL', t);
    END IF;
  END LOOP;
END;
$$;
