-- A.12.3 (A0738) -- o progresso do checklist da ficha tecnica vivia so no
-- navegador (`localStorage['ficha-tecnica:checklist:<id>']`, TechnicalSheetViewer).
-- Trocar de posto, de tablet ou de navegador zerava o que o operador ja tinha
-- conferido no meio da producao, e ninguem -- nem o coordenador -- conseguia
-- ver "em que pe esta esta ficha".
--
-- O progresso e uma EXECUCAO, nao um atributo da biblioteca: cada operador tem
-- o seu, e o mesmo checklist pode estar em andamento por duas pessoas em
-- maquinas diferentes. Por isso tabela propria (uma linha por ficha+usuario),
-- e nao coluna em `technical_sheets` (que sobrescreveria um pelo outro).
--
-- Sem isso, a tela cai para o navegador (mantido como cache offline), entao a
-- migration nao quebra nada se ainda nao tiver sido aplicada em algum ambiente.

CREATE TABLE IF NOT EXISTS public.technical_sheet_checklist_progress (
  technical_sheet_id uuid NOT NULL REFERENCES public.technical_sheets(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  completed_items text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (technical_sheet_id, user_id)
);

COMMENT ON TABLE public.technical_sheet_checklist_progress IS
  'Progresso do checklist de qualidade da ficha tecnica por usuario (A.12.3).';

ALTER TABLE public.technical_sheet_checklist_progress ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technical_sheet_checklist_progress TO authenticated;

-- Ler: o proprio progresso, ou o de qualquer um quem coordena/gerencia/admin
-- (para acompanhar a execucao na fabrica).
DROP POLICY IF EXISTS "Ver progresso do checklist" ON public.technical_sheet_checklist_progress;
CREATE POLICY "Ver progresso do checklist"
  ON public.technical_sheet_checklist_progress
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'manager'::public.app_role)
    OR public.has_role(auth.uid(), 'coordinator'::public.app_role)
  );

-- Gravar: somente a propria linha (ninguem marca o servico do outro).
DROP POLICY IF EXISTS "Gravar o proprio progresso do checklist" ON public.technical_sheet_checklist_progress;
CREATE POLICY "Gravar o proprio progresso do checklist"
  ON public.technical_sheet_checklist_progress
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP TRIGGER IF EXISTS tr_touch_technical_sheet_checklist_progress ON public.technical_sheet_checklist_progress;
CREATE TRIGGER tr_touch_technical_sheet_checklist_progress
  BEFORE UPDATE ON public.technical_sheet_checklist_progress
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
