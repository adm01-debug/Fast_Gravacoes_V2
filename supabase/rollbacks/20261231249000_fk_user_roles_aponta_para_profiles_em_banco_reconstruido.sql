-- Desfaz 20261231249000_fk_user_roles_aponta_para_profiles_em_banco_reconstruido.
--
-- Em producao a chave ja aponta para profiles (medido: "FOREIGN KEY (user_id)
-- REFERENCES profiles(id) ON DELETE CASCADE"), entao aqui nao ha o que desfazer
-- na producao. O caso de uso e o banco reconstruido: se ele recriou a chave com
-- outro alvo, volta a apontar para o alvo anterior registrado na copia do
-- arquivo abaixo. Os perfis criados pela migration ficam: apagar perfil de gente
-- real nao e desfazer.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

DO $volta$
DECLARE
  v_alvo text := current_setting('fast.fk_user_roles_alvo_anterior', true);
BEGIN
  IF v_alvo IS NULL OR v_alvo = '' OR v_alvo = 'public.profiles' THEN
    RAISE NOTICE 'Nada a desfazer: a chave de user_roles aponta para profiles.';
    RETURN;
  END IF;
  ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_fkey;
  EXECUTE format(
    'ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES %s(id) ON DELETE CASCADE',
    v_alvo);
END
$volta$;

COMMIT;
