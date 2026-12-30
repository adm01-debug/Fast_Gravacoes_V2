-- Plano de QA, etapa 023 (STO-02): impor limite de tamanho e de tipo nos baldes.
--
-- Medido em producao em 27/11/2026: storage.objects = 0 linhas, entao nenhum
-- arquivo legitimo ja enviado e bloqueado por estes limites.
--
-- Limites: imagens de evidencia/foto ate 10 MB; documentos tecnicos ate 20 MB
-- aceitando PDF. HEIC entra na lista porque e o formato padrao de foto de
-- celular — recusa-lo bloquearia registro legitimo de chao de fabrica.

UPDATE storage.buckets
   SET file_size_limit = 10485760,
       allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
 WHERE id IN ('production-photos', 'tpm-evidences', 'execution-evidence');

UPDATE storage.buckets
   SET file_size_limit = 20971520,
       allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
 WHERE id = 'technical-documents';