-- Etapa 058: quem conta a falha de senha passa a ser o servidor de autenticacao.
--
-- Antes, o navegador contava (`action=record_failure`) sem provar posse:
-- medido em producao (03/12/2026), tres chamadas HTTP sem sessao com o e-mail
-- de outra pessoa gravaram failed_attempts=3 em login_lockouts; em cinco a
-- conta ficava bloqueada. O gancho 'password verification attempt' do
-- Supabase chama check-login-lockout (action=record_server_failure), que usa
-- esta RPC para incrementar em uma unica instrucao atomica.
--
-- So service_role executa: anon e authenticated nao tem EXECUTE.

-- Etapa 058: a falha de senha passa a ser contada pelo servidor de autenticação.
--
-- Antes, quem contava era o navegador (`action=record_failure`), sem exigir
-- nenhuma prova de posse. Medido em produção (03/12/2026): três chamadas HTTP
-- sem sessão, com o e-mail de uma vítima, gravaram failed_attempts=3 em
-- login_lockouts — com mais duas a conta ficava bloqueada.
--
-- A posse real é provada pelo próprio ato de tentar senha no endpoint de auth.
-- O gancho "password verification attempt" do Supabase chama a função
-- check-login-lockout (action=record_server_failure) a cada tentativa, e esta
-- RPC faz o incremento no banco em uma única instrução atômica — sem o
-- read-then-write que perderia contagem sob rajada concorrente.
--
-- Só service_role executa: anon e authenticated não têm EXECUTE.

CREATE OR REPLACE FUNCTION public.record_server_failure(p_email text, p_ip text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_email        text := lower(btrim(p_email));
    v_max          int  := 5;
    v_attempts     int;
    v_count        int;
    v_locked_until timestamptz;
    v_minutes      int;
BEGIN
    IF v_email IS NULL OR v_email = '' THEN
        RAISE EXCEPTION 'Email obrigatório' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.login_lockouts AS l (identifier, identifier_type, failed_attempts, last_failed_at)
    VALUES (v_email, 'email', 1, now())
    ON CONFLICT (identifier, identifier_type) DO UPDATE
        SET failed_attempts = l.failed_attempts + 1,
            last_failed_at  = now();

    SELECT failed_attempts, lockout_count
      INTO v_attempts, v_count
      FROM public.login_lockouts
     WHERE identifier = v_email AND identifier_type = 'email';

    IF v_attempts >= v_max THEN
        v_minutes := LEAST(1 * (2 ^ v_count)::int, 24 * 60);

        UPDATE public.login_lockouts
           SET locked_until  = now() + make_interval(mins => v_minutes),
               lockout_count = lockout_count + 1,
               failed_attempts = 0
         WHERE identifier = v_email AND identifier_type = 'email'
        RETURNING locked_until INTO v_locked_until;
    END IF;

    IF p_ip IS NOT NULL AND p_ip <> '' THEN
        UPDATE public.login_lockouts
           SET failed_attempts = failed_attempts + 1,
               last_failed_at  = now()
         WHERE identifier = p_ip AND identifier_type = 'ip';
    END IF;

    RETURN jsonb_build_object(
        'recorded',          true,
        'locked',            v_locked_until IS NOT NULL,
        'failed_attempts',   CASE WHEN v_locked_until IS NULL THEN v_attempts ELSE 0 END,
        'attempts_remaining', CASE WHEN v_locked_until IS NULL THEN GREATEST(v_max - v_attempts, 0) ELSE 0 END,
        'lockout_minutes',   CASE WHEN v_locked_until IS NULL THEN 0 ELSE v_minutes END
    );
END;
$$;

REVOKE ALL ON FUNCTION public.record_server_failure(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_server_failure(text, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_server_failure(text, text) TO service_role;

-- O Supabase devolve o mesmo erro para "senha errada" e "e-mail sem conta",
-- entao a tentativa sozinha nao distingue os dois. Para nao pre-travar um
-- e-mail que ainda vai virar conta (nada limpa login_lockouts na criacao do
-- usuario), a funcao so conta a falha quando o e-mail realmente tem conta.
CREATE OR REPLACE FUNCTION public.email_has_account(p_email text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(btrim(p_email))
    );
$$;

REVOKE ALL ON FUNCTION public.email_has_account(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.email_has_account(text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_has_account(text) TO service_role;
