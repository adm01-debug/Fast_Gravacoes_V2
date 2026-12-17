-- A.11.18: o 👍/👎 da resposta do assistente tecnico (ChatMessage.tsx) so
-- existia no estado da tela: trocava a cor do botao e nada era gravado. Fechar
-- o chat ou recarregar apagava o sinal e ninguem via quais respostas o time
-- reprovou. A tabela guarda um voto por operador por mensagem.
CREATE TABLE IF NOT EXISTS public.technical_message_feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_id UUID NOT NULL REFERENCES public.technical_messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating TEXT NOT NULL CHECK (rating IN ('up', 'down')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT technical_message_feedback_um_voto_por_usuario UNIQUE (message_id, user_id)
);

COMMENT ON TABLE public.technical_message_feedback IS
  'Avaliacao (👍/👎) das respostas do assistente tecnico sobre a maquina (A.11.18).';

CREATE INDEX IF NOT EXISTS idx_technical_message_feedback_message
  ON public.technical_message_feedback (message_id);
CREATE INDEX IF NOT EXISTS idx_technical_message_feedback_rating
  ON public.technical_message_feedback (rating, created_at DESC);

ALTER TABLE public.technical_message_feedback ENABLE ROW LEVEL SECURITY;

-- O voto e pessoal: cada usuario le, grava e remove apenas o proprio.
DROP POLICY IF EXISTS "Usuario ve o proprio feedback" ON public.technical_message_feedback;
CREATE POLICY "Usuario ve o proprio feedback"
  ON public.technical_message_feedback
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Usuario grava o proprio feedback" ON public.technical_message_feedback;
CREATE POLICY "Usuario grava o proprio feedback"
  ON public.technical_message_feedback
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Usuario atualiza o proprio feedback" ON public.technical_message_feedback;
CREATE POLICY "Usuario atualiza o proprio feedback"
  ON public.technical_message_feedback
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Usuario remove o proprio feedback" ON public.technical_message_feedback;
CREATE POLICY "Usuario remove o proprio feedback"
  ON public.technical_message_feedback
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technical_message_feedback TO authenticated;
GRANT ALL ON public.technical_message_feedback TO service_role;
