-- Etapa 033: defeito de embalagem deixa de ser legivel por qualquer usuario logado.
--
-- Medido em producao (03/12/2026): a tabela packaging_defects tem RLS ligado,
-- mas a policy "Anyone can see defects" e SELECT USING true para o papel
-- authenticated. Qualquer pessoa com login — inclusive os 11 operadores, que
-- so deveriam ver as tarefas que lhes cabem — le o defeito de embalagem de
-- qualquer pedido, com texto livre do que deu errado na producao do cliente.
--
-- As outras quatro policies ja cobrem o que o sistema precisa: o operador ve o
-- defeito das tarefas dele ou sem responsavel (policy de leitura propria), o
-- coordenador/gerente/admin gere tudo, e quem inseriu pode reabrir a tarefa.
-- Nenhuma delas era redundante — so esta era larga demais.

DROP POLICY IF EXISTS "Anyone can see defects" ON public.packaging_defects;
