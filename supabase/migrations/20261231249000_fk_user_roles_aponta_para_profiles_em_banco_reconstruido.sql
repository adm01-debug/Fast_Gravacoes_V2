-- 20260804000001 so cria user_roles_user_id_fkey se o nome nao existir, e ele ja
-- existe desde o CREATE TABLE apontando para auth.users. Em banco reconstruido
-- pelas migrations o embed user_roles -> profiles falha (PGRST200). Em producao a
-- FK ja aponta para profiles: aqui nada muda.
-- Volta: recriar a constraint com REFERENCES auth.users(id) ON DELETE CASCADE.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.user_roles'::regclass
       AND conname = 'user_roles_user_id_fkey'
       AND confrelid = 'public.profiles'::regclass
  ) THEN
    RETURN;
  END IF;

  -- Papel de usuario sem perfil impediria a constraint: cria o perfil como o
  -- handle_new_user cria.
  INSERT INTO public.profiles (id, full_name)
  SELECT u.id, u.raw_user_meta_data ->> 'full_name'
    FROM auth.users u
   WHERE EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id)
  ON CONFLICT (id) DO NOTHING;

  ALTER TABLE public.user_roles
    DROP CONSTRAINT IF EXISTS user_roles_user_id_fkey,
    ADD CONSTRAINT user_roles_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
END $$;
