-- A.8.4 -- a passagem de turno passa a carregar os links de contexto.
--
-- Problema: o operador que sai escrevia "ver OS 4821, cliente pediu pressa" nas
-- observacoes gerais. O que entrava no turno tinha de procurar a OS pelo numero,
-- na mao, sem caminho direto. Os links agora sao colunas de primeira classe e
-- aparecem como atalho no modal da passagem.
--
-- Formato: TEXT[] de caminhos do proprio app ("/jobs/<id>", "/packaging").
-- Sem tabela filha porque o volume e' pequeno (3-5 links por passagem) e a
-- leitura nunca filtra por link individual.

ALTER TABLE public.shift_handovers
  ADD COLUMN IF NOT EXISTS context_links TEXT[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.shift_handovers.context_links IS
  'A.8.4: caminhos internos do app anexados a passagem (OS, embalagem, maquina).';

-- Guarda contra link externo: o modal renderiza como navegacao interna e um
-- "javascript:" colado na mao viraria XSS. So caminho que comeca com "/".
CREATE OR REPLACE FUNCTION public.shift_handovers_valida_links()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF NEW.context_links IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM unnest(NEW.context_links) AS l
      WHERE l !~ '^/(jobs|cadastro/jobs|packaging|machines|kanban|shift-handover|operators)(/|$)'
    ) THEN
      RAISE EXCEPTION 'Link de contexto invalido: use um caminho interno começando com /jobs, /packaging, /machines, /kanban, /shift-handover ou /operators'
        USING ERRCODE = '22023';
    END IF;
    -- Deduplica e descarta vazio no mesmo passo.
    SELECT coalesce(array_agg(DISTINCT l ORDER BY l), '{}')
      INTO NEW.context_links
      FROM unnest(NEW.context_links) AS l
     WHERE length(trim(l)) > 0;
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_shift_handovers_valida_links ON public.shift_handovers;
CREATE TRIGGER trg_shift_handovers_valida_links
  BEFORE INSERT OR UPDATE OF context_links ON public.shift_handovers
  FOR EACH ROW
  EXECUTE FUNCTION public.shift_handovers_valida_links();

REVOKE ALL ON FUNCTION public.shift_handovers_valida_links() FROM PUBLIC;