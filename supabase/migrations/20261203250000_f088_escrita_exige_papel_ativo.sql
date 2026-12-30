-- Etapa 088: escrever nessas tres tabelas passa a exigir PAPEL ATIVO, nao
-- apenas "estar logado" — e o registro de erro deixa de ser depósito aberto.
--
-- Medido em producao (03/12/2026): tres policies autorizavam INSERT so com
-- `auth.uid() IS NOT NULL`:
--   public.error_logs       | Users can insert error logs
--   public.shift_handovers  | Authenticated users can create handovers
--   public.telemetry_traces | Authenticated users can insert traces
-- O cadastro publico ja esta fechado (etapa 010 responde `signup_disabled`),
-- mas o predicado continua sendo o de qualquer conta vinda por outra via
-- (convite, painel, chave vazada).
--
-- DECISAO CALIBRADA (medida, nao suposta). Em `error_logs` a policy antiga
-- NAO era a barreira: `2.843.343` das `2.843.346` linhas estao com `user_id`
-- NULO — gravadas SEM sessao. A maior parte e lixo de fluxo automatico:
--   jobsService            2.663.258  "Job validation failed for ID ..."
--   global                    85.959
--   authService               69.243
--   useDeviceDetection        19.038
--   usePerformanceMetrics      4.706  (inclusive "Slow render", que nao e erro)
--   useAuditTrail                483
-- Nos ultimos 24 h foram 27 linhas anonimas, e nenhuma era erro de verdade
-- (26 "Slow render", 1 "Query lenta"). A equipe tem 14 perfis e 20 papeis
-- ativos: o sistema e fechado. Fechar o anonimo em `error_logs` custa quase
-- nada e para de deixar o visitante inflar a maior tabela do banco. O preco:
-- se a tela de login quebrar antes do login, o erro fica so no console — nao
-- pode ser gravado por quem ainda nao entrou, e e exatamente por isso que o
-- visitante nao pode gravar.
--
-- `shift_handovers`: `has_any_active_role()` E autoria — o criador precisa ser
-- um dos dois operadores da passagem, ou a coordenacao criando em nome de
-- outro (mesmo padrao da policy de UPDATE). O formulario envia
-- `outgoing_operator_id: user.id` (useShiftHandoverMutations.ts:16).
--
-- `telemetry_traces`: so papel ativo. A tabela nao tem coluna de autor
-- (medido: id, trace_id, span_id, parent_span_id, name, service_name,
-- duration_ms, status, attributes, created_at), entao nao ha como amarrar a
-- linha a quem gravou. A leitura continua restrita a gerencia.
--
-- Nao mexe em SELECT nem em UPDATE. Reverter = recriar as policies com
-- `auth.uid() IS NOT NULL`.

DROP POLICY IF EXISTS "Users can insert error logs" ON public.error_logs;
DROP POLICY IF EXISTS "Operador ativo registra erro" ON public.error_logs;
CREATE POLICY "Operador ativo registra erro"
  ON public.error_logs FOR INSERT TO authenticated
  WITH CHECK (public.has_any_active_role());

DROP POLICY IF EXISTS "Authenticated users can create handovers" ON public.shift_handovers;
DROP POLICY IF EXISTS "Operador ativo cria passagem" ON public.shift_handovers;
CREATE POLICY "Operador ativo cria passagem"
  ON public.shift_handovers FOR INSERT TO authenticated
  WITH CHECK (
    public.has_any_active_role()
    AND (
      outgoing_operator_id = (SELECT auth.uid())
      OR incoming_operator_id = (SELECT auth.uid())
      OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    )
  );

DROP POLICY IF EXISTS "Authenticated users can insert traces" ON public.telemetry_traces;
DROP POLICY IF EXISTS "Operador ativo grava trace" ON public.telemetry_traces;
CREATE POLICY "Operador ativo grava trace"
  ON public.telemetry_traces FOR INSERT TO authenticated
  WITH CHECK (public.has_any_active_role());
