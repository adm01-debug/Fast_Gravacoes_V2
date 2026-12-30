-- Etapa CI: adiciona o papel coordinator ao usuario de CI para que specs que
-- testam paginas restritas (admin, producao, inventario) funcionem.
-- O usuario ja possui operator; coordinator permite acesso de leitura e
-- aprovacao sem conceder admin (principio do menor privilegio).
--
-- Os comentarios originais deste arquivo estavam com encoding corrompido
-- (bytes 0xD0 0xB4 0x94 no lugar de "--" e acentos trocados), o que fazia o
-- psql abortar com "invalid byte sequence for encoding UTF8" e derrubava o
-- db push inteiro. O INSERT abaixo e o original, sem nenhuma alteracao.
-- O usuario de CI abaixo so existe no projeto de testes/E2E. Em banco limpo
-- (staging, DR, dev local) ele nao existe e o INSERT violava a FK para
-- profiles, abortando o db push; a guarda mantem o seed onde ele faz sentido.
INSERT INTO public.user_roles (user_id, role)
SELECT '42d902f9-1064-426c-aedd-6a30f51e4c89', 'coordinator'
 WHERE EXISTS (
  SELECT 1 FROM auth.users WHERE id = '42d902f9-1064-426c-aedd-6a30f51e4c89'
)
   AND NOT EXISTS (
  SELECT 1 FROM public.user_roles
  WHERE user_id = '42d902f9-1064-426c-aedd-6a30f51e4c89'
    AND role = 'coordinator'
);
