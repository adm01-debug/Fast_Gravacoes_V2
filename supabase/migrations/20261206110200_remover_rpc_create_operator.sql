-- public.create_operator(_email, _password, _full_name, _phone, _role) e
-- SECURITY DEFINER e insere direto em auth.users com a senha em hash bcrypt.
-- O caminho da aplicacao e a edge function create-operator (coordinator/admin +
-- AAL2). Em producao o EXECUTE e so de service_role.
--
-- Regra do dono: funcao orfa nao e apagada. Esta migration so garante que
-- visitante e usuario logado nao a chamem por RPC; quem usa e o servico.
-- Idempotente e tolerante a banco onde a funcao nao existe.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS assinatura
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'create_operator'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.assinatura);
  END LOOP;
END
$$;
