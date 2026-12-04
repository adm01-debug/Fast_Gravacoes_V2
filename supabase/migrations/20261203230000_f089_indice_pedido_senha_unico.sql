-- Etapa 089: recria o indice que impede dois pedidos de senha pendentes para o
-- mesmo e-mail.
--
-- Medido em producao (03/12/2026): a migration que criava
-- idx_password_reset_requests_one_pending_per_email consta como aplicada no
-- historico, mas o indice NAO existe na tabela real — os indices presentes sao
-- pkey, idx_password_reset_requests_email, _status e _reviewed_by.
-- "Migration no repo e historico, nao estado."
--
-- Consequencia do buraco: a mesma pessoa pedindo redefinicao duas vezes gera
-- duas linhas pendentes, duas revisoes e dois envios de e-mail para o mesmo
-- endereco — ruido para quem aprova e exposicao a reenvio.
--
-- Conferido antes: 0 linhas na tabela, 0 e-mails com pendente duplicado, entao
-- a criacao nao esbarra em dado existente. Idempotente por IF NOT EXISTS.

CREATE UNIQUE INDEX IF NOT EXISTS idx_password_reset_requests_one_pending_per_email
  ON public.password_reset_requests (user_email)
  WHERE (status = 'pending');
