-- Volta da 20261231249000: a FK user_roles.user_id volta a apontar para auth.users(id).
-- Como a 20260804000001: DROP + ADD com o mesmo nome; em banco onde ja aponta
-- para profiles, recria apontando para auth.users.
ALTER TABLE public.user_roles
  DROP CONSTRAINT IF EXISTS user_roles_user_id_fkey,
  ADD CONSTRAINT user_roles_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
