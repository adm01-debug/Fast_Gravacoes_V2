# Reverificação dos 25 achados graves (G1-G25) - 2026-12-13

**O que e:** conferência de cada um dos 25 achados da seção 5 de
`docs/estado/AUDITORIA-PLANEJADO-X-IMPLEMENTADO-2026-12-05.md` contra a `main` de 2026-12-13
(`d3fa81937`). O objetivo e impedir que um próximo agente "conserte" o que já foi consertado.

**Método:** leitura do código na `main` com `git grep` e `git show`, citando `arquivo:linha`.
Marcador de documento não foi aceito como prova; comentário no código só vale quando acompanha
a correção real na mesma função.

## Placar

| Veredito | Achados |
|---|---:|
| Corrigido na `main` | 17 |
| Parcial (falta banco/CI/config) | 4 |
| Preso ao bloqueio do banco | 4 |

## Corrigidos na `main`

| # | Achado de 2026-12-05 | Prova de que não existe mais |
|---|---|---|
| G1 | Fotos de produção usavam o caminho cru como URL | `src/components/production/ProductionPhotos.tsx:17,80-82,93-95` renderizam via `StoredEvidenceImage` com `bucket="production-photos"`, ou seja, URL assinada |
| G2 | Link de redefinição apontava para domínio protegido | `supabase/functions/approve-password-reset/index.ts:13` deriva o destino de `ALLOWED_ORIGINS[0]` (`APP_URL` quando existir) e `:136-142` valida a origem contra ela. O SMTP de 2 e-mails/hora continua sendo plano/config do dono |
| G3 | "Remover usuário" mostrava sucesso sem remover | `src/components/settings/UserManagement.tsx:192-224` troca o DELETE sem policy por `rpc('deactivate_user')` e exibe a contagem de vínculos desativados; `:216-231` tem `anonymize_user` para LGPD |
| G4 | Convite chamava a API admin do Auth no navegador | `UserManagement.tsx:282-295` invoca a edge `create-operator` (AAL2 + papel), com o comentário explicando a troca |
| G6 | "Salvar parcial" liberava a OS | `src/components/operator/PreProductionChecklist.tsx:96-104` grava o rascunho e retorna antes de `onComplete`; `:184-187` rotula "Salvar Rascunho" |
| G7 | Tabela de OS recentes gravava status direto | `src/components/dashboard/RecentJobsTable.tsx:87-99` passa por `handleStatusChange` (Etapa 283) |
| G8 | Quantidade planejada contada como produzida | `produced_quantity || quantity` tem 0 ocorrências em `src/` e `supabase/`; restou `produced_quantity || 0` |
| G13 | Desfazer movimentação dizia sucesso sem alterar | `src/features/inventory/hooks/useInventory.ts:214-220` recusa quantidade não positiva e saldo insuficiente; `:237-260` confere as linhas apagadas antes de anunciar sucesso |
| G14 | Relatórios usavam colunas inexistentes | `src/lib/reportBuilder.ts:17` usa `profiles.full_name` (não `display_name`) e `:19,27` usam `maintenance_records.started_at/completed_at` (não `start_time/end_time`) |
| G18 | Push nunca era entregue (aceitar não registrava) | `src/features/notifications/hooks/usePushNotifications.ts:113` faz upsert em `push_subscriptions` quando o operador aceita; `usePushNotifications.test.tsx:55` cobre esse caminho |
| G19 | Números simulados apresentados como reais | 0 ocorrências de `Math.random` em `src/components/dashboard` e `src/pages` |
| G23 | Upload de Word oferecido e recusado pelo balde | `src/components/documents/DocumentUploadModal.tsx:125` aceita só `.pdf` e imagens |
| G24 | Voltar sempre caia no painel inicial | `src/components/navigation/BackButton.tsx:24,47` aceita `fallbackTo` e usa `useBackNavigation`, que rastreia a origem |
| G25 | Chaves de tradução cruas na tela | `jobs.statusUpdated` e `jobs.viewDetailsAndManage` existem nos 3 locales e `src/test/i18nChavesExistem.test.ts:121` barra chave ausente |
| -- | 31 módulos sem importador (varredura de símbolos) | 0 hooks/consts/funções exportados em `src/` sem referência externa fora de testes |

## Parciais - falta banco, CI ou configuração

| # | O que ainda falta | Onde |
|---|---|---|
| G2 | SMTP transacional (2 e-mails/hora no padrão) e `APP_URL` no painel | config do dono no Supabase |
| G9 | Resgate de recompensa sem transação no banco | função/RPC na PR #693 |
| G21 | Deploy de banco/funções ainda não espera o portão de qualidade inteiro | `.github/workflows/deploy.yml:107-109,153-155` usam `needs: [security-scan, test]` |
| G22 | E2E fora do portão e teste de RLS cobrindo 1 de ~131 tabelas | `ci.yml`, `scripts/rls-regression.mjs` |

## Presos ao bloqueio do banco

G5 (trigger `tr_audit_profile_change`), G10 (fila TPM sem produtor), G11 (`approve_maintenance_record`
sem checagem de papel), G12 (upsert de template sem UNIQUE), G15/G16 (policies e `has_role`),
G17 (lockout só no navegador), G20 (`error_logs` sem retenção e policy de staff) e G13 (CHECK de tipo
na movimentação). Todos dependem de DDL/RPC, que nascem como migration na PR #693 e só valem
depois que o Postgres de produção voltar - ver `docs/estado/BLOQUEIO-BANCO-2026-12-05.md`.

## Conclusão para o próximo agente

Dos 25 achados graves de 2026-12-05, **17 já estao corrigidos na `main`**; os outros 8 dependem de
banco, CI ou configuração, não de código de front. Nao reabra G1, G3, G4, G6, G7, G8, G14, G18, G19,
G23, G24 nem G25 sem conferir o arquivo citado acima primeiro.
