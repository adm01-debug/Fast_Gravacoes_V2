-- Volta da 20261231250000 (AT.46b): abc_settings nao existia antes desta
-- migration (a tabela foi criada por ela). Remove a tabela e suas policies.
BEGIN;

DO $guarda$
DECLARE
  v_fator numeric;
  v_mexida boolean;
BEGIN
  IF to_regclass('public.abc_settings') IS NULL THEN
    RETURN;
  END IF;

  SELECT labor_hours_factor,
         (updated_by IS NOT NULL OR updated_at > now())
    INTO v_fator, v_mexida
    FROM public.abc_settings
   ORDER BY id
   LIMIT 1;

  IF v_fator IS NOT NULL AND (v_fator <> 1.20 OR coalesce(v_mexida, false)) THEN
    RAISE EXCEPTION
      'desfazer recusado: abc_settings tem fator ajustado (%) ou linha editada. Nada foi apagado.', v_fator
      USING HINT = 'exporte SELECT * FROM public.abc_settings antes de decidir';
  END IF;
END
$guarda$;

DROP POLICY IF EXISTS "Coordination can change abc settings" ON public.abc_settings;
DROP POLICY IF EXISTS "Authenticated users can view abc settings" ON public.abc_settings;
DROP TABLE IF EXISTS public.abc_settings;

COMMIT;
