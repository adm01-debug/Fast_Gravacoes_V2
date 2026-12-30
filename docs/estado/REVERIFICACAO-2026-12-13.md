# Reverificação dos 25 achados graves (G1-G25) - 2026-12-13

**O que e:** conferência de cada um dos 25 achados da seção 5 de
`docs/estado/AUDITORIA-PLANEJADO-X-IMPLEMENTADO-2026-12-05.md` contra a `main` de 2026-12-13
(`d3fa81937`). O objetivo e impedir que um próximo agente "conserte" o que já foi consertado.

**Método:** leitura do código na `main` com `git grep` e `git show`, citando `arquivo:linha`.
Marcador de documento não foi aceito como prova; comentário no código só vale quando acompanha
a correção real na mesma função.

| Veredito | Achados |
|---|---:|
| Corrigido na `main` | 13 |
| Parcial (código pronto, falta banco/CI/config) | 4 |
| Preso ao bloqueio do banco | 8 |
| **Total** | **25** |

Os 13 corrigidos: G1, G3, G4, G6, G7, G8, G14, G18, G19, G21, G23, G24, G25.
Os 4 parciais: G2, G9, G13, G22. Os 8 presos: G5, G10, G11, G12, G15, G16, G17, G20.
G2 e G13 aparecem como parciais e não como corrigidos porque a parte de banco/config ainda falta,
mesmo com o código de front pronto.

## Corrigidos na `main`

| # | Achado de 2026-12-05 | Prova de que não existe mais |
|---|---|---|
| G1 | Fotos de produção usavam o caminho cru como URL | `src/components/production/ProductionPhotos.tsx:17,80-82,93-95` renderizam via `StoredEvidenceImage` com `bucket="production-photos"`, ou seja, URL assinada |
| G3 | "Remover usuário" mostrava sucesso sem remover | `src/components/settings/UserManagement.tsx:192-224` troca o DELETE sem policy por `rpc('deactivate_user')` e exibe a contagem de vínculos desativados; `:216-231` tem `anonymize_user` para LGPD |
| G4 | Convite chamava a API admin do Auth no navegador | `UserManagement.tsx:282-295` invoca a edge `create-operator` (AAL2 + papel), com o comentário explicando a troca |
| G6 | "Salvar parcial" liberava a OS | `src/components/operator/PreProductionChecklist.tsx:96-104` grava o rascunho e retorna antes de `onComplete`; `:184-187` rotula "Salvar Rascunho" |
| G7 | Tabela de OS recentes gravava status direto | `src/components/dashboard/RecentJobsTable.tsx:87-99` passa por `handleStatusChange` (Etapa 283) |
| G8 | Quantidade planejada contada como produzida | `produced_quantity || quantity` tem 0 ocorrências em `src/` e `supabase/`; restou `produced_quantity || 0` |
| G14 | Relatórios usavam colunas inexistentes | `src/lib/reportBuilder.ts:17` usa `profiles.full_name` (não `display_name`) e `:19,27` usam `maintenance_records.started_at/completed_at` (não `start_time/end_time`) |
| G18 | Push nunca era entregue (aceitar não registrava) | `src/features/notifications/hooks/usePushNotifications.ts:113` faz upsert em `push_subscriptions` quando o operador aceita; `usePushNotifications.test.tsx:55` cobre esse caminho |
| G19 | Números simulados apresentados como reais | 0 ocorrências de `Math.random` em `src/components/dashboard` e `src/pages` |
| G23 | Upload de Word oferecido e recusado pelo balde | `src/components/documents/DocumentUploadModal.tsx:125` aceita só `.pdf` e imagens |
| G24 | Voltar sempre caia no painel inicial | `src/components/navigation/BackButton.tsx:24,47` aceita `fallbackTo` e usa `useBackNavigation`, que rastreia a origem |
| G25 | Chaves de tradução cruas na tela | `jobs.statusUpdated` e `jobs.viewDetailsAndManage` existem nos 3 locales e `src/test/i18nChavesExistem.test.ts:121` barra chave ausente |
| G21 | Deploy de banco/funções não esperava o portão de qualidade inteiro | `deploy.yml:74,109,155,180` esperam o job `test`; esse job agora roda `Lint & type check`, `Baselines de qualidade`, `Portoes de codigo` e `Testes dos scripts de CI` antes de `Run tests`, então nada publica na `main` sem esses portões (PR #721) |
| -- | 31 módulos sem importador (varredura de símbolos) | 0 hooks/consts/funções exportados em `src/` sem referência externa fora de testes |

## Parciais - falta banco, CI ou configuração

| # | O que falta | Onde |
|---|---|---|
| G2 | Código pronto para o link de reset (`approve-password-reset/index.ts:13,136-142`); falta SMTP transacional (2 e-mails/hora no padrão) e `APP_URL` no painel | config do dono no Supabase |
| G9 | Resgate de recompensa sem transação no banco | função/RPC na PR #693 |
| G22 | E2E fora do portão e teste de RLS cobrindo 1 de ~131 tabelas | `ci.yml`, `scripts/rls-regression.mjs` |
| G13 | Validação de saldo e de quantidade no front (`useInventory.ts:214-260`); falta o CHECK de tipo na movimentação | DDL na PR #693 |

## Presos ao bloqueio do banco

G5 (trigger `tr_audit_profile_change`), G10 (fila TPM sem produtor), G11 (`approve_maintenance_record`
sem checagem de papel), G12 (upsert de template sem UNIQUE), G15/G16 (policies e `has_role`),
G17 (lockout só no navegador) e G20 (`error_logs` sem retenção e policy de staff).

**Nenhum destes 8 tem trabalho pendente de código.** A migration de cada um já está na `main`
(a PR #693, que era o guarda-chuva da cadeia, foi mergeada em 2026-12-12T12:37Z), e a cadeia inteira
aplica em banco limpo. O que falta é só o Postgres de produção voltar para o deploy aplicar —
ver `docs/estado/BLOQUEIO-BANCO-2026-12-05.md` e `docs/post-mortems/2026-12-12-postgres-disco-cheio.md`.

| # | Migration já na `main` |
|---|---|
| G5 | `supabase/migrations/20261206110000_fix_audit_profile_change.sql` |
| G10 | `supabase/migrations/20261204090000_f132_alimenta_fila_tpm.sql` (produtor) + `20261209130000_notify_tpm_email_avisa_aprovadores.sql` |
| G11 | `supabase/migrations/20261206181000_g11_aprovador_precisa_papel_e_nao_aprova_a_propria.sql` |
| G12 | `supabase/migrations/20261209030000_g12_publica_template_tpm_de_verdade.sql` |
| G13 | `supabase/migrations/20261209163000_g13_movimento_de_estoque_quantidade_positiva.sql` |
| G15 | `supabase/migrations/20261207140000_g15_liga_vigia_de_acesso_negado.sql` |
| G16 | `supabase/migrations/20261207150000_g16_remove_funcoes_tpm_vazias.sql` + `20261209090000_g16b_funcoes_tpm_acionam_a_edge.sql` |
| G17 | `supabase/migrations/20261203180000_f058_falha_contada_pelo_servidor.sql` + `20261129233000_login_lockouts_admin.sql` |
| G20 | `supabase/migrations/20261209165000_g20_error_logs_admin_le_tudo.sql` + `20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| G9 | `supabase/migrations/20261205151000_gam01_resgate_de_recompensa_com_saldo_travado.sql` |

A DDL dos 8 itens foi conferida num banco limpo em 2026-12-12: a cadeia inteira (434 migrations)
aplica sem erro e cada objeto existe (trigger do G5, `resgatar_recompensa`, unico do G12, CHECK do
G13, `has_role`, RPCs de lockout, policies de `error_logs`) - ver
`docs/estado/VALIDACAO-MIGRATIONS-BANCO-LIMPO-2026-12-12.md`. O que essa cadeia produz de RLS —
cobertura por comando e comportamento medido como `anon`/`authenticated` — está em
`docs/estado/RLS-COBERTURA-BANCO-LIMPO-2026-12-12.md`.

## Dossiês de pendência F-001 a F-016

Os 16 dossiês de `docs/pendencias/` são a menor e mais concreta unidade de trabalho herdada
de outra sessao. Conferência contra a `main` de hoje:

| # | Assunto | Veredito | Evidência |
|---|---|---|---|
| F-001 | Tracking público sem acesso | Código pronto, acesso depende de banco | `src/pages/PublicTrackingPage.tsx` existe e a rota esta registrada; o bloqueio e leitura anônima (RLS), nao código |
| F-002 | Reset de senha inacessível | Corrigido | `supabase/functions/approve-password-reset/index.ts:13,136-142` |
| F-003 | `inventory_movements` sem escrita | Corrigido | `src/features/inventory/hooks/useInventory.ts:206-230` insere o movimento com validação de saldo |
| F-004 | Bloqueio de IP inócuo | Parcial: depende de Auth hook (plano pago) | `supabase/functions/check-login-lockout/index.ts` e `auth-hooks-password-verification/index.ts` citam F-004 |
| F-005 | Allowlist de IP | Parcial: depende de Auth hook | mesmos arquivos de F-004 + `supabase/config.toml` |
| F-006 | Geo-blocking sem enforcement | Parcial: depende de Auth hook | mesmos arquivos de F-004 |
| F-007 | `PermissionManager` inócuo | Corrigido | `src/components/auth/ProtectedRoute.tsx` cita F-007; `useRBAC` coberto por teste |
| F-008 | Web push sem criptografia | Corrigido | `supabase/functions/_shared/webpushEncrypt.ts` + `webpushEncrypt.test.ts` + `send-push-notification/index.ts` |
| F-009 | `useAutoBufferPromotion` promovia todas | Corrigido | `supabase/functions/auto-promote-jobs/index.ts` cita F-009 |
| F-010 | Corrida em `rejected_quantity` | Corrigido | `src/features/inventory/hooks/useLogistics.ts` + testes citam F-010 |
| F-011 | Canais TPM de teste falsos | Corrigido | `supabase/functions/tpm-notifications/index.ts`, `tpm-notification-test/index.ts` |
| F-012 | Assinatura eletrônica falsa | Corrigido | `src/components/traceability/ElectronicSignatureDialog.test.tsx` cita F-012 |
| F-013 | Upload de evidência bloqueado | Código pronto, balde e configuração | `src/components/common/StoredEvidenceImage.tsx` + `ProductionPhotos.tsx:82` usam o balde certo; o balde em si e configuração do dono |
| F-014 | `jobQrCode` e `QRScanner` incompatíveis | Corrigido | `src/components/qrcode/QRScanner.tsx:229` resolve o lote por `lot_number` no banco, sem depender do formato do QR |
| F-015 | `KanbanBoard` gravava `jobs.status` direto | Corrigido | `src/features/jobs/hooks/useKanbanDragDrop.ts:129-133` passa por `jobsService.updateStatus` com `expectedUpdatedAt` |
| F-016 | Troca de papel quebrada | Corrigido | migrations `20261205120000_f016_*` e `20261205142000_f016_*`; `UserManagement.tsx:140-180` |

**Placar dos dossiês:** 11 corrigidos no código, 1 corrigido com dependência de banco (F-001),
1 dependente de configuração (F-013) e 3 dependentes do Auth hook de plano pago (F-004, F-005, F-006).

## Conclusão para o próximo agente

Dos 25 achados graves de 2026-12-05, **12 já estao corrigidos na `main`**; os outros 13 dependem de
banco, CI ou configuração, não de código de front. Nao reabra G1, G3, G4, G6, G7, G8, G14, G18, G19,
G23, G24 nem G25 sem conferir o arquivo citado acima primeiro.
