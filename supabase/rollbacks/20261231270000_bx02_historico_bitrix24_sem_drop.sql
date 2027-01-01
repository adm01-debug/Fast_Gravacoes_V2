-- Volta da 20261231270000. Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Desfaz SO o fechamento de acesso: as tabelas e linhas nunca sairam.
--
-- O QUE A PRODUCAO TEM (lido em 2026-12-31 via relacl, projeto uoujzvpecohinketylud):
--   anon:           SELECT, REFERENCES, TRIGGER, MAINTAIN (leitura de visitante sem login!)
--   authenticated:  SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER, MAINTAIN
--   PUBLIC:         NENHUM privilegio (nao ha entrada de PUBLIC no relacl)
--   servico:        service_role e postgres ficam com os privilegios de sempre.
--
-- DECISAO DE PROPOSITO (recados 11256 e 11277): em producao anon tem leitura nas 4 tabelas
-- bitrix24_* (uma delas, bitrix24_oauth_tokens, e de autorizacao de acesso). O desfazer nao
-- devolve esse acesso de visitante: anon fica SEM privilegio (nem SELECT). Se um dia for
-- preciso reabrir leitura publica, sera decisao explicita do dono com migration propria.
-- authenticated recebe exatamente o que tem hoje (inclusive escrita), e PUBLIC nao recebe nada.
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
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.%I TO authenticated', t);
      EXECUTE format('COMMENT ON TABLE public.%I IS NULL', t);
    END IF;
  END LOOP;
END;
$$;
