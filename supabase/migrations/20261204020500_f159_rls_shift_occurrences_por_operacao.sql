-- Etapa 159 — BD-08: separa por operação a policy ampla de shift_occurrences.
--
-- Antes: "Active roles can manage occurrences" (ALL) anulava as regras finas
-- ("Handover participants can insert/update", "Elevated can delete") e deixava
-- qualquer papel ativo apagar ocorrência de turno.
-- Uso (useShiftHandoverMutations.ts): INSERT :105 (registrar ocorrência pelo
-- participante) e UPDATE :115 (resolver: resolution, resolved_at, resolved_by).
-- DELETE: nenhum caminho no aplicativo; já existe a fina "Elevated can delete occurrences".
-- As finas já cobrem INSERT/UPDATE/DELETE; basta remover a ampla.

BEGIN;

DROP POLICY IF EXISTS "Active roles can manage occurrences" ON public.shift_occurrences;

COMMIT;