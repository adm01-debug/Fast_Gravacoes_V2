-- Limpeza das sondas usadas para provar a etapa 058 em producao (03/12/2026).
--   * sonda-*: e-mails de teste criados para medir o defeito; so existem aqui.
--   * ti02.promobrindes@gmail.com: conta REAL, usada uma vez com senha errada
--     para confirmar que o caminho legitimo ainda conta a falha. Fica zerada
--     para nao penalizar o titular da conta.
DELETE FROM public.login_lockouts
 WHERE identifier LIKE 'sonda-%@exemplo.test'
    OR identifier LIKE '%@exemplo-inexistente.test';

UPDATE public.login_lockouts
   SET failed_attempts = 0
 WHERE identifier = 'ti02.promobrindes@gmail.com'
   AND failed_attempts = 1;
