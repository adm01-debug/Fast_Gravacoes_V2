-- AT.46b: o custo ABC multiplicava as horas de um job por 1,2 fixo no codigo
-- (useABCMutations.ts `driverQuantity = durationHours * 1.2`) para derivar as
-- horas de mao de obra. A auditoria registrou isso em 2026-11-28 como
-- "fator 1,2 magico": a premissa e de negocio, mas nao havia como mudar sem
-- publicar codigo novo. Agora e dado configuravel, com 1.2 como padrao - o
-- comportamento de hoje nao muda.
CREATE TABLE IF NOT EXISTS public.abc_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  labor_hours_factor numeric(4,2) NOT NULL DEFAULT 1.20,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT abc_settings_linha_unica CHECK (id = '00000000-0000-0000-0000-000000000001'::uuid),
  CONSTRAINT abc_settings_fator_valido CHECK (labor_hours_factor > 0 AND labor_hours_factor <= 10)
);

COMMENT ON TABLE public.abc_settings IS
  'AT.46b: parametros do custo ABC. labor_hours_factor converte horas de producao em horas de mao de obra (era 1.2 fixo no codigo).';
COMMENT ON COLUMN public.abc_settings.labor_hours_factor IS
  'Multiplicador das horas de producao para derivar horas de mao de obra. Padrao 1.20.';

-- Linha unica: o custo ABC e um parametro global da fabrica.
INSERT INTO public.abc_settings (id, labor_hours_factor)
VALUES ('00000000-0000-0000-0000-000000000001', 1.20)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.abc_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view abc settings" ON public.abc_settings;
CREATE POLICY "Authenticated users can view abc settings" ON public.abc_settings
  FOR SELECT TO authenticated
  USING (public.has_any_active_role());

DROP POLICY IF EXISTS "Coordination can change abc settings" ON public.abc_settings;
CREATE POLICY "Coordination can change abc settings" ON public.abc_settings
  FOR ALL TO authenticated
  USING (
    public.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR public.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  )
  WITH CHECK (
    public.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR public.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- O Supabase da todas as permissoes por padrao, e a policy de escrita vale para ALL: sem isto a
-- coordenacao conseguia apagar o parametro. Mudar pode, apagar nao.
REVOKE ALL ON public.abc_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.abc_settings TO authenticated;
GRANT ALL ON public.abc_settings TO service_role;
