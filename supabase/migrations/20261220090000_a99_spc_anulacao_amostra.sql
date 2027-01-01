-- A.9.9: "Anular amostra" no SPC nao anulava nada. useSPC.ts fazia DELETE em
-- spc_measurements, mas a tabela so tem policies de SELECT (leitura por papel
-- ativo) e INSERT (operador dono/coordenacao) — o DELETE barrado pela RLS volta
-- do PostgREST com 0 linhas e sem erro, e a tela anunciava "Amostra anulada"
-- com o ponto ainda no grafico.
--
-- A amostra nao pode sumir: e registro de qualidade. Anular = marcar a linha.
ALTER TABLE public.spc_measurements
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS voided_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS void_reason TEXT;

COMMENT ON COLUMN public.spc_measurements.voided_at IS
  'Quando a amostra foi anulada (A.9.9). NULL = amostra valida.';
COMMENT ON COLUMN public.spc_measurements.void_reason IS
  'Motivo informado na anulacao. O rastro completo fica em spc_alerts (alert_type measurement_voided).';

CREATE INDEX IF NOT EXISTS idx_spc_measurements_ativas
  ON public.spc_measurements (parameter_id, measured_at)
  WHERE voided_at IS NULL;

-- Anular e escrita restrita: quem lançou a amostra, coordenacao, gerencia ou
-- admin. Mesmo recorte da policy de INSERT (20261204100000:338), para o
-- operador poder desfazer o proprio lancamento errado.
DROP POLICY IF EXISTS "Autores anulam amostras SPC" ON public.spc_measurements;
CREATE POLICY "Autores anulam amostras SPC"
  ON public.spc_measurements AS PERMISSIVE FOR UPDATE TO authenticated
  USING (
    voided_at IS NULL
    AND (
      operator_id = (SELECT auth.uid())
      OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
      OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
      OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
    )
  )
  WITH CHECK (
    voided_at IS NOT NULL
    AND voided_by = (SELECT auth.uid())
  );

-- Leitura continua a mesma (policy de SELECT por papel ativo ja existente).
-- Anular e' so marcar a linha: UPDATE fica restrito as colunas de anulacao.
-- O UPDATE na tabela inteira permitiria ao autor reescrever a medicao original
-- (valor, parametro, data, operator_id) na mesma chamada que anula.
REVOKE UPDATE ON public.spc_measurements FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.spc_measurements TO authenticated;
GRANT UPDATE (voided_at, voided_by, void_reason) ON public.spc_measurements TO authenticated;
