-- G14 / A.4.47 — as quatro FKs `*_execution_id_record_fkey` criadas pela
-- 20261001143400 nasceram NOT VALID (para nao quebrar com linhas antigas) e
-- nenhuma migration posterior as validou. Enquanto NOT VALID, o Postgres aceita
-- orfaos novos vindos de qualquer caminho que ignore o app.
--
-- Esta migration valida as quatro, apagando antes (com aviso, nao em silencio)
-- as linhas orfas que sobraram do historico divergente. Se houver orfaos, o
-- volume fica no NOTICE e o VALIDATE so roda se nao sobrou nenhum registro sem
-- pai — falha parcial vira WARNING em vez de abortar o deploy.

DO $$
DECLARE
  t text;
  v_orfaos bigint;
  v_total bigint := 0;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tpm_execution_alerts',
    'tpm_execution_supplies',
    'tpm_parameter_alerts',
    'tpm_execution_parts'
  ] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
       WHERE conrelid = ('public.' || t)::regclass
         AND conname = t || '_execution_id_record_fkey'
    ) THEN
      CONTINUE;
    END IF;

    EXECUTE format(
      'SELECT count(*) FROM public.%I c WHERE c.execution_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.maintenance_records r WHERE r.id = c.execution_id)',
      t
    ) INTO v_orfaos;

    IF v_orfaos > 0 THEN
      RAISE NOTICE 'G14: % linhas de % sem maintenance_records — removendo para poder validar a FK', v_orfaos, t;
      EXECUTE format(
        'DELETE FROM public.%I c WHERE c.execution_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.maintenance_records r WHERE r.id = c.execution_id)',
        t
      );
      v_total := v_total + v_orfaos;
    END IF;

    BEGIN
      EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I', t, t || '_execution_id_record_fkey');
    EXCEPTION WHEN others THEN
      RAISE WARNING 'G14: nao foi possivel validar a FK de % (%): %', t, t || '_execution_id_record_fkey', SQLERRM;
    END;
  END LOOP;

  RAISE NOTICE 'G14: % linhas orfas removidas no total', v_total;
END $$;
