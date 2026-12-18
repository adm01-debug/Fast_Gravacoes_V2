-- Acrescenta `image/heif` à lista de tipos aceitos dos quatro baldes de arquivo.
--
-- Recuperado da branch obsoleta `claude/fix-limites-baldes-arquivo-261127-0140`:
-- a auditoria de branches mostrou que todo o resto dela já está na `main`, mas
-- este item não — a migration que vigora
-- (`20261129260000_etapa023_limites_dos_buckets.sql:19,25`) aceita `image/heic`
-- e **não** `image/heif`.
--
-- Por que importa: as seis telas que enviam foto usam `accept="image/*"`
-- (`ProductionRegistrationModal.tsx:385`, `LotInspectionsTab.tsx:153`,
-- `DefectTriageForm.tsx:141`, `ChecklistItem.tsx:103`, `RegulagemSection.tsx:116`,
-- `AlertRiskPanel.tsx:42`), então o operador escolhe a foto do celular como ela
-- está. A foto de iPhone é HEIC/HEIF: o Safari costuma declarar `image/heic`,
-- mas há navegador e aparelho que declaram `image/heif` para o mesmo arquivo.
-- Nesse caso o balde recusa e o registro de chão de fábrica se perde — com erro
-- do storage, não com explicação.
--
-- Só acrescenta um tipo; não mexe em limite de tamanho, não torna balde público
-- e não remove nenhum tipo já aceito. Reverter = refazer o `array[...]` sem
-- `'image/heif'`.
-- Forward-only.

update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
 where id in ('production-photos', 'tpm-evidences', 'execution-evidence')
   and not ('image/heif' = any(allowed_mime_types));

update storage.buckets
   set allowed_mime_types = array[
         'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
         'application/pdf',
         'application/msword',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
       ]
 where id = 'technical-documents'
   and not ('image/heif' = any(allowed_mime_types));
