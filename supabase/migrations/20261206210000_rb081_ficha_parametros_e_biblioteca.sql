-- RB-081 — ficha tecnica com parametros estruturados, ligada a OS e a biblioteca
-- de producao do Fast (DD-37, aprovada pelo dono em 06/12/2026).
--
-- Antes: a ficha (`technical_sheets`) so tinha tinta, ferramental e regulagem
-- em texto livre (`ink_specifications`, `tooling_specifications`,
-- `machine_settings` jsonb) e nao se ligava a OS — `jobs` nao tinha
-- `technical_sheet_id`; a tela da OS adivinhava a ficha por tecnica + categoria
-- (src/components/jobs/JobInstructionsTab.tsx:32-36). A SPA 1958 do Bitrix
-- ("Ficha | Tecnica | Gravacao") tinha 17 campos de lista.
--
-- Esta migration reaproveita `technical_sheets` (nao cria outra ficha) e:
--   1. cria a biblioteca de tintas (`production_inks`: tipo entre os 9 da SPA
--      1958, marca, linha/cor) e a de configuracoes de maquina
--      (`machine_setting_profiles`: laser — potencia, velocidade, frequencia,
--      passes, foco — e o arquivo de configuracao);
--   2. acrescenta a ficha a chave do produto no Promo Gifts (a ficha e por
--      produto x tecnica; nula = ficha-mae da categoria), os parametros de
--      serigrafia (tela/fios, rodo tipo/tamanho/shore/acabamento, demaos,
--      esteira UV velocidade/temperatura, flash cure) e os vinculos com a
--      biblioteca;
--   3. liga a OS a ficha (`jobs.technical_sheet_id`), com trava de tecnica.
--
-- Formulas de cor (Pantone x tinta) ficam para o cartao da O.S./registro de
-- producao: dependem da cor do cliente, nao da ficha.

-- ---------------------------------------------------------------------------
-- 1. Biblioteca de tintas
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.production_inks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ink_type text NOT NULL CHECK (ink_type IN (
    'vinilica_brilhante', 'vinilica_fosca', 'vinilica_metalica', 'epoxi', 'uv',
    'hidrocolor', 'plastisol', 'plasicolor', 'colorpaper'
  )),
  brand text NOT NULL CHECK (char_length(btrim(brand)) BETWEEN 1 AND 80),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.production_inks IS
  'Biblioteca de tintas do Fast (DD-37). A ficha tecnica aponta para uma tinta daqui.';
COMMENT ON COLUMN public.production_inks.ink_type IS
  'Os 9 tipos da SPA 1958 do Bitrix (UF_CRM_378_1759843441403).';

CREATE INDEX IF NOT EXISTS idx_production_inks_created_by ON public.production_inks (created_by);

-- ---------------------------------------------------------------------------
-- 2. Biblioteca de configuracoes de maquina
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.machine_setting_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  technique_id text NOT NULL REFERENCES public.techniques(id),
  machine_id uuid REFERENCES public.machines(id) ON DELETE SET NULL,
  laser_power_percent numeric(5,2) CHECK (laser_power_percent > 0 AND laser_power_percent <= 100),
  laser_speed_mm_s numeric(8,2) CHECK (laser_speed_mm_s > 0),
  laser_frequency_khz numeric(7,2) CHECK (laser_frequency_khz > 0),
  laser_passes smallint CHECK (laser_passes BETWEEN 1 AND 50),
  laser_focus_offset_mm numeric(6,2) CHECK (laser_focus_offset_mm BETWEEN -50 AND 50),
  config_file_ref text CHECK (config_file_ref IS NULL OR char_length(config_file_ref) <= 300),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.machine_setting_profiles IS
  'Biblioteca de configuracoes de maquina do Fast (DD-37): perfil de laser e arquivo de configuracao.';
COMMENT ON COLUMN public.machine_setting_profiles.config_file_ref IS
  'Nome/caminho do arquivo de configuracao carregado na maquina (ex.: .ezd).';

CREATE INDEX IF NOT EXISTS idx_machine_setting_profiles_technique_id ON public.machine_setting_profiles (technique_id);
CREATE INDEX IF NOT EXISTS idx_machine_setting_profiles_machine_id ON public.machine_setting_profiles (machine_id);
CREATE INDEX IF NOT EXISTS idx_machine_setting_profiles_created_by ON public.machine_setting_profiles (created_by);

-- updated_at e RLS das duas bibliotecas (mesmo modelo de materials/technical_sheets:
-- todo papel ativo le; so coordenador grava; sem DELETE — desativar e is_active).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['production_inks', 'machine_setting_profiles'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS update_%1$s_updated_at ON public.%1$I', t);
    EXECUTE format(
      'CREATE TRIGGER update_%1$s_updated_at BEFORE UPDATE ON public.%1$I
         FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()', t);

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);

    EXECUTE format('DROP POLICY IF EXISTS "Active roles can view %1$s" ON public.%1$I', t);
    EXECUTE format(
      'CREATE POLICY "Active roles can view %1$s" ON public.%1$I
         FOR SELECT TO authenticated USING (public.has_any_active_role())', t);

    EXECUTE format('DROP POLICY IF EXISTS "Coordinators can insert %1$s" ON public.%1$I', t);
    EXECUTE format(
      'CREATE POLICY "Coordinators can insert %1$s" ON public.%1$I
         FOR INSERT TO authenticated
         WITH CHECK (app_private.has_role((SELECT auth.uid()), ''coordinator''::public.app_role))', t);

    EXECUTE format('DROP POLICY IF EXISTS "Coordinators can update %1$s" ON public.%1$I', t);
    EXECUTE format(
      'CREATE POLICY "Coordinators can update %1$s" ON public.%1$I
         FOR UPDATE TO authenticated
         USING (app_private.has_role((SELECT auth.uid()), ''coordinator''::public.app_role))
         WITH CHECK (app_private.has_role((SELECT auth.uid()), ''coordinator''::public.app_role))', t);
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- 3. Parametros estruturados na ficha (colunas novas; RLS da tabela ja existe)
-- ---------------------------------------------------------------------------
ALTER TABLE public.technical_sheets
  ADD COLUMN IF NOT EXISTS gifts_product_id text
    CHECK (gifts_product_id IS NULL OR char_length(btrim(gifts_product_id)) BETWEEN 1 AND 64),
  ADD COLUMN IF NOT EXISTS ink_id uuid REFERENCES public.production_inks(id),
  ADD COLUMN IF NOT EXISTS machine_setting_profile_id uuid REFERENCES public.machine_setting_profiles(id),
  ADD COLUMN IF NOT EXISTS screen_size text
    CHECK (screen_size IS NULL OR screen_size ~ '^[0-9]{1,3}x[0-9]{1,3}$'),
  ADD COLUMN IF NOT EXISTS screen_mesh_count smallint
    CHECK (screen_mesh_count IS NULL OR screen_mesh_count BETWEEN 10 AND 200),
  ADD COLUMN IF NOT EXISTS squeegee_type text
    CHECK (squeegee_type IS NULL OR squeegee_type IN ('madeira', 'aluminio')),
  ADD COLUMN IF NOT EXISTS squeegee_length_cm numeric(5,1)
    CHECK (squeegee_length_cm IS NULL OR (squeegee_length_cm > 0 AND squeegee_length_cm <= 200)),
  ADD COLUMN IF NOT EXISTS squeegee_shore smallint
    CHECK (squeegee_shore IS NULL OR squeegee_shore BETWEEN 40 AND 100),
  ADD COLUMN IF NOT EXISTS squeegee_edge text
    CHECK (squeegee_edge IS NULL OR squeegee_edge IN ('reto', 'chanfrado')),
  ADD COLUMN IF NOT EXISTS coats smallint
    CHECK (coats IS NULL OR coats BETWEEN 1 AND 10),
  ADD COLUMN IF NOT EXISTS uv_conveyor_speed_level smallint
    CHECK (uv_conveyor_speed_level IS NULL OR uv_conveyor_speed_level BETWEEN 1 AND 10),
  ADD COLUMN IF NOT EXISTS uv_conveyor_temperature_c numeric(5,1)
    CHECK (uv_conveyor_temperature_c IS NULL OR uv_conveyor_temperature_c BETWEEN 0 AND 300),
  ADD COLUMN IF NOT EXISTS flash_cure_temperature_c numeric(5,1)
    CHECK (flash_cure_temperature_c IS NULL OR flash_cure_temperature_c BETWEEN 0 AND 300);

COMMENT ON COLUMN public.technical_sheets.gifts_product_id IS
  'Produto no Promo Gifts V4 (ficha por produto x tecnica). Nulo = ficha-mae da categoria.';
COMMENT ON COLUMN public.technical_sheets.screen_size IS 'Tamanho da tela em cm, ex.: 20x30.';
COMMENT ON COLUMN public.technical_sheets.screen_mesh_count IS 'Fios por cm da tela (ex.: 55, 75).';
COMMENT ON COLUMN public.technical_sheets.squeegee_shore IS 'Dureza do rodo em Shore A (60 laranja, 70 amarelo, 80 azul).';
COMMENT ON COLUMN public.technical_sheets.uv_conveyor_speed_level IS 'Velocidade da esteira UV (nivel do painel: 1, 2, 3...).';

CREATE INDEX IF NOT EXISTS idx_technical_sheets_ink_id ON public.technical_sheets (ink_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheets_machine_setting_profile_id
  ON public.technical_sheets (machine_setting_profile_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheets_gifts_product_technique
  ON public.technical_sheets (gifts_product_id, technique_id)
  WHERE gifts_product_id IS NOT NULL;

-- Mudar parametro de producao e mudar a ficha: sobe a versao, como ja acontecia
-- com tinta/ferramental em texto. Corpo vigente copiado do banco
-- (docs/contexto/supabase/functions/public/increment_technical_sheet_version__12ae32cb1ec02d01.sql)
-- com as colunas novas acrescentadas.
CREATE OR REPLACE FUNCTION public.increment_technical_sheet_version()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF (
    OLD.title IS DISTINCT FROM NEW.title OR
    OLD.machine_settings IS DISTINCT FROM NEW.machine_settings OR
    OLD.settings_ranges IS DISTINCT FROM NEW.settings_ranges OR
    OLD.ink_specifications IS DISTINCT FROM NEW.ink_specifications OR
    OLD.tooling_specifications IS DISTINCT FROM NEW.tooling_specifications OR
    OLD.gap_specifications IS DISTINCT FROM NEW.gap_specifications OR
    OLD.challenges_notes IS DISTINCT FROM NEW.challenges_notes OR
    OLD.failure_scenarios IS DISTINCT FROM NEW.failure_scenarios OR
    OLD.quality_requirements IS DISTINCT FROM NEW.quality_requirements OR
    OLD.gifts_product_id IS DISTINCT FROM NEW.gifts_product_id OR
    OLD.ink_id IS DISTINCT FROM NEW.ink_id OR
    OLD.machine_setting_profile_id IS DISTINCT FROM NEW.machine_setting_profile_id OR
    OLD.screen_size IS DISTINCT FROM NEW.screen_size OR
    OLD.screen_mesh_count IS DISTINCT FROM NEW.screen_mesh_count OR
    OLD.squeegee_type IS DISTINCT FROM NEW.squeegee_type OR
    OLD.squeegee_length_cm IS DISTINCT FROM NEW.squeegee_length_cm OR
    OLD.squeegee_shore IS DISTINCT FROM NEW.squeegee_shore OR
    OLD.squeegee_edge IS DISTINCT FROM NEW.squeegee_edge OR
    OLD.coats IS DISTINCT FROM NEW.coats OR
    OLD.uv_conveyor_speed_level IS DISTINCT FROM NEW.uv_conveyor_speed_level OR
    OLD.uv_conveyor_temperature_c IS DISTINCT FROM NEW.uv_conveyor_temperature_c OR
    OLD.flash_cure_temperature_c IS DISTINCT FROM NEW.flash_cure_temperature_c
  ) THEN
    NEW.version = OLD.version + 1;
    NEW.updated_at = now();
  END IF;
  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 4. OS ligada a ficha
-- ---------------------------------------------------------------------------
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS technical_sheet_id uuid
    REFERENCES public.technical_sheets(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.jobs.technical_sheet_id IS
  'Ficha tecnica usada na OS (RB-081). Tem de ser da mesma tecnica da OS.';

CREATE INDEX IF NOT EXISTS idx_jobs_technical_sheet_id ON public.jobs (technical_sheet_id);

-- archive_jobs copia a OS por nome de coluna (jsonb_populate_record); sem a
-- coluna aqui, a OS arquivada perderia qual ficha usou. Sem FK: e historico.
ALTER TABLE public.archived_jobs ADD COLUMN IF NOT EXISTS technical_sheet_id uuid;
COMMENT ON COLUMN public.archived_jobs.technical_sheet_id IS
  'Ficha tecnica que a OS usou (copia de jobs.technical_sheet_id no arquivamento).';

-- Trava: a ficha ligada e da tecnica da OS e esta ativa. Trocar a tecnica da OS
-- desliga a ficha antiga (ela deixa de valer), em vez de barrar a edicao.
-- SECURITY DEFINER so para ler tecnica/ativo da ficha mesmo quando a RLS do
-- operador esconde ficha em rascunho; nao devolve dado e nao e chamavel por RPC
-- (funcao de gatilho, EXECUTE revogado). A autorizacao da escrita continua nas
-- policies de UPDATE/INSERT de jobs.
CREATE OR REPLACE FUNCTION public.validate_job_technical_sheet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_technique text;
  v_active boolean;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.technique_id IS DISTINCT FROM OLD.technique_id
     AND NEW.technical_sheet_id IS NOT DISTINCT FROM OLD.technical_sheet_id THEN
    NEW.technical_sheet_id := NULL;
  END IF;

  IF NEW.technical_sheet_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT ts.technique_id, ts.is_active
    INTO v_technique, v_active
    FROM public.technical_sheets ts
   WHERE ts.id = NEW.technical_sheet_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ficha técnica não encontrada.' USING ERRCODE = '23503';
  END IF;

  IF v_technique IS DISTINCT FROM NEW.technique_id THEN
    RAISE EXCEPTION 'A ficha técnica é de outra técnica (%), não da técnica da OS (%).',
      v_technique, NEW.technique_id
      USING ERRCODE = '23514';
  END IF;

  IF NOT v_active
     AND (TG_OP = 'INSERT' OR NEW.technical_sheet_id IS DISTINCT FROM OLD.technical_sheet_id) THEN
    RAISE EXCEPTION 'A ficha técnica está desativada e não pode ser ligada à OS.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.validate_job_technical_sheet() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_validate_job_technical_sheet ON public.jobs;
CREATE TRIGGER trg_validate_job_technical_sheet
  BEFORE INSERT OR UPDATE OF technical_sheet_id, technique_id ON public.jobs
  FOR EACH ROW EXECUTE FUNCTION public.validate_job_technical_sheet();
