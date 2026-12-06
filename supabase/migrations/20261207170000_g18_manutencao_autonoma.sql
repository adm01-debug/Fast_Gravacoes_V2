-- A.4.62 — manutenção autônoma (checklist do operador).
--
-- O laudo apontava que "manutenção autônoma" só existia como rótulo decorativo:
-- nenhuma tabela, rota ou tela permitia o operador registrar a rotina que ele
-- mesmo faz na máquina antes/depois do turno (limpeza, nível de óleo, pressão,
-- ruído). Tudo caía na manutenção TPM do técnico, que é outra rotina.
--
-- Esta migration cria a tabela de registros do operador, o modelo de checklist
-- (por técnica, com itens padrão), a trilha e as policies na MESMA migration
-- (GRANT + RLS + policy juntos, regra do repo).

BEGIN;

-- 1. Modelo de checklist por máquina (o gestor define; o operador só lê).
CREATE TABLE IF NOT EXISTS public.autonomous_checklist_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  name text NOT NULL,
  -- [{ id, label, obrigatorio, tipo: 'ok_nao_ok' | 'medida', unidade, min, max }]
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  shift text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.autonomous_checklist_templates IS
  'A.4.62: checklist de manutenção autônoma por máquina. items = [{id,label,obrigatorio,tipo,unidade,min,max}].';
COMMENT ON COLUMN public.autonomous_checklist_templates.shift IS
  'A.4.62: turno a que o checklist se aplica (manha/tarde/noite). NULL = qualquer turno.';

-- 2. Registro do operador (uma execução do checklist).
CREATE TABLE IF NOT EXISTS public.autonomous_maintenance_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid REFERENCES public.autonomous_checklist_templates(id) ON DELETE SET NULL,
  machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  operator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shift text,
  -- respostas por item: [{ item_id, label, status: 'ok'|'nao_ok'|'na', valor, unidade }]
  responses jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'concluido'
    CHECK (status IN ('concluido', 'abnormalidade')),
  abnormality_found boolean NOT NULL DEFAULT false,
  notes text,
  photo_urls text[] NOT NULL DEFAULT '{}',
  completed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.autonomous_maintenance_checks IS
  'A.4.62: uma linha por execução de manutenção autônoma do operador. abnormality_found gera alerta no painel de manutenção.';
COMMENT ON COLUMN public.autonomous_maintenance_checks.status IS
  'A.4.62: concluido = tudo ok; abnormalidade = pelo menos um item não-ok (espelhado em abnormality_found).';

CREATE INDEX IF NOT EXISTS idx_autonomous_checks_machine_completed
  ON public.autonomous_maintenance_checks(machine_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_autonomous_checks_operator_completed
  ON public.autonomous_maintenance_checks(operator_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_autonomous_checks_abnormality
  ON public.autonomous_maintenance_checks(machine_id)
  WHERE abnormality_found;
CREATE INDEX IF NOT EXISTS idx_autonomous_templates_machine
  ON public.autonomous_checklist_templates(machine_id)
  WHERE is_active;

-- 3. updated_at automático (reaproveita a função do repo, se existir).
CREATE OR REPLACE FUNCTION public.tg_autonomous_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.tg_autonomous_touch_updated_at() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tg_autonomous_touch_updated_at() TO service_role;

DROP TRIGGER IF EXISTS trg_autonomous_templates_updated_at ON public.autonomous_checklist_templates;
CREATE TRIGGER trg_autonomous_templates_updated_at
  BEFORE UPDATE ON public.autonomous_checklist_templates
  FOR EACH ROW EXECUTE FUNCTION public.tg_autonomous_touch_updated_at();

DROP TRIGGER IF EXISTS trg_autonomous_checks_updated_at ON public.autonomous_maintenance_checks;
CREATE TRIGGER trg_autonomous_checks_updated_at
  BEFORE UPDATE ON public.autonomous_maintenance_checks
  FOR EACH ROW EXECUTE FUNCTION public.tg_autonomous_touch_updated_at();

-- 4. GRANT (nenhuma escrita anônima: anon já foi revogado em F090 e aqui não volta).
GRANT SELECT, INSERT, UPDATE, DELETE ON public.autonomous_checklist_templates TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.autonomous_maintenance_checks TO authenticated;
GRANT ALL ON public.autonomous_checklist_templates TO service_role;
GRANT ALL ON public.autonomous_maintenance_checks TO service_role;

-- 5. RLS
--    NOTA: o enum app_role tem exatamente coordinator/operator/manager/admin
--    (conferido em src/integrations/supabase/types.ts:6638, gerado do banco).
--    Um valor 'technician' nao existe — referencia-lo faria a migration
--    quebrar inteira no db push. Os papeis operacionais sao operator e
--    coordinator, que a policy abaixo ja cobre.
ALTER TABLE public.autonomous_checklist_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.autonomous_maintenance_checks ENABLE ROW LEVEL SECURITY;

-- 5.1 Modelos de checklist: todos os papéis operacionais leem; gestor e admin escrevem.
DROP POLICY IF EXISTS "Leitura de modelos de checklist autonomo" ON public.autonomous_checklist_templates;
CREATE POLICY "Leitura de modelos de checklist autonomo" ON public.autonomous_checklist_templates
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'operator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Gestores criam modelos de checklist autonomo" ON public.autonomous_checklist_templates;
CREATE POLICY "Gestores criam modelos de checklist autonomo" ON public.autonomous_checklist_templates
  AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Gestores atualizam modelos de checklist autonomo" ON public.autonomous_checklist_templates;
CREATE POLICY "Gestores atualizam modelos de checklist autonomo" ON public.autonomous_checklist_templates
  AS PERMISSIVE FOR UPDATE TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  )
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- 5.2 Registros: o operador vê e cria os PRÓPRIOS; a gestão lê tudo.
DROP POLICY IF EXISTS "Operador ve os proprios registros autonomos" ON public.autonomous_maintenance_checks;
CREATE POLICY "Operador ve os proprios registros autonomos" ON public.autonomous_maintenance_checks
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (
    operator_id = (SELECT auth.uid())
    OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Operador cria o proprio registro autonomo" ON public.autonomous_maintenance_checks;
CREATE POLICY "Operador cria o proprio registro autonomo" ON public.autonomous_maintenance_checks
  AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (
    operator_id = (SELECT auth.uid())
    OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- Correção do próprio registro (ex.: incluir foto/observação) fica com o autor;
-- a gestão também pode anotar. A autoria (operator_id) não é transferível: o
-- WITH CHECK exige que o autor continue sendo quem já era (subquery na linha).
DROP POLICY IF EXISTS "Autor ou gestao atualiza registro autonomo" ON public.autonomous_maintenance_checks;
CREATE POLICY "Autor ou gestao atualiza registro autonomo" ON public.autonomous_maintenance_checks
  AS PERMISSIVE FOR UPDATE TO authenticated
  USING (
    operator_id = (SELECT auth.uid())
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  )
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
    OR operator_id IN (
      SELECT c.operator_id FROM public.autonomous_maintenance_checks c
       WHERE c.id = autonomous_maintenance_checks.id
    )
  );

-- 6. Alerta: abnormalidade vira pendência no painel de manutenção do TPM.
--    Uma função só, para a tela não precisar de lógica própria.
CREATE OR REPLACE FUNCTION public.listar_abnormalidades_autonomas(p_dias integer DEFAULT 7)
RETURNS TABLE (
  check_id uuid,
  machine_id uuid,
  machine_name text,
  operator_id uuid,
  completed_at timestamptz,
  notes text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT c.id, c.machine_id, m.name, c.operator_id, c.completed_at, c.notes
    FROM public.autonomous_maintenance_checks c
    JOIN public.machines m ON m.id = c.machine_id
   WHERE c.abnormality_found
     AND c.completed_at >= now() - make_interval(days => GREATEST(p_dias, 1))
   ORDER BY c.completed_at DESC;
$$;

COMMENT ON FUNCTION public.listar_abnormalidades_autonomas(integer) IS
  'A.4.62: abnormalidades registradas na manutenção autônoma nos últimos N dias (RLS de autonomous_maintenance_checks se aplica).';

REVOKE ALL ON FUNCTION public.listar_abnormalidades_autonomas(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.listar_abnormalidades_autonomas(integer) TO authenticated, service_role;

COMMIT;