-- Desfaz 20261231250000_at46b_fator_de_mao_de_obra.
--
-- APAGA a tabela abc_settings, com o fator combinado com a equipe. Por isso o
-- arquivo RECUSA quando ha alguma coisa a perder:
--   * o fator gravado difere do padrao 1.20 (alguem ajustou);
--   * alguem editou a linha depois da criacao (updated_at/updated_by).
-- Nada e apagado nesse caso. Para seguir mesmo assim, exporte antes:
--   SELECT * FROM public.abc_settings;
-- Enquanto a tabela nao existir, o codigo volta ao fator fixo 1.2.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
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

DROP TABLE IF EXISTS public.abc_settings;

COMMIT;
