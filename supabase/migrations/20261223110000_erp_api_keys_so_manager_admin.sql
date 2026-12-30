-- Restringe public.erp_api_keys a manager/admin.
--
-- Causa: "Staff grava erp_api_keys" (ALL) e "Staff le erp_api_keys" (SELECT)
-- usam is_staff(), que inclui coordinator — ou seja, um coordinator podia
-- ler, cunhar e apagar chave de API que roda com service_role no erp-api.
-- A UI ja dizia "Chaves restritas a manager/admin" (src/pages/MasterAPIPage.tsx:36).
--
-- A policy "Managers and admins can manage API keys" (ALL, manager OR admin)
-- continua e cobre leitura e escrita do caso legitimo — a tabela nao fica
-- inacessivel. Idempotente: DROP IF EXISTS. Forward-only.
DROP POLICY IF EXISTS "Staff grava erp_api_keys" ON public.erp_api_keys;
DROP POLICY IF EXISTS "Staff le erp_api_keys" ON public.erp_api_keys;
