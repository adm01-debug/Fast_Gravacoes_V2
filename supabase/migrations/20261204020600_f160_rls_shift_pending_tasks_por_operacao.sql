-- Etapa 160 — BD-08: separa por operação a policy ampla de shift_pending_tasks.
--
-- Antes: "Active roles can manage pending tasks" (ALL) anulava as finas e deixava
-- qualquer papel ativo apagar pendência de turno.
-- Uso (useShiftHandoverMutations.ts): INSERT :83 (participante adiciona) e
-- UPDATE :96 (participante/executor atualiza, inclusive completed_by).
-- DELETE: só supervisão ("Elevated can delete tasks" já existe). Basta remover a ampla.

BEGIN;

DROP POLICY IF EXISTS "Active roles can manage pending tasks" ON public.shift_pending_tasks;

COMMIT;