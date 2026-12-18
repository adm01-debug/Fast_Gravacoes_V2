-- Etapa 023 — Impor limite de tamanho e de tipo nos quatro baldes de arquivo.
--
-- Os quatro baldes nasceram sem `file_size_limit` e sem `allowed_mime_types`,
-- entao o storage aceitava qualquer tamanho e qualquer tipo. A validacao no
-- cliente (`src/lib/file-validation.ts`) e conveniencia: quem manda e o balde.
--
-- Limites escolhidos para nao bloquear fluxo legitimo:
--   * evidencias (foto de producao, inspecao, manutencao) = 10 MB — uma foto
--     de celular moderno fica entre 3 e 8 MB;
--   * documento tecnico = 20 MB — desenho tecnico em PDF passa facil de 10 MB.
-- Tipos: imagem nos tres de evidencia; em documentos tecnicos, imagem + PDF +
-- Word (.doc/.docx), que e o que `DocumentUploadModal.tsx` ja oferece no
-- `accept` — restringir a PDF ali bloquearia um envio permitido pela tela.
--
-- Nenhum balde vira publico. Reverter = deixar as duas colunas nulas.

update storage.buckets
   set file_size_limit = 10 * 1024 * 1024,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
 where id in ('production-photos', 'tpm-evidences', 'execution-evidence');

update storage.buckets
   set file_size_limit = 20 * 1024 * 1024,
       allowed_mime_types = array[
         'image/jpeg', 'image/png', 'image/webp', 'image/heic',
         'application/pdf',
         'application/msword',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
       ]
 where id = 'technical-documents';
