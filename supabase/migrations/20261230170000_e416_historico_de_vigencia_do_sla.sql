-- E416: historico de vigencia dos tempos por tecnica/cliente.
--
-- packaging_sla_overrides guarda so o valor de agora. Quando o coordenador muda
-- um prazo, o valor anterior sumia e ninguem conseguia dizer por que uma tarefa
-- antiga estourou um SLA que hoje nao existe mais. Regra do E416:
-- "todos editaveis em tela, com vigencia e historico".
--
-- Cada alteracao (insert/update/delete) grava uma foto ANTES e uma foto DEPOIS,
-- com autor e hora. O gatilho e SECURITY DEFINER porque quem edita a tela e
-- coordinator/manager e o historico nao pode depender de GRANT de escrita.

CREATE TABLE IF NOT EXISTS public.packaging_sla_override_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- sem FK: o historico tem de sobreviver a exclusao do override, senao apagar
  -- um prazo apagaria a prova de que ele existiu (achado no ensaio).
  override_id UUID NOT NULL,
  operacao TEXT NOT NULL CHECK (operacao IN ('criacao', 'alteracao', 'desativacao', 'remocao')),
  antes JSONB NULL,
  depois JSONB NULL,
  alterado_por UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS packaging_sla_override_history_override_idx
  ON public.packaging_sla_override_history (override_id, alterado_em DESC);
CREATE INDEX IF NOT EXISTS packaging_sla_override_history_data_idx
  ON public.packaging_sla_override_history (alterado_em DESC);

GRANT SELECT ON public.packaging_sla_override_history TO authenticated;
GRANT ALL ON public.packaging_sla_override_history TO service_role;

ALTER TABLE public.packaging_sla_override_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "packaging_sla_override_history_select_active" ON public.packaging_sla_override_history;
CREATE POLICY "packaging_sla_override_history_select_active"
  ON public.packaging_sla_override_history FOR SELECT TO authenticated
  USING ((SELECT public.has_any_active_role()));

CREATE OR REPLACE FUNCTION public.tg_packaging_sla_override_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_antes   jsonb;
  v_depois  jsonb;
  v_op      text;
  v_id      uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_antes := to_jsonb(OLD);
    v_depois := NULL;
    v_op := 'remocao';
    v_id := OLD.id;
  ELSIF TG_OP = 'INSERT' THEN
    v_antes := NULL;
    v_depois := to_jsonb(NEW);
    v_op := 'criacao';
    v_id := NEW.id;
  ELSE
    v_antes := to_jsonb(OLD);
    v_depois := to_jsonb(NEW);
    -- is_active falso = parar de valer; o resto e alteracao de prazo.
    IF OLD.is_active AND NOT NEW.is_active THEN
      v_op := 'desativacao';
    ELSE
      v_op := 'alteracao';
    END IF;
    v_id := NEW.id;
    -- update que nao muda nada de negocio (ex.: so o updated_at) nao vira linha
    IF (v_antes - 'updated_at') = (v_depois - 'updated_at') THEN
      RETURN NULL;
    END IF;
  END IF;

  INSERT INTO public.packaging_sla_override_history
    (override_id, operacao, antes, depois, alterado_por)
  VALUES
    (v_id, v_op, v_antes, v_depois, auth.uid());

  RETURN NULL;
END;
$fn$;

REVOKE ALL ON FUNCTION public.tg_packaging_sla_override_history() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.tg_packaging_sla_override_history() FROM anon, authenticated;

DROP TRIGGER IF EXISTS trg_packaging_sla_override_history ON public.packaging_sla_overrides;
CREATE TRIGGER trg_packaging_sla_override_history
  AFTER INSERT OR UPDATE OR DELETE ON public.packaging_sla_overrides
  FOR EACH ROW EXECUTE FUNCTION public.tg_packaging_sla_override_history();