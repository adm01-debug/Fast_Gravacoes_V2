-- Volta da 20261231249000: a FK de user_roles volta a apontar para auth.users(id).
\set ON_ERROR_STOP on
BEGIN;
DO $volta$
DECLARE
  v_rel bigint;
BEGIN
  SELECT c.confrelid INTO v_rel FROM pg_constraint c WHERE c.conname = 'user_roles_user_id_fkey' AND c.conrelid = 'public.user_roles'::regclass;
  IF v_rel = 'public.profiles'::regclass THEN
    ALTER TABLE public.user_roles DROP CONSTRAINT user_roles_user_id_fkey;
    ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END
$volta$;
COMMIT;
