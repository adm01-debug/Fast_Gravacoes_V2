# Auditoria planejado × implementado — 2026-12-05

**O que é:** levantamento de tudo que foi planejado para o Fast Gravações (planos de correção, melhoria, implementação e evolução; auditorias e relatórios anteriores; dossiês de pendência; manifestos; regras de negócio do dono) e que **não foi implementado, foi implementado com falha, está parcial ou só foi iniciado** — conferido contra o código e o banco de hoje.

**Base conferida:** `main` @ `5548dc72` (2026-12-05) · banco de produção `uoujzvpecohinketylud` pelo snapshot `origin/contexto` (coletado em 2026-12-04 00:55 UTC; o banco não respondeu a nenhum conector desta sessão — ver seção 2) · PRs abertas #489, #493, #497, #498, #500.

**Fontes cobertas:** todos os documentos de plano/auditoria/relatório do repositório. A auditoria anterior (`docs/estado/BALANCO-DOCS-2026-11-29.md`) já tinha lido os documentos até 29/11 e extraído 2.092 pendências (planos de 50, 100, 190 e 300 etapas, plano UX de 200 etapas, plano Graphify, plano mestre 10/10, QA 00–05, inventário de estado lotes 01–14 e metas, auditorias de 29/05, 14/06 e 18/07, CODE_REVIEW, ESTADO_ATUAL, PENDENCIAS, RELATORIO_CI, balanço de 28/10, `analise-prs/`, ADRs, RUNBOOK, LGPD, retenção, OpenAPI, REGISTRY das funções, dossiês F-001 a F-016). Esta rodada **revalidou as 2.092 contra o código de hoje** e acrescentou o que entrou depois: auditoria técnica 10/10 (28/11), etapas ainda abertas do QA, dossiês alterados após 29/11, `.lovable/plan.md`, `PENDENCIAS.md`, `docs/prod-readiness.md` e as regras de negócio R1–R5 escritas pelo dono — 2.402 itens no total.

**Método:** 15 verificadores leram cada item e conferiram no código e no banco (arquivo:linha). Depois, verificação adversarial em três frentes: (a) todo item "com falha", "iniciado" e todo achado novo passou por um segundo verificador encarregado de derrubá-lo; (b) todo item dado como "corrigido" passou por um verificador encarregado de provar que não estava; (c) cada item aberto foi cruzado com o conteúdo das PRs abertas. Uma amostra de 40 pendências escolhidas a intervalo fixo passou por prova de refutação para medir a taxa de erro (40 de 40 confirmadas como abertas, 5 com descrição ajustada, nenhuma refutada). Marcadores de documento (`[x]`, "feito", ✅) não foram aceitos como prova.

---

## 1. Resumo para o dono

| | Itens |
|---|---:|
| Planejados e conferidos | **2.402** |
| Prontos e funcionando hoje (corrigidos) | **310** |
| Removidos de propósito (obsoletos) | **21** |
| **Ainda faltam** | **2.071** |
| — implementados, mas com defeito | 57 |
| — nada feito | 1.117 |
| — só iniciados | 10 |
| — feitos pela metade | 806 |
| — dependem de painel, segredo ou dado do dono para conferir | 81 |
| Dos que faltam, **já existe o trabalho pronto numa PR aberta** (total ou parcial) | **444** |
| Defeitos novos que nenhum plano listava (confirmados) | **142** |

O que isso significa na prática:

1. **O sistema está andando, mas a produção está travada desde 04/12.** O banco de produção passou a recusar as conexões que o deploy e o backup usam. Desde então, nenhuma mudança de banco ou de funções de servidor chegou à produção, e o backup diário falhou. As telas novas continuam subindo (a Vercel publica o front), então o front de hoje roda sobre o back de 02/12. Detalhe na seção 2.
2. **Um em cada cinco itens que faltam já está feito e parado.** As PRs #493/#497 (unidas na #500) trazem 167 etapas do plano de QA e ~55 migrations de segurança e banco. Estão travadas por um detalhe do portão de qualidade e por terem que passar pela sua aprovação (mexem em banco de produção). A própria #500 tem defeitos que precisam ser corrigidos antes do merge (seção 3).
3. **22 decisões só suas destravam blocos inteiros** — e-mail (nenhum e-mail do sistema sai hoje), chave de IA (assistente e previsões não funcionam), PITR (hoje a perda máxima é de 24h, e o backup de 24h está falhando), Bitrix24 (pela sua nota de 28/11, sai do ecossistema; o código e o menu continuam ativos), funções sem uso. Seção 4.
4. **O que mais pesa no negócio hoje** (seção 5): fotos de produção não abrem; redefinição de senha não funciona; "remover usuário" diz que removeu e não remove; convite de usuário nunca funciona; renomear usuário dá erro; checklist pré-produção deixa a OS seguir incompleta; gamificação e alertas de manutenção nunca rodaram; vários painéis ainda mostram números fixos como se fossem reais.

---

## 2. Urgente — encontrado durante a auditoria (fora dos planos)

| # | O quê | Evidência | Efeito no negócio |
|---|---|---|---|
| U1 | **Banco de produção recusa conexões diretas desde 04/12 04:17 UTC** | Backup diário de 04/12 (run do `db-backup.yml`): `pg_dump: FATAL: the database system is not accepting connections` no pooler `aws-0-ca-central-1`. Deploy de 05/12 05:18 (run 47482654486): `failed to connect to postgres ... Connection terminated unexpectedly`. A PR #500 registra hoje às 11:54 UTC que o Auth responde 503 *connection refused* e que REST/Storage/Realtime respondem. | Deploy de banco e funções parado; backup parado. Login pode estar instável (Auth 503). **Não consegui checar o estado ao vivo**: nenhum conector desta sessão alcança o projeto. |
| U2 | **Deploy de banco/funções falhou em todos os 26 merges desde 04/12 04:17** | `deploy.yml` na `main`: último sucesso 02/12 18:58 (`498672fa`); de `42f5f245` (04/12) até `5548dc72` (05/12) todos `failure`/`cancelled`, sempre no passo "Validate canonical target and pending migrations" (sem conexão). | Correções mergeadas em 04–05/12 que dependem de função de servidor ou migration **não estão em produção** — ex.: teto por IP do Bitrix (#462), migration de resgate de evidências `20261204120000` (#461, confirmada ausente no banco). |
| U3 | **Backup diário falhou em 04/12 e não rodou em 05/12** | `db-backup.yml`: sucesso 01–03/12; 04/12 14:01 `failure` no "Dump schema + data"; nenhuma execução em 05/12. PITR desligado (`pitr_enabled: false`). | Se o banco perder dado agora, o último backup íntegro é de 03/12. Ninguém foi avisado da falha. |
| U4 | **4 migrations aplicadas em produção sem estar na `main`** | Snapshot `migrations.md`: `20261130090000_evidencia_guarda_caminho`, `20261130091000_limites_dos_baldes_de_arquivo`, `20261203120000_remove_sobrecarga_verify_audit_chain`, `20261203140000_publicar_password_reset_requests` — os arquivos só existem na PR #500. | Viola a regra "DDL só por arquivo → PR → merge → deploy". O banco tem estrutura que a `main` não descreve; o próximo deploy pode divergir. |
| U6 | **O backup diário não guarda usuários nem fotos** | `db-backup.yml:5-6,66-67` faz dump só de `public,app_private`; `auth` (usuários e logins) e `storage` (fotos de produção, evidências, TPM, defeitos) ficam fora; o teste de restauração cria usuários de mentira e só conta `jobs` (`:208-260`). | Num desastre, o banco volta sem ninguém conseguir entrar e sem nenhuma foto. |
| U5 | **Mudanças de configuração feitas direto em produção sem registro na `main`** | A #500 registra, pela API de gestão: cadastro público desligado (`disable_signup`, etapa 010), senha mínima 8 (etapa 235), segredo `APP_URL` criado (etapa 007). O snapshot de 04/12 ainda mostra o estado antigo. | Bom para a segurança, mas a `main` e os documentos não sabem disso. Itens marcados como abertos nesta auditoria podem já estar resolvidos no painel (marcados como "PR #500" na coluna de PR). |

---

## 3. Trabalho pronto, parado em PRs abertas

| PR | Estado | Conteúdo | O que trava |
|---|---|---|---|
| [#500](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/500) | aberta, `blocked` | União de #493 + #497: 308 arquivos, +83,9 mil linhas, **167 etapas do plano de QA** marcadas como feitas (a `main` tem 106 das 300; com a #500 seriam 274), ~55 migrations (RLS por operação, admin como curinga no banco, revogar funções do anon, rastreio público sem varredura, crons das rotinas órfãs, backup agendado, chaves do ERP, domínio de estoque/remessas, retenção de logs etc.) | (1) `Lint & Type Check` vermelho só porque a catraca de `any` do servidor está em 76 e a contagem real caiu para 75 — basta atualizar a linha de base. (2) DDL em produção e workflows de CI = sua aprovação (item 8 do Fluxo Git). (3) Os testes de RLS/E2E dependem do Auth, que está 503 (U1). |
| [#493](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/493), [#497](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/497) | abertas, `blocked` | Contidas na #500 | Fechar depois do merge da #500 |
| [#489](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/489) | aberta, `blocked` | Botões órfãos (assistente, eficiência, gêmeo digital, etiquetas) | Sobreposta à #500 em parte |
| [#498](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/498) | aberta, `unstable` | Orçamento de bundle por rota; mermaid fora do `manualChunks` | — |
| [#499](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/499) | rascunho | Outra auditoria de pendências de hoje (`docs/estado/AUDITORIA-PENDENCIAS-2026-12-05.md`), de outro agente | Duplica este trabalho; vale manter só uma |

**Defeitos dentro da #500 que a verificação encontrou (corrigir antes do merge):**

- `20261204100000_f184_190_rls_subselect.sql` **recria** duas policies do balde inexistente `tpm_signatures` que a `20261204094000` tinha acabado de remover.
- `20261204094000_f091_092_094_107_trilhas_storage_indices.sql` **recria** "Staff can insert own log entries" depois que a `20261204080000_f218_f223` tirou do navegador a escrita nas 6 trilhas de segurança — o staff continua gravando direto.
- Os novos chamadores de `security-alert` no navegador (reautenticação, assinatura eletrônica, eventos de segurança, notificações TPM) vão receber 401: a função continua exigindo o segredo de cron, que só o servidor tem.
- `useDetailedAuditTrail` passa a ler `job_status_history` mas mapeia campos que essa tabela não tem — OS, status e autor ficam vazios na trilha.
- O gancho de verificação de senha no servidor (`auth-hooks-password-verification`) foi escrito, mas o Supabase recusou ligá-lo (402 — exige plano pago).
- As fotos de produção continuam sem abrir nas telas internas mesmo com a #500 (ela só tira as fotos do rastreio público).

---

## 4. Decisões que só o dono pode tomar

Sem estas decisões, os blocos ao lado não fecham. Todas estão abertas tanto na `main` quanto na #500.

| # | Decisão | Destrava | Custo / risco |
|---|---|---|---|
| D1 | Contratar/configurar e-mail (Resend ou SMTP próprio) e criar o segredo `RESEND_API_KEY` (etapas 008, 013, 127) | Todos os e-mails: alertas de manutenção, risco de perda, novo dispositivo, relatório diário, reset de senha com volume (hoje o padrão do Supabase permite 2 e-mails/hora) | Assinatura do serviço de e-mail; remetente no domínio da empresa |
| D2 | Assistente técnico e previsões de máquina: dar chave de IA (`LOVABLE_API_KEY`) ou desligar (etapa 018) | `/assistant`, botão flutuante e `ml-predictions` (hoje falham; a tabela de previsões tem 0 linhas e a tela diz "nenhum risco detectado") | Custo de IA por uso |
| D3 | Ligar PITR no banco (etapa 026) | Perda máxima de dado cai de 24h para minutos | Add-on pago do Supabase |
| D4 | Bitrix24: registrar a saída do ecossistema (sua nota de 28/11) e mandar descomissionar (etapa 017) | Tira do ar a rota e o menu `/integrations/bitrix24`, a função `bitrix24-sync` (hoje sem segredo nenhum), as policies abertas de `bitrix24_oauth_*` e ~40 itens de hardening que deixam de fazer sentido | Nenhum; precisa saber o substituto antes de migrar dado |
| D5 | Monitoramento de erros do servidor (`SENTRY_DSN`, etapa 020) | Saber quando o sistema quebra antes do usuário reclamar | Plano do Sentry (tem gratuito) |
| D6 | Bloqueio de login no servidor (etapa 231) | Hoje o bloqueio por tentativas, IP e país é só no navegador: quem chama a API direto passa. O gancho escrito na #500 exige plano pago do Supabase | Upgrade de plano do Supabase |
| D7 | Túnel genérico de banco (`external-db-bridge`, etapa 057): manter endurecido ou desligar | Fecha uma porta de leitura/escrita genérica | — |
| D8 | Destino das 10 funções de servidor publicadas e sem uso (etapas 115, 238–247: `backup-scheduler`, `cleanup-security-logs`, `excel-export`, `image-optimizer`, `metrics-collector`, `validate-login-ip`, `health-monitor`, `cron-cleanup`…) | Agendar as úteis (a #500 já agenda 5) e apagar as mortas | — |
| D9 | Agendar as rotinas sem disparo (etapas 063, 203): rankings da gamificação, inteligência de estoque, resumo de manutenção, fila de notificações TPM | Gamificação e alertas de manutenção passam a existir (hoje nunca rodaram: tabelas com 0 linhas) | — |
| D10 | Aprovar as migrations de banco da #500 (depois de corrigidos os defeitos da seção 3) | ~100 itens de segurança de banco (A.20, A.16) | DDL em produção |
| D11 | Regra da capacidade diária no balanceamento de carga (hoje o sistema usa um percentual como se fossem minutos: 70% vira 70 min/dia) | Sugestões de balanceamento e risco de gargalo corretos | — |
| D13 | Incluir usuários (`auth`) e arquivos (Storage) no backup, com cópia fora do Supabase | Restauração completa de verdade (U6) | Armazenamento externo |
| D12 | Aplicar sugestão de balanceamento (mover OS de máquina) e simulação "e se" da fábrica inteira | Hoje só mostram; não agem | — |

---

## 5. Os mais graves, confirmados por dois verificadores

| # | Área | Problema | Evidência | PR aberta resolve? |
|---|---|---|---|---|
| G1 | Produção | **Fotos de produção não abrem** na OS e no lote: o sistema passou a gravar o caminho do arquivo privado, mas a tela de fotos ainda usa o valor cru como endereço | `src/components/production/ProductionPhotos.tsx:80,93`; usado em `JobDetailsModal.tsx:540`, `LotDetailsModal.tsx:86` | Não (a #500 só tira a foto do rastreio público) |
| G2 | Login | **Redefinição de senha não funciona**: o link aponta para um endereço protegido da Vercel; `APP_URL` ausente no snapshot; SMTP padrão com 2 e-mails/hora | `auth.md:10,261` do snapshot; `approve-password-reset` | Parcial (a #500 registra `APP_URL` criado; o resto depende de D1) |
| G3 | Admin | **"Remover usuário" mostra sucesso e não remove ninguém** (apaga em `profiles` sem policy de DELETE e sem conferir linhas) | `src/components/settings/UserManagement.tsx:183-199` | Não |
| G4 | Admin | **Convite de usuário nunca funciona**: chama a API administrativa do Auth direto do navegador com a chave pública | `UserManagement.tsx:209` | Não |
| G5 | Admin | **Renomear usuário dá erro**: o gatilho `tr_audit_profile_change` grava em colunas que não existem em `operator_status_audit` | snapshot `triggers.md:68`, função `audit_profile_change`; chamado por `UserManagement.tsx:259` | Não |
| G6 | Produção | **Checklist pré-produção deixa a OS ir para produção incompleta** ("Salvar parcial" chama a mesma conclusão), contrariando a regra R1.5 | `src/components/operator/PreProductionChecklist.tsx:72,76,155` → `OperatorView.tsx:72-76` | Não |
| G7 | Produção | Status da OS ainda muda sem validação por caminhos paralelos (tabela de OS recentes no painel, QR, offline) e o banco não tem trava de transição | `RecentJobsTable.tsx:84-106`, `QRScanner.tsx:184`, `useOfflineSync.ts:669` | Não |
| G8 | Indicadores | **Quantidade planejada contada como produzida** em 7 pontos (relatórios de turno, perdas, KPIs, comparação de máquinas) | `produced_quantity \|\| quantity` em `OperatorQuickHistory.tsx:43`, `ShiftSummaryCard.tsx:25`, `LossesTable.tsx:85`, `shiftReportPdf.ts:53`, `MachineComparisonPage.tsx:68`, `KPIDashboard.tsx:88`, `bitrix24-sync/index.ts:707` | Não |
| G9 | Gamificação | **Resgate de recompensa acima do saldo** possível (leitura e gravação sem transação) e gamificação **nunca rodou** (sem agendamento; 0 linhas) | `src/hooks/useGamification.ts:209-248`; `cron.md` sem `calculate-rankings` | Parcial (a #500 agenda o cálculo; o resgate segue sem trava) |
| G10 | Manutenção | **Alertas de manutenção nunca chegam**: fila TPM sem produtor nem agendamento; funções SQL vazias | `process_tpm_notifications_cron`, `check_tpm_schedules_notifications`; fila com 0 linhas | Parcial (a #500 alimenta a fila; e-mail depende de D1) |
| G11 | Manutenção | Aprovação de manutenção **sem checagem de papel no servidor**: grava o aprovador que vem do navegador | função `approve_maintenance_record` | Não |
| G12 | Manutenção | Publicar template TPM **sempre falha** (upsert sem índice único nem policy de INSERT) | upsert `onConflict: 'template_id'`; snapshot sem UNIQUE | Não |
| G13 | Estoque | Desfazer movimentação e transferir item **mostram sucesso sem alterar nada**; transferência em duas gravações soltas; aceita quantidade negativa | `useInventory.ts:184-230`; `InventoryCard.tsx:192` | Parcial (a #500 cria CHECK de tipo nas movimentações) |
| G14 | Relatórios | Relatórios de Equipe e de Manutenção **falham**: usam colunas que não existem | `src/lib/reportBuilder.ts:17,19,27` (`profiles.display_name`, `maintenance_records.start_time/end_time`) | Não |
| G15 | Banco | Qualquer usuário logado **lê todos os defeitos de embalagem** (`USING true`); staff desativado continua lendo perfis e papéis; 12 funções privilegiadas chamáveis sem login; anon com grant de escrita nas 126 tabelas (só a RLS segura) | snapshot `policies.md:156`, `is_staff()`, `grants.md`, `lints.md` | Sim, em boa parte (migrations f033, f086, f236, f287/288, f090 da #500) |
| G16 | Banco | Admin **não tem poder no banco** sobre OS, papéis, IPs bloqueados e limites (o front libera, o banco recusa) | snapshot `policies.md:96`; `has_role` exato | Sim (f031 da #500) |
| G17 | Segurança | Bloqueio por tentativas/IP/país **só no navegador**; qualquer pessoa trava a conta de outra enviando só o e-mail; geobloqueio ignora o modo e vira sempre lista branca | `check-login-lockout/index.ts:442-460`; `auth.md:138` | Parcial (a #500 conta falha só no servidor; o gancho exige plano pago — D6) |
| G18 | Notificações | **Push nunca é entregue**: aceitar o aviso não registra assinatura (`push_subscriptions` = 0); nenhuma rotina transforma as ~1,7 mil notificações em push | `PushNotificationPrompt.tsx:69` | Não |
| G19 | Painéis | **Números fixos/simulados apresentados como reais**: log de "eventos autônomos" gerado com `Math.random`, "Chain Health 100% Secure", CPU/latência fixas no assistente, métricas fixas no painel executivo e no mapa da fábrica, 4 "insights" fixos na auditoria | `AutonomousEventLog.tsx:41` (no `ExecutiveNorthStar`), `AuditAIAdvisor`, `ExecutiveNorthStar.tsx`, `FactoryFloorMap.tsx`, `TechnicalTelemetryPanel.tsx` | Parcial |
| G20 | Erros | **Painel de erros do admin vazio**: o registro de erro não grava o usuário e a única policy de leitura exige o próprio usuário; tabela com ~2,9 mi linhas e 1,3 GB sem retenção | `src/lib/logger.ts`; policy de `error_logs` | Parcial (a #500 cria retenção de 14 dias e policy de staff) |
| G21 | Deploy | **Deploy de banco e funções não espera o portão de qualidade**: roda só os testes unitários antes de aplicar migrations em produção | `.github/workflows/deploy.yml` | Parcial (a #500 faz o front esperar o back e verifica a saúde depois) |
| G22 | CI | E2E fora do portão (nunca bloqueia merge); teste de RLS cobre 1 de ~131 tabelas; nada reconstrói o banco a partir das migrations | `ci.yml` job `quality-gate`; `scripts/rls-regression.mjs` | Parcial |
| G23 | Documentos | Upload de Word (.doc/.docx) é oferecido na tela e **recusado pelo balde** de documentos técnicos | `DocumentUploadModal.tsx:114`; snapshot `storage.md` | Não |
| G24 | Navegação | Botão Voltar sempre cai no painel inicial (não existe hierarquia de rotas); `/documents` sem restrição de papel na rota; 3 confirmações nativas do navegador para exclusões em massa | `BackButton` com `fallbackTo='/'`; `AppRoutes.tsx:249`; `KanbanBoard.tsx:465` | Parcial |
| G25 | Idioma | Chaves de tradução cruas na tela (`jobs.statusUpdated`, `jobs.viewDetailsAndManage`) | `RecentJobsTable.tsx:101`, `JobDetailsModal.tsx:257` | Não |

---


## 6. Placar por área

| Área | Com falha | Pendente | Iniciado | Parcial | Não verificável | Corrigido | Obsoleto | Abertos com solução em PR aberta |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A.1 — Plataforma: segredos, Storage, tempo real e rotinas agendadas | 3 | 20 | 0 | 13 | 2 | 6 | 0 | 20 |
| A.2 — Produção e ordens de serviço (OS) | 3 | 22 | 0 | 35 | 2 | 6 | 0 | 13 |
| A.3 — Planejamento, agendamento e Kanban | 3 | 14 | 0 | 9 | 0 | 6 | 0 | 2 |
| A.4 — Manutenção (TPM) e máquinas | 0 | 55 | 0 | 47 | 2 | 15 | 0 | 32 |
| A.5 — Estoque e logística | 2 | 26 | 0 | 17 | 1 | 6 | 0 | 12 |
| A.6 — Rastreabilidade, QR e rastreio público | 2 | 17 | 0 | 4 | 0 | 13 | 0 | 6 |
| A.7 — Embalagem | 0 | 14 | 0 | 6 | 1 | 7 | 0 | 4 |
| A.8 — Operadores, turnos e gamificação | 0 | 41 | 0 | 18 | 1 | 13 | 1 | 11 |
| A.9 — Indicadores: BI, OEE, KPIs e painéis | 0 | 46 | 0 | 28 | 1 | 34 | 0 | 4 |
| A.10 — Notificações, alertas, e-mail e push | 2 | 30 | 7 | 45 | 4 | 8 | 0 | 10 |
| A.11 — IA: assistente técnico e previsões | 19 | 12 | 2 | 23 | 0 | 6 | 0 | 0 |
| A.12 — Base de conhecimento e documentos | 0 | 9 | 0 | 9 | 0 | 1 | 0 | 0 |
| A.13 — Integrações: Bitrix24, ERP e webhooks | 4 | 38 | 0 | 30 | 3 | 17 | 1 | 7 |
| A.14 — Relatórios e exportação | 1 | 17 | 0 | 10 | 1 | 4 | 0 | 2 |
| A.15 — Login, 2FA e sessão | 4 | 21 | 0 | 28 | 2 | 2 | 0 | 13 |
| A.16 — Segurança: IP, geobloqueio, limite de tentativas e trilha de auditoria | 2 | 46 | 0 | 38 | 10 | 1 | 1 | 31 |
| A.17 — Administração: usuários, permissões e configurações | 7 | 21 | 0 | 11 | 1 | 13 | 9 | 1 |
| A.18 — Navegação, acessibilidade e idioma | 1 | 173 | 1 | 83 | 1 | 48 | 1 | 10 |
| A.19 — Offline, app instalável e desempenho | 0 | 21 | 0 | 25 | 4 | 8 | 1 | 8 |
| A.20 — Banco: regras de acesso (RLS), funções, triggers, grants e migrations | 1 | 88 | 0 | 50 | 5 | 0 | 1 | 93 |
| A.21 — Funções de servidor (Edge Functions) | 0 | 33 | 0 | 29 | 0 | 2 | 0 | 14 |
| A.22 — Testes e portão de qualidade (CI) | 0 | 121 | 0 | 96 | 9 | 18 | 0 | 29 |
| A.23 — Deploy, monitoramento, operação e LGPD | 0 | 40 | 0 | 32 | 10 | 12 | 0 | 18 |
| A.24 — Documentação e processo | 0 | 18 | 0 | 41 | 6 | 3 | 0 | 0 |
| A.25 — Graphify: grafo de código e automação local | 0 | 2 | 0 | 23 | 3 | 0 | 0 | 0 |
| AT — Auditoria técnica 10/10 (2026-11-28) | 2 | 82 | 0 | 17 | 3 | 7 | 2 | 30 |
| EA — ESTADO_ATUAL.md (alterado após 29/11) | 0 | 1 | 0 | 4 | 0 | 1 | 0 | 1 |
| F — Dossiês de pendência F-* alterados após 29/11 | 0 | 3 | 0 | 1 | 0 | 0 | 0 | 3 |
| LGPD — docs/operacoes/LGPD.md | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 |
| PEND — PENDENCIAS.md (raiz) | 0 | 8 | 0 | 7 | 2 | 8 | 1 | 3 |
| PL — .lovable/plan.md | 0 | 1 | 0 | 1 | 2 | 4 | 0 | 2 |
| PR — docs/prod-readiness.md | 0 | 2 | 0 | 2 | 2 | 1 | 0 | 0 |
| QA — Plano de QA — etapas abertas em 05-PROGRESSO | 0 | 65 | 0 | 21 | 2 | 39 | 3 | 61 |
| QAR — docs/qa/00-RESUMO.md | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 0 |
| QN — Achados registrados durante a execução do QA | 0 | 5 | 0 | 2 | 0 | 1 | 0 | 2 |
| RB — RUNBOOK / operação | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| RET — docs/operacoes/RETENCAO-DE-LOGS.md | 0 | 2 | 0 | 0 | 0 | 0 | 0 | 2 |
| **Total** | **57** | **1117** | **10** | **806** | **81** | **310** | **21** | **444** |

## 7. Achados novos confirmados nesta auditoria

Defeitos que nenhum plano listava, encontrados pelos verificadores e confirmados por um segundo verificador que tentou derrubá-los. Os derrubados não aparecem.

| # | Veredito | Achado e evidência | Correção da descrição | Resolvido em PR aberta? |
|---|---|---|---|---|
| N1 | CONFIRMADO | DocumentUploadModal.tsx:114 tem accept=".pdf,.doc,.docx,.png,.jpg,.jpeg". As migrations 20261129260000:22-30 e 20261202144500:27-36 incluem application/msword e o MIME do docx. No snapshot, storage.md:9 mostra technical-documents só com image/jpeg, png, webp, heic, heif e application/pdf, sem msword nem docx, embora migrations.md:287 e :292 deem as duas migrations como aplicadas. Nenhuma das PRs altera os MIME do balde. |  | nao |
| N2 | FALSO POSITIVO | No snapshot, functions/public/get_public_tracking__3190b676b3e11018.sql:9 e :24 devolvem f.production_photos sem tratar. A gravação guarda só o caminho do objeto: ProductionRegistrationModal.tsx:162-163 faz uploadOwnedFile('production-photos', ...) e retorna upload.path. PublicTrackingPage.tsx:295 passa isso para ProductionPhotos, que renderiza <img src={photo}> sem assinar (ProductionPhotos.tsx:79-80). Com balde privado e visitante anônimo, a foto não abre. A pr500 resolve removendo a foto: a migration 20261203200000_f147_rastreio_sem_fotos.sql tira o campo da RPC e a PublicTrackingPage deixa de importar ProductionPhotos. |  | resolve | **VERIFICADO em HEAD**: a 20261203200000_f147 removeu `production_photos` do retorno e a redefinicao seguinte (20261203290000_f025, DROP + CREATE) nao o reintroduz. Do lado cliente, ProductionPhotos/StoredEvidenceImage ja assinam a URL do caminho via useStoredFileUrl. |
| N3 | RESOLVIDO | supabase/functions/REGISTRY.md:37 diz `cron-alert-email \| pg_cron **(painel — não versionado)**`, mas :68-69 lista `cron-alert-email-every-30min` (`20261126120000`) entre os versionados. A migration 20261126120000_restore_internal_cron_calls.sql:110 agenda esse job, e o snapshot cron.md:14 o mostra ativo. A pr500 mexe no REGISTRY.md, mas essas duas linhas continuam iguais (:37 e :69). |  | nao  **RESOLVIDO em b3ed35db5**: REGISTRY.md:37 agora declara `pg_cron (versionado em 20261126120000, ver seção abaixo)`, alinhado com a linha 69. |
| N4 | CONFIRMADO | Na main, docs/qa/05-PROGRESSO.md:257 tem `- [ ] 183 — Comprimir as fotos antes de enviar`. O commit 00b65919 'perf(upload): comprime a foto antes de enviar... (etapa 183)' é ancestral de origin/main, src/lib/imageCompression.ts existe e é usado em ProductionRegistrationModal.tsx:15 e :157. As três PRs marcam [x] 183 (pr500:05-PROGRESSO.md:260, pr489 e pr498:264). |  | resolve |
| N5 | RESOLVIDO | docs/operacoes/RETENCAO-DE-LOGS.md:35-47 diz que cleanup-security-logs é a única que marca unblocked_at em blocked_ips, que ela não tem agendamento e que blocked_ips 'não é desbloqueado por rotina'. No snapshot cron.md há 10 jobs: 3, 7, 9, 12, 13, 22, 35, 39, 40 e 41. Os que usam net.http_post são auto-promote, cron-alert-email, health-monitor e metrics-collector; nenhum chama cleanup-security-logs. O update em blocked_ips está em supabase/functions/cleanup-security-logs/index.ts:66-71. Na main a função ainda exige CRON_API_KEY (index.ts:17-29), além do x-cron-secret. | pr500 resolve, pendente de merge e aplicação: a migration 20261204040000_f063_cron_rotinas_orfa.sql agenda 'cleanup-security-logs-daily' (0 6 * * *) enviando x-cron-secret, e o diff de pr500 em cleanup-security-logs/index.ts remove o segundo cadeado CRON_API_KEY, que derrubaria o job com 401. pr489 e pr498 não mexem nisso. | resolve | **RESOLVIDO no commit seguinte a 87897d552**: docs/operacoes/RETENCAO-DE-LOGS.md dizia que cleanup-security-logs nao tem agendamento, mas o job `cleanup-security-logs-daily` e criado em 20261204040000_f063_cron_rotinas_orfa.sql (06:00 UTC, so quando cron_secret existe). Bloco reescrito, contagem fixa de '10 agendamentos' removida e fonte de verdade apontada para supabase/migrations + REGISTRY.md. |
| N6 | CONFIRMADO | Na main ainda há imports sem versão entre aspas simples: npm:@supabase/supabase-js em approve-password-reset/index.ts:1, cleanup-security-logs:1, tpm-notifications:2, update-operator:1, new-device-alert:1, daily-maintenance-summary:1, security-alert:1, create-operator:1 e check-login-lockout:1 (9 arquivos), mais npm:resend em new-device-alert/index.ts:2. import_map.json mapeia só o especificador '@supabase/supabase-js', não 'npm:@supabase/supabase-js'. A mensagem do commit 63cb5aa3 (PR #377) declara o pin completo. O std de check-login-lockout está fixado em @0.224.0 e não conta. | Nenhuma das três PRs altera esses imports: git show em pr500, pr489 e pr498 mostra as mesmas linhas sem versão, mesmo com o commit 'alinha imports npm das edges com o lockfile (etapa 299)' em pr489/pr498. | nao |
| N7 | CONFIRMADO | Em origin/contexto, a execução mais recente em cron-runs.md é 2026-12-04 00:55:00 UTC (por exemplo, job 3 com 00:45, 00:30 e 00:15). O último commit que tocou cron-runs.md é de 2026-12-04 01:02. O 00-INDEX.md:12, gerado em 2026-12-05 05:14, marca o snapshot do banco como 'desatualizado há 28h19'. Logo, ele não prova que os crons rodaram depois de 04/12 00:55. | É um problema de atualidade do snapshot, não do código. Nenhuma PR trata disso. | nao |
| N8 | CONFIRMADO | `ls supabase/migrations` na main não traz nenhum arquivo para 20261130090000, 20261130091000, 20261203120000 ou 20261203140000. O snapshot migrations.md:289,290,293,294 lista as quatro como aplicadas, e o CHANGELOG.md:12 (2026-12-04 00:55) as registra como adicionadas. | pr500 traz os quatro arquivos com os mesmos nomes. Comparando com docs/contexto/supabase/migrations/*.sql, o conteúdo é igual, salvo o ';' final. pr489 e pr498 não trazem nenhum deles. | resolve |
| N9 | CONFIRMADO | tables/public/password_reset_requests.md mostra 'realtime (publication) \| sim' e replica identity default. Em lints.md aparece INFO realtime_replica_identity:public.password_reset_requests, e o CHANGELOG.md:10,13 registra a entrada nova no realtime. policies.md:172 mostra 'Anyone can request password reset' com INSERT para anon e authenticated, WITH CHECK (status='pending'). Os índices são só pkey, email, reviewed_by e status; não há índice único parcial para pedido pendente. O SELECT continua restrito a coordenador e gerente. | pr500 resolve os dois riscos: 20261203230000_f089_indice_pedido_senha_unico.sql cria UNIQUE (user_email) WHERE status='pending', e 20261203280000_f024_pedido_senha_por_rpc.sql cria a RPC request_password_reset e faz DROP POLICY 'Anyone can request password reset'. pr489 e pr498 só trazem 20261203090000_realtime_password_reset_requests.sql, que adiciona a tabela à publicação e não reduz o risco. | resolve |
| N10 | AJUSTADO | Em 20261130000100_erp_api_keys_admin_policy.sql:24-29 a policy usa app_private.has_role(auth.uid(), ...) sem subselect. lints.md:37 traz policy_auth_fn_not_wrapped para erp_api_keys, adicionada no CHANGELOG.md:35. Há 4 lints fk_without_index, e lints.md:13 é erp_api_keys_created_by_fkey. Esse lint de FK, porém, entrou no CHANGELOG.md:475 em 2026-11-24, antes da migration 20261130000100. | Versão correta: a policy de 20261130000100 trouxe o +1 policy_auth_fn_not_wrapped, mas a FK erp_api_keys.created_by sem índice já existia desde 24/11 e não foi causada por essa migration. pr500 recria a policy com (SELECT auth.uid()) em 20261204100000_f184_190_rls_subselect.sql:300-302, mas nenhuma migration de pr500 cria índice em erp_api_keys(created_by). pr489 e pr498 não mexem nisso. | parcial |
| N11 | AJUSTADO | 20261129230000_restore_increment_sheet_view_count_execute.sql:5 faz só GRANT EXECUTE ... TO authenticated, sem anon. 20260619155918:2 revogou de anon, authenticated e public. Em produção a função continua executável por anon (functions.md mostra 'anon, authenticated, service_role'; lints.md:129 traz rpc_anon_executable). O próprio comentário da 20261129230000:2-3 diz que 'o grant foi refeito por fora do versionamento'. | Versão correta: o EXECUTE de anon em produção vem do grant feito fora das migrations (ou de default privileges), não da 20261129230000, que concede só a authenticated. A conclusão vale: anon segue podendo chamar e nada versionado reaplica o REVOKE de anon. pr500 resolve com 20261203170000_f236_revogar_anon_funcoes_privilegiadas.sql, que faz REVOKE EXECUTE FROM PUBLIC e FROM anon em todas as funções de public, exceto get_public_tracking. | resolve |
| N12 | AJUSTADO | tables/app_private/runtime_config.md: RLS habilitado = não, policies 0. lints.md:7 é ALTA secdef_mutable_search_path para app_private.runtime_config_get(p_key text). Atenuantes: functions.md:25 mostra a coluna 'EXECUTE (roles API)' vazia, ou seja, nenhum papel da API executa a função, e project-config.md:8 mostra só public e graphql_public expostos no PostgREST. Ela só é alcançada por quem a chama com SECURITY DEFINER: functions_base_url, notify_loss_risk, trigger_auto_promotion e trigger_send_tpm_email. | Versão correta: os três fatos procedem (sem RLS, SECURITY DEFINER, sem search_path), mas a exposição é indireta. anon e authenticated não têm EXECUTE e app_private não está exposto, então 'a mais sensível' é exagero. pr500 fixa o search_path com 20261203150000_f012_search_path_todos_os_schemas.sql, que roda ALTER FUNCTION ... SET search_path em toda função SECURITY DEFINER sem search_path, incluindo app_private. Nenhuma migration de pr500 habilita RLS em app_private.runtime_config. | parcial |
| N13 | FALSO POSITIVO | lints.md:128 traz rpc_anon_executable para public.has_permission(_permission text) e lints.md:134 para public.update_shipment_status(p_shipment_id uuid, p_status text). No docs/qa/04-PLANO.md, a etapa 236 (linha 4631) cita get_user_role, has_role, has_any_active_role e is_staff; a 287 (linha 5640) cita snapshot_cron_health, rollup_cron_p95_daily e verify_audit_chain; a 288 (linha 5659) cita assign_packaging_task, record_packaging_defect, check_and_notify_kpi_alert e increment_sheet_view_count. Nenhuma delas cita has_permission ou update_shipment_status. Só a linha 1760 fala de forma genérica em 'revise as 13 funções'. | pr500, em 20261203170000_f236_revogar_anon_funcoes_privilegiadas.sql, revoga EXECUTE de PUBLIC e anon em todas as funções de public, exceto get_public_tracking, o que cobre as duas. O comentário da migration cita update_shipment_status de forma explícita. pr489 e pr498 não mexem nisso. | resolve | **VERIFICADO em HEAD**: a 20261203170000_f236 revoga EXECUTE de PUBLIC e de anon em TODAS as funcoes de public (exceto get_public_tracking) e regranta para authenticated/service_role; a 20261205120500_f090 repete a varredura e emite WARNING `sobras` se alguma sobrar. has_permission e update_shipment_status estao cobertas pela varredura, nao precisam ser citadas por nome. |
| N14 | RESOLVIDO | docs/prod-readiness.md:128 diz 'Migrations SQL no repo: **245**'. Hoje há 285 arquivos *.sql em supabase/migrations, e o snapshot migrations.md lista 288 versões aplicadas. | pr500, pr489 e pr498 mantêm docs/prod-readiness.md:128 com 245. | nao  **RESOLVIDO em b3ed35db5**: prod-readiness.md:128 agora diz **360**, contagem real da pasta depois do merge da #500 (360 arquivos, sem sha256 nem timestamp repetido). |
| N15 | RESOLVIDO | src/features/jobs/services/jobsService.ts:188-196 diz que o gatilho `update_jobs_updated_at` NAO existe em producao; snapshot triggers.md:36 `\| public.jobs \| update_jobs_updated_at \| BEFORE \| UPDATE \| ROW \| enabled \| public.update_updated_at_column \|` (tambem em tables/public/jobs.md:187). A funcao faz `NEW.updated_at = now();`, entao o carimbo manual em jobsService.ts:226 (`updated_at: updates.updated_at ?? new Date().toISOString()`) e em :253 e sobrescrito pelo gatilho, ou seja, e redundante. A trava `.eq('updated_at', esperado)` (:228) continua valendo, porque quem move a marca e o gatilho. A consequencia citada no comentario (gravacao fora do servico nao move a marca) e falsa. | Corrigir o comentario e tirar o carimbo manual (o gatilho ja cuida). Nenhuma PR mexe nessas linhas: pr500, pr489 e pr498 so alteram getAll/getAllWithMeta. | nao | **RESOLVIDO nesta rodada**: `CREATE TRIGGER update_jobs_updated_at BEFORE UPDATE ON public.jobs` existe em supabase/migrations/20251212212803 e nenhuma migration o remove (grep por DROP TRIGGER nao retorna nada). O comentario em jobsService.ts:259 afirmava o contrario; reescrito explicando que o carimbo manual e redundante de proposito. |
| N16 | CONFIRMADO | jobsService.ts:113-121 faz um unico DELETE `.in('id', allowed)` seguido de `if (deleteError) throw deleteError;`, sem tratar o codigo 23503. Snapshot relationships.md: `public.shipments \| job_id \| public.jobs \| id \| RESTRICT` e `public.production_losses \| job_id \| public.jobs \| id \| RESTRICT`. Ha ainda FKs NO ACTION que travam da mesma forma: machine_downtime, shift_occurrences e shift_pending_tasks. bulkDeleteBlocker (pending-queue.ts:81-93) e o gatilho validate_job_delete_allowed so olham produced_quantity, lost_pieces e status. Uma OS cancelada que ja tem remessa ou perda passa no filtro, o DELETE falha por FK e o lote inteiro e perdido com um erro generico. | Tratar o 23503 (ou checar os filhos antes) e devolver a OS bloqueada em `refused`. A lista de FKs que bloqueiam inclui machine_downtime, shift_occurrences e shift_pending_tasks, alem de shipments e production_losses. | nao |
| N17 | CONFIRMADO | src/components/dashboard/RecentJobsTable.tsx:84-106 faz `supabase.from('jobs').update(updateData).eq('id', jobId)`, com actual_start_time e actual_end_time carimbados nas linhas 88-91, sem assertTransition, sem trava de updated_at e sem passar por jobsService.updateStatus. Tambem sobrescreve actual_start_time numa retomada e nao exige o cancel_reason. Esta em uso: :179 `onStatusChange={handleStatusChange}`, e o componente e carregado em src/pages/Index.tsx:75. |  | nao |
| N18 | AJUSTADO | src/hooks/useOfflineSync.ts:653-670: no ramo online, o update grava `status: 'finished'` e actual_end_time sem assertTransition e sem `.eq('updated_at')`, como o item descreve. Porem registerProductionOffline nao tem nenhum chamador em src: aparece so na definicao (:653) e na exportacao (:796), via OfflineSyncContext. Ou seja, e API morta. O replay offline (src/lib/offline/replayPendingAction.ts:36-52) aplica a trava otimista (`if (baseUpdatedAt) query = query.eq('updated_at', baseUpdatedAt)`), mas tambem nao chama assertTransition. | Versao correta: o ramo online de registerProductionOffline nao valida a transicao nem usa trava, mas a funcao nao tem chamador hoje, entao o risco e latente. O replay offline de 'register_production' tem trava de updated_at e nao valida a transicao. | nao |
| N19 | CONFIRMADO | jobsService.ts:277 `if (!(current.status === 'packaging' && current.actual_end_time))`. Antes disso, :260 `assertTransition(current.status, status)`, e jobStateMachine.ts:13-23 nao tem a chave 'packaging' (comentario das linhas 8-12: 'saíram do mapa'). Partindo de 'packaging', a transicao para 'finished' lanca erro antes da linha 277, entao o ramo nunca executa: codigo morto. |  | nao |
| N20 | CONFIRMADO | src/types/job.ts:3 e src/features/jobs/types/job.schema.ts:3 ainda listam 'buffer' e 'packaging'; o mesmo vale para src/types/scheduling.ts:13-14. Mapas de rotulo e ordem: useKanbanDragDrop.ts:144-145 ('buffer': 'Buffer', 'packaging': 'Embalagem') e DroppableColumn.tsx:55-56; constants/index.ts:16 e :31. Atenuante: o CHECK do banco continua aceitando os dois valores (tables/public/jobs.md:68, jobs_status_check), e jobStateMachine.ts:8 documenta isso como historico. Portanto o tipo bate com o banco, mas nenhuma transicao leva a esses estados. |  | nao |
| N21 | CONFIRMADO | src/pages/KioskPage.tsx:18 desestrutura `{ jobs, refetchAll, isLoading, getTechniqueById, getMachineById } = useSchedulingData()` sem pegar `error`, embora o hook exponha esse campo (WeeklyCalendar usa `error: schedulingError`). A renderizacao trata so `isLoading` (:121-127) e depois renderiza KioskMode com a lista. Se a leitura falha, o operador ve a lista vazia sem aviso. So o refresh manual mostra toast (:31-33). |  | nao |
| N22 | CONFIRMADO | src/features/packaging/hooks/usePackagingSlaOverrides.ts:107 exporta resolveEffectiveSlaSettings, mas o grep em src (inclusive testes) so encontra a propria definicao. computeSla (usePackagingSettings.ts:61-86) reimplementa a mesma prioridade (cliente+tecnica > cliente > tecnica > global) dentro da propria funcao, e e ela que todos os consumidores chamam: PackagingSlaAlerts, PackagingTaskCard, PackagingDashboard, usePackagingOverdueCount, entre outros. |  | nao |
| N23 | CONFIRMADO | src/pages/WeeklyCalendar.tsx:365 `onShowOnboarding={() => {}}` (o mesmo vale para onExportPdf e onExportICal em :363-364). CalendarToolbar.tsx:158 liga o botao com `onClick={onShowOnboarding}`, entao o botao aparece na tela e nao faz nada. Na pr500, pr489 e pr498 a linha so muda de posicao (pr500:379) e continua `() => {}`. |  | nao |
| N24 | AJUSTADO | O segredo de fato nao existe: na secao 'Secrets (apenas nomes)' de edge-functions.md:40-55 nao aparece LOVABLE_API_KEY, e ml-predictions/index.ts:22 lanca 'LOVABLE_API_KEY not configured'. No hook, porem, a perda principal acontece em src/features/maintenance/hooks/useTPMAlertMutations.ts:116 `if (!mlError && mlResult?.predictions)`. functions.invoke devolve o erro em vez de lancar, entao mlError e descartado sem log e o catch das linhas 135-137 nao chega a rodar (ele so cobre excecoes, e mesmo assim so registra um logger.warn). Sem alertas estaticos, o onSuccess mostra 'Diagnóstico concluído: Nenhum novo risco detectado.' (:199). | Versao correta: o erro do ml-predictions e descartado em silencio na linha 116, pelo `if (!mlError ...)` sem log nem aviso. O catch das linhas 135-137 so pega excecoes lancadas. O efeito para o usuario se confirma: ele ve 'Nenhum novo risco detectado'. A pr500, pr489 e pr498 so trocam a versao do supabase-js em ml-predictions/index.ts:1. | nao |
| N25 | CONFIRMADO | src/features/maintenance/components/PredictiveHealthCard.tsx:16-27: só desestrutura `{ data: prediction, isLoading }` (sem isError) e a query é `.eq('is_active', true).order('created_at',{ascending:false}).maybeSingle()` sem `.limit(1)`. Com 2 linhas ativas o maybeSingle devolve erro (PGRST116), a queryFn lança na linha 27, `prediction` fica undefined e a linha 44 mostra 'Sem predição disponível'. A janela existe: supabase/functions/ml-predictions/index.ts:234-262 insere antes de desativar, e o update da desativação não confere o erro (linhas 257-262), então duas ativas podem ficar para sempre. O comentário das linhas 229-233 diz que 'a leitura resolve por risk_score', o que não vale para este card. Snapshot tables/public/machine_predictions.md: não há índice único parcial em (machine_id) WHERE is_active, só idx_machine_predictions_machine_id (btree, não único). | Nenhuma PR toca PredictiveHealthCard.tsx. pr500/pr489/pr498 só trocam a versão do supabase-js em ml-predictions/index.ts:1. | nao |
| N26 | CONFIRMADO | supabase/functions/cleanup-security-logs/index.ts:13 exige CRON_SECRET (requireCronSecret com failClosed) e as linhas 17-30 exigem CRON_API_KEY: sem ela responde 401 nas linhas 18-22. Snapshot edge-functions.md, seção 'Secrets (apenas nomes)': CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_*, VAPID_*. CRON_API_KEY não aparece. A função está ACTIVE v357. Agravante: mesmo que a chave existisse, um único `Authorization: Bearer` não pode bater com os dois segredos; só funcionaria mandando `x-cron-secret` e `x-api-key` separados. | Faixa correta: linhas 13 e 17-30, e não 13-17. A pr500 (git diff origin/main...pr500 -- supabase/functions/cleanup-security-logs/index.ts) remove todo o bloco do CRON_API_KEY e deixa só o guard do CRON_SECRET. | resolve |
| N27 | CONFIRMADO | src/features/maintenance/hooks/useTPMLifecycleMutations.ts:279-312: o mutationFn faz `.from('maintenance_schedules').update(data)` com os campos machine_id, maintenance_type_id, name, description, interval_days, next_due_at e estimated_duration_minutes, sem motivo e sem insert em tabela de auditoria. Snapshot tables/public/maintenance_schedules.md: 13 colunas, nenhuma de motivo ou de quem alterou (só created_by). O único trigger é update_maintenance_schedules_updated_at, que chama update_updated_at_column; não há trigger de auditoria. | Nenhuma PR toca o hook. A pr500 só cita maintenance_schedules em migrations de publicação realtime (20261203140000) e de policies; nenhuma adiciona auditoria. | nao |
| N28 | RESOLVIDO | supabase/functions/REGISTRY.md:37 diz `\| cron-alert-email \| pg_cron **(painel — não versionado)** \|`, mas as linhas 62-72 ('Versionados em supabase/migrations/') listam `cron-alert-email-every-30min` (`20261126120000`). A migration supabase/migrations/20261126120000_restore_internal_cron_calls.sql existe e o snapshot cron.md:14 traz o job 39 cron-alert-email-every-30min `*/30 * * * *` ativo. | A pr500 altera REGISTRY.md só por volta da linha 89 (texto sobre CRON_API_KEY e WEBHOOK_API_KEY). A linha 37 continua contraditória. | nao  **RESOLVIDO em b3ed35db5**: REGISTRY.md:37 agora declara `pg_cron (versionado em 20261126120000, ver seção abaixo)`, alinhado com a linha 69. |
| N29 | CONFIRMADO | src/components/production/ProductionPhotos.tsx:80 e :93 usam `src={photo}` e `src={photos[selectedPhotoIndex ?? index]}` sem assinar URL. O gravador ProductionRegistrationModal.tsx:162-163 grava `upload.path` (storage.ts:34-45 devolve `${user.id}/${path}`). A migration 20261129250000_etapa022_normalizar_evidencias.sql:51-58 converteu jobs.production_photos para o formato `<balde>/<caminho>`. O snapshot storage.md mostra production-photos com público = 'não'. Consumidores afetados: JobDetailsModal.tsx:540-541, LotDetailsModal.tsx:42-43 e 86, PublicTrackingPage.tsx:293-298. Existe helper de URL assinada em storage.ts:54-60 (parseStoredFileRef e a URL de exibição), mas o componente não o usa. | A pr500 só retira ProductionPhotos e production_photos da PublicTrackingPage (etapa 025). JobDetailsModal e LotDetailsModal continuam passando caminho cru ao componente, que não foi alterado. pr489 e pr498 não tocam o assunto. | parcial |
| N30 | AJUSTADO | src/features/inventory/components/inventory-page/BatchQRLabelModal.tsx:2 importa `Maximize2`, e o grep mostra que é a única ocorrência no arquivo: o import está sem uso. Porém eslint.config.js:55 tem `@typescript-eslint/no-unused-vars: off` e tsconfig.app.json:18 tem `noUnusedLocals: false`, então nem lint nem typecheck acusam. | Versão correta: import morto e cosmético, que não quebra lint nem CI. pr500, pr489 e pr498 voltam a usar Maximize2 (git show pr489:...BatchQRLabelModal.tsx:87, `{expanded ? <Minimize2/> : <Maximize2/>}`), e o import deixa de ser morto. | resolve |
| N31 | AJUSTADO | src/features/inventory/hooks/useInventory.ts:259-280: o select `'*, profiles:user_id (full_name), inventory_items:item_id (name)'` com order created_at desc não tem limit nem range. É usado sem itemId em InventoryHistoryTable.tsx:16 e InventoryPage.tsx:48. Porém o servidor corta em max-rows (~1000) sem avisar (snapshot regras/07-REGRAS-DE-NEGOCIO.md:3808-3810 e context.json, sobre fetchAllRows). O snapshot stats.md:42 mostra public.inventory_movements com ~0 linhas, e a consulta aparece em stats.md:193 (~103.3k chamadas, média de 19.69 ms). | Versão correta: não 'cresce sem teto'. A resposta é truncada em ~1000 linhas sem sinalização (o histórico some sem aviso acima disso), e hoje a tabela está praticamente vazia. A pr500 só expõe error e refetch de useInventory (linhas 240-246) e não mexe em useInventoryMovements. | nao |
| N32 | CONFIRMADO | src/pages/ExecutiveDashboard.tsx:155-168 traz `if (error \|\| !kpis)` com EmptyState e botão 'Tentar novamente' (etapa 268). As linhas 169-181 repetem a mesma condição `if (error \|\| !kpis)` com o Card antigo 'Erro ao carregar dashboard'. O segundo bloco é inalcançável porque o primeiro sempre retorna. | Pequena imprecisão: a condição é idêntica, mas o corpo é diferente (o Card antigo, não o EmptyState). Nenhuma PR toca ExecutiveDashboard.tsx. | nao |
| N33 | CONFIRMADO | src/pages/ExecutiveDashboard.tsx:56-59 (comentário e `const { isManager } = useRBAC()`) e :343 (`{isManager && (` no botão de salvar a meta). Snapshot tables/public/business_config.md: a policy UPDATE 'Apenas gestores podem atualizar configs' tem USING `app_private.has_role((SELECT auth.uid()), 'manager')`, e o INSERT 'Gestores podem inserir configs' é igual. Não existe policy ALL para admin ou coordinator. O snapshot functions/app_private/has_role__582c15feaee5796c.sql compara `role = _role` exato, sem hierarquia, então admin e coordenador só leem a meta. AuthProvider.tsx:505 usa `isManager: role === 'manager'`. | Fato confirmado; a regra desejada é decisão de negócio do dono. A pr500 só cita business_config na lista de policies de INSERT a restringir (migration f087), sem abrir o UPDATE para admin ou coordenador. | nao |
| N35 | AJUSTADO | src/hooks/useGamification.ts:163-189: a consulta de saldo descarta o erro das duas leituras (`const { data: achievements } = ...` em :170 e `const { data: redemptions } = ...` em :178, nenhum `if (error)`). O `error` exposto em :263 vem de 4e69732e e cobre só ranking, conquistas e recompensas, não o saldo: se a leitura falha, a tela mostra saldo 0 sem aviso. O resgate em :215-229 também ignora os dois erros. Se falhar a leitura de operator_achievements, earned=0 e o resgate é bloqueado ('Saldo insuficiente'), lado seguro. Se falhar a leitura de reward_redemptions, spent=0, o saldo sai inflado e o insert em :239 passa: dá para resgatar além do saldo. O snapshot tables/public/reward_redemptions.md mostra 'Triggers: _nenhum_', então o banco não segura isso. | O saldo também não mostra o erro: a consulta de saldo (:163-189) e o resgate (:215-229) ignoram as duas leituras. O risco real é resgatar acima do saldo quando a leitura de reward_redemptions falha (spent=0), e nenhum trigger no banco impede. A frase 'vê saldo correto' está errada. | nao |
| N36 | CONFIRMADO | stats.md (contexto 2026-12-04): operator_rankings 0, gamification_rewards 0, reward_redemptions 0, operator_achievements 0. O cron.md não tem nenhum job de rank, gamificação ou recompensa. No front, o único acesso a reward_redemptions é useGamification.ts:179/199/224/239 (select e insert com status 'pending'). Não há update de status em lugar nenhum de src nem de supabase/functions, ou seja, não existe fluxo de aprovação. Também não há tela nem função que crie gamification_rewards (só o select em :154). calculate-rankings grava operator_rankings e operator_achievements (index.ts:209-302), mas só roda por disparo manual (mutation em useGamification.ts:133). |  | parcial |
| N37 | CONFIRMADO | src/lib/oeeExport.ts:22 exporta `exportOEETabledData`, importado só por testes (src/lib/oeeExport.test.ts, src/test/exportRegression.test.ts, src/test/exportSimulation.test.ts). A tela usa outra implementação: src/pages/OEEDashboard.tsx:61 importa `exportOeeCsv/exportOeePdf` de src/features/analytics/lib/oeeReportExport.ts:19/46 (uso em :211/:213). Nenhuma PR remove src/lib/oeeExport.ts, e o diff de OEEDashboard nas PRs não mexe nos imports de exportação. |  | nao |
| N38 | AJUSTADO | src/features/analytics/components/efficiency/BalancingTab.tsx (82 linhas) só lista ocupação e sugestões, sem nenhum onClick ou Button. O commit 5041b293 'remove botao de balanceamento que nao aplicava nada (etapa 083)' tirou o botão. Mas balanceamento com ação existe em outras telas: src/components/planning/LoadBalancingPanel.tsx:32 `handleApplyBalancing` (usado em :130/:277) e src/components/kanban/KanbanAIAdvisor.tsx:35/274 `applyBalancingSuggestion` via useLoadBalancingWithActions. | Só a aba de balanceamento do EfficiencyDashboard é somente leitura (o botão, não um cabeçalho 'Aplicar', saiu em 5041b293). Balanceamento com ação existe no LoadBalancingPanel do planejamento e no KanbanAIAdvisor. Lacuna menor: a aba poderia apontar para essas telas. | nao | Resolvido em c09963a87: a aba agora usa useLoadBalancingWithActions (mesmo hook do KanbanAIAdvisor e do LoadBalancingWidget) e oferece "Mover para <maquina>"; o prop passou a ser LoadBalancingSuggestion, que carrega jobId e suggestedMachineId. O teste que travava a ausencia do botao foi invertido para exigir que o clique chame applySuggestion. |
| N39 | AJUSTADO | Math.random existe nos três arquivos, mas nenhum gera dado de produção falso. ProductionRegistrationModal.tsx:159 e LotInspectionsTab.tsx:63 usam como sufixo de nome de arquivo no storage (`${Date.now()}-${Math.random()...}`). CreateLotModal.tsx:30-34 usa em `generateLotNumber()`, que só sugere 'LOT-yyyyMMdd-XXXX' ao clicar 'Gerar' (:49). O campo continua editável e o banco tem `production_lots_lot_number_key UNIQUE (lot_number)` (snapshot tables/public/production_lots.md), então colisão vira erro e não dado duplicado. | Não há dado inventado exibido como real. Dois usos são sufixo de nome de arquivo e um é sugestão de número de lote, protegida por UNIQUE no banco. No máximo é estilo: crypto.randomUUID seria preferível. | nao |
| N40 | CONFIRMADO | supabase/functions/send-loss-risk-alert/index.ts:173-206 conta `sentCount` por lote e só lança erro se todos os lotes falharem (:201). Com falha parcial, :215 devolve `{ success: true, notified: subscriberEmails.length }` e ignora sentCount. pr500 (:218), pr489 e pr498 (:215) mantêm a mesma linha; o diff delas nesse arquivo só mexe no bump do supabase-js e na autenticação. |  | nao |
| N41 | CONFIRMADO | supabase/functions/tpm-notifications/index.ts:93-110: o laço sobre maintenance_schedules só pula a máquina com manutenção em andamento e depois faz `// Lógica de severidade e throttling aqui...` + `console.log('Verificando máquina...')` (:108-109). Nada é enfileirado. O laço continua igual em pr500 (:117-118), pr489 e pr498 (:111-112). pr500 cria um alimentador fora da edge function: migration 20261204090000_f132_alimenta_fila_tpm.sql com `enqueue_tpm_maintenance_notifications()` (que usa tpm_severity_configs e faz throttle) e cron.schedule (:240-243). |  | parcial |
| N42 | CONFIRMADO | src/features/notifications/hooks/useWebPushNotifications.ts:188-208 só verifica `error` do invoke e mostra `toast.success('Notificação de teste enviada!')`. Mas send-push-notification/index.ts:330 responde HTTP 200 `{ success: true, message: 'No subscriptions found', sent: 0 }` e :410-420 responde 200 `success: true, sent: successCount` mesmo com sent 0 (todas falharam). O hook nunca lê `data.sent`. Nenhuma PR toca o hook. |  | nao |
| N43 | CONFIRMADO | supabase/functions/ml-predictions/index.ts:257-262: `await supabase.from('machine_predictions').update({ is_active: false }).eq('machine_id', ...).eq('is_active', true).neq('id', newPrediction.id);` descarta o resultado e não lê error. Impacto limitado: o insert vem antes (:234-253), então numa falha ficam duas previsões ativas, e o comentário em :229-233 diz que a leitura resolve por risk_score. As PRs só fazem o bump do supabase-js nesse arquivo (2 linhas de diff). |  | nao |
| N44 | CONFIRMADO | A rota /assistant (src/routes/AppRoutes.tsx:247) renderiza src/pages/TechnicalAssistantPage.tsx. O parser SSE em :92-121 faz `chunk.split('\n')` sem buffer entre chunks: linha partida vira JSON inválido, cai no catch vazio e o token se perde. Além disso, o `break` no [DONE] (:105) só sai do for interno. Nenhum arquivo de teste importa TechnicalAssistantPage. ChatArea.test.tsx só cobre a barra de ações (copiar, botões), na main e nas versões de pr500 e pr489. O mesmo padrão aparece em src/components/assistant/TechnicalAssistant.tsx:72-92. |  | nao |
| N45 | CONFIRMADO | Snapshot tables/public/erp_api_keys.md seção Grants: anon e authenticated com DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. Há 1 policy só ('Managers and admins can manage API keys', ALL, roles authenticated, has_role manager/admin). anon não tem policy, então a RLS o bloqueia por padrão. A barreira é só a RLS; TRUNCATE não passa por RLS, mas também não é exposto pelo PostgREST. A tabela existe em produção, embora o comentário da migration da pr500 diga que 'NUNCA existiu'. | pr500 supabase/migrations/20261204050000_f062_erp_api_keys.sql faz REVOKE ALL FROM anon e GRANT SELECT,INSERT,UPDATE,DELETE TO authenticated. Esse GRANT não retira TRUNCATE, REFERENCES nem TRIGGER, que já estão concedidos a authenticated. Falta um REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.erp_api_keys FROM authenticated. É DDL: deixar para o dono. | parcial |
| N46 | AJUSTADO | O case 'clear-tokens' está em supabase/functions/bitrix24-sync/index.ts:1288-1297, não em 1257-1287 (esse trecho é o oauth-callback). Ele roda delete().neq('id','0000...') em bitrix24_oauth_tokens, não confere o erro do delete e não grava em bitrix24_sync_history: o logSyncHistory só cobre pull/push/webhook (:1316). O snapshot bitrix24_oauth_tokens.md mostra só o trigger updated_at, sem auditoria. A ação não é aberta: passa por requireElevatedRole, que exige coordinator/manager/admin (:961-968). Na UI, Bitrix24SyncPanel.tsx:184-192 chama clearTokens() direto, sem diálogo de confirmação (useBitrix24Sync.ts:93-99). | Defeito real: falta confirmação na UI e registro em histórico/auditoria; é restrito a papel elevado e as linhas citadas estão erradas. pr489 e pr498 só trocam a versão do supabase-js nesse arquivo; pr500 não mexe no clear-tokens. Prioridade baixa: segundo a memória do usuário (notas project_bitrix24_*), o Bitrix24 vai sair do ecossistema e não se deve investir em hardening dele. | nao |
| N47 | CONFIRMADO | src/components/settings/SettingsGeneralTab.tsx:136 tem '<p className="font-medium">Lovable Cloud</p>... Conectado' e src/components/settings/SettingsBackupTab.tsx:31 tem "name: 'Lovable Cloud', desc: 'Banco de dados', status: 'Conectado', connected: true". Além do nome errado, o status 'Conectado' é fixo no código. | Nenhuma das PRs 500/489/498 altera esses dois arquivos (grep 'Lovable' nos diffs de src vazio). | nao |
| N48 | CONFIRMADO | .env.example:28 VITE_MASTER_API_DISPLAY_KEY= (comentário :25-27 manda definir na Vercel) e docs/agentes/vercel-deploy.md:59-60 lista a variável em 'Também lidas pelo código'. Um grep em *.ts/*.tsx/*.mjs/*.js/*.yml do repo não acha nenhum leitor: o MasterAPIPage passou a usar erp_api_keys (useErpApiKeys.ts). | Nenhuma PR toca .env.example ou docs/agentes/vercel-deploy.md. | nao |
| N49 | AJUSTADO | As linhas citadas estão corretas. :184 é o webhook-handler (não o erp-api), e ele usa HMAC de fato (webhook-handler/index.ts:38,82,92 x-webhook-signature/HMAC SHA-256). :345 é o backup-scheduler, cujo x-api-key = BACKUP_API_KEY confere com backup-scheduler/index.ts:42,49. O texto desatualizado de verdade é :33 do securityScheme apiKey: 'Chave estática por function (ex.: ERP_API_KEY, BACKUP_API_KEY)'. Não existe ERP_API_KEY: o erp-api compara o SHA-256 do x-api-key com a tabela erp_api_keys (erp-api/index.ts:44-50), gerida pelo painel ErpApiKeysPanel. | Corrigir docs/operacoes/openapi-edge-functions.yaml:33 para dizer que no erp-api a chave fica cadastrada no painel e é guardada como hash na tabela erp_api_keys. Nenhuma PR toca o yaml. | nao |
| N50 | CONFIRMADO | supabase/migrations/20260719210000_rate_limit_password_reset_requests.sql:7 cria o UNIQUE INDEX idx_password_reset_requests_one_pending_per_email WHERE status='pending'. migrations.md:191 lista a versão como aplicada (2 statements), mas indexes.md:223-226 e tables/public/password_reset_requests.md (Índices) só têm _email, _reviewed_by, _status e pkey, nenhum UNIQUE parcial. Nenhuma migration posterior remove o índice. src/pages/AuthPage.tsx:174-176 trata o 23505 'enforced by the partial unique index', que não existe: pedidos duplicados entram e só o cooldown de 60s no cliente segura. | pr500 troca o INSERT pela RPC request_password_reset (migration 20261203280000_f024_pedido_senha_por_rpc.sql). A RPC faz SELECT de um pending nas últimas 24h e responde motivo 'pendente', e o AuthPage.tsx passa a tratar resposta.motivo. Sem o índice único a checagem continua sujeita a corrida entre pedidos simultâneos, e pendente com mais de 24h permite duplicata. O drift do índice continua. | parcial |
| N51 | AJUSTADO | supabase/functions/_shared/cors.ts:20-24 DEFAULT_ORIGINS[0] = Deno.env.get('APP_URL') \|\| 'https://fastgravacoes.com.br', e :50 pickAllowedOrigin devolve ALLOWED_ORIGINS[0] quando a origem não está na lista. O snapshot edge-functions.md 'Secrets (apenas nomes)' não lista APP_URL, então vale o fallback. O impacto é menor que o descrito: o fallback só ocorre para origens não permitidas, que o browser bloquearia de qualquer forma, e fast-gravacoes-v2.vercel.app está na lista (:22). O mesmo default morto aparece em approve-password-reset/index.ts:9, e lá ele afeta links. Não verificado aqui que o domínio não responde. | pr500 muda o default em cors.ts para https://fast-gravacoes-v2.vercel.app, o que resolve o item como descrito. Não mexe em approve-password-reset/index.ts:9, que tem o mesmo fallback. pr489/498 não tocam cors.ts. | parcial |
| N52 | CONFIRMADO | auth.md:154-155 mailer_notifications_mfa_factor_enrolled_enabled=false e mailer_notifications_mfa_factor_unenrolled_enabled=false. Os templates existem (auth.md:211-212), mas estão desligados. O MFA está em uso: mfa_totp_enroll_enabled=true (:224), src/components/settings/TwoFactorSetup.tsx:62 faz mfa.unenroll e ProtectedRoute.tsx:61 força /mfa-enrollment. Observação: smtp_host=null (:285), ou seja, o SMTP padrão do Supabase, com limite de envio. | Config de Auth no painel/Management API. Nenhuma PR altera isso: os [auth] adicionados no config.toml das pr500/489/498 só mexem em site_url e additional_redirect_urls. | nao |
| N53 | AJUSTADO | auth.md:257 sessions_inactivity_timeout=0 e auth.md:260 sessions_timebox=0 (não :258), e também sessions_single_per_user=false. No servidor a sessão de fato não expira; jwt_exp=3600 (:148) com refresh ilimitado. Há porém logout por inatividade no cliente: SessionProvider envolve o MainLayout (src/components/layout/MainLayout.tsx:129) com useSessionTimeout warningTimeout=25 + logoutTimeout=5 min (src/features/auth/hooks/useSessionTimeout.tsx:56-57). Esse logout depende da aba aberta e não invalida um refresh token copiado. | Nenhuma PR altera sessions_* (config.toml das PRs só tem site_url/redirects). | nao |
| N54 | CONFIRMADO | auth.md:255-256 security_update_password_require_current_password=false e security_update_password_require_reauthentication=false. No app, src/pages/ResetPasswordPage.tsx aceita qualquer sessão já aberta ('else if (session)', ~:59) e chama supabase.auth.updateUser({ password }) em :92 sem pedir a senha atual. O ReauthContext.tsx:13,66 declara a ação 'change_password', mas ninguém a usa (grep sem outros usos). | Nenhuma PR toca essas flags nem o ResetPasswordPage. | nao |
| N55 | AJUSTADO | Não é defeito do sistema: é nota de contagem/deduplicação do balanço da auditoria (A.15.x/A.16.x iguais contam como 1). Não há arquivo:linha nem objeto de banco a conferir; o lote b_falha_novos.json[12] traz só o texto da regra. Nenhuma das PRs pr500/pr489/pr498 tem relação com isso. | Tratar como instrução de consolidação do relatório, não como achado. Não entra na contagem de defeitos. | nao |
| N56 | CONFIRMADO | src/components/ui/responsive-table.tsx existe na main 5548dc72. O grep por 'responsive-table\|ResponsiveTable' em src só encontra o próprio arquivo (linhas 22/34/54/116), sem nenhum importador. Entre src/components/ui/*.tsx, é o único componente não-teste sem importador. pr500 (commit bda7f8ea 'remover ResponsiveTable sem uso e fechar etapa 215') e pr489 apagam o arquivo (git cat-file: ABSENT). Na pr498 ele continua (EXISTS). | Mergear pr500 ou pr489, que apagam o arquivo. A pr498 não resolve. | resolve |
| N57 | AJUSTADO | Em src/hooks/usePageTitle.ts:29-34 o comentário da Etapa 099 cobre /logistics, /simulation e /status. Em src/routes/AppRoutes.tsx, 11 rotas reais seguem fora de ROUTE_TITLES: /admin/monitoring, /audit, /calendar/monthly, /digital-twin, /inventory, /master-api, /mfa-enrollment, /packaging, /packaging/kiosk, /report-builder e /track (/abc e /operators/productivity são <Navigate>, linhas 222/234). Somando as 3 já cobertas dá 14, o que bate com '3 das 14'. Imprecisão: /inventory e /packaging NÃO ficam com título genérico, porque usam Helmet com <title> próprio (InventoryPage.tsx:121-124, PackagingDashboard.tsx:111-114; DigitalTwin.tsx:48 também). O que falta é o anúncio ao leitor de tela, que só dispara quando o nome vem de ROUTE_TITLES (usePageTitle.ts:79 'if (nome) announce(nome)'). Já /track (PublicTrackingPage) não usa MainLayout nem Helmet, então usePageTitle nem roda ali (único chamador: MainLayout.tsx:63) e a aba mantém o título anterior ou o genérico. Nenhuma PR altera usePageTitle.ts. A pr500 até remove o teste ROTAS_NOVAS_NO_MENU de src/test/pageTitles.test.ts. | Correção: são 11 rotas sem entrada em ROUTE_TITLES. /inventory, /packaging e /digital-twin têm título de aba via Helmet, mas não são anunciadas ao leitor de tela. /track fica sem título e sem anúncio porque não passa por MainLayout. | nao |
| N58 | AJUSTADO | O commit 4c66dcfb (#367) apagou src/components/accessibility/AccessibleIconButton.tsx e FocusTrap.tsx, e o grep não encontra mais nenhum dos dois. Porém o hook src/hooks/use-focus-trap.tsx foi mantido e é usado em AppSidebar.tsx:27/100 (sidebar mobile). Os modais usam Radix (ui/dialog.tsx, sheet.tsx e alert-dialog.tsx importam @radix-ui/react-dialog / react-alert-dialog), que já prende o foco nativamente. O FAB (src/components/navigation/MobileQuickActions.tsx:43-162) de fato não tem armadilha de foco: o backdrop é um motion.div (linhas 77-85) e o menu é uma div simples, com aria-expanded mas sem trap. Nenhuma PR mexe nesses arquivos. | Correção: só o FAB MobileQuickActions está sem armadilha de foco. Os modais Radix prendem o foco sozinhos, e o hook useFocusTrap continua existindo (usado na AppSidebar mobile). | nao |
| N59 | CONFIRMADO | src/pages/KanbanBoard.tsx:181-194: o onClick do 'Desfazer' chama jobsService.update(jobId,{status: job.status, updated_at}) e mais nada. Já jobsService.updateStatus (src/features/jobs/services/jobsService.ts:242-287) grava actual_start_time e operator_id ao ir para 'production' (linhas 265-272), actual_end_time em 'finished' (273-280) e cancel_reason. O undo não reverte nenhum desses campos, também pula assertTransition e não reenvia ao Bitrix24 (o push de syncToBitrix24 com o status novo fica valendo). Nenhuma PR altera KanbanBoard.tsx. | O texto confere (as linhas reais são 181-194). Além dos carimbos de início/fim, o undo também não reverte operator_id nem cancel_reason, e não ressincroniza o Bitrix24. | nao |
| N60 | CONFIRMADO | src/components/navigation/MobileNavigation.tsx:379 tem item={{ id: 'back', icon: ArrowLeft, label: 'Voltar', href: '/' }}. A interface MobileNavItem exige 'href: string' (linha 43). O MobileNavButton nem lê item.href: renderiza <button onClick={handleClick}> (linhas ~107-120), e a navegação real vem do onClick (goBack/confirmIfDirty, linhas 381-385). É placeholder morto, sem efeito funcional. Nenhuma PR toca o arquivo. |  | nao |
| N61 | CONFIRMADO | src/components/design-system/ProductDesignProvider.tsx:52 renderiza {enableToastWithUndo && <ToastContainer />}, ativado em src/providers/AppProviders.tsx:66. ToastWithUndo.tsx exporta ToastContainer(300), showToast(364) e toast(374), mas o grep não acha nenhum chamador de showToast nem do 'toast' do barrel (features/notifications/index.ts:23). Os imports de '@/features/notifications' só trazem hooks (useNotifications etc.). O container fica montado sem que nada dispare toast nele. Nenhuma PR toca esses arquivos. |  | nao | Resolvido em 101b1ba85: useKanbanDragDrop emite toast.undo apos mover a OS entre colunas. O desfazer volta pelo mesmo jobsService.updateStatus (revalida transicao, recarimba horarios, ressincroniza Bitrix24) e nao por update cru. Teste novo useKanbanDragDrop.test.tsx. |
| N62 | CONFIRMADO | package.json:144 tem "zustand": "^5.1.0". O grep por 'zustand' em src/ e supabase/ volta vazio. As únicas ocorrências estão em scripts/ai-context/gerar.mjs:135/852, que só detectam a stack pelo package.json e não usam a lib. As três PRs mantêm a dependência (pr500 package.json:149; pr489/pr498 :148), e git grep 'zustand' -- src nas PRs também volta vazio. |  | nao |
| N63 | CONFIRMADO | src/components/navigation/CommandPaletteCommands.tsx:93 ('action-filter', 'Abrir Filtros', shortcut '⌘F') e :95 ('settings-shortcuts', 'Ver Atalhos de Teclado', shortcut '⌘/') só fazem action: () => setOpen(false). Nenhum atalho global ⌘F/⌘/ está registrado: KeyboardShortcuts.tsx:59-75 só tem g+h…, n, s, t, Escape e '?'. O mesmo no-op aparece em :92 ('Exportar Dados') e nos contextuais :104, :108, :109 e :113. Nenhuma PR toca o arquivo. | O problema é maior que dois itens: 'Exportar Dados' (92), 'Personalizar Dashboard' (104), 'Adicionar Coluna'/'Recolher Todas Colunas' (108-109) e 'Adicionar Operador' (113) também só fecham a paleta. | nao |
| N64 | AJUSTADO | Na main, o padrão @/features/<f>/(components\|hooks\|services\|utils\|lib\|types\|api\|pages\|store\|contexts\|constants) aparece 392 vezes em src (177 arquivos), número compatível com ~389. Desse total, 290 são imports 'from' em arquivos não-teste. Só 17 são imports realmente ENTRE features (arquivo em src/features/A importando src/features/B/...). Os 187 imports profundos vindos de fora de src/features (pages e components) são a maioria. eslint.config.js não tem no-restricted-imports nem regra sobre features (grep 'restricted' vazio), então a falta de barreira no lint se confirma. Não deu para conferir a base de 339. Nenhuma PR altera o eslint.config.js. | Correção: são ~392 ocorrências de import profundo em src. A maioria vem de pages/components para dentro das features, e só ~17 cruzam de uma feature para outra. A ausência de regra de lint (no-restricted-imports) se confirma. | nao |
| N65 | AJUSTADO | graphify-out/dead-code-candidates.json hoje tem 176 itens em .candidates (node: candidates.length=176; arquivo gerado 05/12 11:55). Porém graphify-out/ é ignorado pelo git (.gitignore:48): é artefato local regerado por graph:build, não estado versionado. O número de partida também é impreciso: docs/estado/BALANCO-DOCS-2026-11-29.md:6606 cita '164 itens' e, na mesma linha, a contagem python dá 157. | Artefato local (fora do git) tem 176 candidatos hoje; a base da auditoria era 157 a 164 (ambígua). Não é defeito de código e nem prova regressão: a contagem muda a cada graph:build. | nao |
| N66 | CONFIRMADO | ci.yml tem 11 jobs (lint:30, security:81, unit-tests:135, deno-tests:180, simulation-tests:242, build:282, bundle-diff:338, e2e-guard:386, e2e:437, rls-regression:567, quality-gate:616). 'permissions:' só em 19 (topo: contents: read), 344 (bundle-diff), 393 (e2e-guard), 447 (e2e). Os outros 8 herdam o topo, que já é só leitura. | Impacto baixo: o topo é 'contents: read', então os 8 herdam o mínimo. | parcial |
| N67 | AJUSTADO | ci.yml:239 roda 'supabase/functions/*/index.test.ts' e ci.yml:224 roda '_shared/*.test.ts'. Mas `find supabase/functions -name '*test*.ts'` mostra que hoje nenhum teste fica fora desses dois padrões (o único arquivo fora é _shared/test-utils.ts, que é helper e não teste). | O glob restrito existe, mas é só risco latente: hoje nenhum teste deixa de rodar. pr489 e pr498 trocam por `find supabase/functions -name '*.test.ts'`; pr500 também usa 'supabase/functions/**/*.test.ts'. | resolve |
| N68 | AJUSTADO | ci.yml:618-627: e2e fora de needs (commit 8a581da5 #473). ci.yml:634 (#492, fad0ac91) é uma linha fixa no resumo ('E2E não entra neste gate'), que não lê o resultado do E2E. Antes da #473 o E2E já era advisory (comentário ci.yml:621: 'nunca bloqueou o merge'). | O E2E vermelho nunca travou o merge, nem antes da #473. A diferença é que o gate não o espera mais. O resumo da #492 não avisa que o E2E falhou: só diz, sempre, que ele está fora do gate. pr500 devolve e2e ao needs e abre issue 'e2e-quarentena', mas traz de volta o gate 'queued' para sempre (motivo da #473) e usa $RES_E2E sem defini-lo no env, com 'set -uo pipefail' (pr500 ci.yml:722 e 741). Isso quebra o gate. | parcial |
| N69 | AJUSTADO | ci.yml:651-656: DB_DOWN só vira 1 se existir o arquivo rls-regression.out. Esse arquivo é gravado em outro job (ci.yml:611, rls-regression), e o quality-gate (ci.yml:616-686) não tem checkout nem download-artifact. Logo DB_DOWN fica sempre 0, e a linha 660-663 ('não verificado' + continue) nunca executa. | Na prática é o contrário: 5xx do banco faz rls-regression falhar e o gate fica VERMELHO (ci.yml:672-674). A rota 'não verificado e verde' é código morto. Se um dia funcionar, o 'continue' deixaria a PR verde, ao contrário do comentário da linha 648 ('continua bloqueando o merge'). | nao |
| N70 | CONFIRMADO | eslint.config.js:93 (files supabase/functions/**/*.ts) e :96 desligam no-explicit-any. Há 54 ocorrências de any por regex, fora de *.test.ts. scripts/check-any-baseline.mjs:5 e :30 contam só src/ (SRC_DIR), então as functions não têm catraca. | As três PRs incluem supabase/functions na catraca de any: pr500 com FN_DIR e teto próprio 'functions'; pr489/pr498 com FUNCTIONS_DIR (pr498 check-any-baseline.mjs:34 e 147). A regra do ESLint continua off nas três (eslint.config.js:96). | resolve |
| N71 | CONFIRMADO | docs/agentes/github-ci.md:49 e :95 dizem 'npm run lint -- --max-warnings 9999', mas ci.yml:61 roda '--max-warnings 0' (commit 248505f6 #221). SETTINGS_GUARD_TOKEN não aparece em docs/agentes/github-ci.md (grep vazio), embora seja usado em .github/workflows/settings-guard.yml:60. |  | nao |
| N72 | AJUSTADO | docs/AUTOMACAO_LOCAL.md não cita db-backup (grep vazio). O workflow está documentado em docs/operacoes/RUNBOOK.md:6 e :82. db-backup.yml:171-267: restore-test restaura o dump (public + app_private) num postgres:17 descartável e compara a contagem de jobs. Não aplica supabase/migrations (grep 'migrations' vazio). | O workflow está documentado no RUNBOOK, que é o lugar certo para backup e restore. AUTOMACAO_LOCAL trata de scripts e automação local. Procede que o drill prova só o dump de dados, não que as migrations reconstroem o schema. | nao |
| N73 | CONFIRMADO | ci.yml:611 'node scripts/rls-regression.mjs 2>&1 \| tee rls-regression.out' roda no job rls-regression. quality-gate (ci.yml:616-686) tem um único step 'Check all gates', sem actions/checkout e sem download-artifact. ci.yml:652 '[ -f rls-regression.out ]' é sempre falso, então DB_DOWN=0 sempre. | pr500 mantém a mesma leitura em quality-gate (pr500 ci.yml:750-751) e ainda tira o '\| tee rls-regression.out' do job RLS, então o arquivo deixa de existir em qualquer job. pr489/pr498 não mexem no quality-gate. | nao |
| N74 | CONFIRMADO | ci.yml:627 needs sem e2e. ci.yml:634 é só um echo fixo; nenhum step do quality-gate lê needs.e2e.result, então um E2E vermelho só aparece como check separado 'E2E Tests (Playwright)' (ci.yml:438). | Duplicado de N68. pr500 cria alerta (resumo + issue com label e2e-quarentena), mas com os dois defeitos citados em N68: fila global 'ci-e2e-global' de volta ao needs e $RES_E2E indefinido sob set -u (pr500 ci.yml:741). | parcial |
| N75 | CONFIRMADO | HEAD 5548dc72: grep -rEo "@/features/[A-Za-z0-9_-]+/(components\|hooks\|services\|pages\|utils\|types)/" src \| wc -l = 377 (BALANCO-DOCS-2026-11-29.md:9251 registrava 330 com a mesma regex); wc -l src/pages/*.tsx \| awk '$1>300' = 29 (BALANCO:9452 registrava 22); grep 'restricted\|boundar\|max-lines' eslint.config.js = 0 ocorrências. As PRs aumentam a contagem: pr500 = 387, pr489/pr498 = 388, e nenhuma mexe em eslint.config.js. | Criar regra no-restricted-imports para @/features/*/(components\|hooks\|services\|pages\|utils\|types)/ entre features (com exceção para imports dentro da mesma feature) e max-lines (ou ratchet) para src/pages. | nao |
| N76 | RESOLVIDO | git log -- docs/prod-readiness.md: último commit 7c1df38c em 2026-11-19. A linha 17 ainda diz '#184 e #189 abertas' e as linhas 166-167/178 dizem 'PR #184 aberta... Aguarda merge'. O dependabot já entrou pela #205 (343ed147, 2026-11-17, '.github/dependabot.yml' existe). A linha 132 lista 11 workflows, mas .github/workflows tem 13: faltam db-backup e dependency-review. O cabeçalho (linha 3) traz a data 2026-11-17 e o HEAD 32c02f03. | Atualizar o item 8 e o §8 (#184/#189 substituídas pela #205), a lista de workflows (13, com db-backup e dependency-review), a data e o HEAD; ou marcar o doc como histórico. | nao | **RESOLVIDO em 975aa7072**: data/HEAD atualizados, #184 e #189 marcadas fechadas sem merge (conteudo entrou pela #420 e por dependency-review.yml), lista de workflows vai para 13. |
| N77 | AJUSTADO | Na main, supabase/functions/external-db-bridge/ tem só index.ts, policy.ts, telemetry.ts e validate_contract.ts, sem nenhum *.test.ts Deno. A cobertura vem só de src/test/externalDbBridgePolicy.test.ts e externalDbBridgeTelemetry.test.ts (vitest). Imprecisão: a função não tem 'exec_sql' (grep exec_sql = 0). Ela faz supabase.rpc(rpc) com service role (index.ts:117), mas a RPC precisa estar na allowlist ALLOWED_RPCS (policy.ts:38,82). pr500 adiciona index.test.ts (625 linhas), auth.test.ts e policy.test.ts; pr489 e pr498 adicionam index.test.ts. | Versão correta: a external-db-bridge executa select/insert/update/delete/upsert/rpc com service role. O rpc é limitado a ALLOWED_RPCS e não há exec_sql. Falta teste Deno do handler; ele chega com pr500 (index/auth/policy.test.ts) ou pr489/pr498 (index.test.ts). | resolve |
| N78 | CONFIRMADO | gh run list -w db-backup.yml: 47349569098 schedule 2026-12-04T14:01:29Z failure, 47042994450 2026-12-03T05:29:52Z success. gh run view 47349569098: no job 'Dump public + app_private', o step 'Dump schema + data' falhou e Upload/Snapshot foram skipped; o job 'Restaurar o dump num Postgres descartável e validar' foi skipped. Causa no log: 'pg_dump: error: connection to server at aws-0-ca-central-1.pooler.supabase.com port 5432 failed: FATAL: the database system is not accepting connections' (banco indisponível no momento, não erro do workflow). | Reexecutar o db-backup.yml (workflow_dispatch) e confirmar dump e restore verdes. Opcional: retry no pg_dump para falha transitória de conexão. | nao |
| N79 | AJUSTADO | db-backup.yml:23 cron '17 5 * * *'. Runs: 12-01 05:29, 12-02 05:28, 12-03 05:29, 12-04 14:01 (+8h44) e nenhuma run de 12-05 até 12:13 UTC. Imprecisão: 'só 5 runs' não indica perda, porque o workflow foi criado em 2026-11-30 (c1dd2b60) e a 5ª run é um workflow_dispatch cancelado em 11-30. O atraso e a perda não são exclusivos do backup: o contexto.yml ('3,33 * * * *') teve só 3 runs agendadas em 12-04 (00:54, 13:31, 21:37) e 1 em 12-05 (03:32, cancelada). | Versão correta: o agendador do GitHub está atrasando ou descartando execuções agendadas no repo inteiro (db-backup e contexto). Para o backup: falta a run de 12-05 e a de 12-04 atrasou ~8h44. Disparar manualmente e considerar um alerta para backup com mais de 26h. | nao |
| N80 | AJUSTADO | src/features/jobs/hooks/useJobs.ts:122-124 (useUpdateJobStatus), 142-144 (useUpdateJob), 162-164 (useDeleteJob) e também 185-187 (useArchiveJob): 3 invalidateQueries por mutação (JOBS, JOBS_RECENT, PAGINATED_JOBS). src/lib/queryConfig.ts:18,24: JOBS=['jobs'] é prefixo de JOBS_RECENT=['jobs','recent'], então a invalidação de JOBS_RECENT é redundante. O realtime agrupado (useJobs.ts:64-65) já invalida só JOBS e PAGINATED_JOBS. As PRs só mudam a assinatura de useUpdateJob (expectedUpdatedAt), não as invalidações. | São 4 mutações, não 3 (inclui useArchiveJob, :185-187). Remover a invalidação de JOBS_RECENT (coberta pelo prefixo ['jobs']), como já foi feito no caminho de realtime. | nao |
| N81 | CONFIRMADO | graphify-out/overview.json (build da sessão no commit 5548dc72): parallel_relation_groups 886, unresolved_relations 3547. graphify-baseline.json:5-6: 3415 / 490. .github/workflows/graphify.yml:70-73: step 'Run reviewed benchmark and non-blocking ratchet' com 'npm run graph:ratchet -- --mode report'. Nenhuma PR toca em graphify-baseline.json nem em graphify.yml (só inventario/ia/grafo-graphify.json). | Revisar a baseline (ou registrar exceção com prazo) e passar o CI para --mode enforce. Mudança em workflow = item 8, dono decide. | nao |
| N82 | CONFIRMADO | Snapshot origin/contexto cron.md: 10 jobs (ids 3,7,9,12,13,22,35,39,40,41), nenhum cleanup-security-logs. RETENCAO-DE-LOGS.md:40-48: 'blocked_ips não é desbloqueado por rotina... Ligar esse agendamento é o que falta'. A função existe e faz update unblocked_at onde expires_at < now (cleanup-security-logs/index.ts:68-71). pr500 traz a migration 20261204040000_f063_cron_rotinas_orfa.sql:48 ('cleanup-security-logs-daily', '0 6 * * *') e remove o segundo lock CRON_API_KEY (nunca provisionado) da função. | A pr500 resolve depois do merge e do deploy.yml aplicar a migration (DDL em produção = item 8, depende do dono). Confirmar depois em cron.md/cron-runs.md. | resolve |
| N83 | CONFIRMADO | docs/operacoes/RUNBOOK.md:114 '\| Cron não rodou \| cron só existe no painel \| Dashboard → Edge Functions → Cron [PAINEL] \|' contradiz RUNBOOK.md:34 ('10 agendamentos... 10 arquivos de migration do repositório chamam cron.schedule'). pr500 edita o RUNBOOK (backup-scheduler e novas linhas de incidentes), mas mantém a linha 114 igual. | Trocar a linha 114 por: conferir cron.job/cron-runs.md no snapshot e as migrations com cron.schedule; o painel só para ad hoc. | nao |
| N84 | CONFIRMADO | docs/agentes/github-ci.md:72 'cron `3-59/10`'; AGENTS.md:42-43 'regerado a cada 10 min'; além disso docs/agentes/contexto.md:38 'a cada 10 min (minuto 3)'. O real é .github/workflows/contexto.yml:46 "cron: '3,33 * * * *'" (30 min), e o nome do workflow nas runs é 'Contexto para agentes de IA (30 min)'. Nenhuma PR toca nesses arquivos. | Atualizar para 30 min ('3,33 * * * *') em AGENTS.md:43, github-ci.md:72 e também contexto.md:38. | nao |
| G15N8 | CONFIRMADO | QN.7 / B-01 está CORRIGIDO, como a linha diz. docs/qa/05-PROGRESSO.md:338 tem `- [x] B-01 ... commit c90ebd5 (PR #279)`. O commit c90ebd5f se chama 'fix: usar dia local nos testes de agenda (#279)'. vitest.config.ts:21 tem `process.env.TZ = 'America/Sao_Paulo'`. O helper localDate/localNoonIso está em src/features/jobs/hooks/useSchedulingData.test.tsx. | Nenhuma: já está resolvido na main, e nenhuma PR aberta precisa tratar isso. | nao |
| G15N9 | AJUSTADO | A frase 'nenhum registrado; lista dos 28 arquivos (122) não existe' está imprecisa. A seção '## Registros que as etapas pedem' (05-PROGRESSO.md:468-477) continua sem conteúdo. Mas a etapa 122 está `[x]` em 05-PROGRESSO.md:289, com a decisão registrada (sem refatoração em massa) e a lista atual completa: 18 arquivos em src/ e 3 funções de servidor, com contagem de linhas. A conta caiu de 28 para 18 porque as etapas 119 e 120 removeram arquivos. A etapa 296 está `[x]` (:137) e tem seção de evidência em `### 296 — 2026-12-02` (:557). Continuam sem registro: 020 (:32 `[ ]`), 026 (:38 `[ ]`), 115 (:284) e 238–247 (:307-316 `[ ]`), e 300 (:333 `[ ]`). | Versão correta: PENDENTE só para 020, 026, 115/238–247 e 300. As etapas 122 e 296 já estão registradas na própria linha do checklist; só não estão na seção 'Registros'. A pr500 marca a 300 como `[x]` com a tabela antes/depois (pr500:docs/qa/05-PROGRESSO.md:337). A pr489/pr498 também marca a 300 (:401), mas o arquivo dela tem uma linha 115 duplicada (:291), parecendo resto de conflito de merge. 020, 026 e 115/238–247 continuam `[ ]` em todas as PRs. | parcial |
| G15N11 | CONFIRMADO | O CORRIGIDO está certo, e a observação de que o documento está desatualizado também. PENDENCIAS.md:3-20 diz que §0 e §1 estão RESOLVIDOS e cita 'CI da main verde incluindo E2E'. Hoje o E2E não entra no gate: .github/workflows/ci.yml:620-628 traz o comentário '`e2e` NAO entra em `needs`' e `needs: [lint, security, unit-tests, deno-tests, simulation-tests, build, rls-regression]`, desde o commit 8a581da5 (#473). Nenhuma PR mexe em PENDENCIAS.md. | Problema na pr500: ela volta a pôr o E2E no gate. `git diff origin/main...pr500 -- ci.yml` troca a linha de needs por `[..., build, e2e, rls-regression]` (pr500:ci.yml:698), e a pr500 já contém o #473. Ou seja, ela desfaz a decisão do #473 e pode travar o Quality Gate de novo. A pr489/pr498 mantém o E2E fora do gate (:669). | nao |
| G15N12 | AJUSTADO | O defeito técnico já está corrigido, independentemente da saída do Bitrix24. supabase/config.toml:34-41 tem `[functions.bitrix24-sync]` com `verify_jwt = false`, desde o #114 (commit 0d1e837c). O snapshot de produção confirma: edge-functions.md:10 mostra `bitrix24-sync \| ACTIVE \| 355 \| não` (verify_jwt = não). O texto de PENDENCIAS.md:22-30 ainda descreve `verify_jwt = true`, então está desatualizado. A classificação OBSOLETO veio da memória do dono (decisão de 28/11/2026 de tirar o Bitrix24 do ecossistema), e essa decisão não está registrada no repo. | Versão correta: CORRIGIDO no código e em produção (verify_jwt já está false), além de OBSOLETO pela decisão do dono. Em qualquer caso, a ação é remover ou atualizar o §2 de PENDENCIAS.md. Nenhuma PR mexe nesse arquivo. | nao |
| G15N13 | AJUSTADO | As linhas citadas estão imprecisas. deploy.yml:212-216 faz `docker login ghcr.io` autenticado com GH_TOKEN, e a retentativa de 5×60s fica em :230-238 (não em 228-233). migration-repair.yml:146,150 roda `supabase db dump` sem docker login e sem retentativa, então continua suscetível. Ficou de fora: db-backup.yml:66-67 (passo 'Dump schema + data') também roda `supabase db dump` sem login e sem retentativa. A ligação disso com a falha de 12-04 (AT.1) NÃO FOI VERIFICADA. | Versão correta: PARCIAL. O deploy.yml está mitigado com login autenticado (:212-216) e retentativa (:230-238). migration-repair.yml:146-150 e db-backup.yml:66-67 seguem sem mitigação. Nenhuma das PRs pr500, pr489 ou pr498 altera migration-repair.yml ou db-backup.yml. | nao |
| G15N14 | CONFIRMADO | A rotação não é verificável pelo repo nem pelo snapshot. Contexto útil: a lista de segredos de produção (edge-functions.md, seção Secrets) tem só 12 nomes: CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_*, VAPID_*. Não há segredo de Bitrix, Resend ou Twilio no projeto. Para esses três, a rotação só pode acontecer no próprio fornecedor (Bitrix sai do ecossistema, segundo a memória do dono). Service-role e senha do banco: NÃO VERIFICÁVEL. | Status mantido: NÃO VERIFICÁVEL, depende do dono. | nao |
| G15N15 | CONFIRMADO | PITR desligado: project-config.md:11 `\| PITR \| não \|` e :17 `"pitr_enabled": false` (snapshot de 12-04). O restore-test existe e roda todo dia: db-backup.yml:23 `cron: '17 5 * * *'` e :171 `restore-test:` ('roda em todo backup'). Segundo o AT.1, a execução de 12-04 falhou no dump; não confirmei de novo. | Status mantido: PARCIAL. A pr500 só reescreve supabase/functions/backup-scheduler/index.ts (+43/-22) e a pr489 muda 1 linha. Nenhuma mexe no PITR nem no db-backup.yml. | nao |
| G15N16 | CONFIRMADO | Não existe monitor externo no repo. Nenhum workflow em .github/workflows/ cita uptime, healthchecks.io, betterstack, statuscake ou pingdom. Nenhum workflow da main chama health-check ou health-monitor (grep vazio). O que existe fora do repo NÃO É VERIFICÁVEL. | Status mantido: PENDENTE (dono). A pr500 adiciona o job `verificar-backend` no deploy.yml, que lê o health-check depois de cada deploy (pr500:deploy.yml:248). Isso é uma checagem pós-deploy, não monitoramento externo contínuo. | nao |
| G15N17 | CONFIRMADO | `grep -n 'environment:' .github/workflows/*.yml` não acha nada na main: nenhum job usa environment protegido com revisor. A pr500 e a pr489 também não incluem `environment:` no deploy.yml (grep no `git show pr500:.github/workflows/deploy.yml` também vazio). Configurar revisores nas settings não é verificável (a API de environments está bloqueada). | Status mantido: PENDENTE. Precisa de workflow e de settings, e as duas coisas dependem do dono. | nao |
| G15N18 | CONFIRMADO | Não dá para verificar no repo: regra de alerta do Sentry fica no painel do Sentry. O código só envia eventos. src/main.tsx:18-23 só inicializa o Sentry se houver VITE_SENTRY_DSN e PROD. supabase/functions/health-monitor/index.ts:2 repassa estados degradados ao Sentry (forwardToSentry). Nenhum arquivo do repo configura alert rule. | Continua pendente do dono, fora do código. Nenhuma PR aberta trata disso: pr489/pr498 só tiram o insert de auditoria do health-monitor para uma função auditDegradation. | nao |
| G15N19 | AJUSTADO | Agora dá para verificar. github_get_branch_protection(main) pelo MCP FOREVER retorna: required_status_checks.strict=true; contexts=["Quality Gate ✅","Contratos da automação local"]; required_conversation_resolution=true; allow_force_pushes=false; allow_deletions=false; enforce_admins=false. | A proteção existe e tem checks obrigatórios. Não é 'NÃO VERIFICÁVEL', porque o 403 era da credencial padrão. Divergência a registrar: AGENTS.md diz que o único check obrigatório é 'Quality Gate ✅', mas são 2: também 'Contratos da automação local'. Além disso enforce_admins está desligado. | nao |
| G15N20 | CONFIRMADO | supabase/functions/_shared/webpushEncrypt.ts existe (encryptPushPayload na L64, com webpushEncrypt.test.ts). send-push-notification/index.ts:3 importa encryptPushPayload; :155 tem "Content-Encoding": "aes128gcm"; :159 tem body: await encryptPushPayload(subscription, payload). | Já está corrigido na main. pr489/pr498/pr500 só mudam a versão do supabase-js (2.119.0 para 2.120.0) nesse arquivo. | nao |
| G15N21 | CONFIRMADO | JobQRCode.tsx:26 gera `${origin}/track?q=<order>&j=<jobId>`. QRScanner.tsx:99-105 aceita JSON legado {type:'job',id}, :106-108 dá prioridade a `j=` e cai para `q=`. QR legado com mais de um job mostra erro em vez de escolher um job arbitrário (:139-141). | Já está corrigido na main. | nao |
| G15N22 | CONFIRMADO | src/features/notifications/hooks/useNotifications.ts:147-170 (o caminho é features/notifications/hooks). `m-` faz maintenance_alerts.update({is_read:true}).select('id'). `p-` faz machine_predictions.update({acknowledged_at, acknowledged_by}). `s-` dá return, sem estado de leitura. As colunas existem no snapshot: machine_predictions.md L29-30 (acknowledged_by/at) e maintenance_alerts.md L24 (is_read). | Já está corrigido na main. A pr500 só acrescenta o fallback metadata.url em action_url (L101), sem relação com marcar como lido. Para `s-` continua faltando decisão de produto. | nao |
| G15N23 | CONFIRMADO | useTPMApprovalMutations.ts:61 e :163 chamam supabase.rpc('approve_maintenance_record'). No snapshot functions/public/approve_maintenance_record__5db177f4...sql: UPDATE maintenance_records ... WHERE id=p_record_id AND status='completed'; IF NOT FOUND THEN RAISE EXCEPTION. requestCorrection (:93-103) também filtra .eq('status','completed').select('id'). | Já está corrigido na main. Observação fora do escopo: p_approver_id vem do cliente e a função tem EXECUTE para anon (functions.md L29). | nao |
| G15N24 | AJUSTADO | src/features/auth/hooks/useMFA.ts:129 abre unenroll. :134 faz mfa.challenge, :136 window.prompt pede o código, :138 mfa.verify, :141 mfa.unenroll. | Corrigido. O intervalo certo é useMFA.ts:129-141, não 131-134. O caminho é src/features/auth/hooks/useMFA.ts. | nao |
| G15N25 | AJUSTADO | Novo Item: InventoryPage.tsx:145-149 tem onClick={abrirCadastro} (#458 566cabbe). Aplicar Sequenciamento: KanbanAIAdvisor.tsx:231 e EfficiencyDashboard.tsx:125 chamam applySequencing, que usa rpc apply_job_sequence em useSmartSequencingWithActions.ts:81 (a função existe em functions.md L27). Mover OS: KanbanAIAdvisor.tsx:274 chama applyBalancingSuggestion, que faz jobs.update({machine_id}) em useLoadBalancingWithActions.ts:34-41. Envio QR: o botão 'Enviar', que só disparava toast (docs/estado/_lote-03 L80), foi removido. MachineQRDialog.tsx:34 agora só tem 'Imprimir' (commit 0d1e837c #114). | Status certo: CORRIGIDO por inteiro. O 'envio QR' foi resolvido removendo o botão falso (#114). 'Mover OS' é resolvido por useLoadBalancingWithActions, não pelo #382 (o #382 é sobre reordenar card). | nao |
| G15N26 | CONFIRMADO | src/pages/KanbanBoard.tsx não importa supabase. :34 importa jobsService; :178 chama jobsService.updateStatus, :188 jobsService.update, :216/:233 jobsService em lote, :248 jobsService.deleteMany. grep 'supabase' em src/components/kanban/ não retorna nada. | Já está corrigido na main. Ressalva: KanbanAIAdvisor (dentro do Kanban) usa useLoadBalancingWithActions, que ainda grava direto em jobs (useLoadBalancingWithActions.ts:37), fora do jobsService. | nao |
| G15N27 | CONFIRMADO | As correções existem: a9594c30 (#442), f1e3b7fe e 4c822eba estão em origin/main. Ainda há painel com dado fabricado em produção: src/components/autonomous/AutonomousEventLog.tsx:31-46 sorteia AUTONOMOUS_EVENTS com Math.random() a cada 10s e mostra como log real. Ele é usado em ExecutiveNorthStar.tsx:4,13, que é renderizado em src/pages/ExecutiveDashboard.tsx. DataHooksDemos.tsx:21-24 também usa random, mas está no design-system (demo). | Continua PARCIAL. Exemplo concreto do que falta: AutonomousEventLog no ExecutiveDashboard. Nenhuma PR aberta toca Autonomous* nem ExecutiveNorthStar. | nao |
| G15N28 | CONFIRMADO | O código morto continua na main 5548dc72. O snapshot origin/contexto:docs/contexto/codigo/grafo.json, campo `orfaos`, lista 21 arquivos sem nenhum importador: 19 em src (por exemplo src/components/ui/responsive-table.tsx, src/hooks/useThrottle.ts, src/lib/circuitBreaker.ts, src/lib/validation.ts, src/schemas/index.ts) e mais supabase/functions/external-db-bridge/validate_contract.ts e supabase/seed-users.mjs. Separadamente, codigo/INDEX.md registra componentes_orfaos: 5. docs/qa/05-PROGRESSO.md:296 mantém a etapa 199 como [~] com 24 arquivos inalcançáveis, 15 hooks e 20 símbolos, e 44 integrações ainda por fazer. O número 24 conta inalcançável a partir de main.tsx, o que é medida diferente de 'zero importadores'. Não reproduzi esse número; o fato de o código morto ainda existir está confirmado. | pr500 apaga src/components/ui/responsive-table.tsx (que está na lista de órfãos) e src/features/notifications/components/PushNotificationManager.tsx, e tira este do barrel features/notifications/index.ts. pr489 apaga só responsive-table.tsx. pr498 não toca. O restante continua. | parcial |
| G15N29 | AJUSTADO | eslint.config.js não tem `import/no-cycle` (grep -c no-cycle = 0), e eslint-plugin-import não está no package.json. O snapshot grafo.json mostra 4 ciclos: um de 27 arquivos (layout/AppSidebar, MainLayout, lib/prefetch, pages/*), um de 24 que passa pelos barrels src/features/admin/index.ts, features/jobs/index.ts e features/notifications/*, um de 2 entre usePackagingSettings e usePackagingSlaOverrides, e um de 2 entre client.ts e logger.ts. O ciclo logger↔client é feito só de import() dinâmico nos dois sentidos (src/lib/logger.ts:114 e src/integrations/supabase/client.ts:37), de propósito, para evitar problema de inicialização. Ele existe no grafo mas não é ciclo estático. Os ciclos que importam são os dos barrels e o do layout/prefetch. | Nenhuma PR adiciona no-cycle nem quebra esses ciclos. pr500, pr489 e pr498 só acrescentam `export * from './types/kanbanColumns'` em src/features/jobs/index.ts, um barrel que já está no ciclo de 24. | nao |
| G15N30 | CONFIRMADO | src/providers/AppProviders.tsx:73-94: o array APP_PROVIDERS tem 20 providers, do ThemeContextProvider ao FeedbackProvider. Em volta deles ficam ThemeProvider (:98), HelmetProvider, ErrorBoundary, QueryClientProvider, BrowserRouter e DirtyGuardProvider (:133-137), e src/main.tsx:80 acrescenta AccessibilityProvider. São cerca de 25 providers aninhados, então '~21' está até abaixo da contagem real. A redução não foi feita. | Nenhuma PR mexe em src/providers. pr500 acrescenta mais um wrapper, <MotionConfig>, em src/App.tsx. | nao |
| G15N31 | CONFIRMADO | O snapshot origin/contexto:docs/contexto/supabase/tables/public/jobs.md:172-189 lista os triggers de jobs: só os de auditoria e log de status, mais validate_job_cancel_reason, validate_job_rework_depth, validate_job_delete_allowed e check_job_overlap. Nenhum valida a transição old.status→new.status. Por isso o status é 'parcial': o banco garante motivo de cancelamento, profundidade de retrabalho e bloqueio de exclusão, mas o grafo de transições só existe no client (src/features/jobs/services/jobStateMachine, exportado em features/jobs/index.ts). | A migration 20261204060100_f034_jobs_update_por_coluna.sql do pr500 só restringe as colunas que authenticated pode dar UPDATE e mantém `status` no GRANT. Não cria validação de transição. | nao |
| G15N33 | CONFIRMADO | supabase/functions/webhook-handler/index.ts:194-207: processStripeWebhook devolve `processed: false`, `status: 'logged_only'` e, em :201-202, 'Stripe checkout handler not yet implemented' / 'No handler for this Stripe event'. A função está implantada: edge-functions.md:39 mostra webhook-handler ACTIVE. O front só a chama em src/lib/simulation.ts:117. | pr489, pr498 e pr500 mudam webhook-handler/index.ts apenas para injeção de dependência (WebhookDeps/createClient) e bump do supabase-js 2.119.0→2.120.0. O texto 'not yet implemented' continua na linha 205 do pr500 e do pr489. | nao |
| G15N34 | AJUSTADO | A afirmação de que pdf-generator está vazio ou foi removido é falsa. supabase/functions/pdf-generator/index.ts existe na main com 194 linhas e está implantado (edge-functions.md:29, pdf-generator ACTIVE). O front chama em src/features/maintenance/components/ExecutionDetailsModal.tsx:148. Mesmo assim ele continua um stub parcial: o comentário em :14-18 diz que a função 'NÃO gera PDFs binários hoje', só um relatório em text/plain. image-optimizer confere: index.ts:15-16 responde 501 com `not_implemented` e está ACTIVE (edge-functions.md:25). Versão correta: os dois continuam como stub (pdf-generator gera texto em vez de PDF; image-optimizer devolve 501) e nenhum dos dois foi removido. | pr489, pr498 e pr500 só fazem o bump do supabase-js na linha 1 de pdf-generator/index.ts. image-optimizer não muda e mantém not_implemented. | nao |
| G15N35 | CONFIRMADO | .github/workflows/ci.yml:620-628: comentário '`e2e` NAO entra em `needs`' e `needs: [lint, security, unit-tests, deno-tests, simulation-tests, build, rls-regression]`, sem e2e. Isso bate com o AGENTS.md: o job e2e é advisory dentro do Quality Gate ✅. | pr500, que está em dia com a main (0 commits atrás), recoloca e2e em `needs` (pr500:.github/workflows/ci.yml:698), mas mantém a quarentena: cancelled/skipped do e2e liberam o merge com aviso, então o E2E continua advisory. O pr500 também introduz um defeito: a linha 741 usa "e2e=$RES_E2E" com `set -uo pipefail`, mas RES_E2E não está no bloco env do passo (só RES_LINT, RES_SECURITY, RES_UNIT, RES_DENO, RES_SIM, RES_BUILD e RES_RLS). Com isso o 'Check all gates' tende a falhar com 'unbound variable' e o Quality Gate fica vermelho. pr489 e pr498 mexem no ci.yml (+51 linhas) sem tratar disso. | nao |
| G15N36 | CONFIRMADO | vitest.config.ts:53-60 tem thresholds lines 34, functions 27, branches 26, statements 32, com o comentário 'medido em 01/10/2026 (35.4 lines / 33.5 stmts / 28.7 funcs / 27.2 branches)'. A cobertura continua em torno de 35%, e o ratchet não subiu. | Nenhuma das três PRs altera vitest.config.ts. pr489 e pr498 acrescentam testes Deno (external-db-bridge, cron-alert-email, health-monitor e webhook-handler index.test.ts), que não entram na métrica de cobertura do vitest. | nao |
| G15N38 | AJUSTADO | tests/e2e/auth.spec.ts existe (122 linhas) e roda nos projetos 'chromium' (Desktop Chrome) e 'mobile-chrome' (Pixel 5) de playwright.config.ts:16-23. Mas nenhum caso verifica flicker: grep -i 'flicker' não acha nada; os casos cobrem login, credencial inválida, logout e navegação mobile (auth.spec.ts:105-117, setViewportSize 390x844). O E2E não foi executado nesta verificação. | O status 'NÃO VERIFICÁVEL' está certo, mas mesmo rodando, a suíte não prova 'sem flicker': não há asserção sobre isso. Ela só prova que login/logout funcionam em desktop e mobile. Para cobrir o item falta um caso que confirme que o conteúdo protegido não pisca antes do redirect. | nao |
| G15N39 | AJUSTADO | tests/e2e/offline.spec.ts existe, faz login e usa context.setOffline(true) na linha 50 e setOffline(false) na linha 116, com mocks de sw.js e /rest/v1/jobs. As linhas 5-39 são só preparação e comentários. | CORRIGIDO procede. Corrigir a evidência para offline.spec.ts:50 e :116 (setOffline), não 5-39. | nao |
| G15N40 | AJUSTADO | tests/e2e/admin.spec.ts só faz login com a conta E2E principal (coordinator, segundo pr500:tests/e2e/auth.spec.ts) e abre /settings, /admin/telemetria e /audit, checando o conteúdo. Nenhum caso testa o bypass do papel 'admin' (ProtectedRoute.tsx:169-171). Não existe teste unitário de ProtectedRoute: nenhum *.test.tsx o referencia, exceto AuthProvider.test e AuthPage.mfaBlocked.test. | Existe E2E de navegação em páginas administrativas, mas não um E2E do bypass de admin. As PRs só acrescentam em auth.spec.ts o caso 'Acesso por papel — estrito', que cobre coordinator, não admin. | nao |
| G15N41 | CONFIRMADO | Snapshot tables/public/error_logs.md: só há duas policies, 'Users can insert error logs' (INSERT) e 'Users can view their own error logs' (SELECT USING auth.uid() = user_id). Não há policy de staff. Na main, src/lib/logger.ts não preenche user_id (grep 'user_id' vazio). Por isso AdminTelemetriaPage.tsx:191-197 (.from('error_logs')) não vê os erros dos outros usuários. | Na pr500, supabase/migrations/20261204095000_f103_error_logs_dono_e_painel.sql cria 'Elevated roles can view all error logs' (coordinator OR manager) e o diff de src/lib/logger.ts carimba user_id via getSession. Isso resolve o AT.51. A pr489 e a pr498 não mexem nessa policy. | resolve |
| G15N42 | CONFIRMADO | src/main.tsx:4 importa web-vitals. As linhas 41-45 chamam onCLS/onFID/onLCP/onTTFB/onINP→sendToSentry, que só envia se SENTRY_ENABLED = Boolean(VITE_SENTRY_DSN) && PROD (main.tsx:18-19). .env.example:35 traz VITE_SENTRY_DSN vazio. Não confirmei se a env existe na Vercel de produção. | As três PRs (pr500, pr489, pr498) acrescentam src/lib/webVitals.ts + initWebVitals() em main.tsx para gravar os Web Vitals em telemetry_traces, independente do Sentry. Bug nas três: webVitals.ts:16 grava service_name 'frontend', mas AdminTelemetriaPage.tsx:197 filtra .eq('service_name','web-vitals'), então as médias de LCP/FID/CLS no painel ficam sempre '-'. O DSN do Sentry continua dependendo do dono. | parcial |
| G15N43 | CONFIRMADO | src/components/error/GlobalErrorBoundary.tsx:54-59 classifica o erro pela mensagem (telemetry/postgrest/inventory → 'Falha na Infraestrutura'; realtime/websocket/network → 'Falha de Sincronização'), e as linhas 61-80 renderizam o card específico. Está montado em src/App.tsx:10. A heurística é por substring: 'inventory' conta como infra. O texto 'equipe técnica já foi notificada' não é verdade na main: componentDidCatch (linhas 27-36) só chama o logger, que grava em error_logs, ilegível ao admin. | Na pr500, componentDidCatch passa a chamar reportException (src/lib/crashReporting.ts) e também captureException (src/lib/errorMonitoring.ts). Os dois canais têm dedupe próprio e independente, então cada erro tende a ir duas vezes ao Sentry. A pr489 e a pr498 também tocam o arquivo. | parcial |
| G15N44 | CONFIRMADO | src/pages/InventoryPage.tsx:156-160 tem SectionErrorBoundary 'Estatísticas de Inventário' com outro aninhado ('Stats Inner'). Também há boundaries em :162 (Abas), :207 (Grid de Produtos) e :243 (Mapa WMS). | Na pr500, InventoryPage.tsx só ganha o vínculo de OS (useSchedulingData) e não muda os boundaries. | nao |
| G15N45 | CONFIRMADO | src/components/auth/ProtectedRoute.tsx: o loader espera isLoading, aalChecked e rbacLoading (linhas ~119-128). Depois vêm !user→/auth, needsMfaChallenge→/auth (linhas 145-148) e o enrollment MFA de papel elevado (linhas 150-165). Só então o bypass de admin (linhas 169-171), ou seja, depois das checagens assíncronas. | Nenhuma; a faixa citada (150-168) cobre o gate de MFA, e o bypass em si está nas linhas 169-171. | nao |
| G15N47 | AJUSTADO | supabase/functions/image-optimizer/index.ts:9-24 sempre responde 501 (error na linha 16, status 501 na linha 21). Snapshot edge-functions.md:25: image-optimizer ACTIVE versão 340. Nenhuma chamada em src/ (grep vazio). Porém supabase/functions/REGISTRY.md:102 já registra a decisão 'Manter — stub explícito (501), documentado'. | O stub 501 existe, mas a decisão já está registrada no REGISTRY.md:102 ('Manter'). O que falta não é decidir: é o dono ratificar ou remover a função, que fica deployada sem uso. Nenhuma PR toca a função nem essa linha do REGISTRY. | nao |
| G15N48 | CONFIRMADO | Sem SUPABASE_ACCESS_TOKEN no ambiente (env \| grep -c SUPABASE_ACCESS_TOKEN = 0), então os advisors oficiais não rodam daqui. O snapshot origin/contexto:docs/contexto/supabase/lints.md existe e cobre só parte: são lints de catálogo (5 ALTA secdef_mutable_search_path, fk_without_index, policy_auth_fn_not_wrapped...), não o Security Advisor do Supabase. A comparação migrations × banco segue sem automação. | Nenhuma PR roda advisors. A pr500 corrige parte dos achados do lints.md: a migration de revoke/search_path (linhas 208-248) lista as 5 funções SECURITY DEFINER sem search_path e 20261204100000_f184_190_rls_subselect.sql trata policy_auth_fn_not_wrapped. Isso é correção de achados, não verificação por advisors. | nao |
| G15N49 | AJUSTADO | Não há logs de app nem de edge pós-deploy no repositório nem no snapshot. Existe telemetria parcial de produção: origin/contexto:docs/contexto/supabase/cron-runs.md traz as 3 últimas execuções por job nos últimos 7 dias. errors.md ('_nenhum_') só registra erros da coleta do snapshot, não da aplicação. | Versão correta: os logs de runtime da aplicação, da Vercel e das edge functions não foram verificados. Telemetria de cron existe parcialmente no snapshot (cron-runs.md). Não é 'sem acesso a qualquer telemetria'. | nao |
| G15N50 | CONFIRMADO | docs/agentes/vercel-deploy.md:55-56 lista VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY. src/lib/envGuard.ts:11 (REQUIRED_ENV_VARS) só age em runtime. Nenhum script em scripts/ci nem workflow consulta as envs do projeto na Vercel (grep 'api.vercel.com' em scripts/.github vazio). O ci.yml:300-304 usa secrets do GitHub, não as envs da Vercel. | Nenhuma PR adiciona essa conferência. A pr500 só inclui ignoreCommand 'node scripts/ci/aguardar-backend.mjs' no vercel.json, que não confere VITE_*. | nao |
| G15N52 | AJUSTADO | .github/workflows/branch-hygiene-audit.yml:19-22 tem schedule cron '56 7 * * 1' (toda segunda), o que bate com os runs de 11-23 e 11-30. Já .github/workflows/graphify.yml:3-18 só tem workflow_dispatch e pull_request (por paths), sem schedule e sem push em main. | Só metade está corrigida: branch-hygiene-audit tem run agendado. O graphify continua sem run agendado ou em push na main, roda apenas em PR. O status certo é PARCIAL, não CORRIGIDO. Nenhuma PR mexe em graphify.yml: as 3 PRs só alteram ci.yml/deploy.yml entre os workflows. | nao |
| G15N53 | CONFIRMADO | .github/workflows/settings-guard.yml:10-13 (schedule '15 7 * * *' + dispatch) roda scripts/ci/github-settings-guard.mjs dentro do próprio GitHub Actions; allowed_actions é conferido em github-settings-guard.mjs:265-269 e no baseline. Não há monitor externo: grep 'allowed_actions\|actions/permissions' em supabase/ e src/ vazio. Se Actions for desligado ou restringido, o vigia não roda. |  | nao |
| G15N55 | CONFIRMADO | docs/pendencias/F-004-bloqueio-de-ip-in-cuo.md:6 'status: parcial'. As linhas 38-40 dizem que só fecha ligando hook_password_verification_attempt (etapa 231). No snapshot, origin/contexto:docs/contexto/supabase/auth.md:138 traz 'hook_password_verification_attempt_enabled': false (uri/secrets null nas linhas 139-140). Na main não existe a função do hook (ls supabase/functions sem auth-hooks). | A pr500 cria supabase/functions/auth-hooks-password-verification/index.ts, _shared/authHookSignature.ts com testes e a entrada [functions.auth-hooks-password-verification] verify_jwt=false no config.toml. Ficam pendentes o deploy, o segredo AUTH_HOOK_SECRET e o PATCH do config de auth em produção (hook_password_verification_attempt_enabled=true), que é decisão do dono, item 8. A pr489 e a pr498 não tocam no hook. | parcial |
| G15N56 | CONFIRMADO | docs/pendencias/F-005-allowlist-de-ip-in-cua.md:6 'status: parcial'. Depende do mesmo gancho, que está desligado em auth.md:138 do snapshot ('hook_password_verification_attempt_enabled': false). | Igual ao G15N55: a pr500 traz o código do hook e a entrada no config.toml, e atualiza o F-005 para 'parcial (codigo pronto, aplicacao em producao pendente)'. Ligar o hook em produção continua pendente. A pr489 e a pr498 não resolvem. | parcial |
| G15N57 | CONFIRMADO | docs/pendencias/F-006-geo-blocking-sem-enforcement.md:6 'status: parcial'. Depende do mesmo gancho, desligado em auth.md:138 do snapshot. | Igual ao G15N55: a pr500 implementa o hook, que delega ao check-login-lockout, mas não o liga em produção. A pr489 e a pr498 não resolvem. | parcial |
| G15N58 | CONFIRMADO | Correção dos gatilhos existe: supabase/migrations/20261121110000_fix_audit_triggers_old_values.sql:1-20 (audit_job_status_change volta a gravar em job_status_history). O filtro por técnica também está no código: supabase/functions/auto-promote-jobs/index.ts:84-104 (techniqueId). Não há prova de promoção em produção. O snapshot cron-runs.md (§13 auto-promote-jobs-fallback) mostra só 'succeeded \| 1 row' a cada 5 min (2026-12-04 00:45-00:55), que é o retorno do net.http_post enfileirado e não uma promoção. tables/public/job_status_history.md traz só metadados, sem linha que prove uma transição feita pelo auto-promote. | pr489/pr498/pr500 alteram auto-promote-jobs/index.ts, mas é só reindentação sob `if (import.meta.main)` (guarda para deno test) e bump do supabase-js 2.119→2.120. Não produzem evidência em produção. Ainda falta invocar a função e consultar job_status_history. | nao |
| G15N59 | CONFIRMADO | docs/operacoes/LGPD.md:56 'Responsável interno pela privacidade: **[PREENCHER — nome + e-mail]**.' | Nenhuma das PRs abertas toca LGPD.md. É uma pendência do dono. | nao |
| G15N60 | CONFIRMADO | docs/operacoes/LGPD.md:29-34: 'Enquanto não existe export escopado na UI, usar SQL/admin: SELECT * FROM profiles WHERE id=...; SELECT * FROM audit_log WHERE actor_id=...'. LGPD.md:45 manda a portabilidade usar as mesmas queries. Grep em src/ por titular/lgpd/exportMyData não acha nenhum componente de export por usuário. |  | nao |
| G15N61 | CONFIRMADO | docs/operacoes/LGPD.md:36-42 descreve a eliminação em 4 passos manuais: DELETE user_roles, ban/delete em auth.users, signOut admin e anonimizar profiles. supabase/functions/ só tem create-operator e update-operator. Nenhuma função chama deleteUser, banned_until ou signOut (grep vazio), e LGPD.md:39 diz que update-operator não revoga acesso. | pr500, pr489 e pr498 só tocam páginas de operador (OperatorView/OperatorHistoryPage) e nenhuma rotina de eliminação. | nao |
| G15N62 | CONFIRMADO | O snapshot cron.md lista 10 jobs (ids 3, 7, 9, 12, 13, 22, 35, 39, 40, 41) e nenhum chama cleanup-security-logs. A função apaga e desbloqueia blocked_ips (supabase/functions/cleanup-security-logs/index.ts:68). RETENCAO-DE-LOGS.md:35-43 confirma que 'blocked_ips não é desbloqueado por rotina'. Agravante: mesmo agendada, a função na main exige CRON_API_KEY por x-api-key/Bearer (index.ts:16-29), então um cron que mande o service_role levaria 401. | pr500 resolve. supabase/migrations/20261204040000_f063_cron_rotinas_orfa.sql agenda 'cleanup-security-logs-daily' (0 6 * * *) com x-cron-secret, e o diff de cleanup-security-logs/index.ts remove a segunda trava (CRON_API_KEY), que nunca foi provisionada. É DDL em produção: depende do merge pelo dono. | resolve |
| G15N63 | AJUSTADO | purge_old_logs no snapshot (functions/public/purge_old_logs__12ae32cb1ec02d01.sql:10-54) já apaga query_telemetry (14 d) e telemetry_traces (14 d), que são telemetria, além de webhook_logs (30 d). A tabela `webhook_deliveries` não existe: não está em tables/public/ do snapshot e git grep em supabase/ e src/ volta vazio. Sem retenção mesmo ficam audit_log e job_status_audit, e também os outros *_audit (machine_event_audit, operator_status_audit, technical_sheet_audit*, tpm_execution_audit_logs) e system_metrics, que purge_old_logs não cita. | Versão correta: a telemetria (query_telemetry/telemetry_traces) e os webhook_logs já são podados. Faltam audit_log, job_status_audit e as demais trilhas *_audit; webhook_deliveries não existe. pr500 (f029) só refaz purge_old_logs em lotes de 5.000, com error_logs a 14 d, sem incluir audit_log nem job_status_audit. | nao |
| G15N64 | CONFIRMADO | RUNBOOK.md:33 'Edge Functions (34)', mas são 33 no repo (ls supabase/functions sem _shared) e 33 ACTIVE no snapshot edge-functions.md. RUNBOOK.md:42-45 manda rodar `supabase db push` à mão, mas .github/workflows/deploy.yml:151-174 (job apply-migrations) já roda `supabase db push --include-all` no push para a main. RUNBOOK.md:114 'Cron não rodou \| cron só existe no painel', o que contradiz a própria linha 34 (10 crons versionados por migration) e o cron.md. | pr500 altera o RUNBOOK.md só nas linhas 90-100 (backup-scheduler) e acrescenta linhas na tabela de incidentes. As linhas 33, 45 e 114 ficam como estão. | nao |
| G15N65 | AJUSTADO | ESTADO_ATUAL.md:295-301 lista as 17 tabelas. Conferido no snapshot de hoje: 11 já não existem (notifications, notification_preferences, saved_filters, entity_versions, gamification_settings, packaging_waste, packaging_equipment, shipment_costs, tpm_execution_checklist, webauthn_credentials, webauthn_challenges, email_verification_tokens). kpi_alerts existe e tem consumidor (src/features/analytics/hooks/useKPIAlerts.ts:47). Sem consumidor `.from()` sobram só technical_sheet_audit_logs, technical_sheet_versions, tpm_execution_audit_logs e rls_test_results. | Versão correta: o inventário de 2026-08-16 está desatualizado. Restam 4 tabelas existentes sem consumidor no app, e não 17. Nenhuma PR aberta faz DROP delas. | nao |
| G15N66 | CONFIRMADO | .github/workflows/deploy.yml:3-6 dispara em push para a main ou em workflow_dispatch, sem workflow_run. Os needs referenciam só jobs do próprio deploy.yml: build:74 [security-scan, test], validate-supabase:109, apply-migrations:155 [security-scan, test, validate-supabase] e deploy-edge-functions:180. Nada depende do Quality Gate do ci.yml. O único gate indireto é a branch protection, que exige o Quality Gate no PR antes do merge (AGENTS.md); o workflow_dispatch passa ao largo dele. | pr500 adiciona em deploy.yml só issues: write e os jobs verificar-backend e avisar-falha-de-deploy. Não liga o deploy ao ci.yml. | nao |
| G15N67 | CONFIRMADO | No snapshot policies.md:317-319, as únicas policies com aal2 são as 3 RESTRICTIVE de user_roles (DELETE/INSERT/UPDATE). O snapshot tem 3 RESTRICTIVE no total. ESTADO_ATUAL.md:417-418 já registra que estender isso é decisão de produto. | pr500 só recria as mesmas 3 policies de user_roles com (SELECT auth.jwt()) (f184_190_rls_subselect) e cita o padrão aal2 em f093, que torna RESTRICTIVE os 'deny' de job_status_audit e login_lockouts sem aal2. Nenhuma tabela nova passa a exigir aal2. | nao |
| G15N68 | AJUSTADO | O log falso foi corrigido. src/features/notifications/hooks/useTPMNotifications.ts:207-224: o teste por email ou WhatsApp grava status 'provider_not_configured' e devolve success:false. A tela src/features/maintenance/components/TPMNotificationLogs.tsx:143-146 mostra 'Sem provedor'. No snapshot, tables/public/tpm_notification_logs.md:40 tem o CHECK com status IN ('success','failure','provider_not_configured'). Os commits #338 (d8b5a724) e #339 (12d2399f) estão na main. A promessa na UI continua: TPMNotificationSettings.tsx:168-169 exibe 'WhatsApp' / 'Alertas críticos via WhatsApp Business', com Switch e campo de número (linhas 172-184). TPMNotificationTemplates.tsx:169-170 tem uma aba WhatsApp. Não existe provedor nenhum: grep twilio em src/ e supabase/ não acha nada. Portanto 'CORRIGIDO' só vale para o log/teste falso. O anúncio de 'WhatsApp Business' na tela de configuração continua. | Status correto: PARCIAL. O teste manual deixou de fingir envio (#338/#339), mas a tela continua oferecendo 'Alertas críticos via WhatsApp Business' sem provedor (TPMNotificationSettings.tsx:169). A pr500 só leva o teste para a edge function tpm-notification-test (diff de useTPMNotifications.ts). Ela não muda o texto nem o switch: em pr500:TPMNotificationSettings.tsx:169 o texto continua igual. A própria pendência docs/pendencias/F-011 da pr500 diz que o WhatsApp 'não existe'. | nao |
| G15N69 | AJUSTADO | Os quatro problemas antigos de ESTADO_ATUAL.md:160-174 e 392-401 estão resolvidos. (1) .any-baseline.json tem baseline 2, então o pre-commit (.husky/pre-commit:2, check-any-baseline.mjs) deixou de bloquear as 2 ocorrências. (2) Os testes estão verdes: o CI 'Quality Gates' run 47482654529 no HEAD 5548dc72 mostra 'Unit & Integration Tests' success, Test Files 179 passed e Tests 1642 passed. (3) 'Lint & Type Check' success no mesmo run. (4) package-lock.json está em sincronia: a raiz do lock bate com o package.json em dependencies e devDependencies, verificado por script. O número '1.222 testes' está desatualizado: vem de 05-PROGRESSO.md:286-287 e hoje são 1.642. Há também uma quebra NOVA de lockfile, do Deno e não do npm: o job 'Edge Functions (Deno)' falha no HEAD com 'The lockfile is out of date' (deno.lock), e por isso o 'Quality Gate ✅' da main está vermelho. | CORRIGIDO para pre-commit, any, testes e lock do npm, com contagem atual de 1.642 testes (CI run 47482654529). Ressalva nova: deno.lock está desatualizado e deixa vermelhos o job Edge Functions (Deno) e o Quality Gate na main. pr500, pr489 e pr498 atualizam deno.lock (+104/-34) e supabase/functions/import_map.json, e resolvem essa ressalva, mas não há o que resolver no item original. | parcial |
| G15N70 | CONFIRMADO | O status PARCIAL procede. Lista atual das 18 citadas em ESTADO_ATUAL.md:181-186. 'rate-limit-check' não existe mais em supabase/functions/. Ganharam cron: snapshot cron.md ids 39 'cron-alert-email-every-30min', 40 'health-monitor-every-5min' e 41 'metrics-collector-every-5min'. 'health-check' é chamada por supabase/functions/health-monitor/index.ts. 'erp-api' é API externa documentada em src/pages/MasterAPIPage.tsx:58 (/functions/v1/erp-api). Continuam sem chamador e sem cron (grep invoke/functions/v1 em src, supabase/functions e migrations; cron.md não tem nenhuma): backup-scheduler, excel-export, image-optimizer, cleanup-security-logs, cron-cleanup, external-db-bridge, security-alert, send-email-report, send-loss-risk-alert, send-tpm-email, tpm-notifications e validate-login-ip. São 12. As referências de send-loss-risk-alert e send-tpm-email em migrations antigas (20260508144832, 20260508115941) apontam para outro project ref (whnnzdreuwxczxelvqjh) ou para tabela 'secrets'. edge-functions.md mostra todas ACTIVE. A etapa 115 segue '[ ]' com aprovação do dono (05-PROGRESSO.md:284). | A pr500 agenda parte das funções: f063_cron_rotinas_orfa.sql com cleanup-security-logs-daily, 20261203270000_f116_agendar_backup.sql com backup-scheduler-daily, e f132_alimenta_fila_tpm.sql, que cria tpm-maintenance-notifications-daily e é consumida por tpm-notifications. Continuam sem destino excel-export, image-optimizer, cron-cleanup, external-db-bridge, security-alert, send-email-report, send-loss-risk-alert, send-tpm-email e validate-login-ip. | parcial |
| G15N71 | AJUSTADO | Riscos CONFIRMADOS como corrigidos: (2) OS, migration 20261121110000_fix_audit_triggers_old_values.sql aplicada (functions.md: audit_job_status_change e log_job_status_change a listam), etapa 004 [x]. (5) Túnel: supabase/functions/external-db-bridge/policy.ts:13-33 tirou user_roles e audit_log de ALLOWED_TABLES, e index.ts:85-93 exige admin para escrita (commit a88f67f2 de 02/12, antes do último deploy verde). Em 05-PROGRESSO.md:53-54, 056 e 057 ainda aparecem '[ ]' (doc desatualizado). (7) Exclusão: etapas 036-040 [x]. (8) Realtime: realtime.md publica 26 tabelas em supabase_realtime. PENDENTES confirmados: (3) Senha: auth.md site_url = https://fast-gravacoes-v2-juca1.vercel.app/ e 007 [ ]. (4) E-mail: auth.md smtp_host null, rate_limit_email_sent 2, e 013 [ ]. (6) Lockout: 058 e 231 [ ]. (10) PITR: project-config.md 'PITR \| não' / pitr_enabled false. (9) Painéis PARCIAL: 071 e 074 [ ], 257 [~]. DIVERGÊNCIA no item 1 (deploy), dado como CORRIGIDO: o workflow Deploy na main não passa desde 2026-12-02T18:58Z (último success 498672fa). Nas últimas 60 execuções são 19 failure. O run do HEAD 5548dc72 falha em 'Validate Supabase Target (dry-run)' com 'failed to connect to postgres ... aws-0-ca-central-1.pooler.supabase.com ... Connection terminated unexpectedly' (mesma causa em 04/12 19:52 e 05/12 02:40). Com isso, Apply DB Migrations e Deploy Edge Functions ficam skipped. | Item 1 deve ser REABERTO. A causa original (drift de migration, 22/11) foi resolvida, mas hoje o deploy de banco e edge está parado por outra causa: a conexão com o pooler é encerrada no dry-run. Nada mergeado desde 02/12 chega ao banco nem às edges. A pr500 só acrescenta aviso e verificação ao deploy.yml (jobs verificar-backend e avisar-falha-de-deploy), sem consertar a conexão. A pr500 resolve em parte o item 6 (20261203180000_f058_falha_contada_pelo_servidor.sql, 20261203190000_f058_limpar_sondas.sql) e o item 10 (f116_backup_bucket_e_trilha e agendar_backup, f029_retencao_error_logs, f103_error_logs_dono_e_painel). O PITR continua desligado. Nenhuma PR toca os itens 3 e 4. | parcial |
| G15N72 | AJUSTADO | É verificável pelo git. 02-CENARIOS.md: o último commit é 2b0e4252 (#421, 01/12), com +6/-3 linhas e não +1. Ele corrige a matriz: cenários 63→64, verificados por execução real 11→9 e achados 54→56, e acrescenta a linha 'conferem com o esperado: 8' e uma nota de correção. 03-ACHADOS.md: o último commit é 31f4d998 (#431, 02/12), +1 linha: 'Resolvido em 26/11/2026' para MasterAPIPage/erp-api. Nenhuma das três PRs abertas toca esses arquivos (git diff --stat vazio). | Status correto: VERIFICADO. 02-CENARIOS mudou de contagem (63/11/54 → 64/9/56, +8 'conferem') pelo commit #421, e 03-ACHADOS ganhou 1 linha de 'Resolvido' (#431). Nenhum achado novo de defeito. | nao |

## 8. Regras de negócio escritas pelo dono (R1–R5) — cumpridas hoje?

| Regra | Veredito | Evidência | O que falta | PR aberta |
|---|---|---|---|---|
| R1.1 | CUMPRIDA | UI: src/components/jobs/JobDetailsModal.tsx:134 (canDelete = !produced && !lost && status in queue/scheduled/cancelled), :299 botão desabilitado. Serviço: src/features/jobs/services/jobsService.ts:85-121 relê a OS e reaplica os critérios no próprio DELETE (.in status + filtros de quantidade), critérios em src/features/jobs/lib/pending-queue.ts:38,46-49,81-93. Banco: trigger BEFORE DELETE trg_validate_job_delete_allowed (snapshot triggers.md:32) -> validate_job_delete_allowed recusa produced>0, lost>0 ou status fora de queue/scheduled/cancelled. Única exceção: app.archiving_job='on' (arquivamento copia para archived_jobs, não é exclusão). src/hooks/useBulkActions.ts:92-104 faz DELETE cru, mas não tem chamador, e mesmo assim o trigger barraria. |  | nao |
| R1.2 | CUMPRIDA | O documento diz 'DDL pendente', mas o snapshot de 2026-12-04 mostra a DDL aplicada: coluna jobs.cancel_reason (tables/public/jobs.md:50) e trigger BEFORE INSERT/UPDATE trg_validate_job_cancel_reason (triggers.md:31), que recusa status 'cancelled' com motivo nulo ou vazio (migration 20261108000001_business_rules_ddl.sql). Serviço: jobsService.ts:256-263 exige o motivo antes do banco. UI: JobDetailsModal.tsx:197-211 pede o motivo, e :330-333 o mostra. Buraco só de usabilidade, sem quebrar a regra: o cancelamento em lote no Kanban (src/pages/KanbanBoard.tsx:215) e na PendingQueue chama updateStatus sem motivo, e o PATCH do ERP (supabase/functions/_shared/contracts.ts:57-65) aceita status 'cancelled' mas não aceita cancel_reason. Esses caminhos dão erro em vez de cancelar. |  | nao |
| R1.3 | PARCIAL | No front está cumprida: src/features/jobs/services/jobStateMachine.ts:21 'finished: []' (sem finished->cancelled). O caminho citado no documento (src/features/jobs/utils/stateMachine.ts) não existe. assertTransition é aplicado em jobsService.ts:213 e :249 e no Kanban (useKanbanDragDrop.ts). Buraco: o banco não valida transição nenhuma (triggers.md:25-36 não tem trigger de state machine). Um coordenador ou gerente pode mandar UPDATE direto via PostgREST com finished->cancelled e cancel_reason, e passa. O PATCH do erp-api (supabase/functions/erp-api/index.ts:278-290, schema contracts.ts:58) grava qualquer status sem a state machine, por exemplo finished->queue ou production. finished->cancelled pelo ERP só é barrado porque falta o cancel_reason. O modo offline, o QR e o quiosque (src/hooks/useOfflineSync.ts:634, src/lib/offline/replayPendingAction.ts:15, src/components/qrcode/QRScanner.tsx:182) atualizam status sem assertTransition. | Criar um trigger BEFORE UPDATE OF status em jobs com a matriz de transições, ou pelo menos recusar OLD.status='finished' com NEW.status diferente de 'packaging'. Isso é DDL, depende do dono. | nao |
| R1.4 | CUMPRIDA | O documento diz 'DDL pendente', mas o trigger já está em produção: trg_job_cancelled_hold_packaging AFTER UPDATE OF status ON jobs (triggers.md:29). A função on_job_cancelled_hold_packaging muda packaging_tasks para on_hold quando a OS vai para cancelled (migration 20261108000001). Ressalvas: (1) tarefas em 'ready_to_ship' ficam de fora (AND status NOT IN ('ready_to_ship')). (2) A função não é SECURITY DEFINER e a RLS de packaging_tasks (tables/public/packaging_tasks.md:80-108) só deixa o operador atualizar tarefas próprias ou sem dono. Se quem cancela é um operador (policy 'Operators can update jobs on assigned machines'), tarefas atribuídas a outra pessoa ficam como estão, sem erro. Na prática, pela UI, uma OS com tarefa de embalagem está 'finished', que é terminal (jobStateMachine.ts:21), então o caso quase não acontece. |  | nao |
| R1.5 | NAO_CUMPRIDA | O modal não passa mais onSkip (src/components/operator/PreProductionChecklistModal.tsx:21-27), mas a obrigação de completar todos os itens não vale em caminho nenhum. (1) Em src/components/operator/PreProductionChecklist.tsx:61-76, handleSubmit chama onComplete() mesmo com allChecked=false, porque o botão vira 'Salvar Parcial' (:155) e grava completed_at=null. Em seguida src/pages/OperatorView.tsx:72-76 inicia a produção do mesmo jeito. (2) Vários caminhos iniciam produção sem checklist algum: src/pages/KioskPage.tsx:90-94 (quiosque), src/components/qrcode/QRScanner.tsx:178-183 (QR, também offline), src/components/jobs/JobDetailsModal.tsx:228-229 ('start'), arrastar para 'production' no Kanban, e o PATCH do ERP. (3) O banco não confere: não há trigger em jobs que exija pre_production_checklists.completed_at antes de status='production' (triggers.md:25-36). O botão 'Pular' continua no componente (PreProductionChecklist.tsx:157), só que sem quem o use. | Desabilitar a confirmação (e o onComplete) enquanto !allChecked. Passar os inícios de produção do Kiosk, do QR e do JobDetailsModal pelo checklist. Idealmente, um trigger que recuse status='production' sem checklist concluído (DDL). | nao |
| R2.1 | CUMPRIDA | Os padrões de SLA estão no banco: packaging_settings tem sla_triage_hours=4, sla_packaging_hours=8, sla_total_hours=24 e warning_threshold_pct=75 (snapshot tables/public/packaging_settings.md:25-28). O código usa os mesmos valores de fallback em src/features/packaging/hooks/usePackagingSettings.ts:15-24, e o aviso aos 75% está em usePackagingSettings.ts:112. NÃO VERIFICADO: os valores atuais da linha gravada em packaging_settings, porque o snapshot só traz os defaults das colunas. |  | nao |
| R2.2 | PARCIAL | Pela tela de detalhe está cumprida: src/features/packaging/components/PackagingTaskDetail.tsx:36-43 abre o DelayReasonDialog quando o SLA venceu. O motivo é validado por Zod (delay_reason com no mínimo 3 caracteres, src/features/packaging/types/packaging.schema.ts:137), e depois o fluxo segue (:197-207 grava ready_to_ship com delay_reason e was_overdue). Buraco: o quiosque de embalagem libera para envio sem pedir motivo, mesmo com SLA vencido. Em src/pages/PackagingKioskPage.tsx:105-110 e :138, advance(...,'ready_to_ship') chama packagingService.updateStatus(id, next) sem o extra (packagingService.ts:130-145). O banco não exige delay_reason: o único trigger no ready_to_ship, enforce_packaging_checklist_before_ship, confere só o checklist. | No quiosque, calcular o computeSla (já calculado na linha 98) e abrir o DelayReasonDialog quando sla.level==='overdue' antes de ir para ready_to_ship. | nao |
| R2.3 | CUMPRIDA | O documento diz 'DDL pendente', mas a rotina já está em produção: o cron job 12 'auto-reassign-packaging-30min' roda a cada 5 minutos (cron.md, linha do job 12) e chama public.auto_reassign_stale_packaging_tasks (SECURITY DEFINER), que zera assigned_to das tarefas em pending/in_triage com updated_at < now()-30min. As execuções de 2026-12-04 00:45, 00:50 e 00:55 terminaram com 'succeeded' (cron-runs.md:33-39). Ressalvas: a tarefa é devolvida para a fila (assigned_to=NULL), não passada para outra pessoa. Tarefas em 'packaging' ficam de fora. A ociosidade é medida por updated_at. |  | nao |
| R2.4 | PARCIAL | UI: src/features/packaging/components/PackagingSlaOverridesManager.tsx:55 'canManageSla = isCoordinator \|\| isManager \|\| isAdmin', com Salvar em :244 e Excluir em :310 desabilitados para quem não tem esses papéis. No banco, a RLS de packaging_sla_overrides (tables/public/packaging_sla_overrides.md: insert_coord, update_coord e delete_coord) libera só coordinator e manager. O admin fica de fora, e app_private.has_role compara o papel exato, sem hierarquia. Quem só tem o papel admin vê os botões ativos e recebe erro ou nenhum efeito do banco. O operador está bloqueado de verdade, tanto na UI quanto no banco. | Incluir has_role(auth.uid(),'admin') nas três policies (DDL, depende do dono) ou tirar isAdmin da UI. Um dos dois lados precisa mudar. | nao |
| R3.1 | CUMPRIDA | A policy 'Authenticated users can view jobs' (policies.md:93, SELECT, has_any_active_role()) deixa qualquer usuário autenticado com papel ativo ler client e order_number. O quiosque de embalagem também mostra o cliente (src/pages/PackagingKioskPage.tsx:116-117). |  | nao |
| R3.2 | CUMPRIDA | src/pages/PublicTrackingPage.tsx busca os dados só pela RPC get_public_tracking (:89, :95, :101) e não exibe client. A RPC também não devolve client: o jsonb_build_object do snapshot (functions/public/get_public_tracking__3190b676b3e11018.sql:18-42) monta só id, order_number, status, product, scheduled_date, production_photos e shipment. |  | nao |
| R3.3 | CUMPRIDA | O resultado da regra está garantido: nenhum caminho anônimo devolve o nome do cliente. (1) A tabela jobs só é lida por 'authenticated' (policies.md:93), e archived_jobs só por manager/admin (policies.md:16). Não há views (views.md: _nenhuma_). (2) Das RPCs não-trigger que anon pode executar (functions.md), a única que devolve dados de OS é get_public_tracking, que é pública de propósito e sem client. As outras (assign_packaging_task, record_packaging_defect, update_shipment_status) devolvem void ou text e exigem auth.uid() e papel. (3) As edges sem JWT (bitrix24-sync, csp-report) não expõem client a anônimo: bitrix24-sync exige segredo de webhook ou usuário autenticado (index.ts:940-955). Ressalva: o REVOKE literal pedido no documento não foi feito em get_public_tracking, porque ela é pública por desenho, e várias funções-trigger ainda têm EXECUTE para anon. |  | nao |
| R4.1 | CUMPRIDA | O operador escolhe a severidade livremente entre minor, major e critical: packagingDefectSeveritySchema em src/features/packaging/types/packaging.schema.ts:23 e campo no DefectTriageForm. A RPC record_packaging_defect autoriza tanto operador quanto staff (functions/public/record_packaging_defect__2c05d738693b43c4.sql:29-32). |  | nao |
| R4.2 | CUMPRIDA | Está mais forte do que o documento descreve: o on_hold é aplicado de forma atômica no banco, dentro da RPC record_packaging_defect (linhas 103-107: status vira 'on_hold' quando p_severity='critical' e o status atual é pending, in_triage, packaging ou ready_to_ship). O coordenador é notificado pelo trigger AFTER INSERT trg_notify_packaging_defect_critical (triggers.md:52), que insere push_notifications para os papéis de staff. A UI avisa em src/features/packaging/components/DefectTriageForm.tsx:179-182. Atenção: o documento diz que packagingService.updateStatus é chamado no handleFormSubmit, o que não é verdade (DefectTriageForm.tsx:61-66). Quem cumpre a regra é a RPC. |  | nao |
| R4.3 | CUMPRIDA | Os defaultValues de src/features/packaging/components/DefectTriageForm.tsx:37-44 não têm decision. O Select mostra o placeholder 'Selecione uma decisão' (:112), e o erro aparece em :119-120. O schema exige o campo: decision: packagingDefectDecisionSchema, sem optional (packaging.schema.ts:65). Ressalva: a RPC ainda tem p_decision DEFAULT 'discard', mas o único chamador (packagingService.recordDefect) sempre passa a decisão. |  | nao |
| R4.4 | CUMPRIDA | O superRefine em src/features/packaging/types/packaging.schema.ts:82-85 dá erro quando decision==='accept_with_note' e notes está vazio. O único caminho de gravação é DefectTriageForm, depois packagingService.recordDefect, depois a RPC. Ressalva: a RPC record_packaging_defect não valida notes para accept_with_note, então uma chamada direta à RPC passaria. |  | nao |
| R5.1 | CUMPRIDA | O documento diz 'DDL pendente', mas a constraint já existe: packaging_tasks_weight_per_package_check, com CHECK (total_weight_kg IS NULL OR packages_count IS NULL OR packages_count = 0 OR total_weight_kg/packages_count <= 30), validada (tables/public/packaging_tasks.md:55). A UI não valida antes: o Zod de registro em packaging.schema.ts:50-51 não limita o peso por pacote, então o erro vem cru do banco. |  | nao |
| R5.2 | CUMPRIDA | O documento diz 'DDL pendente', mas a constraint já existe: packaging_tasks_packages_count_check, com CHECK (packages_count IS NULL OR packages_count >= 0 AND packages_count <= 500), validada (tables/public/packaging_tasks.md:48). O Zod de registro (packaging.schema.ts:50) não tem .max(500), então o erro vem do banco. |  | nao |
| R5.3 | CUMPRIDA | O documento diz 'DDL pendente', mas já existe a coluna packaging_tasks.loss_reason (tables/public/packaging_tasks.md:37) e o trigger BEFORE INSERT/UPDATE trg_validate_packaging_loss_reason (triggers.md:64). A função validate_packaging_loss_reason recusa rejected/received > 0.05 sem loss_reason. A RPC record_packaging_defect grava o p_loss_reason (linhas 9 e 102), e o formulário tem o campo em DefectTriageForm.tsx:172. |  | nao |
| R5.4 | CUMPRIDA | O documento diz 'DDL pendente', mas já existe o trigger BEFORE INSERT/UPDATE OF parent_job_id trg_validate_job_rework_depth (triggers.md:33). A função validate_job_rework_depth recusa quando o pai já tem pai, o que limita a cadeia a 2 níveis. O retrabalho automático (on_packaging_defect_create_rework_job) insere jobs com parent_job_id = v_job.id, então passa pelo trigger. Consequência: um defeito com decisão 'rework' numa OS que já é retrabalho faz a RPC inteira falhar. |  | nao |
| R5.5 | CUMPRIDA | packaging_tasks não tem coluna de preço, custo ou valor (tables/public/packaging_tasks.md, colunas 1-19). Os schemas de embalagem (src/features/packaging/types/packaging.schema.ts) não têm campo de preço. |  | nao |

## 9. Crítico de completude — lacunas que nenhum plano registrava

| ID | Veredito | Evidência | Observação |
|---|---|---|---|
| NOVO#1 | COM FALHA | O pipeline de deploy de banco e Edge Functions está parado desde 2026-12-04 04:17Z. `gh run list --workflow deploy.yml` mostra cerca de 20 execuções seguidas da main com `failure` ou `cancelled`, de 42f5f245 até 5548dc72 (HEAD). O último `success` foi 498672fa, em 02/12 18:58Z. Run 47482654486, job 'Validate Supabase Target (dry-run)': `failed to connect to host=aws-0-ca-central-1.pooler.supabase.com ... Connection terminated unexpectedly`. Com isso 'Deploy Edge Functions' e 'Apply DB Migrations' ficam como skipped. Efeitos: (a) a migration 20261204120000_resgate_url_assinada_no_lugar_de_caminho.sql (#461) não aparece em origin/contexto:docs/contexto/supabase/migrations.md; (b) as mudanças de Edge Function mergeadas depois de 04/12 não estão em produção, por exemplo bitrix24-sync com teto por IP (#462, 40126fea) e o bump de imports (#494); (c) 00-INDEX.md da branch contexto marca o 'banco real' como 'desatualizado há 28h19'. O commit b11c6c2b ('banco fora do ar deixa o gate de RLS como não verificado') mostra que o problema foi contornado no CI e não resolvido. O estado do projeto (pausado ou em manutenção) NÃO FOI VERIFICADO: `get_project` deu 'permission denied'. | Descobrir por que o pooler recusa conexões: projeto pausado, senha do banco trocada ou restrição de rede. Depois, rodar de novo deploy.yml na main e confirmar que a 20261204120000 aparece em schema_migrations. Itens 7/8 do Fluxo Git: falar com o dono se o motivo for custo ou plano. |
| NOVO#2 | COM FALHA | O backup diário prometido no RUNBOOK falhou e ninguém é avisado. `gh run list --workflow db-backup.yml`: 01/12, 02/12 e 03/12 deram success; a execução de 2026-12-04T14:01Z deu failure com `pg_dump: error: connection to server at "aws-0-ca-central-1.pooler.supabase.com" ... FATAL: the database system is not accepting connections`. Não há execução com sucesso depois dessa. Nem db-backup.yml nem deploy.yml têm passo de aviso em caso de falha (grep slack\|notify\|issue\|if: failure só encontra uma coluna `email text` do stub, em db-backup.yml:223). docs/operacoes/RUNBOOK.md continua dizendo 'Conferido em 02/12/2026: as duas últimas execuções agendadas terminaram em success'. O RPO ≤ 24h que o próprio RUNBOOK fixa está estourado desde 04/12. | Acrescentar um passo `if: failure()` que abra issue ou mande alerta em db-backup.yml (é workflow, então item 8: falar com o dono). Atualizar a linha de conferência do RUNBOOK quando o backup voltar a funcionar. |
| docs/operacoes/RUNBOOK.md#1 | COM FALHA | O texto novo do RUNBOOK (c1dd2b60, 30/11, posterior ao BALANCO) diz que o backup protege os dados de negócio. Mas db-backup.yml:5-6 e 66-67 só fazem dump de `public,app_private`: `auth` (usuários e logins) e `storage` (os objetos das fotos de evidência, produção, TPM e defeito) ficam fora. O restore drill (db-backup.yml:208-229) cria um stub de `auth.users`, carrega em modo replica, sem FK (comentário na linha 246), e só confere `count(*) from public.jobs` (linhas 259-260). Num desastre real, o restore volta sem nenhum usuário capaz de entrar, com todos os user_id órfãos e sem nenhuma foto. O RUNBOOK chama isso de 'decisão de custo do dono, não dado de negócio', mas no mesmo documento lista 'fotos do período' como dado que se perde. Nem BALANCO, nem auditoria 10/10, nem QA citam 'db-backup' com essa lacuna (grep: B=0 e Q=0). | Incluir no workflow o dump de `auth` (ao menos auth.users e auth.identities) e uma cópia dos buckets de Storage para fora do Supabase. Validar no drill a contagem de auth.users e de storage.objects. É workflow e envolve custo: item 8, depende do dono. |
| NOVO#3 | COM FALHA | Produção tem DDL que não está na main. origin/contexto:docs/contexto/supabase/migrations.md:293-294 lista como aplicadas 20261203120000_remove_sobrecarga_verify_audit_chain e 20261203140000_publicar_password_reset_requests. `ls supabase/migrations \| grep 202612` na main mostra só 20261202144500 e 20261204120000. As duas existem apenas na ref pr500 (`git ls-tree pr500` = 1 cada; commits 4aa47041 e 88e0e16d, depois 8e3c3326 '106 etapas da #493'). Isso contraria a regra 'DDL só de PR mergeada, nunca de branch aberta'. Além disso, pr489 e pr498 trazem outra versão da mesma mudança (20261203090000_realtime_password_reset_requests), que vai bater com a aplicada. Quando o banco voltar, deploy.yml (linhas 145 e 174, `supabase db push --include-all`) vai encontrar versões remotas sem arquivo local. Que o CLI aborte nesse caso é comportamento esperado do Supabase CLI, mas NÃO VERIFICADO aqui. | Mergear a #500 antes de tudo, ou trazer as duas migrations para a main com o nome e a versão exatos de produção. Descartar a 20261203090000 duplicada das #489/#498. É DDL em produção e conflito entre PRs de agentes: item 8, chamar o dono. |
| docs/estado/_meta-01-refutacao-verdes.md#1 | PENDENTE (coberto indiretamente) | É o único arquivo de docs/estado não citado no BALANCO (grep '_meta-01' = 0). Li os 25 itens, dos quais 10 foram derrubados. Conferência no HEAD: o checklist 'Pular' foi corrigido (PreProductionChecklistModal.tsx:21-27 não passa mais onSkip); `slice(0, 48)` e `/ 5` saíram de MachinesPage.tsx; quality_checklist_results e failure_risk_detected não aparecem mais em useTPMMutations.ts. Os que continuam abertos (kpi_alerts sem leitor, tpm-notifications e send-tpm-email sem chamador, QR JSON×URL, /track) estão no BALANCO por tema: kpi_alerts 27 ocorrências, tpm-notifications 101, send-tpm-email 59, F-014/F-001. Nenhuma pendência nova. | Nenhuma; só registrar o arquivo como coberto. |
| analise-prs/funcionalidades.csv#1 | COM FALHA (inventário desatualizado) | Este inventário de rotas não é citado no BALANCO (0 ocorrências). Comparado com src/routes/AppRoutes.tsx: lista /code-quality como 'ativo', mas a rota foi removida na etapa 074 (aecfd078; ESTADO_ATUAL e LGPD.md registram isso). Não lista /abc nem /operators/productivity, que existem. Ainda marca /integrations/bitrix24 como 'verify_jwt pendente (PENDENCIAS.md item 2)'. Os arquivos-irmãos prs.csv, prs.json, progresso.json e fontes.json são histórico de 31/10–06/11 (PRs #117–#121, #127, #128, flake esm.sh), já tratado no trecho 'analise-prs-relatorio' do BALANCO. Nenhuma promessa aberta nova. | Marcar o CSV como histórico, ou regenerar a partir do AppRoutes. Baixo impacto. |
| docs/operacoes/RETENCAO-DE-LOGS.md#1 | PENDENTE | O texto foi reescrito em 29120e0b (02/12, depois do BALANCO) e passou a admitir: 'blocked_ips não é desbloqueado por rotina'. cleanup-security-logs não está entre os 10 jobs de origin/contexto:docs/contexto/supabase/cron.md, e purge_old_logs não toca em blocked_ips. A tabela tem 0 linhas hoje, então o impacto é latente. O próprio documento aponta as etapas 200–204 do plano de QA, que o complemento já cobre. | Agendar cleanup-security-logs, ou mover o desbloqueio para purge_old_logs (DDL ou cron em produção: item 8). |
| docs/qa/03-ACHADOS.md#1 | INICIADO | A linha nova (31f4d998, 02/12) dá como resolvida a tela de chaves da API ERP: ErpApiKeysPanel e erp-api validando hash em erp_api_keys (supabase/functions/erp-api/index.ts:23-59). Em produção, origin/contexto:docs/contexto/supabase/stats.md mostra `public.erp_api_keys \| 0` linhas. Ou seja, nenhuma chave foi emitida e nenhum ERP está conectado. O código está pronto e ligado ponta a ponta, mas a integração não está em uso. Se isso é intencional, só o dono sabe. | O dono decide se emite a primeira chave para o ERP. Sem ação de código. |
| NAO-PLANOS#1 | SEM PENDÊNCIA | Fora do BALANCO e do complemento ficaram também configs de agente, não planos: .codex/AGENTS.md, .agents/skills/fast-grava-es-v2/SKILL.md, .agents/skills/.../agents/openai.yaml, .claude/skills/fast-grava-es-v2/SKILL.md e .claude/homunculus/instincts/inherited/fast-grava-es-v2-instincts.yaml. Os comandos que citam existem no package.json (npm run lint/test) e os caminhos citados existem, inclusive .codex/config.toml. Não prometem funcionalidade de produto. Os demais 100+ .md/.yaml/.json de plano, auditoria, relatório, pendência ou README operacional estão citados no BALANCO pelo caminho ou pelo nome do trecho (lotes 01–14 em B.5/B.6, READMEs de scripts/ em 'docs-operacionais', F-009..F-016 em 'pendencias-F009-F016') ou na lista do complemento. | Nenhuma. |
| VARREDURA#1 | SEM ACHADO NOVO | A varredura (2) foi feita no HEAD 5548dc72 e tudo o que encontrou já está no BALANCO: - Importação: 19 arquivos de src sem importador de produção (script em /tmp/claude-0/s/779390135032/scratchpad/orphans.mjs), entre eles QuickActions, useRecordDuplication, oeeExport (só testes), useBulkActions, envGuard, PullToRefresh, useInfiniteScroll e CalendarSkeleton. Todos citados no BALANCO, de 4 a 21 ocorrências cada. - Edge Functions: as sem chamador (backup-scheduler, cleanup-security-logs, excel-export, external-db-bridge, image-optimizer, send-email-report, send-loss-risk-alert, send-tpm-email, validate-login-ip, cron-cleanup) têm de 52 a 109 ocorrências no BALANCO. - Tabelas sem `.from()` em src e functions: rls_test_results, technical_sheet_audit_logs, technical_sheet_versions e tpm_execution_audit_logs, todas no BALANCO. - Math.random como dado: FactoryFloorMap.tsx:91-93, VirtualSensorPanel.tsx:33-42, TechnicalTelemetryPanel.tsx:12-35 (rotulado 'DADOS SIMULADOS') e AutonomousEventLog.tsx:41, todos no BALANCO. - Handlers vazios: nenhum `onClick={() => {}}`. Os Buttons sem handler restantes ficam dentro de um contêiner clicável (StuckJobsPanel.tsx:51, AlertScheduleModal.tsx:189) ou estão `disabled` (ReportSourcePanel.tsx:241, também no BALANCO). - 'Em breve': IntegrationHub.tsx:155,169, no BALANCO. - O diff 0292a5e..HEAD (código novo pós-BALANCO) não introduziu Math.random, TODO ou mock. | Nenhuma. |

## 10. Inventário completo — tudo que ainda falta, por área

Uma linha por item planejado que segue aberto na `main` de hoje. "PR aberta" indica que o trabalho já existe numa PR não mergeada (ver seção 3). "Verificação" indica o resultado do segundo verificador, quando houve.

### A.1 — Plataforma: segredos, Storage, tempo real e rotinas agendadas — 38 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.1.2 | Gravar caminho em vez de URL assinada 30d | COM FALHA (verificação: confirmado) | `src/lib/storage.ts:20-45` devolve `{path, signedUrl}`; os 6 chamadores gravam `upload.path` (ProductionRegistrationModal:163, LotInspectionsTab:68, useDocuments:100/177, MaintenanceExecutionModal:274/296); resolver `resolveStoredFileUrl`+`StoredEvidenceImage/Link` (PRs #395, #419, #386 migração 022). Defeito: `src/components/production/ProductionPhotos.tsx:80,93` usa `<img src={photo}>` cru e é usado por JobDetailsModal:540, LotDetailsModal:86 e PublicTrackingPage:295 | Fotos de produção da OS/lote/rastreio público aparecem quebradas (caminho cru em bucket privado); trocar por `StoredEvidenceImage`; rastreio público (anon) precisa de outro caminho de exibição — ajuste: Precisão: o LotDetailsModal junta fotos de dois baldes (production-photos e inspeções), então o resolver precisa receber o balde de cada foto, não um balde fixo. | #500 parcial |
| A.1.23 | STO-01 caminho + resolver | COM FALHA (verificação: confirmado) | Resolver existe (`src/lib/storage.ts:58-76`, `useStoredFileUrl.ts`, `StoredEvidenceImage.tsx`); `ExecutionDetailsModal.tsx:125` usa `resolveStoredFileUrl`. Lacuna: ProductionPhotos.tsx:80,93 cru (ver A.1.2) | Ligar o resolver em ProductionPhotos |  |
| A.1.24 | STO-01 link de foto de produção expira 30d | COM FALHA (verificação: ajustado) | packagingService.ts:221 devolve path (não grava mais URL 30d); foto de produção da OS grava path mas ProductionPhotos.tsx:80 não resolve; RPC `get_public_tracking` (snapshot) devolve `production_photos` cru | Idem A.1.2 — ajuste: Hoje o defeito é path cru, que não abre, e não um link que expira em 30 dias. pr500 resolve a parte do rastreio público: f147 remove production_photos do retorno de get_public_tracking e a página deixa de mostrar fotos. As telas internas continuam sem resolver o path. pr489/pr498: não. | #500 parcial |
| A.1.1 | Segredo RESEND_API_KEY | PENDENTE | snapshot edge-functions.md (Secrets): 12 nomes, sem RESEND_API_KEY; código lê em cron-alert-email/index.ts:169, send-tpm-email:44, tpm-notifications:143 etc.; `_shared/emailDelivery.ts:18` agora reporta "RESEND_API_KEY ausente" em vez de fingir envio | Dono criar a chave e confirmar domínio remetente no Resend; sem isso nenhum e-mail sai |  |
| A.1.8 | Policies UPDATE/DELETE production-photos e technical-documents | PENDENTE | policies.md:330-331,334,344 só INSERT/SELECT para esses baldes; nenhuma migration nova em storage.objects | Migration (DDL, dono aprova) + definir retenção de technical-documents | #500 parcial |
| A.1.9 | Remover policies do bucket tpm_signatures | PENDENTE | policies.md:333,337,340,343 ainda com `bucket_id='tpm_signatures'`; storage.md sem esse bucket | Migration `DROP POLICY` das 4 policies | #500 parcial |
| A.1.10 | Reescrever snapshot_cron_health/get_cron_health | PENDENTE | snapshot functions/public/get_cron_health…sql:16 e snapshot_cron_health…sql:16 ainda `FOR j IN … LOOP` com `LIMIT 50`; purge_old_logs sem `job_run_details` | Migration com passada única (DISTINCT ON) e poda de job_run_details | #500 resolve |
| A.1.12 | Agendar cleanup-security-logs | PENDENTE | cron.md sem job; RETENCAO-DE-LOGS.md:40-46 admite: blocked_ips não é desbloqueado por rotina; 05-PROGRESSO.md:130 `[ ] 200` | Dono aprovar frequência; migration cron + prova | #500 resolve |
| A.1.13 | Agendar calculate-inventory-intelligence | PENDENTE | cron.md sem job; só `useInventory.ts:71` (botão) | Dono aprovar; migration cron | #500 resolve |
| A.1.14 | Agendar daily-maintenance-summary | PENDENTE | cron.md sem job; só `useDailySummaryNotifications.ts:51` (manual) | Dono aprovar horário; migration cron | #500 resolve |
| A.1.15 | UPDATE/DELETE do balde production-photos | PENDENTE | policies.md:330,334 | Idem A.1.8 | #500 resolve |
| A.1.16 | UPDATE/DELETE do balde technical-documents | PENDENTE | policies.md:331,344 | Idem A.1.8 | #500 resolve |
| A.1.19 | F-013 policies tpm_signatures sem bucket | PENDENTE | Idem A.1.9 | Idem A.1.9 | #500 parcial |
| A.1.20 | Crons de backup/limpeza/rankings/estoque versionados | RESOLVIDO | cron.md (10 jobs) sem os 4; REGISTRY.md:75-79 ainda diz "vivem só no painel" | Decidir e agendar (ou remover) | #500 resolve | **RESOLVIDO em 87897d552**: backup-scheduler-daily (20261203270000), cron-cleanup-daily (20261205125000), cleanup-security-logs/calculate-rankings/calculate-inventory-intelligence/daily-maintenance-summary-daily (20261204040000) e tpm-maintenance-notifications-daily (20261204090000) estao em cron.schedule; REGISTRY.md separa agora 'chama edge function' de 'SQL puro'. Restam so security-alert e send-email-report sem fonte versionada. |
| A.1.25 | STO-03 policies tpm_signatures | PENDENTE | Idem A.1.9 | Idem | #500 parcial |
| A.1.26 | STO-04 policies prod-photos/tech-docs | PENDENTE | Idem A.1.8 | Idem | #500 resolve |
| A.1.29 | RESOLVIDO 06/12 — `useWebSocketContext` passou a ter consumidor: o kiosk usa `status` para avisar "TEMPO REAL INDISPONÍVEL" quando o socket cai com `navigator.onLine` bom (antes a tela congelava sem aviso). Guarda em `src/test/realtimeContextoConsumido.test.ts`. NÃO removido: a regra do projeto é ligar o que está pronto, não apagar. | PENDENTE | `grep useWebSocketContext src` só em `src/contexts/WebSocketContext.tsx`; Provider em AppProviders.tsx:88 | Remover provider/arquivo ou usar |  |
| A.1.30 | RESOLVIDO 06/12 — o `setInterval` de 30 s que só fazia `setStatus(prev => prev)` saiu; sobrou o polling real de `realtime.isConnected()`, a cada 5 s. Teste trava a quantidade de intervalos para não voltar. | PENDENTE | WebSocketContext.tsx:40 (30s no-op), :56 (5s) | Remover com o contexto morto |  |
| A.1.33 | cron-cleanup agendado em migration | RESOLVIDO | edge-functions.md ACTIVE v354; cron.md sem job (o job 7 chama `purge_old_logs`); REGISTRY.md:38 | Dono decidir (um só mecanismo de limpeza) |  | **RESOLVIDO em 87897d552**: job `cron-cleanup-daily` agendado diariamente as 06:50 UTC em 20261205125000 (etapa 063); REGISTRY.md:38 aponta a migration. |
| A.1.36 | Etapa 298 trava automática da publicação realtime | RESOLVIDO `bccbd70ae` (laudo) / feito em 03/12 | `grep pg_publication_tables scripts .github` só em scripts/supabase_snapshot/; 05-PROGRESSO.md:331 `[ ]` | Feito: `scripts/ci/check-realtime-publication.mjs` roda no `ci.yml:89` (`quality:realtime`) e `src/test/realtimePublication.test.ts` (5/5) roda no vitest; migration `20261203140000` publicou as 7 tabelas divergentes | Feito | #500 |
| A.1.39 | image-optimizer stub 501 | RESOLVIDO `332280fdc` | Etapa 241 decidida (05/12): função removida — sem chamador em `src/`, compressão feita por `src/lib/imageCompression.ts` (etapa 183, cobre HEIC), e o endpoint não tinha autenticação (baseline: edge-sem-autenticacao). Baseline da auditoria caiu de 79 para 73. | Feito | `332280fdc` |
| A.1.40 | RESOLVIDO 06/12 — mesma via do A.1.29: o WebSocketProvider tem leitor (`KioskPage`) e `useRealtimeChannel` compartilha o registro em `src/lib/realtimeChannel.ts`, sem socket duplicado. | PENDENTE | Idem A.1.29 | Idem |  |
| A.1.41 | RESOLVIDO 06/12 — `src/providers/AppProviders.tsx` ganhou o comentário da ordem de montagem e do porquê de cada vizinho crítico (AuthProvider → ReauthProvider → OfflineSync → NetworkStatus → WebSocket → notificações). | PENDENTE | `src/providers/AppProviders.tsx:62-96` lista sem comentário de ordem | Comentar ordem AuthProvider→ReauthProvider etc. |  |
| A.1.3 | Limite de tamanho e MIME nos 4 buckets | PARCIAL | snapshot storage.md: 10 MB (3 buckets) e 20 MB (technical-documents) com MIME de imagem (+heif); migrations 20261129260000 e 20261202144500 (#387, #470) | Ver achado novo 1 (Word) — o teste de recusa com .exe/arquivo grande não está registrado — rebaixado na verificação: Alinhar a tela ao bucket: tirar .doc/.docx do accept em DocumentUploadModal.tsx:114 e validar o MIME antes de enviar, ou incluir os MIME do Word no bucket technical-documents (isso exige migration e fica com o dono). Registrar o teste de recusa (.exe renomeado e arquivo acima do limite). |  |
| A.1.7 | Agendar rotinas órfãs (cron) | PARCIAL | snapshot cron.md: 10 jobs, nenhum para backup-scheduler, cleanup-security-logs, calculate-rankings, calculate-inventory-intelligence, daily-maintenance-summary, tpm-notifications; RETENCAO-DE-LOGS.md:34-46 já corrigido (diz que cleanup-security-logs não tem agendamento) | Dono escolher quais rotinas o negócio quer; migration `cron.schedule`; evidência em cron-runs | #500 resolve |
| A.1.11 | Comprimir fotos e enviar em paralelo | PARCIAL | `src/lib/imageCompression.ts` (canvas `toBlob`), usado em ProductionRegistrationModal:158-162 (`mapComLimite(…,3,…)`) e MaintenanceExecutionModal:266,287; commit 00b65919 | Nada (upload de foto de defeito de embalagem não comprime, fora do escopo do item) — rebaixado na verificação: Aplicar compressImage + mapComLimite em LotInspectionsTab.tsx:53-67 e compressImage em packagingService.uploadDefectPhoto antes da checagem de tamanho. |  |
| A.1.28 | A0101 realtime direto / métricas | PARCIAL | 7 arquivos com `.channel(` direto: QuickChat:54, ActivityFeedWidget:53, useQuickFavorites:150, useRealtimeConnection:42, WebSocketContext:69, NotificationsPage:96, ShiftHandoverPage:104; sem métrica de cache hit | Migrar para `useRealtimeChannel`; métrica/teste de concorrência |  |
| A.1.31 | A0365 backup-scheduler ACTIVE sem cron | PARCIAL | Backup real agora é `.github/workflows/db-backup.yml` (RUNBOOK.md:80-94, que chama a função de "desativada/quebrada"); função ACTIVE v353 (snapshot), `BACKUP_API_KEY` ausente, sem cron, backup_logs 0 | Dono decidir remover a função (config.toml, REGISTRY, openapi) | #500 resolve |
| A.1.32 | A0142 criar cron p/ backup-scheduler | PARCIAL | Idem A.1.31; REGISTRY.md:30,75 ainda "painel — não versionado" | Decidir remover em vez de agendar; corrigir REGISTRY | #500 resolve |
| A.1.34 | A0380 crons só no painel / docs | PARCIAL | RUNBOOK.md:34 corrigido (10 jobs); `snapshot-cron-health-15min` ainda sem `cron.schedule` em nenhuma migration; nome `auto-reassign-packaging-30min` roda `*/5` (migration 20261108000001:73-74) | Versionar o job 3 (DDL, dono); alinhar nome/schedule |  |
| A.1.35 | A0032 funções sem caminho de execução | PARCIAL | cron.md jobs 39/40/41 são `net.http_post` (metrics-collector, health-monitor, cron-alert-email); sem job para backup-scheduler, cron-cleanup, cleanup-security-logs, security-alert, send-email-report, tpm-notifications; dead-letter ausente | Agendar ou desativar as 6; dead-letter | #500 parcial |
| A.1.37 | Etapa 242 destino de metrics-collector | PARCIAL | Job 41 ativo e succeeded (cron.md, cron-runs.md); 05-PROGRESSO.md:311 `[ ]` | Dono registrar decisão |  |
| A.1.38 | Etapa 246 destino de health-monitor | PARCIAL | Job 40 ativo; 05-PROGRESSO.md:315 `[ ]` | Dono registrar decisão |  |
| A.1.42 | A1217 crons só no painel (REGISTRY) | PARCIAL | REGISTRY.md:37 ainda diz cron-alert-email "painel — não versionado" mas :69 diz versionado; 9 nomes seguem "só no painel" | Corrigir REGISTRY; decidir os 9 |  |
| A.1.43 | A1195 segredos ausentes | PARCIAL | Secrets: VAPID_* presentes; faltam RESEND_API_KEY, LOVABLE_API_KEY (ml-predictions:17, technical-assistant:506 lançam erro), BACKUP/CRON/WEBHOOK_API_KEY, BITRIX24_*, SENTRY_DSN, APP_URL, PUBLIC_URL (send-tpm-email:130 cai em '#') | Dono definir quais funções valem e criar os segredos (Bitrix: ver nota de saída) | #500 parcial |
| A.1.44 | A0092 upload seguro | PARCIAL | `getPublicUrl` 0 em src; buckets privados com MIME; faltam `validateFileMagicBytes` em useDocuments.ts:87,167 e MaintenanceExecutionModal.tsx:268,289 (`Math.random()` no nome); sem malware scan | Magic bytes + `crypto.randomUUID` nesses 4 pontos |  |
| A.1.17 | F-013 upload verificado em produção | NÃO VERIFICÁVEL | stats.md seção Storage: só production-photos com 3 objetos / 196 B (provável teste, não foto real); demais baldes vazios | Alguém subir evidência real (TPM/alerta/foto/documento) e conferir em storage.objects |  |
| A.1.27 | A1079 archived_jobs: contagem real | NÃO VERIFICÁVEL | cron.md job 22 `archive-finished-jobs-daily` ativo; cron-runs.md "succeeded 1 row"; stats.md `archived_jobs` 0 linhas (~) | `SELECT count(*) FROM archived_jobs` no projeto oficial (sem MCP desse projeto aqui) |  |

### A.2 — Produção e ordens de serviço (OS) — 62 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.2.13 | Checklist: parcial ≠ concluído | RESOLVIDO 06/12 — `PreProductionChecklist.tsx:90-93` grava `completed_at` nulo e faz `return` antes do `onComplete`; só checklist completo libera a OS (etapa 057). Testado pela suíte de operador. | — | feito |
| A.2.32 | A1040 checklist parcial | RESOLVIDO 06/12 — mesmo código de A.2.13 (`:67-101`); o rascunho não libera. | — | feito |
| A.2.33 | PreProductionChecklist parcial aciona onComplete | RESOLVIDO 06/12 — `onComplete?.()` só roda no ramo `allChecked` (`:95`). | — | feito |
| A.2.9 | Consolidar 4 trilhas de auditoria | PENDENTE | jobs.md Triggers :176-186: audit_jobs, tr_audit_job_changes, tr_audit_job_status, trigger_log_job_status_change todos enabled | Decisão do dono sobre a trilha oficial e migrations removendo as outras | #500 parcial |
| A.2.15 | Salvar parcial com rótulo honesto | RESOLVIDO 06/12 — botão passou a "Salvar Rascunho" (`PreProductionChecklist.tsx:177`) e o toast diz "Rascunho salvo. Marque os itens para liberar a produção." (`:91`). | — | feito |
| A.2.17 | "Criar outro igual" | RESOLVIDO 06/12 — `NewJobPage.tsx` guarda `repeatValues` no sucesso e o toast ganhou a ação "Criar outro igual" (`4fe9e4a44`); ao voltar na tela, `useEffect` chama `reset()` com os campos anteriores e `order_number` com sufixo `-COPIA`. | — | feito |
| A.2.18 | Evitar duas abas no kiosk | RESOLVIDO 06/12 — novo `src/lib/kioskClaim.ts` (BroadcastChannel `fg-kiosk-claim:<chave>` + fallback `storage`) e `useKioskClaim`; `KioskPage` (chave `todas`) e `PackagingKioskPage` (chave `packaging`) bloqueiam iniciar/pausar/concluir/avançar quando outra aba é dona, com faixa "Assumir aqui"; 6 testes em `kioskClaim.test.ts`. | — | feito |
| A.2.20 | Etapa 256 ciclo completo em produção | PENDENTE | `05-PROGRESSO.md:136` `[ ] 256` | Rodar o ciclo e registrar |  |
| A.2.21 | RN-01 máquina de estados só no cliente | PENDENTE | triggers.md:25-36 sem validador de transição em public.jobs; nenhuma migration nova | Trigger/RPC no banco para transição |  |
| A.2.24 | RN-02 operador altera qualquer coluna | PENDENTE | policies.md:97 UPDATE sem WITH CHECK por coluna | Restringir colunas (trigger/RPC) | #500 resolve |
| A.2.25 | RN-02 policy linha inteira | PENDENTE | idem policies.md:97; triggers.md sem restrição de coluna | idem | #500 resolve |
| A.2.39 | useJobInventoryCheck engole falha | RESOLVIDO 06/12 — as duas queries repassam `error` (`useJobInventoryCheck.ts:14,19,33,44`) e o hook devolve `checkError`/`isCheckUnavailable` (`:78-83`). | — | feito |
| A.2.41 | Etapa 70 atraso fora do serviço | RESOLVIDO 06/12 — guarda `estimated_duration <= 0` (antes `Infinity` mandava a OS para `delayed` no 1º ciclo) e o update já passava por `jobsService.updateStatus` com try/catch + log. | — | feito |
| A.2.42 | Etapa 77 RPC/edge com falha ignorada | RESOLVIDO 06/12 — cooldown de `useOEEAlerts` só é gravado se a RPC não devolver `error`; `useAutoBufferPromotion` ganhou o ramo `success:false` com toast de motivo. | — | feito |
| A.2.43 | Etapa 78 causa do erro descartada | RESOLVIDO 06/12 — `useKanbanDragDrop`, `useDailyDragDrop` e `useOperatorPresence` agora logam a causa (antes só toast genérico / `createAppError` jogado fora). | — | feito |
| A.2.48 | A0830 KioskModeButton | RESOLVIDO 06/12 — importado e renderizado em `OperatorView.tsx:16,154`. | — | feito |
| A.2.49 | A1174 use-dirty-state-guard | RESOLVIDO 06/12 — consumido por `DirtyFormContext.tsx:22`; `NewJobPage` registra `useDirtyForm` (`:125`) e sai por `confirmIfDirty`. | — | feito |
| A.2.50 | A1172 useRecordDuplication | RESOLVIDO 06/12 — usado em `PendingQueue.tsx:47,217`. | — | feito |
| A.2.51 | A0406 usePaginatedJobs | RESOLVIDO `bccbd70ae` | Só barrel + definição | Ver A.2.11 |  |
| A.2.52 | A0407 useRecordDuplication | RESOLVIDO 06/12 — idem A.2.50. | — | feito |
| A.2.56 | A1075 sem trigger de transição | PENDENTE | triggers.md:25-36 | Ver A.2.21 |  |
| A.2.59 | A1178 métodos de serviço sem chamador | RESOLVIDO `937228844` | Cada órfão virou uso real: `jobsService.getById` no `JobDetailsModal` (dado velho da lista), `AuthService.getUser` em `useNotifications` (2 pontos), `techniquesService.getAll/upsert/delete` no `TechniqueManagement` (fim do CRUD direto). `AuthService.resetPassword` **removido** — troca de senha passa pela solicitação aprovada (`request_password_reset` + edge `approve-password-reset`), com teste-guarda. `create`/`update` de técnica continuam disponíveis no serviço. | Feito | #500 `937228844` |
| A.2.60 | A1171 calculateRange/PAGINATION | RESOLVIDO 06/12 — `usePaginatedJobs` passou a ler `PAGINATION.DEFAULT_PAGE_SIZE` no lugar do 20 hardcoded; `calculateRange` segue coberto por `src/test/queryConfig.test.ts`. | — | feito |
| A.2.61 | A0176 paginação de OS | RESOLVIDO `bccbd70ae` | Fila de Pendencias e OS Arquivadas paginam (`usePagination`/`PaginationControls`, `usePaginatedJobs` no banco). `getAll` mantem teto explicito de 1000 com aviso de truncamento (etapa 180), por desenho. | Feito | #500 `bccbd70ae` |
| A.2.63 | A0408 lotSchema | RESOLVIDO 06/12 — o schema dizia tabela `lots` e status `in_production/...`; a tabela real é `public.production_lots` (migration 20251220142015) com status `active`. Alinhado, `product_name` incluído. | — | feito |
| A.2.1 | Diálogo exclusão em massa | PARCIAL | `PendingQueue.tsx:374-376` ainda diz que perdas/expedições são apagadas junto (FKs RESTRICT: jobs.md:88,93); `jobsService.ts:~120` `if (deleteError) throw` derruba o lote em erro de FK; `KanbanBoard.tsx:465` ainda `window.confirm`. Já feito: `deleteMany` devolve deleted/refused, filtro no DELETE | Corrigir o texto do aviso, tratar FK 23503 sem perder o lote, trocar o confirm do Kanban por diálogo com contagem |  |
| A.2.2 | Arquivamento em archived_jobs | PARCIAL | cron 22 roda e dá `succeeded` (cron-runs.md, 01–03/12); `stats.md:29` archived_jobs 0 linhas | Provar arquivamento real (nenhuma OS arquivada ainda) e registrar a decisão do dono sobre o que "arquivar" significa nos relatórios |  |
| A.2.3 | Chave de cache máquinas ativas × todas | PARCIAL | `queryConfig.ts:31-32` MACHINES `['machines','active']`, MACHINES_ALL; `useSchedulingData.ts:67`; `TechnicalSheetEditor.tsx:53` usa `useMachines` (PR #355, 107a9fbc) | — — rebaixado na verificação: Em useMachines.ts:25, invalidar `{ queryKey: ['machines'] }` (prefixo comum) e corrigir o comentário de queryConfig.ts:29-30. |  |
| A.2.4 | Toda mudança de status passa pela validação | PARCIAL | `jobsService.ts:~195-210` `update` agora faz `assertTransition` (a726da9d #348); PendingQueue→`updateStatus` (:298), AlertScheduleModal→`updateStatus` (:152). Ainda furam: `useOfflineSync.ts:634,663` e `replayPendingAction.ts:15` (Kiosk/QR), `RecentJobsTable.tsx:84-96`, `useSmartDelayAlerts.ts:64-67` | Fazer kiosk/QR/offline, tabela recente e alerta de atraso passarem por `updateStatus` ou validar no banco |  |
| A.2.5 | auto-promote-jobs lê buffer_size | PARCIAL | Código lê config (`auto-promote-jobs/index.ts`, ajustado por #349/#416); snapshot edge-functions.md: versão 357 ACTIVE | Rodar com buffer_size=5 e mostrar `neededCount` nos logs; registrar no 05-PROGRESSO (já marcado [x] sem essa prova) |  |
| A.2.6 | BufferStatusWidget usa alvo da config | PARCIAL | `BufferStatusWidget.tsx:122-123` usa `bufferTarget`; `:135` `isLoading` só de `useBufferStatus`; `useAutoBufferPromotion.ts:19-22` cai em 3 enquanto carrega | Estado de carregando da config e verificação visual com buffer≠3 |  |
| A.2.7 | Um único lugar carimba início/fim | PARCIAL | Nos 3 caminhos citados: `KanbanBoard.tsx:174-178,214-216`, `PendingQueue.tsx:298` e `ProductionRegistrationModal.tsx:239` agora usam `jobsService.updateStatus` (a728b7a5 #352). Cópias restantes estão no A.2.28 | — (restante em A.2.28) — rebaixado na verificação: Migrar QRScanner, RecentJobsTable e useOfflineSync para jobsService.updateStatus (é o escopo do A.2.28). |  |
| A.2.11 | Paginar listagem e reduzir invalidações | RESOLVIDO `bccbd70ae` | `useJobs.ts:~55-75` agrupa eventos em janela de 300 ms (4a651eca/e8f66367); select de `getAll` sem `techniques(*)`. `usePaginatedJobs` ainda só no barrel; `getAll` sem `.range()/.limit()` | Ligar `usePaginatedJobs` às telas de lista e paginar `getAll` | #500 parcial |
| A.2.12 | Concorrência otimista na gravação | PARCIAL | `jobsService.update(..., {expectedUpdatedAt})` + `JobConflictError` (e5795939); só `ProductionRegistrationModal.tsx:240-254` passa a marca | Usar no Kanban (inclui Desfazer), quiosque, JobDetailsModal; aviso padronizado | #500 parcial |
| A.2.14 | Bloquear envio duplicado | PARCIAL | `NewJobPage.tsx:100,493` só `useState isSubmitting`; insert sem `external_ref` (:199-216); catch genérico (:222) | Guarda síncrona (ref), tratar 23505 como já criado, teste de 2 submits |  |
| A.2.16 | Conflito de edição com escolha explícita | PARCIAL | Trava existe no serviço (A.2.12) mas `grep "Manter o meu\|Usar o do servidor"` vazio; `JobDetailsModal` não passa `expectedUpdatedAt` | Diálogo de escolha e uso no formulário de edição | #500 parcial |
| A.2.22 | Máquina de estados contornada por 4 caminhos | PARCIAL | `jobsService.update` já valida; seguem sem validar `useOfflineSync.ts:634`, `replayPendingAction.ts:15` (KioskPage:94,106, QRScanner:182) | Validar nesses dois caminhos ou no banco |  |
| A.2.23 | RN-01 validação só no serviço | PARCIAL | `jobsService.ts` valida; banco não (triggers.md) | Trigger no banco |  |
| A.2.26 | RN-03 sem controle de concorrência | PARCIAL | Ver A.2.12 (`jobsService.ts` opt-in) | Tornar padrão nos pontos de conclusão | #500 parcial |
| A.2.27 | RN-03 sem trava otimista | PARCIAL | idem A.2.12 | idem | #500 parcial |
| A.2.28 | RN-07 timestamps em 4 caminhos | PARCIAL | Kanban/PendingQueue/Modal corrigidos; seguem carimbando `QRScanner.tsx:184-185`, `RecentJobsTable.tsx:87-91`, `useOfflineSync.ts:663-669`, `replayPendingAction.ts:44`, `KioskPage.tsx:94` | Mandar esses 5 pontos para `updateStatus` (offline exige desenho próprio) |  |
| A.2.30 | UI-19 páginas sem tratamento de erro | PARCIAL | QueryCache global (A.2.38); `AlertsDashboard.tsx:~40` e `MachineComparisonPage.tsx:30` agora usam `error` (08cc3a26, #397); 39/56 não recontado | Recontar páginas sem `isError`; padronizar componente de erro | #500 parcial |
| A.2.31 | UI-21 botões sem handler | PARCIAL | ShiftHandover ligado (`:380-386`, 3f3ba499); DigitalTwin/EfficiencyDashboard sem `<Button>` morto (grep vazio) (f881a62e, 156df574) | — — rebaixado na verificação: Remover o botão de InventoryPage.tsx:262 ou ligá-lo a uma ação real, e refazer a varredura dos 17 locais. |  |
| A.2.35 | A0421 tipos de sequenciamento duplicados | PARCIAL | `types/sequencing.ts:3,9` e `useSmartSequencing.ts:31,48` seguem declarando `ColorGroup`/`SequencingSuggestion` separados | Usar um único tipo canônico |  |
| A.2.36 | A0809 constantes sem consumidor | PARCIAL | `constants/index.ts`: `JOB_STATUSES`, `USER_ROLES`, `MAINTENANCE_TYPES`, `OEE_THRESHOLDS`, `SPC_DEFAULTS`, `PAGINATION`, `TIMEOUTS`, `DATE_FORMATS` sem import fora do arquivo | Remover as mortas ou passar a usá-las |  |
| A.2.37 | getAll sem paginação explícita | PARCIAL | `jobsService.getAll` sem `.range()/.limit()` (grep 0); `fetchAllRows` não usado | Paginar/avisar ao bater 1000 | #500 parcial |
| A.2.38 | QueryClient sem onError global | PARCIAL | `queryConfig.ts:249` `new QueryCache({ onError: reportQueryError })` com dedupe; sem `MutationCache` | Adicionar MutationCache (se desejado) |  |
| A.2.40 | "Hoje" em UTC | PARCIAL | Leitura corrigida (#261); `ml-predictions/index.ts:226` ainda `toISOString().split('T')[0]` em UTC | Ancorar `predicted_failure_date` em America/Sao_Paulo |  |
| A.2.44 | Etapa 79 getAll trunca em 1000 | PARCIAL | select enxuto (4a651eca) mas sem range; ver A.2.37 | idem | #500 parcial |
| A.2.45 | Etapa 82 realtime sem filtro | PARCIAL | Corrigido: coalescência em `useJobs.ts`, `NotificationIntegrator.tsx:84` agora via `useRealtimeChannel`. Falta: sem filtro server-side; `ActivityFeedWidget.tsx:53` canal próprio; `useRealtimeConnection.ts:40` `Math.random` | Filtros, registry e nome estável |  |
| A.2.46 | Etapa 83 .single() onde 0 linha é normal | PARCIAL | Contagem hoje 57 `.single()` / 31 `.maybeSingle()` (antes 62/24); `useBusinessConfig.ts:49`, `useGeoBlocking.ts:76,90,142,187` seguem `.single()` | Trocar nos pontos citados |  |
| A.2.47 | Etapa 85 consultas sem teto | PARCIAL | `maintenanceService` removido (#472); sem limite: `packagingService.listTasks`, `useProductionLosses`, `useOperatorAudit`, `jobsService.getByDateRange`, `useTechnicalConversations` | Limite/paginação nesses pontos |  |
| A.2.53 | A0024 idempotência/versão | PARCIAL | `grep idempotency supabase/functions` vazio; trava `updated_at` agora também no serviço (A.2.12) | Idempotency-Key nas funções de escrita |  |
| A.2.54 | A0423 imports profundos | PARCIAL | `PendingQueue.tsx:2,3,39` e `PackagingSlaOverridesManager.tsx:18` | Usar barrel |  |
| A.2.57 | A0023 sem validação no banco | PARCIAL | Serviço valida; ~26 `from('jobs')` seguem espalhados | Ver A.2.21 |  |
| A.2.58 | jobsService.update sem validação | PARCIAL | Agora valida (`jobsService.ts` `update`); kiosk online/offline segue direto (A.2.22) | Fechar kiosk/QR/replay |  |
| A.2.62 | A1107 produced_quantity \|\| quantity | PARCIAL (verificação: ajustado) | 29 ocorrências de `produced_quantity |  — ajuste: São 7 ocorrências de `produced_quantity \|\| quantity`, não 29: a maior parte das 29 é `\|\| 0`. O FuturisticBI já está corrigido. |  |
| A.2.66 | A1260 SPC sem editar/excluir | PARCIAL | `useSPC.ts:150` `useSPCMutations` sem update/delete de parâmetro | Editar/excluir parâmetro |  |
| A.2.67 | A0418 jobs travados só logam | PARCIAL | `auto-promote-jobs/index.ts:236-240` só `console.warn` | Alerta real (decisão do dono) |  |
| A.2.68 | A1268 telemetria fabricada | PARCIAL | `FactoryFloorMap.tsx:91-93` `Math.random` com selo "DEMONSTRAÇÃO" (:123) | Fonte real ou remover |  |
| A.2.19 | F-009 aceite produção buffer | NÃO VERIFICÁVEL | stats.md: job_status_history 0 linhas, job_status_audit 3; cron 13 `succeeded` mas só prova a fila HTTP | Evidência em produção (promoted>0 / nova linha de histórico); banco ao vivo sem acesso |  |
| A.2.34 | A0169 cobertura de regras críticas | NÃO VERIFICÁVEL | Testes existem (ex.: `jobStateMachine.test.ts`, `jobsService.concorrencia.test.ts` novo); % de branch exige rodar `test:coverage` | Medir cobertura |  |

### A.3 — Planejamento, agendamento e Kanban — 26 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.3.16 | A0389 salvar thresholds apaga chaves | COM FALHA (verificação: ajustado) | `KanbanAIAdvisor.tsx:361-367` grava só 2 chaves em `alert-thresholds` + `reload`, sobrescreve as 6 de `SettingsPage.tsx:38-58` | Mesclar com o objeto existente — ajuste: Faltam 6 de 8 chaves (o item diz '6'). O trecho certo é SettingsPage.tsx:44-63, não :38-58. A leitura também não mescla com os defaults. |  |
| A.3.20 | A0455 medium_threshold como minutos | COM FALHA (verificação: confirmado) | `useLoadBalancingWithActions.ts:112,143` usa `medium_threshold` (default 70, percentual) como capacidade diária | Normalizar unidade (ver A.3.27) — ajuste: O mesmo erro de unidade existe em src/features/jobs/hooks/useSmartSequencingWithActions.ts:261. |  |
| A.3.28 | A0390 thresholds como minutos | COM FALHA (verificação: confirmado) | `useSmartSequencingWithActions.ts:260-264`, `highT` não usado; banco 30/70/90 | Ver A.3.27 — ajuste: Separar os campos: usar uma capacidade em minutos própria (ou DAILY_CAPACITY_MINUTES) e aplicar os limites em % sobre a ocupação (totalMinutes/capacidade*100), usando também highT. |  |
| A.3.4 | "Mover para…" no Kanban | RESOLVIDO 06/12 | `DraggableJobCard.tsx:344-370` (menu `move:<status>` filtrado por `canTransition`); `KanbanBoard.tsx` `ALL_KANBAN_COLUMNS` + `handleQuickAction` aceita `move:`; `DroppableColumn` repassa `moveTargets` nas 3 renderizações | Feito. TSC 0, ESLint 0, 27 arquivos/99 testes verdes | commit a119faa43 |
| A.3.8 | A0571 CalendarSkeleton | PENDENTE | Só definição | Usar ou remover | #500  489  498 resolve |
| A.3.9 | A0568 export semanal | RESOLVIDO 06/12 — `WeeklyCalendar.tsx:434-435` passa `handleExportPdf`/`handleExportICal` reais, usando `@/lib/calendarExports`. | — | feito |
| A.3.10 | Exportações inertes (PDF/iCal) | RESOLVIDO 06/12 — idem A.3.9 (não há mais `() => {}`). | — | feito |
| A.3.11 | A0411 CalendarSkeleton | PENDENTE | idem A.3.8 | idem | #500  489  498 resolve |
| A.3.12 | A0569 "Otimizar via IA" | PENDENTE | `ConflictResolutionPanel.tsx:64-66` onClick vazio | Implementar ou remover |  |
| A.3.14 | A1063 export calendário no-op | RESOLVIDO 06/12 — idem A.3.9. | — | feito |
| A.3.22 | A1289 OEE projetado = ocupação−12 | PENDENTE | `AlertScheduleModal.tsx:301-302,330,334` | Calcular de histórico ou remover |  |
| A.3.24 | A0393 números fixos no painel | RESOLVIDO 06/12 — sumiram os fallbacks 85/75 e o selo "+2.4%"; sem base de cálculo o cartão mostra "—" (`PlanningEfficiencyDashboard.tsx:65-80,106-112,231-236`). | — | feito |
| A.3.26 | A0395 painel IA sem ação/números fixos | PENDENTE | `AISuggestionDetails.tsx:130,135,148` | Ação de aplicar e dados reais |  |
| A.3.27 | A1044 unidade dos thresholds | RESOLVIDO 06/12 | `useLoadBalancingWithActions.ts:113-146` capacidade = 660 min (`DAILY_CAPACITY_MINUTES`); `useSmartSequencingWithActions.ts:262-266` risco por ocupação % | Feito. Antes o default 70 virava 70 min de capacidade diária e o risco comparava minutos com percentual | commit 57bfc7fa7 |
| A.3.29 | Thresholds de alerta sem consumidor | RESOLVIDO 06/12 | `useSmartDelayAlerts.ts` (`delayedJobMinutes`), `useOEEAlerts.ts` (`oeeWarning`/`oeeCritical`), `useEfficiencyNotifications.ts` (`estimatedLoadLimitPercentage` + `occupancy` no metadata), `NotificationIntegrator.tsx` (aviso de carga) | Feito. `criticalBuffer`/`energyPeakKw` seguem sem motor de origem: ficam sinalizados para A.4.20 | commit 0b785e590 |
| A.3.31 | A0214 usePaginatedJobs | RESOLVIDO `bccbd70ae` | Só barrel | Ver A.2.11 |  |
| A.3.32 | A1239 handlers do calendário semanal | RESOLVIDO 06/12 — idem A.3.9. | — | feito |
| A.3.5 | Desfazer com checagem de conflito | PARCIAL | `KanbanBoard.tsx:185-193` undo via `jobsService.update` sem `expectedUpdatedAt`, sem try/catch, não reverte `actual_*` | Conflito, erro e carimbos no undo; undo para prioridade/máquina/fila |  |
| A.3.6 | F-015 ações rápidas/lote fora do updateStatus | PARCIAL | Ações rápidas (`:178`) e lote `move` (`:216`) agora `updateStatus`; sobram undo (`:188`) e lote `rework` (`:233`) em `update` | Trocar os dois; sync Bitrix perde objeto (decisão do dono) |  |
| A.3.13 | A0396 drag semanal sem slot | PARCIAL | `useWeeklyDragDrop.ts:58-70` só avisa e grava; barreira final é `trigger_check_job_overlap` (triggers.md:34) | Bloquear antes de gravar |  |
| A.3.17 | A1147 "Novo Job" para operador | PARCIAL | `KanbanFiltersBar.tsx:151` navega certo; sem checagem de papel (grep 0); `/new-job` só coord/manager | Esconder botão para operador |  |
| A.3.18 | A0388 colunas buffer/packaging/cancelled | PARCIAL | `KanbanBoard.tsx:39-51` sem coluna `cancelled` (buffer/packaging deixaram de existir, A.2.10) | Decidir exibir canceladas |  |
| A.3.19 | A0387 wipLimit decorativo | PARCIAL | `useKanbanDragDrop.ts` não lê `wipLimit` | Decisão do dono (bloquear/avisar) e contagem |  |
| A.3.21 | A1290 "142 min"/botão | PARCIAL | Botão corrigido; `OptimizationAssistant.tsx:160` "142 min" literal | Calcular de dado real |  |
| A.3.23 | A0570 rótulo IA/142 min | PARCIAL | `:120` "SUGESTÃO DE IA", `:124-125` textos fixos, `:160` 142 min; botão agora ligado | Dado real ou renomear |  |
| A.3.25 | A0385 undo/rework via update | PARCIAL | Mesmo de A.3.6 | idem |  |

### A.4 — Manutenção (TPM) e máquinas — 104 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.4.3 | Destino da fila tpm_notification_queue (produtor ausente) | PENDENTE | tpm-notifications/index.ts:~65 ainda "Lógica de severidade e throttling aqui..." só console.log; cron.md: 10 jobs, nenhum tpm; stats.md: fila 0 linhas | Dono decidir: fila vive (enfileirar + agendar job) ou morre (remover função/tela) | #500 parcial |
| A.4.6 | CRUD de máquinas na interface | PENDENTE | machinesService.ts sem create/update/delete; MachinesPage.tsx:107 só .update({is_active}) em lote | Criar formulário validado de criar/editar máquina + métodos no service |  |
| A.4.8 | Stepper na execução de manutenção (TPM) | PENDENTE | MaintenanceExecutionModal.tsx sem Stepper/useModalParam/rascunho; nenhum import de ui/stepper em src | Implementar etapas, salvamento parcial e ?modal= + e2e |  |
| A.4.10 | Fila TPM sem produtor: tpm-notifications placeholder | PENDENTE | tpm-notifications/index.ts: loop dos agendamentos só loga; fila 0 linhas (stats.md) | Decisão do dono + implementar enfileiramento real | #500 resolve |
| A.4.15 | A1205 backup-scheduler morto | PENDENTE | cron.md sem job de backup; edge-functions.md sem BACKUP_API_KEY; storage.md sem bucket backups; index.ts:62 copia quality_checks/maintenance_logs inexistentes | Dono: ligar backup (cron+secret+bucket+tabelas certas) ou remover função | #500 resolve |
| A.4.16 | A0977 bucket backups inexistente | PENDENTE | storage.md: 4 buckets, sem backups; backup-scheduler/index.ts:77 | Criar bucket ou desistir do backup server-side | #500 resolve |
| A.4.20 | A0394 DAILY_CAPACITY fixo 480 | PENDENTE | useTechniqueCapacityAlerts.ts:28,47 | Ler thresholds/capacidade reais de techniques |  |
| A.4.21 | A0428 consumíveis sempre [] | PENDENTE | useOEE.ts:347-362 consumables=[] (vazio honesto) | Dono: definir fonte real de desgaste/consumo por estúdio |  |
| A.4.22 | A1373 cron-cleanup/cleanup-security-logs sem cron | PENDENTE | cron.md sem os dois; cleanup-security-logs/index.ts:13-17 exige CRON_SECRET e CRON_API_KEY (ausente nos secrets) | Dono: agendar+secret ou remover; retenção segue só via purge_old_logs (job 7) | #500 parcial |
| A.4.25 | Máquinas sem cadastro na UI | PENDENTE | idem item 6 (grep de insert em machines vazio) | idem item 6 |  |
| A.4.31 | A0487 SupplyChainPanel fabricado | PENDENTE | SupplyChainPanel.tsx:31,33,85 "Provedor X", ETA "4h", "Resiliência 98%" fixos, sem selo demo | Remover texto fixo ou ligar a dados reais |  |
| A.4.33 | A0488 What-If com multiplicadores fixos | PENDENTE | CostSimulationCard.tsx:16-17 ×0,65 / ×1,1 | Rotular como estimativa ou remover "IA" |  |
| A.4.36 | A0657 tpm-notifications sem caller | PENDENTE | cron.md sem job; sem invoke em src (só comentário useTPMNotifications.ts:204) | Dono: ativar via cron ou remover | #500 parcial |
| A.4.38 | A0371 tpm-notifications sem chamador | PENDENTE | cron.md sem job; REGISTRY.md:57 ainda diz "pg_cron (painel)"; fila 0 linhas | Idem A0657 | #500 parcial |
| A.4.39 | Etapa 107 nome aleatório em evidência | PENDENTE | MaintenanceExecutionModal.tsx:268,289 `${Math.random()}.${fileExt}` | Trocar por crypto.randomUUID() com prefixo do usuário |  |
| A.4.43 | Etapa 68 alerta não grava mas diz "nenhum risco" | PENDENTE | useTPMAlertMutations.ts:150-154 descarta erro do insert; :199 toast.success "Nenhum novo risco" | Propagar erro do insert e distinguir falha de "sem risco" |  |
| A.4.44 | Etapa 80 publicação de template TPM falha | PENDENTE | TPMNotificationTemplates.tsx:68-75 upsert onConflict template_id; snapshot: índice não-único e só policy SELECT, sem INSERT | Migration: UNIQUE(template_id) + policy de INSERT (item 8 do Fluxo Git: dono) |  |
| A.4.47 | A0018 FKs NOT VALID | PENDENTE | Snapshot: 4 FKs *_execution_id_record_fkey ainda NOT VALID (validada: não); nenhum VALIDATE no repo para elas | Migration VALIDATE CONSTRAINT (item 8: dono) |  |
| A.4.48 | A1343 notify_tpm_email no-op | PENDENTE | notify_tpm_email sql só RETURN NEW; sem trigger em triggers.md | DROP da função e de log_security_violation |  |
| A.4.49 | A0870 process_tpm_notifications_cron sem chamador | PENDENTE | functions.md:92 sem cron/trigger; corpo NULL | Implementar+agendar ou DROP |  |
| A.4.50 | A0869 check_tpm_schedules_notifications sem chamador | PENDENTE | functions.md:47 sem cron/trigger; corpo vazio | Idem | #500 parcial |
| A.4.52 | A0429 healthScore = OEE | PENDENTE | useOEE.ts:356 | Fonte independente de saúde (depende de A0428) |  |
| A.4.53 | A1173 useBulkActions sem importador | PENDENTE | grep: só src/hooks/useBulkActions.ts | Remover arquivo |  |
| A.4.54 | A0404 useMachineStatusHub sem uso | PENDENTE | só production/index.ts e o hook | Remover ou ligar numa tela |  |
| A.4.55 | A0405 useMachineDowntime sem uso | PENDENTE | só production/index.ts e o hook; machine_downtime 0 linhas | Remover ou criar fluxo de parada de máquina |  |
| A.4.57 | A0400 triggers de auditoria redundantes em jobs | PENDENTE | jobs.md:176-186: audit_jobs, tr_audit_job_changes, tr_audit_job_status, trigger_log_job_status_change | Consolidar em um registro (migration: dono) | #500  20261130100000    489  498 parcial |
| A.4.58 | A0401 3 tabelas de histórico de status | PENDENTE | idem A0400; useJobStatusHistory.ts:21 e useDetailedAuditTrail.ts:49 leem tabelas distintas | Idem | #500  489  498 parcial |
| A.4.62 | A0492 manutenção autônoma | PENDENTE | nenhuma tabela/rota/tela de checklist do operador | Decisão de negócio: escopo da manutenção autônoma |  |
| A.4.63 | A1258 sem CRUD de máquina | PENDENTE | idem item 6 | idem item 6 |  |
| A.4.64 | A1068 batch_analyze trunca em 10 máquinas | PENDENTE | ml-predictions/index.ts:80-85 MAX_BATCH_SIZE=10; useTPMAlertMutations.ts:112 chamada única | Paginar por machine_id ou subir limite |  |
| A.4.65 | A1046 MTBF/MTTR assume 24h/dia | PENDENTE | useMTBFMTTR.ts:116 periodDays*24 | Dono: definir horas úteis/turno |  |
| A.4.66 | useMTBFMTTR assume 24h/dia | PENDENTE | useMTBFMTTR.ts:116 | Idem A1046 (item duplicado) |  |
| A.4.67 | A0040 WhatsApp/SMS sem provedor | PENDENTE | tpm-notifications/index.ts:186 'provider_not_configured'; nenhum provedor no repo | Dono: escolher provedor |  |
| A.4.69 | A0349 OpenAPI sem security nas 3 funções cron | PENDENTE | openapi-edge-functions.yaml:252-262 sem security; código usa requireCronSecret failClosed | Adicionar security cronSecret (docs) |  |
| A.4.70 | A0353 OpenAPI health-check desatualizado | PENDENTE | openapi-edge-functions.yaml:312-315 só GET {status: ok}; código devolve relatório com checks | Atualizar contrato |  |
| A.4.71 | A0197 p95 antes/depois de índices | PENDENTE | nenhum doc em docs/estado/ com pg_stat_statements/p95 de query | Medir e publicar |  |
| A.4.74 | REGISTRY: 6 funções "pg_cron painel" sem gatilho | PENDENTE | cron.md: 10 jobs, nenhum dos 6; REGISTRY.md:30,35,38,51,52,57 + :75-78 | Confirmar painel ou versionar/remover | #500 parcial |
| A.4.77 | A0345 retenção de 4 tabelas | PENDENTE | purge_old_logs (11 DELETE) sem audit_log, job_status_audit, machine_health_metrics, webhook_deliveries | Dono: definir retenção; migration |  |
| A.4.78 | A1342 stubs process_tpm/check_tpm | PENDENTE | functions.md:47,92 anon/authenticated com EXECUTE; sem chamador | Implementar+agendar ou DROP (migration: dono) | #500 parcial |
| A.4.80 | A0860 tpm_execution_audit_logs sem leitor | PENDENTE | só types.ts; trigger trigger_audit_tpm_execution grava | Criar leitura na auditoria ou remover |  |
| A.4.84 | A1293 tendência "simulated" | PENDENTE | MLRiskDistributionChart.tsx:29 comentário simulated, sem série histórica | Usar prediction_history |  |
| A.4.88 | useTPMAlertMutations verifica erro do insert | PENDENTE | useTPMAlertMutations.ts:150-154 erro descartado (= Etapa 68) | Idem item 43 |  |
| A.4.91 | A0480 "Monitoramento Ativo" com OK fixo | PENDENTE | TPMDashboard.tsx:336-345 "OK"/"OK"/"Nominal" literais | Remover ou ligar a dado real |  |
| A.4.93 | A0475 correction_requested só exibe | PENDENTE | ExecutionRecordView.tsx:56, ExecutionDetailsModal.tsx:263 só badge; escrita só em useTPMApprovalMutations.ts:96 | Fluxo de reabrir e reenviar execução |  |
| A.4.94 | A1043 correction_requested terminal | PENDENTE | idem A0475 | Idem |  |
| A.4.99 | A0996 tpm_executions sem escritor | PENDENTE | stats.md 0 linhas; nenhum INSERT | Decidir DROP |  |
| A.4.100 | A0494 tpm_executions só fallback legado | PENDENTE | send-loss-risk-alert/index.ts:86 único uso | Remover fallback e tabela |  |
| A.4.102 | A0476 falha de ml-predictions vira toast de sucesso | PENDENTE | useTPMAlertMutations.ts:135-137 só logger.warn; :199 toast.success | Avisar quando a IA falhou |  |
| A.4.103 | A0477 LOVABLE_API_KEY ausente | PENDENTE | ml-predictions/index.ts:21 lança erro; secrets sem LOVABLE_API_KEY; machine_predictions 0 linhas | Dono: cadastrar secret |  |
| A.4.104 | A0500 check_tpm_schedules_notifications vazia | PENDENTE | functions/public/check_tpm_schedules_notifications*.sql só comentários | Implementar ou DROP | #500 parcial |
| A.4.105 | A0501 process_tpm_notifications_cron NULL | PENDENTE | functions/public/process_tpm_notifications_cron*.sql | Idem |  |
| A.4.106 | A0502 sem cron de notificação TPM | PENDENTE | cron.md: 10 jobs, nenhum tpm | Agendar (depende da decisão do item 3) | #500 parcial |
| A.4.109 | A1356 fila sem drenagem | PENDENTE | handle_parameter_alert_notification enfileira; tpm-notifications sem cron; TPMNotificationQueue.tsx não invoca função | Idem |  |
| A.4.110 | tpm-notifications não enfileira (severidade só log) | PENDENTE | tpm-notifications/index.ts: comentário placeholder + console.log | Idem item 3 | #500 resolve |
| A.4.118 | A0682 tpm_notification_templates sem consumidor | PENDENTE | nenhuma edge function lê | Idem | #500 resolve |
| A.4.4 | Reprocessamento de itens failed da fila TPM | PARCIAL | tpm-notifications/index.ts: .in('status',STATUS_REPROCESSAVEIS), teto via business_config/max_retries, backoff (e953178c) | Reprocessa mas a função continua sem cron (ver 3) — rebaixado na verificação: Criar um job pg_cron (ou cron externo) que chame a edge function tpm-notifications periodicamente. É DDL/cron em produção, então precisa do dono. |  |
| A.4.7 | TPM: editar e cancelar agendamento | PARCIAL | Edição e desativação existem (aa1cb86d); useTPMLifecycleMutations.ts:329 não grava motivo | Falta motivo do cancelamento (sem coluna em maintenance_schedules) e editar responsável |  |
| A.4.11 | EDG-09/EDG-10 — fila sem produtor/cron; failed nunca reprocessado | PARCIAL | Reprocesso de failed corrigido (e953178c); cron.md ainda sem job de tpm-notifications | Agendar a função (cron com x-cron-secret) ou remover | #500 parcial |
| A.4.12 | EDG-10 — nunca reprocessa failed | PARCIAL | tpm-notifications/index.ts: .in('status',STATUS_REPROCESSAVEIS) + tentativasEsgotadas/estadoAposFalha, index.test.ts | - — rebaixado na verificação: Agendar a invocação de tpm-notifications (pg_cron + net.http_post com x-cron-secret), item 8 do fluxo, com o dono. |  |
| A.4.17 | A0978 backup_logs sem produtor agendado | PARCIAL | Tabela backup_logs existe (0 linhas, stats.md); sem job em cron.md | Agendar o produtor | #500 resolve |
| A.4.18 | A1368 backup-scheduler sem cron/secret/bucket | PARCIAL | Mesmas ausências; SettingsPage.tsx:85,132 só exporta JSON no cliente; backup_logs 0 linhas | Mesmo de A1205 | #500 resolve |
| A.4.23 | A0976 archived_jobs sem produtor | PARCIAL | Job 22 archive-finished-jobs-daily roda com sucesso (cron-runs.md 12/01-12/03); cron-cleanup continua órfã; archived_jobs 0 linhas | Remover/registrar cron-cleanup como órfã |  |
| A.4.24 | A1340 crons só no painel | PARCIAL | Jobs 39-41 versionados (20261126120000, 20261129190000); job 3 snapshot-cron-health-15min sem cron.schedule em migrations; REGISTRY.md:37 contradiz :62-69 | Versionar job 3 e corrigir REGISTRY.md:37 |  |
| A.4.27 | A1249 Digital Twin maquete | PARCIAL | Botões e cards falsos removidos (DigitalTwin.tsx:80-90); FactoryFloorMap.tsx:91-93 ainda Math.random, agora rotulado "DEMONSTRAÇÃO" (:123) | Trocar por telemetria real ou manter só como demo |  |
| A.4.28 | A1271 Digital Twin números fixos | PARCIAL | DigitalTwin.tsx:36-42 OEE null-safe; selo SECURE HASH e botões removidos; "Sincronizado" condicional a energyUnavailable (:113) | - — rebaixado na verificação: Remover ou ligar a dado real o 98%/ETA do SupplyChainPanel e os Math.random do FactoryFloorMap (achados A0486/A0487). |  |
| A.4.29 | A0486 FactoryFloorMap Math.random | PARCIAL | FactoryFloorMap.tsx:91-93 Math.random; badge "DEMONSTRAÇÃO" :123 | Ligar a machine_health_metrics ou aceitar como demo |  |
| A.4.32 | A1009 telemetria fabricada sem aviso | PARCIAL | FactoryFloorMap.tsx:91-93 Math.random, mas agora com badge DEMONSTRAÇÃO (:123) | Aviso existe; telemetria continua simulada |  |
| A.4.34 | A1166 Digital Twin botões/selo/loading | PARCIAL | Botões e selo removidos; DigitalTwin.tsx:24 trata kpiError (EmptyState); sem isLoading/skeleton | Falta estado de carregamento |  |
| A.4.35 | A1341 crons de edge functions | PARCIAL | system_metrics ~1.8k linhas (metrics-collector rodando); job 22 ativo; backup-scheduler, cron-cleanup, cleanup-security-logs, security-alert, send-email-report, tpm-notifications etc. sem job (cron.md) | Agendar ou remover as funções órfãs | #500 parcial |
| A.4.37 | A0329 funções internas sem agendamento | PARCIAL | Jobs 39-41 ativos com CRON_SECRET; backup-scheduler e security-alert sem job | Agendar ou remover as duas | #500 parcial |
| A.4.45 | A0639 external-db-bridge sem caller | PARCIAL | index.ts agora 224 linhas, com testes (src/test/externalDbBridge*.test.ts); nenhum invoke em src/ ou outras functions | Ligar a um chamador real ou remover |  |
| A.4.51 | A0881 funções sem cron.schedule | PARCIAL | snapshot_cron_health, purge_old_logs, auto_reassign agendadas (jobs 3,7,12); process_tpm_*, check_tpm_*, refresh_operator_rankings sem job | Agendar ou DROP as 3 | #500 parcial |
| A.4.56 | A0328 image-optimizer stub / pdf-generator texto | PARCIAL | image-optimizer/index.ts:1-5 stub 501 sem chamador; pdf-generator text/plain:98 | Dono: implementar ou remover image-optimizer |  |
| A.4.59 | A0436 refresh_machine_health_metrics | PARCIAL | cron-runs.md job 35 succeeded 12/01-12/03 (falha de startup sumiu); stats.md machine_health_metrics ~0 linhas (estimativa, sem analyze) | Confirmar por query real que a tabela tem linhas |  |
| A.4.60 | A1050 PredictiveHealthCard maybeSingle | PARCIAL | PredictiveHealthCard.tsx:20-26 .maybeSingle() sem .limit(1); ml-predictions/index.ts:226-262 insere antes de desativar (duas ativas possíveis) | Adicionar .limit(1) e tratar isError |  |
| A.4.68 | A0431 "preditivo" é threshold fixo | PARCIAL | Botões ligados (item 2); useOEE.ts:492 oee<65/quality<90/availability<80 sem modelo | Renomear rótulo ou implementar modelo |  |
| A.4.72 | A0089 geradores Math.random sem isolamento | PARCIAL | VirtualSensorPanel.tsx:74, FactoryFloorMap.tsx:123, TechnicalTelemetryPanel rotulados como demo; sem RuntimeMode/flag | Flag que desligue demo em produção |  |
| A.4.73 | A0074 crons de edge functions versionados | PARCIAL | Jobs 39-41 versionados; REGISTRY.md:37 ainda "painel — não versionado" para cron-alert-email; demais órfãs sem cron | Corrigir REGISTRY.md:37 e resolver órfãs | #500 parcial |
| A.4.75 | A0655 e-mail loss-risk não sai | PARCIAL | triggers.md on_tpm_execution_alert ativo; edge-functions.md sem RESEND_API_KEY | Dono: cadastrar RESEND_API_KEY | #500 parcial |
| A.4.76 | A0656 e-mail send-tpm-email não sai | PARCIAL | trigger on_maintenance_alert_insert ativo; sem RESEND_API_KEY nos secrets | Dono: cadastrar RESEND_API_KEY | #500 parcial |
| A.4.79 | A1307 telemetria Math.random sem selo | PARCIAL | FactoryFloorMap.tsx:123 e VirtualSensorPanel.tsx:74 agora com selo de demonstração | Telemetria segue simulada |  |
| A.4.81 | A0862 tpm_execution_checklist dropada / audit_logs sem leitor | PARCIAL | Migration 20261001150000 dropou tpm_execution_checklist; tpm_execution_audit_logs ainda sem leitor | Idem A0860 |  |
| A.4.82 | A0140 telemetria fabricada em produção | PARCIAL | 3 painéis rotulados demo (VirtualSensorPanel:74, FactoryFloorMap:123, TechnicalTelemetryPanel); sem flag | Flag de modo demo ou dado real |  |
| A.4.83 | A1267 VirtualSensorPanel Math.random | PARCIAL | VirtualSensorPanel.tsx:33-42 random, :74 selo "Demo — sem sensor real"; TPMDashboard.tsx:352 usa machines[0] | Dado real de sensor (não existe feed) |  |
| A.4.85 | A0108 testes de TPM/embalagem | PARCIAL | Novos: TPMScheduleList.test.tsx, useTPMLifecycleMutations.test.ts (só edit/desativar); e2e maintenance 2 test, packaging 6 | Testes de início/conclusão/aprovação TPM e de pesagem/assinatura |  |
| A.4.89 | A0062 approve/complete RPC sem auth | PARCIAL | approve_maintenance_record.sql usa p_approver_id do cliente (0 auth.uid/has_role); useTPMApprovalMutations.ts:63,165; complete_maintenance_record void sem validação | Validar auth.uid()/papel dentro da RPC (migration: dono) |  |
| A.4.90 | A0022 aprovação sem checagem de papel | PARCIAL | Idem A0062; só a policy UPDATE de maintenance_records protege | Idem |  |
| A.4.92 | A0021 complete_maintenance_record void | PARCIAL | complete_maintenance_record.sql RETURNS void, sem validar checklist/foto/assinatura; teste só de schedule | Validação no servidor + envelope de retorno |  |
| A.4.95 | A0993 e-mail TPM sem RESEND/WhatsApp | PARCIAL | send-tpm-email trata ausência sem fingir sucesso; edge-functions.md sem RESEND_API_KEY | Dono: RESEND_API_KEY e provedor WhatsApp | #500 parcial |
| A.4.96 | A0678 fila de e-mail nunca sai | PARCIAL | trigger enfileira; sem cron e sem RESEND_API_KEY | Dono + agendar | #500 parcial |
| A.4.97 | A0020 tpm_executions legado | PARCIAL | tpm_executions 0 linhas (stats.md) ainda existe; FKs NOT VALID | Plano de remoção/validação (migration: dono) |  |
| A.4.98 | A0077 modelo canônico TPM | PARCIAL | send-loss-risk-alert/index.ts:73,86 fallback morto; quality_checklist_results/failure_risk_detected não persistidos (useTPMLifecycleMutations.ts:166-167); FKs NOT VALID; sem ADR TPM em docs/adr | Remover fallback, persistir campos, escrever ADR |  |
| A.4.101 | A0483 fila TPM sem produtor | PARCIAL | process_tpm_notifications_cron corpo NULL; TPMNotificationQueue.tsx só select/update; sem cron | Decisão do dono (item 3) | #500 resolve |
| A.4.107 | A0679 provider_not_configured honesto mas sem cron | PARCIAL | tpm-notifications/index.ts:186 marca status honesto; sem cron e sem RESEND_API_KEY | Idem |  |
| A.4.108 | A0318 health-check "pass" por fila vazia | PARCIAL | health-check/index.ts:92-106 pass se backlog≤500; nenhum job TPM | Fica coerente após decisão do item 3 |  |
| A.4.111 | A1209 tpm-notifications 4 pontos | PARCIAL | Retry de failed corrigido (e953178c); ainda sem cron, severidade placeholder, WhatsApp/push sem provedor | Idem item 3 | #500 parcial |
| A.4.112 | A0042 tpm-notifications sem cron/severidade/canais | PARCIAL | Idem A1209 | Idem | #500 parcial |
| A.4.113 | A0478 PredictiveHealthCard | PARCIAL | PredictiveHealthCard.tsx:88 sem ×100 e estado vazio ok; machine_predictions 0 linhas (sem secret, A0477) | Cadastrar LOVABLE_API_KEY |  |
| A.4.114 | A0991 campos de checklist não persistidos | PARCIAL | useTPMLifecycleMutations.ts:166-167 valida; payload :228-253 não os envia | Persistir ou remover as colunas |  |
| A.4.115 | A0479 VirtualSensorPanel 100% simulado | PARCIAL | VirtualSensorPanel.tsx:20 _machineId não usado; Math.random :33-42; agora rotulado Demo (:74) | Sensor real (não existe feed) |  |
| A.4.116 | A0484 tpm_severity_configs isolado | PARCIAL | só TPMSeverityConfigs.tsx e types.ts; nenhuma função lê | Aplicar severidades na lógica de alerta | #500 resolve |
| A.4.117 | A0482 templates publicados sem consumidor | PARCIAL | tpm-notifications/index.ts 0 refs a tpm_notification_templates_published; publicação ainda quebrada (item 44) | Consumir templates na função | #500 resolve |
| A.4.46 | A0503 contagem de máquinas (52 vs 48) | NÃO VERIFICÁVEL | FactoryHeatmap.tsx:78 slice(0,48); arquitetura.md:10 "52 machines"; stats.md é aproximado | Depende de contagem real de machines em produção (dono/query) |  |
| A.4.119 | A1349 base URL dos triggers de e-mail | NÃO VERIFICÁVEL | migration 20261129190000 cria app_private.functions_base_url() com fallback; runtime_config sem exposição (RLS off, valor oculto) | Conferir valor em produção (painel/dono) |  |

### A.5 — Estoque e logística — 46 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.5.6 | F-003 Desfazer movimentação: falso sucesso, ADJUST/TRANSFER | COM FALHA (verificação: confirmado) | useInventory.ts:184-200 delete sem `.select()`/checar linhas; InventoryHistoryTable.tsx:142 botão em toda linha; snapshot policies: DELETE só do próprio user; rollback_inventory_stock só IN/OUT | Mostrar botão só em IN/OUT próprios, conferir linhas afetadas, definir regra ADJUST/TRANSFER — ajuste: Mostrar o botão só em IN/OUT do próprio usuário; usar .delete().select('id') e lançar erro com 0 linhas; definir regra para ADJUST/TRANSFER (bloquear ou estornar no trigger). Nenhuma PR mexe nisso (pr500 só adiciona CHECK de tipo em f105). |  |
| A.5.7 | F-003 Transferência não move item p/ operador e não é atômica | COM FALHA (verificação: confirmado) | useInventory.ts:203-230 UPDATE location + INSERT separados, sem checar linhas; WarehouseMap.tsx:23,67 sem gate de papel | RPC transacional ou checar linhas; esconder transferência de quem não pode — ajuste: Criar RPC transacional (UPDATE + INSERT, com checagem de papel e de linhas) ou ao menos usar .select() no UPDATE e abortar com 0 linhas; esconder a transferência de quem não tem inventory:adjust/gestão. |  |
| A.5.1 | CHECK de `type` e `item_id NOT NULL` em inventory_movements | PENDENTE | snapshot tables/public/inventory_movements.md: item_id nullable, só 3 FK + pkey, zero CHECK | Migration com CHECK/enum de tipo e NOT NULL (dono aprova DDL) | #500 resolve |
| A.5.2 | Uma expedição por OS (UNIQUE job_id) | PENDENTE | snapshot shipments.md: só shipments_pkey/FKs; idx_shipments_job_id não único; status sem CHECK | Dono decide se há reenvio; depois unicidade (parcial ou total) + CHECK de status | #500 resolve |
| A.5.4 | Paginação dos históricos (estoque, manutenção, auditoria operador, conversa técnica) | PENDENTE | useInventory.ts:262-277 useInventoryMovements sem limit/range; useOperatorAudit.ts:19 select('*') sem limit; useTechnicalConversations.ts:46 sem limit; maintenanceService.ts removido (cb2429be) | Paginação por cursor + período nos 3 que restam |  |
| A.5.8 | type texto livre; gatilhos ignoram valor fora de IN/OUT/ADJUST | PENDENTE | snapshot update/rollback_inventory_stock sem ELSE/RAISE; sem CHECK | CHECK + RAISE nos 2 gatilhos + rollback de ADJUST | #500 parcial |
| A.5.9 | BD-17 shipments sem unicidade por OS | PENDENTE | snapshot shipments.md (sem UNIQUE); trigger on_packaging_ready_create_shipment ainda só com guard EXISTS | UNIQUE contra concorrência (decisão do dono, ver A.5.2) | #500 resolve |
| A.5.11 | 4 policies órfãs de storage p/ bucket tpm_signatures | PENDENTE | snapshot policies.md: 4 linhas bucket_id='tpm_signatures'; storage.md só 4 buckets (sem tpm_signatures); nenhuma migration nova | Migration DROP POLICY (DDL, dono) | #500 parcial |
| A.5.12 | A0618 backup agendado sem cron e bucket `backups` | PENDENTE | backup-scheduler/index.ts:77 `.from("backups")`; storage.md sem 'backups'; cron.md sem backup; REGISTRY.md:30 'pg_cron painel não versionado' | Criar bucket + cron (ou descontinuar função) — decisão do dono | #500 resolve |
| A.5.13 | A0864 mesmo (bucket backups) | PENDENTE | idem A.5.12 | idem | #500 resolve |
| A.5.14 | A1233 backup lista tabelas inexistentes + upload silencioso | PENDENTE | index.ts:62 quality_checks, maintenance_logs; tables.md não tem; :90 insere backup_logs mesmo com falha | Corrigir lista de tabelas, criar bucket, alertar falha | #500 resolve |
| A.5.17 | A0515 fornecedor como texto livre | PENDENTE | LotComponentsTab.tsx:21,31 supplier string; tables.md sem suppliers | Cadastro de fornecedores |  |
| A.5.22 | A0514 curva ABC de estoque | PENDENTE | grep 'curva abc | AbcCurve' em src: 0 |  |
| A.5.24 | A0530 sem realtime em estoque/logística/rastreio | PENDENTE | grep `.channel(` em inventory/Logistics/Traceability/qrcode: 0 | Assinatura realtime ou aceitar polling |  |
| A.5.25 | A0649 image-optimizer stub 501 | PENDENTE | image-optimizer/index.ts:20 status 501; REGISTRY.md:46,102 'manter' | Decisão do dono: implementar ou remover |  |
| A.5.27 | A0509 re-alocação IA com texto fixo | PENDENTE | InventoryPage.tsx:254-262 texto 'Tinta Azul B4→A1' fixo, botão só toast | Ligar a dado real ou remover card |  |
| A.5.31 | Etapa 69 estoque 'disponível' quando consulta falha | PENDENTE | useJobInventoryCheck.ts:14,24 `{ data }` sem `error`; :35 isAvailable true | Checar erro e devolver 'indeterminado' |  |
| A.5.32 | Etapa 74 transferência deixa tela mentindo | PENDENTE | useInventory.ts:203-230 duas escritas; onError só toast, sem invalidar | RPC transacional ou invalidar no erro |  |
| A.5.33 | A1280 modal de acurácia com números fixos | PENDENTE | AIPredictionValidationModal.tsx:19 98.5, :24 94.2, :44 +1.2%, :51 0.8 dias, :58 124 | Dados reais ou remover |  |
| A.5.37 | A0516 coluna inventory_item_id nunca usada | PENDENTE | grep fora de types.ts: 0 | Usar na ficha técnica ou descartar |  |
| A.5.38 | A0536 'Eficiência Logística' 94.2% fixa | PENDENTE | LogisticsPage.tsx:190 `94.2%` literal | Calcular de shipments ou remover |  |
| A.5.39 | A0535 aba Auditoria placeholder | PENDENTE | LogisticsPage.tsx:406-407 'Hyper-Audit Hash Chain', '21 CFR Part 11' | Trilha real (audit_log) ou remover aba |  |
| A.5.47 | A1127 bucket backups + cron backup-scheduler | PENDENTE | idem A.5.12 | idem | #500 resolve |
| A.5.48 | A1272 SupplyChainPanel simulado | PENDENTE | SupplyChainPanel.tsx:31 'Provedor …', :73 EM TRÂNSITO, :85 98% fixo, sem error | Pedido de compra/fornecedor real ou rotular demo |  |
| A.5.49 | Tabelas ausentes (escalas, treinamentos, suppliers; produced_quantity nunca escrito) | PENDENTE | tables.md sem suppliers/escala/treinamento; produced_quantity só lido (ver A.6.28/29) | Decidir se existirão; escrever produced_quantity |  |
| A.5.50 | A1077 sem tabelas de escala/fornecedor | PENDENTE | tables.md (só shift_* de handover) | idem |  |
| A.5.51 | A0531 transportadoras só leitura | PENDENTE | useLogistics.ts:38-50 só select em shipping_providers | Tela de cadastro de transportadoras |  |
| A.5.52 | A0215 useInventory sem paginação de UI | PENDENTE | useInventory.ts:62-63 fetchAllRows (carrega tudo); ADR 0003 não substitui formalmente | Paginar ou registrar decisão |  |
| A.5.3 | CRUD de itens de estoque | PARCIAL | useInventory.ts:86 createItem, :123 updateItem; InventoryPage.tsx:145 'Novo Item' (commits 493a3d52, 64f08afd); snapshot inventory_items sem coluna de ativo; sem delete | Falta desativar/excluir item (exige decisão do dono + coluna/DDL) |  |
| A.5.5 | Exclusão lógica de remessa/itens de turno + paginação de remessas | PARCIAL | LogisticsPage.tsx:335 cancelar = só status, sem motivo; useLogistics.ts:55-58 sem limit; useShiftHandoverMutations.ts sem delete/deleted_at | Motivo no cancelamento, limite na lista, exclusão lógica em shift_* |  |
| A.5.10 | Catálogo inventory_items só leitura | PARCIAL | Criar/editar existem (useInventory.ts:86,123); sem excluir/desativar | Idem A.5.3 |  |
| A.5.16 | A0888 tabelas internas e bucket backups | PARCIAL | tabelas existem (tables.md); bucket backups ausente (storage.md) | Bucket backups | #500 resolve |
| A.5.18 | A0462 accuracy 98.5 fixo na edge | PARCIAL | calculate-inventory-intelligence/index.ts:98 | Calcular acurácia real |  |
| A.5.21 | A0221 TODO escape CSV | PARCIAL | src/test/exportSimulation.test.ts:198 TODO continua | Implementar escape de prefixo e validar |  |
| A.5.23 | A0532 seguro/impostos sem input | PARCIAL | só leitura em LogisticsPage.tsx:382; modais sem insurance_cost/tax_cost | Campos nos modais de envio |  |
| A.5.28 | A0508 mapa WMS grade fixa | PARCIAL | WarehouseMap.tsx:26-27,44 A–D × 1–4 hardcoded; sem tabela de localizações | Tabela de locais (decisão do dono) |  |
| A.5.30 | Etapa 281 editar e desativar item | PARCIAL | editar: useInventory.ts:123, InventoryPage.tsx:226 onEdit (64f08afd); desativar: não existe, sem coluna de ativo | Desativar item (decisão + DDL) |  |
| A.5.34 | A1257 impossível criar/editar/excluir item | PARCIAL | criar+editar entregues; sem excluir | Excluir/desativar |  |
| A.5.35 | A0510 média simples 30d, accuracy fixo, sem cron | PARCIAL | index.ts:79,98; cron.md sem a função (REGISTRY.md:32 'pg_cron (painel)') | Modelo real + cron versionado | #500 parcial |
| A.5.36 | A0511 literais de acurácia no modal | PARCIAL | AIPredictionValidationModal.tsx:19,24,44,51,58 | idem A.5.33 |  |
| A.5.42 | A0644 accuracy 98.5 | PARCIAL | calculate-inventory-intelligence/index.ts:98 | idem A.5.18 |  |
| A.5.43 | A1284 Logística fabricada | PARCIAL | custos reais (A.5.40); resta aba Auditoria placeholder (A.5.39) e 94.2% (A.5.38) | idem |  |
| A.5.44 | A0545 permissões inventory:transfer/delete sem gate de UI | PARCIAL | InventoryPage.tsx:50 só inventory:adjust; WarehouseMap.tsx sem hasPermission | Gate por permissão granular |  |
| A.5.45 | A0109 testes de reserva/auditoria e e2e de /track | PARCIAL | sem teste de reserva/auditoria em inventory; find tests/e2e '*track*' vazio; concorrência só por mock | Testes de integração e e2e público |  |
| A.5.46 | A1224 buckets de produção | PARCIAL | 4 de 5 existem (storage.md); `backups` não | Bucket backups | #500 resolve |
| A.5.19 | A0207 cobertura ≥80% useInventory/useLogistics/useTraceability | NÃO VERIFICÁVEL | testes existem (useInventory.test.ts 484 linhas); medição exige rodar suíte com cobertura | Rodar vitest --coverage |  |

### A.6 — Rastreabilidade, QR e rastreio público — 23 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.6.2 | get_public_tracking devolve production_photos a anônimo | COM FALHA (verificação: confirmado) | 20261128130000:386,401 ainda retorna production_photos; agora são caminhos de bucket privado → anônimo não consegue abrir (ver A.6.8) | Tirar fotos da RPC ou assinar dentro dela — ajuste: pr500 traz 20261203200000_f147_rastreio_sem_fotos.sql (DROP das assinaturas antigas e recria sem production_photos), 20261203290000_f025_rastreio_sem_varredura.sql e 20261203300000_f025 (VOLATILE); PublicTrackingPage.tsx deixa de importar e exibir ProductionPhotos. É migration em produção, então cai no item 8 (dono). | #500 resolve |
| A.6.8 | F-001 fotos do rastreio expiram em 30 dias | COM FALHA (verificação: ajustado) | gravação virou caminho (storage.ts:12-45, ProductionRegistrationModal.tsx:163; migration 20261129250000 normaliza jobs.production_photos), mas ProductionPhotos.tsx:80,93 ainda `src={photo}` cru: foto quebra em JobDetailsModal.tsx:540, LotDetailsModal.tsx:86 e /track | Resolver caminho→URL assinada em ProductionPhotos (como StoredEvidenceImage); /track precisa de RPC/edge que assine — ajuste: Defeito correto: caminho de bucket privado é usado como URL. Fazer ProductionPhotos resolver cada item como StoredEvidenceImage (ou usar esse componente). O /track fica resolvido se a pr500 entrar. | #500 parcial |
| A.6.1 | Segundo fator no rastreio público | PENDENTE | PublicTrackingPage.tsx:89-101 rpc só por job_id ou order_number; migration 20261128130000:374 get_public_tracking(uuid,text) sem 2º parâmetro; limiter só no cliente (rateLimiter.ts:73) | Dono escolhe 2º dado; RPC + campo + limite no servidor | #500 resolve |
| A.6.5 | Editar/excluir lançamentos e exclusão lógica de lote | PENDENTE | useTraceability.ts: só insert/updateLot(status); sem delete/deleted_at; production_lots sem coluna | Edição/exclusão com trilha + DDL |  |
| A.6.7 | Voltar pós-QR retorna ao scanner | PENDENTE | sem useBackNavigation; QRScanner sem navigate | Depende de A.6.6 |  |
| A.6.10 | F-014 par JobQRCode/QRScanner verificado | PENDENTE | sem *.test.* em src/components/qrcode; QRScanner.tsx:100 só aceita type 'job' | Teste do parsing + leitura real |  |
| A.6.12 | SEG-03 varredura por order_number sequencial | PENDENTE | mesma RPC aberta a anon (lints.md:125); limite só no cliente | Token opaco e/ou rate limit no servidor | #500 resolve |
| A.6.16 | A1155 BlockchainIntegrityCard fabricado | PENDENTE | BlockchainIntegrityCard.tsx:16 DemoDataBadge, :23 hashes, :58 12 ms, :63 SLA 100%; usado TraceabilityPage.tsx:339 | Remover ou ligar a audit_log real |  |
| A.6.17 | A0522 mesmo card | PENDENTE | idem | idem |  |
| A.6.18 | A1277 mesmo card | PENDENTE | idem | idem |  |
| A.6.23 | A1306 AutonomousEventLog sorteado + hashes literais | PENDENTE | AutonomousEventLog.tsx:17,28 array fixo + DemoDataBadge; ExecutiveNorthStar usa; BlockchainIntegrityCard (A.6.16) | Dados reais ou remover |  |
| A.6.24 | A0524 CSV sem escape | PENDENTE | TraceabilityPage.tsx:233 `r.join(';')` | Quotar/escapar campos |  |
| A.6.26 | A0520 lot_movements sem performed_by | PENDENTE | useTraceability.ts:268-282 sem performed_by; snapshot lot_movements.md Triggers 'nenhum' | Preencher por trigger/auth.uid() |  |
| A.6.27 | A0519 lot_components.material_id nunca preenchido | PENDENTE | LotComponentsTab.tsx:26-40 | Seletor de material |  |
| A.6.28 | A0518 produced_quantity só leitura | PENDENTE | LotDetailsModal.tsx:47; sem mutação/trigger; production_lots.md só trigger updated_at | Escrever a partir da produção |  |
| A.6.29 | A1078 idem | PENDENTE | idem | idem |  |
| A.6.32 | A0512 scanner rejeita QR de item de estoque | PENDENTE | QRScanner.tsx:100 só 'job'; BatchQRLabelModal.tsx:86 gera type 'inventory' | Aceitar type inventory |  |
| A.6.34 | A0528 dateFrom/dateTo sem setter | PENDENTE | TraceabilityPage.tsx:71-72 `[dateFrom] = useState('')` | Ligar controles ou remover filtro |  |
| A.6.35 | A0527 TraceabilityService sem chamador | PENDENTE | traceabilityService.ts só testes; barrel inventory/index.ts | Remover ou usar |  |
| A.6.6 | QR do scanner abre deep link de modal | PARCIAL | JobQRCode.tsx:26 URL /track?q&j; QRScanner.tsx sem navigate | Navegar para ?modal=job&id= + e2e |  |
| A.6.9 | F-012 assinatura eletrônica só no cliente | PARCIAL | ElectronicSignatureDialog.tsx:91 insert security_events sem checar erro; policy production_lots ALL coord/manager sem assinatura; TraceabilityPage update direto | RPC definer + policy + checar erro (DDL, dono) | #500 parcial |
| A.6.14 | A0028 hash chain do audit_log sem lock etc. | PARCIAL | snapshot process_audit_log_hashing sem pg_advisory; verify_audit_chain() sem args com anon (functions.md:117); nenhuma migration nova | Lock, revogar anon, retenção, request_id | #500 parcial |
| A.6.20 | A1167 10 arquivos sem loading/erro | PARCIAL | grep isLoading/error: MachineComparisonPage 4; os outros 9 = 0 (LotDetailsModal, SkillsMatrix, OEELoadTrendWidget, AlertsWidget, MachineSuggestionPanel, SettingsAlertsTab, 3 de embalagem) | Skeleton/erro nos 9 |  |

### A.7 — Embalagem — 21 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.7.3 | Teto na fila e no recentOnly | PENDENTE | `packagingService.listTasks` sem limit; `jobsService.getAll` recentOnly sem limit | Status obrigatório/limite |  |
| A.7.6 | BD-05 policy "Anyone can see defects" | PENDENTE | policies.md:156 `USING true`; nenhuma migration a remove | Migration dropando a policy (fluxo item 8, DDL) | #500 resolve |
| A.7.11 | A0544 image-optimizer stub | PENDENTE | `image-optimizer/index.ts` 501; nenhum chamador | Implementar ou remover |  |
| A.7.12 | A0026 leitor de balança | PENDENTE | `onScaleWeight` só em `PackagingRegisterForm.tsx:15,22,74`, não passado | Integração real |  |
| A.7.16 | A0872 get_packaging_manifest | PENDENTE | functions.md:59 sem chamador; `grep src` só types.ts | Tela de manifesto ou DROP |  |
| A.7.17 | A0873 packaging_task_sla_status | PENDENTE | functions.md:88 sem chamador | UI ou DROP |  |
| A.7.18 | A1374 image-optimizer | PENDENTE | idem A.7.11 | idem |  |
| A.7.20 | A0935 get_packaging_manifest | PENDENTE | idem A.7.16 | idem |  |
| A.7.21 | A0936 packaging_task_sla_status | PENDENTE | idem A.7.17 | idem |  |
| A.7.24 | A0879 policy USING true | PENDENTE | policies.md:156 | Ver A.7.6 | #500 resolve |
| A.7.25 | A0889 policy USING true | PENDENTE | idem | idem | #500 resolve |
| A.7.26 | A0659 policy permissiva anula as restritas | PENDENTE | idem (permissive = OR) | idem | #500 resolve |
| A.7.27 | A0412 get_packaging_manifest | PENDENTE | idem A.7.16 | idem |  |
| A.7.28 | A1344 manifesto/SLA RPC sem UI | PENDENTE | idem | idem |  |
| A.7.8 | Testes da feature | PARCIAL | `packagingService.test.ts` e `packaging.schema.test.ts` (2cb1e1e4); 13 hooks sem teste, E2E só rota | Testes de SLA/hooks e e2e |  |
| A.7.9 | A0969 assignToMe/bulkAssign | PARCIAL | `assign_packaging_task` RPC ok; `bulkAssign` (`packagingService.ts:~119-125`) retorna `taskIds.length` sem `.select()` | Contar linhas afetadas |  |
| A.7.13 | Etapa 112 quiosques sem estado de erro | PARCIAL | PackagingKioskPage corrigido; `KioskPage.tsx:33` só toast | Estado de erro visual no KioskPage |  |
| A.7.19 | A0934 bulkAssign | PARCIAL | idem A.7.9 | idem |  |
| A.7.22 | A1143 cast UntypedSupabase | PARCIAL | `packagingService.ts:12,31` cast ainda; tipos gerados já têm as tabelas | Usar client tipado |  |
| A.7.23 | A0937 UntypedSupabase espalhado | PARCIAL | 15 ocorrências em `src/features/packaging` | idem |  |
| A.7.5 | F-010 verificado em produção | NÃO VERIFICÁVEL | stats.md:44,61 packaging_defects e shipments 0 linhas | Uso real em produção |  |

### A.8 — Operadores, turnos e gamificação — 60 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.8.1 | Impedir resgate de recompensa além do saldo | PENDENTE | src/hooks/useGamification.ts:209-248 (SELECT achievements/redemptions + INSERT sem transação); functions.md sem função de resgate | Função atômica de resgate (DDL = item 8) + rpc no hook; sem isso 2 abas gastam o mesmo saldo |  |
| A.8.3 | Perfil de operador com navegação reduzida | PENDENTE | MainLayout.tsx:155-200 sem condição de papel (grep role só acha a11y) | Modo "operação" com menos atalhos para operador + e2e logado como operador |  |
| A.8.4 | Passagem de turno com links de contexto | PENDENTE | CreateHandoverModal/HandoverDetailsModal sem link/url; snapshot shift_handovers.md sem coluna de links | Anexar links de OS/visão à passagem de turno (DDL ou parse de general_notes) |  |
| A.8.7 | Resgate de recompensa: validação de saldo no cliente, insert sem proteção no banco (race condition) | PENDENTE | Constraints de reward_redemptions só pkey+2 FK; sem trigger; hook useGamification.ts:209-248 igual | Mesma lacuna do resgate atômico (A.8.1): validar saldo no banco |  |
| A.8.9 | A0567 | PENDENTE | useActivityLog.ts:37 addEntry sem nenhum chamador (grep src); Index.tsx:192,479 só lê entries | Alimentar o log de atividade ou remover o bloco |  |
| A.8.11 | AutoShiftSummary sem turno noturno real | PENDENTE | AutoShiftSummary.tsx:24-27 ainda 2 ramos (>=14 Tarde / Manhã) | Terceiro turno (noite) e limites 06/14/22 iguais a getCurrentShiftType |  |
| A.8.18 | A0779 | PENDENTE | AppProviders.tsx:14,92 CelebrationProvider montado; grep useCelebration/Confetti/AchievementBadge/ProgressMilestone fora de ui/celebration.tsx = 0 | Usar celebração na gamificação ou remover provider e arquivo |  |
| A.8.19 | A0812 | PENDENTE | src/hooks/useBulkActions.ts existe; sem importador (grep) | Remover ou usar |  |
| A.8.22 | A1019 | PENDENTE | Mesma causa de A.8.18: ui/celebration.tsx sem consumidor | Idem |  |
| A.8.24 | A0970 | PENDENTE | usePackagingOverdueCount.ts:43 `if (error) return 0`, :46 catch→0 | Mostrar erro/"indisponível" em vez de zero; hoje falha de RLS aparece como "sem atraso" |  |
| A.8.25 | Etapa 72 — saldo de pontos que permite resgate acima do disponível | PENDENTE | useGamification.ts:217-227 duas leituras sem checar error (4e69732e só tocou balanceQuery) | Checar erro nas duas leituras do resgate (e RPC atômica) |  |
| A.8.26 | Etapa 75 — remoção de operador parcialmente aplicada | PENDENTE | useOperators.ts:76-86 Promise.all de 2 deletes sem transação; onError só toast | RPC transacional ou sequência com rollback |  |
| A.8.27 | A0834 | PENDENTE | Idem A.8.18 (celebration.tsx) | Idem |  |
| A.8.28 | A0672 | PENDENTE | AppProviders.tsx:93 FeedbackProvider montado; FeedbackProvider.tsx sem consumidor de useFeedback | Usar ou remover |  |
| A.8.29 | A0871 | PENDENTE | refresh_operator_rankings só em external-db-bridge/policy.ts:45 (allowlist); functions.md sem chamador | Dono decidir se algum sistema externo usa; senão remover |  |
| A.8.30 | A0561 | PENDENTE | calculate-rankings/index.ts:263,288 icon:"🏆"/"⭐"; GamificationPage.tsx:22-29 mapa só com chaves em inglês | Gravar chave (trophy/star) no lugar do emoji |  |
| A.8.35 | A0938 | PENDENTE | use-haptic-feedback.tsx:57 definição; sem uso | Remover ou usar |  |
| A.8.36 | A0939 | PENDENTE | use-haptic-feedback.tsx:75 definição; sem uso | Remover ou usar |  |
| A.8.40 | A0851 | PENDENTE | KeyboardShortcuts.tsx:279 useRegisterShortcut sem consumidor | Usar ou remover API |  |
| A.8.42 | A1283 | PENDENTE | OperatorProductivityCard.tsx:21 personalBest = efficiencyScore*1.1 (simulado) | Recorde real a partir de histórico ou retirar o campo |  |
| A.8.43 | A0684 | PENDENTE | useNotificationPreferences.ts só no barrel features/notifications/index.ts | Remover ou ligar a uma tela | #500  489/498 resolve |
| A.8.44 | A0689 | PENDENTE | PushNotificationManager.tsx só no barrel | Idem | #500 resolve |
| A.8.45 | A0954 | PENDENTE | features/notifications/types/index.ts:20 NotificationSettings sem import | Remover tipo |  |
| A.8.47 | A0670 | PENDENTE | Watchers (useSmartDelayAlerts, useTechniqueCapacityAlerts, usePriorityEscalation, InAppNotificationWatcher) só chamam add(); NotificationsContext.tsx sem leitor | Tela/sino que leia o contexto |  |
| A.8.48 | A0668 | PENDENTE | Idem A.8.47 (NotificationsContext write-only) | Idem |  |
| A.8.49 | A0351 | PENDENTE | openapi-edge-functions.yaml:266-269 send-push-notification sem security | Declarar bearerAuth e restrição de broadcast no OpenAPI |  |
| A.8.51 | useOperatorRankings mistura todos os períodos históricos | PENDENTE | useOperatorRankings.ts:23-30 só filtra ranking_type (sem period_start/end) | Filtrar o período atual |  |
| A.8.52 | A1057 | PENDENTE | Idem A.8.51 (mesmas linhas) | Idem |  |
| A.8.55 | A0933 | PENDENTE | usePackagingOverdueCount.ts:38-47 baixa todas as tarefas e filtra no cliente; erro→0 | Mover cálculo para consulta/RPC e expor erro |  |
| A.8.56 | A0546 | PENDENTE | useOperatorPresence.ts:21,94 lastSeen só em useState | Gravar último visto no banco |  |
| A.8.57 | A0847 | PENDENTE | Idem A.8.18 | Idem |  |
| A.8.58 | A0838 | PENDENTE | Idem A.8.28 (useFeedback) | Idem |  |
| A.8.59 | A0547 | PENDENTE | OperatorQRBadgeDialog.tsx:34 type operator_badge; QRScanner.tsx:100 só aceita type=job | Scanner reconhecer crachá de operador |  |
| A.8.60 | A0548 | PENDENTE | QRScanner.tsx sem ramo operator_badge | Idem (bater ponto/identificar operador por QR) |  |
| A.8.62 | A1066 | PENDENTE | Idem A.8.11 (AutoShiftSummary.tsx:24,27,49,83) | Idem |  |
| A.8.63 | A1083 | PENDENTE | policies.md só INSERT/SELECT de reward_redemptions; GamificationPage sem ação de aprovar | Tela + policy UPDATE para aprovar/rejeitar resgate |  |
| A.8.65 | A1345 | PENDENTE | create_operator(_password) no functions.md, sem .rpc em src/functions | Remover a RPC SECURITY DEFINER (DDL) ou documentar |  |
| A.8.68 | A0968 | PENDENTE | packaging/hooks/useSoundFeedback.ts, hooks/useThemeSound.ts, lib/soundFeedback.ts: 3 implementações | Unificar em uma e respeitar a preferência de som |  |
| A.8.69 | A0671 | PENDENTE | ToastWithUndo.tsx removido (components/design-system) | - — reaberto na verificação: Pendente: tirar o ToastContainer de ProductDesignProvider.tsx:5,52 e enableToastWithUndo de AppProviders.tsx:66, apagar ToastWithUndo.tsx e o reexport em notifications/index.ts:23. A outra saída é adotar essa API de verdade num fluxo de desfazer. |  |
| A.8.71 | A0552 | PENDENTE | AutoShiftSummary.tsx:24-27 7/14/22 vs shiftHandoverTypes.ts 06/14/22 | Alinhar janelas de turno |  |
| A.8.72 | A0553 | PENDENTE | Sem tabela de turnos em tables.md; horários hardcoded em shiftHandoverTypes.ts:80-90 | Tabela/config de turnos (DDL, dono decide) |  |
| A.8.2 | Agendar calculate-rankings | PARCIAL | Botão Recalcular: GamificationPage.tsx:140-146; cron.md = 10 jobs, nenhum calculate-rankings; nenhuma migration cron.schedule de ranking; stats: operator_rankings 0 | Agendar o cálculo (dono define frequência) e provar em cron-runs | #500 parcial |
| A.8.12 | A0555 | PARCIAL | GamificationPage.tsx:140-146 botão manual (admin/coord); sem cron (cron.md); stats operator_rankings 0 | Cron do calculate-rankings (mesma pendência de A.8.2) | #500 resolve |
| A.8.13 | A0556 | PARCIAL | useGamification.ts:84-89 fallback calculateRankingsLocally quando não há ranking persistido; sem cron | Cron para que o ranking persistido exista; senão tela cai no cálculo local | #500 resolve |
| A.8.14 | A0557 | PARCIAL | Mutation com consumidor (GamificationPage.tsx:146); cron.md sem job | Só o cron | #500 resolve |
| A.8.15 | A0558 | PARCIAL | calculate-rankings/index.ts insere operator_achievements; só roda por clique manual; operator_achievements 0 linhas (stats.md) | Cron para conquistas serem concedidas sem clique | #500 resolve |
| A.8.16 | A0559 | PARCIAL | useGamification.ts:162-186 saldo soma operator_achievements; tabela vazia sem recálculo | Cron (saldo de todo operador segue 0 até alguém recalcular) | #500 resolve |
| A.8.17 | A1371 | PARCIAL | GamificationPage.tsx:146 usa a mutation; sem cron; operator_rankings 0 (stats.md) | Cron + provar primeira execução | #500 parcial |
| A.8.23 | A0781 | PARCIAL | CelebrationMoment removido (4c66dcfb); celebration.tsx segue sem consumidor (AppProviders.tsx:92) | Resto = A.8.18 |  |
| A.8.31 | A0563 | PARCIAL | useGamification.ts:88-89 ainda cai em cálculo local; sem cron | Cron (A.8.2) | #500 parcial |
| A.8.32 | A1137 | PARCIAL | Hoje há botão manual (GamificationPage.tsx:146) — premissa "sem gatilho" caiu; sem cron; stats: rankings/achievements/redemptions 0 linhas | Cron + uso real em produção | #500 parcial |
| A.8.33 | A0560 | PARCIAL | useGamification.ts:231 bloqueia saldo; policies.md só INSERT/SELECT em reward_redemptions | Fluxo de aprovação (UPDATE pelo gestor + tela) — decisão do dono, DDL |  |
| A.8.39 | A0669 | PARCIAL | realtime.md: efficiency_alert_history/jobs/maintenance_alerts publicados; InAppNotificationWatcher.tsx:18 só add() do contexto sem leitor | Sino/lista que leia NotificationsContext |  |
| A.8.41 | A0551 | PARCIAL | KioskMode.tsx:333-346 4 Badges (OEE/Hist./Ener./ABC) ainda sem ação; KioskModeButton removido (a9594c30) | Ligar ou remover os 4 badges |  |
| A.8.61 | A0686 | PARCIAL | chat_messages no realtime (realtime.md); QuickChat.tsx:45 .limit(100) sem paginação | Paginar histórico do chat |  |
| A.8.64 | A1038 | PARCIAL | useNotifications.ts:176 agora lança "Sem permissão…" em vez de fingir sucesso; policies.md: UPDATE de maintenance_alerts/machine_predictions só elevados | Decidir se operador pode marcar como lida (RLS) |  |
| A.8.70 | A0554 | PARCIAL | SkillsMatrix/OperatorSkillsModal + operator_skills (RLS) integrados; sem tabela/tela de treinamento | Cursos/carga horária/conclusão (se o dono quiser) |  |
| A.8.73 | A0643 | PARCIAL | usePushSubscription.ts:21 DEFAULT_VAPID_PUBLIC_KEY ainda fallback; .env.example sem VITE_VAPID_PUBLIC_KEY | Documentar no .env.example |  |
| A.8.74 | A1296 | PARCIAL | Chave real já alinhada ao par VAPID (2a1a4337); .env.example sem VAPID (grep vazio); vercel-deploy.md:65-66 desatualizado | Só documentação (.env.example + vercel-deploy.md) |  |
| A.8.66 | A1346 | NÃO VERIFICÁVEL | refresh_operator_rankings/get_user_role só na allowlist external-db-bridge/policy.ts; sem chamador no repo | Só o dono sabe se há consumidor externo |  |

### A.9 — Indicadores: BI, OEE, KPIs e painéis — 75 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.9.9 | SPC: editar/inativar parâmetro e corrigir/anular medição com trilha | PENDENTE | useSPC.ts: mutations só create/add/acknowledge/calculateLimits/saveCapabilitySnapshot; sem editar/inativar/anular | Editar/inativar parâmetro e anular medição com trilha (UPDATE policy = DDL) |  |
| A.9.10 | Energia: editar/excluir leitura e gestão de metas | PENDENTE | useEnergy.ts: só add/resolve/createTarget; createTarget sem chamador em .tsx; EnergyDashboard só addConsumption | Editar/excluir leitura e tela de metas |  |
| A.9.12 | Alternativa textual para gráficos de BI | PENDENTE | grep "Ver dados\|<details\|ChartDataTable\|accessibilityLayer" em src/**/*.tsx = 0 | Tabela/resumo textual dos gráficos de BI/OEE |  |
| A.9.29 | A0453 | PENDENTE | abc/AIFinancialAdvisor.tsx:44 "3.5%" fixo | Calcular ou tirar a promessa de percentual |  |
| A.9.30 | A1291 | PENDENTE | AIFinancialAdvisor.tsx:44 e AIEnergyAdvisor.tsx:39,49 percentuais/15 kg fixos | Idem |  |
| A.9.33 | A0958 | PENDENTE | MaterialEfficiencyChart.tsx:36 badge "Análise em Tempo Real" estático | Derivar do estado real ou renomear |  |
| A.9.34 | A0443 | PENDENTE | BIComparisonView só em features/analytics/index.ts:18 (barrel) | Montar na tela de BI ou remover |  |
| A.9.36 | BI de perdas com fallback produced_quantity \|\| quantity (infla métricas) | PENDENTE (verificação: ajustado) | FuturisticBI.tsx:124, LossesTable.tsx:85, KPIDashboard.tsx:88 `\|\| quantity` ainda presentes | Trocar fallback por 0 (planejado ≠ produzido) — ajuste: Usar produced_quantity ?? 0 (tratando nulo como 'não registrado') em LossesTable:85 e KPIDashboard:88 e nos totais citados. As PRs tocam KPIDashboard e MachineComparisonPage só em outras linhas. |  |
| A.9.40 | A1275 | PENDENTE | BIPredictiveROI.tsx:21 ×0.5, :24 100−perda, :102 "42 dias" fixo | Cálculo real ou rótulo de estimativa |  |
| A.9.44 | A0926 | PENDENTE | SettingsGeneralTab.tsx:25-28 só setBottleneckThresholds (let de módulo useBottleneckPrediction.ts:24-31) | Persistir limites (business_config) e carregar no mount |  |
| A.9.48 | A1273 | PENDENTE | CostSimulationCard.tsx:16-17 ×0.65/×1.1, :31 "(IA)" | Rotular como simulação ou parametrizar |  |
| A.9.50 | SPC cria parâmetro e medição sem editar nem excluir | PENDENTE | Idem A.9.9 (sem edit/delete SPC) | Idem |  |
| A.9.53 | A1366 | PENDENTE | external-db-bridge sem chamador no repo; query_telemetry 0 linhas (stats.md) | Decidir: ligar ou aposentar a function |  |
| A.9.55 | A0457 | PENDENTE | AIEnergyAdvisor.tsx:39 "4%", :49 /15 | Dado real/config |  |
| A.9.56 | A0456 | PENDENTE | useEnergy.ts:221-229 0.088 fixo, termo "Simplified" | Fator em business_config + fórmula documentada |  |
| A.9.57 | A1261 | PENDENTE | useEnergy.ts:289 createTarget sem chamador em .tsx | Tela de metas de energia ou remover |  |
| A.9.61 | Etapa 56 — Thresholds "salvos" que não persistem | PENDENTE | Idem A.9.44 (SettingsGeneralTab.tsx:25) | Idem |  |
| A.9.62 | Etapa 57 — Taxas de sucesso e utilização exibindo NaN/undefined | PENDENTE | SimulationDashboard.tsx:110 e AIFinancialAdvisor.tsx:33,53 divisão sem guarda | Guarda de denominador zero |  |
| A.9.63 | Etapa 71 — alerta de SPC fora de controle sem gravação garantida | PENDENTE | useSPC.ts:179-224 leitura do parâmetro e contagem sem checar error; alerta sem captura | Checar erros e recusar medição sem limites |  |
| A.9.64 | A0491 | PENDENTE | AutonomousEventLog.tsx:41 Math.random; montado em ExecutiveNorthStar.tsx:13 (com DemoDataBadge) | Ligar a eventos reais ou remover |  |
| A.9.65 | A0439 | PENDENTE | ExecutiveNorthStar.tsx:15 e ExecutiveChartsRow1.tsx:12,71 toast.info "Drill-down" | Detalhamento real |  |
| A.9.66 | A0437 | PENDENTE | useExecutiveDashboard.ts:362 stats.jobs*100 | Meta real do job/produto |  |
| A.9.67 | A1264 | PENDENTE | useExecutiveDashboard.ts:174-180 quatro campos 0 "Placeholder" | Calcular ou esconder os cartões |  |
| A.9.69 | A0435 | PENDENTE | Idem A.9.67 (useExecutiveDashboard.ts:174-180) | Idem |  |
| A.9.70 | A1360 | PENDENTE | lib/oeeExport.ts:22 exportOEETabledData só em testes | Ligar a botão de OEE ou remover |  |
| A.9.72 | A0994 | PENDENTE | FactoryHeatmap.tsx:45 (todayCount/5)*100, :78 slice(0,48) | Capacidade real e paginação |  |
| A.9.74 | A1253 | PENDENTE | BIPeriodFilters.tsx:166-169 Input sem value/onChange | Ligar o filtro ou remover |  |
| A.9.75 | A1270 | PENDENTE | ExecutiveNorthStar.tsx:82,94,106 textos fixos; :15 toast | Dado real ou rótulo de exemplo |  |
| A.9.79 | A0957 | PENDENTE | useKPIs.ts:344 confidence 0.9−i*0.05 | Confiança estatística real ou remover |  |
| A.9.80 | A0433 | PENDENTE | KPIDashboard.tsx:51 customTargets em useState | Persistir metas de KPI |  |
| A.9.82 | A0434 | PENDENTE | useKPIs.ts:344 idem; previsão = média móvel repetida | Previsão real |  |
| A.9.85 | A1208 | PENDENTE | metrics-collector/index.ts:68-71 insert sem checar error, devolve success:true | Capturar {error} do insert |  |
| A.9.86 | A0764 | PENDENTE | Idem A.9.70 | Idem |  |
| A.9.87 | A1176 | PENDENTE | Idem A.9.70 (OEEDashboard usa oeeReportExport) | Idem |  |
| A.9.88 | A0414 | PENDENTE | oeeCalculations.ts:19 11*60; :68 oee=100 sem OS finalizadas | Mostrar "sem dado" em vez de 100% |  |
| A.9.89 | A0415 | PENDENTE | useSchedulingData.ts:240 oee=100 quando totalActual=0 | Idem |  |
| A.9.91 | A0432 | PENDENTE | OEERecommendations.tsx:39,49 "esteiras", "bicos injetores" | Textos do ramo (gravação laser/UV/serigrafia) |  |
| A.9.92 | A0352 | PENDENTE | openapi-edge-functions.yaml:96-102 calculate-rankings/ml-predictions sem security | Declarar security no OpenAPI |  |
| A.9.96 | A1042 | PENDENTE | OperatorQuickHistory.tsx:43, ShiftSummaryCard.tsx:25, MachineComparisonPage.tsx:68, shiftReportPdf.ts:53, LossesTable.tsx:85, KPIDashboard.tsx:88, bitrix24-sync/index.ts:707 `produced_quantity \|\| quantity` | Trocar o fallback (planejado inflado como produzido, inclusive no envio ao Bitrix24) |  |
| A.9.97 | REGISTRY.md: daily-maintenance-summary, calculate-rankings, calculate-inventory-intelligence descritos como 'f | PENDENTE | supabase/functions/REGISTRY.md:33,77 ainda "frontend + pg_cron (painel)"; cron.md sem esses jobs | Corrigir REGISTRY.md (não há cron versionado) | #500 parcial |
| A.9.98 | A0426 | PENDENTE | OEEDashboard.tsx:164 showSimulator em useState | Salvar/comparar cenários (opcional) |  |
| A.9.100 | A0445 | PENDENTE | useSPC.ts:432 `if (countTrend >= 6)` ainda | Corrigir para 7 (ou ajustar texto) |  |
| A.9.102 | A0959 | PENDENTE | useOEE.ts:154 STUDIOS_MAP e constants/oee.ts:13 STUDIOS duplicados | Fonte única |  |
| A.9.104 | A0392 | PENDENTE | useLoadBalancingWithActions.ts:112,143 medium_threshold como minutos | Campo próprio de capacidade em minutos |  |
| A.9.108 | Thresholds com unidade ambígua (% vs minutos) | PENDENTE | Idem A.9.104 (medium_threshold %/min) | Idem |  |
| A.9.109 | A0960 | PENDENTE | useOEE.ts:300 turnos 07-15/15-23/23-07 | Alinhar a 06/14/22 e configurável |  |
| A.9.11 | Registro de perda e de parada de máquina na interface | PARCIAL | JobLossesTab registra perda; useMachineDowntime só no barrel production/index.ts; OEELossesChart.tsx:35 useProductionLosses() sem filtro | Tela de parada de máquina, filtro/limite de perdas, perda na tela do operador |  |
| A.9.13 | Etapa 257 — Verificar em produção que painéis não mostram número inventado | PARCIAL | 05-PROGRESSO.md:203 [~]; bundle de produção checado; código hoje sem SECURE HASH/Web Vitals fixos | Re-rodar a verificação de bundle no deploy atual (não consegui acessar produção) |  |
| A.9.20 | Treze hooks/componentes exportados e nunca integrados; spc_capability_history sem escritor | PARCIAL | useDataImport, useSPCCapability, CreateLotModal, AuditTrailDrawer, DelaysAnalysis agora integrados; spc_capability_history tem escritor (useSPC.ts:338-350); seguem sem consumidor: useSavedFilters, useDashboardSettings, useVersionHistory, useToggleCountryRule, useProductionLot, useSearchLots | Integrar ou remover os 6 restantes |  |
| A.9.28 | UI-20 — Toast de sucesso sem escrita real (parcialmente corrigido) | PARCIAL | ExecutiveChartsRow1.tsx:12,71 e ExecutiveNorthStar.tsx:15 ainda toast.info "Drill-down"; ExecutiveChartsRow2.tsx:52,125 toast "Filtrando…" | Trocar toast por detalhamento real (768d372f só cobriu outra tela) |  |
| A.9.35 | A0440 | PARCIAL | Projeção real (A.9.3); BIAIInsights.tsx:119 "12%" e :127 "Studio Alfa" ainda fixos | Trocar textos fixos por dado real |  |
| A.9.37 | A0441 | PARCIAL | BIAIInsights.tsx:48 OEE×1,12; rótulo "Estimativa, não medição" (:362) | Modelo real ou manter só como simulação rotulada |  |
| A.9.38 | A1308 | PARCIAL | biConstants/STUDIO_MAP corrigidos; BIAIInsights.tsx:127 "Studio Alfa" fixo | Remover referência a Studio no texto |  |
| A.9.39 | A1274 | PARCIAL | Projeção/custo reais (BIAIInsights.tsx:57-95); :48 ×1,12, :119/:127 textos fixos | Idem A.9.35 |  |
| A.9.41 | A1250 | PARCIAL | EfficiencyDashboard.tsx:86 botões Histórico/Otimizar removidos; BalancingTab.tsx sem ação de aplicar | Aplicar balanceamento (ou deixar só-leitura de propósito) |  |
| A.9.46 | A1163 | PARCIAL | DelaysAnalysis agora montado em FuturisticBI.tsx:21; dashboard/QuickActions.tsx existe sem importador | Remover QuickActions morto | #500  489/498 resolve |
| A.9.47 | A0863 | PARCIAL | kpi_alerts com leitor (useKPIAlerts.ts); gamification_settings/shipment_costs dropadas; rls_test_results só em types.ts | Decidir destino de rls_test_results |  |
| A.9.49 | Custo de perdas com preço fixo hardcoded | PARCIAL | LossesTable.tsx:185,189 ×10 e ×5.5 no tooltip; card principal usa averageUnitCost | Custos reais no breakdown |  |
| A.9.52 | A1150 | PARCIAL | Resolvidos: OEE, "OS no periodo", SECURE HASH, botões; FactoryFloorMap.tsx ainda com Math.random (3x) | Telemetria simulada do mapa de fábrica |  |
| A.9.60 | Etapa 53 — Receita e custo de perdas com preço hardcoded | PARCIAL | LossesTable.tsx:185,189 e BINormalView.tsx:114 `*2.5` fixos | Preço/custo reais de business_config |  |
| A.9.73 | A1276 | PARCIAL | HyperInsights.tsx:16-44 INSIGHTS literal; :59 badge "Demonstração — dados ilustrativos"; botões sem onClick | Dado real ou remover | #500 parcial |
| A.9.76 | A0128 | PARCIAL | AIWorkforceAdvisor removido; restam HyperInsights (demo rotulado), AuthPage.tsx:238-239, FactoryFloorMap/TechnicalTelemetryPanel Math.random | Trocar por dado real ou remover |  |
| A.9.78 | A0714 | PARCIAL | policies.md: kpi_alerts SELECT só admin/manager; AppRoutes.tsx:212 /kpis permite coordinator; resolve_kpi_alert existe (migration 20261129231500) | Alinhar papel da rota e da policy (coordinator) |  |
| A.9.81 | A0027 | PARCIAL | useKPIs.ts:176-177 price_per_piece via getConfig com 2.5 duplicado; sem vigência/aprovação | Histórico de vigência de preço (DDL, dono) |  |
| A.9.83 | A0090 | PARCIAL | AIWorkforceAdvisor removido; AuthPage.tsx:238-239 literais; HyperInsights rotulado demo | Literais do AuthPage e HyperInsights |  |
| A.9.84 | A1154 | PARCIAL | AutonomousEventLog.tsx: eventos fixos + Math.random (:41), com DemoDataBadge (:10) | Eventos reais ou remover |  |
| A.9.90 | A0430 | PARCIAL | HyperInsights.tsx badge de demonstração (:59); conteúdo fixo | Idem A.9.73 | #500 parcial |
| A.9.93 | A1132 | PARCIAL | DigitalTwin OEE/alertas corrigidos; BIAIInsights projeção corrigida; restam textos fixos (:119,:127) | Resto = A.9.35 |  |
| A.9.94 | A1071 | PARCIAL | BIAIInsights projeção real; Math.random seguem em TechnicalTelemetryPanel (8), FactoryFloorMap (3), VirtualSensorPanel; useKPIs.ts:344 | Substituir/rotular os painéis restantes |  |
| A.9.95 | ~30 painéis com dados fabricados (Math.random, literais) | PARCIAL | Idem A.9.94; AIWorkforceAdvisor e 52/85 saíram | Idem |  |
| A.9.103 | A1235 | PARCIAL | kpi_alerts integrado; technical_sheet_versions/_audit_logs, tpm_execution_audit_logs só em types.ts | Tela de auditoria desses logs ou parar de gravar |  |
| A.9.105 | A0064 | PARCIAL | TechnicalTelemetryPanel.tsx Math.random com badge "DADOS SIMULADOS"; AutonomousEventLog com DemoDataBadge | Telemetria real |  |
| A.9.106 | A0615 | PARCIAL | telemetry_traces com 8,4k linhas (stats.md) e leitor; query_telemetry 0 linhas, produtor external-db-bridge sem chamador | Alimentar ou aposentar query_telemetry |  |
| A.9.107 | A0983 | PARCIAL | Só bottleneckRiskMinutes consumido (KanbanMetricsBar/DroppableColumn); outros 7 limites só na tela de configuração | Aplicar os limites nos alertas |  |
| A.9.71 | A0325 | NÃO VERIFICÁVEL | useMTBFMTTR.ts periodHours = dias*24; regras/manual sem fórmulas de MTBF/MTTR, kW×kWh, fuso | Decisão de negócio do dono (registrar em docs/contexto/regras/manual) |  |

### A.10 — Notificações, alertas, e-mail e push — 88 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.10.17 | F-008 regras de papel conflitantes no broadcast | COM FALHA (verificação: confirmado) | send-push-notification/index.ts:239 (coordinator/admin) x :251 (admin/manager) ainda em conflito | Unificar a regra de quem pode enviar broadcast. — ajuste: Unificar numa só checagem com a lista de papéis decidida pelo dono, sempre com is_active=true. |  |
| A.10.96 | A1135 toggle WhatsApp fabricado | COM FALHA (verificação: ajustado) | TPMNotificationSettings.tsx:29-49 toggle e número gravados sem provedor | Esconder ou integrar. — ajuste: Existe, mas com outras linhas: o toggle e o número estão em :168-184 (não 29-49). A UI promete WhatsApp Business, e o backend falha de forma honesta com provider_not_configured. pr489/pr498/pr500 mexem em tpm-notifications/index.ts, mas nenhuma adiciona provedor de WhatsApp, e nenhuma toca em TPMNotificationSettings.tsx. |  |
| A.10.1 | SMTP próprio Resend no Auth + limite | PENDENTE | snapshot auth.md:239 rate_limit_email_sent=2; :284 smtp_admin_email null | Dono: configurar SMTP e subir limite de e-mail de login/reset. |  |
| A.10.2 | Templates de e-mail de auth em PT-BR | PENDENTE | snapshot auth.md:161,181,188,216 ainda em inglês | Trocar assunto/corpo (Recovery/Confirmation/Invite) para PT-BR após o SMTP. |  |
| A.10.3 | Remetente no domínio da empresa (RESEND_FROM) | PENDENTE | resend.dev em tpm-notifications:175, send-loss-risk-alert:185, send-email-report:347, send-tpm-email:143, new-device-alert:172, cron-alert-email:50; RESEND_FROM 0 ocorrências | Domínio verificado + helper em _shared lendo RESEND_FROM nas 6 funções. |  |
| A.10.7 | Fechar escrita direta em tpm_notification_logs | PENDENTE | useTPMNotifications.ts:209,234 insert no navegador; policies.md:293 INSERT ainda com user_id IS NULL | Mover gravação para edge function e remover policy (DDL: aprovação do dono). | #500 resolve |
| A.10.8 | Chat mostra mensagens mais recentes | PENDENTE | QuickChat.tsx:44-45 order ascending + limit(100) | Buscar as últimas N (desc), inverter na tela e paginar. |  |
| A.10.9 | Notificação navega ao contexto exato | PENDENTE | NotificationsList.tsx sem navigate/action_url; NotificationsPage.tsx:148 só repassa metadata | Clique no item levar ao job/alerta (action_url). |  |
| A.10.11 | Toast crítico com ação 'Ver job' | PENDENTE | useSmartDelayAlerts.ts:41-61 só add() no NotificationsContext; nenhum componente lê a lista | Alerta crítico virar toast com botão e sem auto-fechar. |  |
| A.10.13 | Sincronizar contadores entre abas | PENDENTE | grep BroadcastChannel em src = 0 | Publicar mudança entre abas e invalidar contador. |  |
| A.10.19 | F-011 envio real de e-mail TPM/risco de perda | PENDENTE | edge-functions.md Secrets sem RESEND_API_KEY; send-tpm-email e send-loss-risk-alert devolvem success:false | Dono: criar conta Resend e cadastrar RESEND_API_KEY. |  |
| A.10.21 | F-011 canal WhatsApp | PENDENTE | sem provedor/secret; tpm-notifications trata canal != email como sem provedor | Decisão de negócio: contratar provedor WhatsApp. |  |
| A.10.22 | AUT-02 reset com limite de 2/h e sem SMTP | PENDENTE | auth.md:239,285 (mesmo do A.10.1) | Igual ao item 1. |  |
| A.10.25 | INT-01 sem chave de e-mail | PENDENTE | edge-functions.md Secrets sem RESEND_API_KEY | Dono: provisionar RESEND_API_KEY. |  |
| A.10.26 | E-mails saem de @resend.dev | PENDENTE | 6 ocorrências (ver item 3) | Domínio próprio verificado. |  |
| A.10.31 | A0704 SMS/Twilio | PENDENTE | grep twilio em src e supabase = 0 | Decisão do dono sobre provedor SMS. |  |
| A.10.41 | A1357 send-email-report sem chamador | PENDENTE | grep send-email-report fora da função: só REGISTRY/README/teste; cron.md sem job | Agendar ou remover a função. |  |
| A.10.42 | A0701 send-email-report sem chamador | PENDENTE | idem A1357 | Idem. |  |
| A.10.44 | A0370 send-email-report sem agendamento | PENDENTE | REGISTRY.md:52 ainda diz 'pg_cron painel'; cron.md sem job | Criar cron versionado ou remover e corrigir REGISTRY. |  |
| A.10.47 | Etapa 292 destino dos hooks órfãos | PENDENTE | useNotificationPreferences só definição + barril | Decidir: ligar ou apagar. | #500 resolve |
| A.10.48 | Etapa 73 lista esconde a falha | PENDENTE | useNotifications.ts:66-113 não lê error; catch devolve lista vazia | Mostrar erro com 'tentar de novo'. |  |
| A.10.49 | Etapa 76 push 'desativado' continua recebendo | PENDENTE | useWebPushNotifications.ts:167-175 e usePushNotifications.ts:206-214 sem checar error do delete | Só marcar desativado se o delete deu certo. |  |
| A.10.54 | A0038 outbox unificado | PENDENTE | grep outbox em src/migrations = 0 | Tabela outbox + worker + retry, se desejado. |  |
| A.10.55 | send-email-report teto de 25 destinatários | PENDENTE | send-email-report:83 só valida array não vazio | Limite de 25 e mensagens em PT-BR. |  |
| A.10.56 | send-push-notification Zod no payload | PENDENTE | index.ts:6-11 interface, :224 desestruturação sem validação | Schema com limites de tamanho. |  |
| A.10.60 | A0708 aceitar prompt não assina push | PENDENTE | PushNotificationPrompt.tsx:69 só requestPermission(); usePushNotifications sem subscribe | Prompt chamar pushManager.subscribe e gravar push_subscriptions. |  |
| A.10.67 | A0699 RESEND_API_KEY ausente | PENDENTE | edge-functions.md Secrets sem a chave | Dono: cadastrar. |  |
| A.10.70 | A0586 edge functions de e-mail sem efeito | PENDENTE | idem A0699 | Secret. |  |
| A.10.76 | Secrets ausentes: RESEND, BITRIX24_*, TWILIO_* | PENDENTE | Secrets só CRON/CSP/SUPABASE_*/VAPID_*; TWILIO sem uso no código | Cadastrar RESEND (BITRIX24 fora do ecossistema, ver memória; TWILIO n/a). |  |
| A.10.77 | A0465 send-email-report sem chamador | PENDENTE | idem A1357 | Idem. |  |
| A.10.81 | A0710 SMS/WhatsApp | PENDENTE | grep twilio = 0; tpm-notifications só e-mail | Decisão do dono. |  |
| A.10.87 | A0981 Twilio | PENDENTE | 0 em src/supabase | Decisão do dono. |  |
| A.10.6 | Mecanismo único de preferências | INICIADO (verificação: confirmado) | useNotificationPreferences e PushNotificationManager só no barril index.ts:5,18; zero consumidor | Escolher um motor, ligar na aba de Notificações e remover o outro. — ajuste: pr500 apaga PushNotificationManager.tsx e o export, cria NotificationPreferencesPanel ligado em SettingsNotificationsTab e faz NotificationIntegrator ler notificationPreferencesStore. Ela também cria SettingsNotificationPreferences.tsx, que ninguém importa (código morto novo). pr489/pr498 ligam o painel e tiram o conflito de chave, mas PushNotificationManager continua exportado e sem consumidor. | #500  489/498 resolve |
| A.10.24 | Preferências em dois motores órfãos (mesma chave) | INICIADO (verificação: confirmado) | mesmos 2 arquivos sem consumidor (ver 6) | Igual ao item 6. — ajuste: Igual a A.10.6. Tratar como um item só. | #500  489/498 resolve |
| A.10.35 | A0804 NotificationsContext sem leitor | INICIADO (verificação: confirmado) | 4 usos só de add(): useSmartDelayAlerts:18, useTechniqueCapacityAlerts:24, usePriorityEscalation:19, InAppNotificationWatcher:18 | Dar tela ao contexto ou migrar para push_notifications. — ajuste: pr500 reescreve usePriorityEscalation.ts (RPC escalate_job_priorities), mas continua chamando só add (pr500:usePriorityEscalation.ts:30). Os outros 3 chamadores não mudam. pr489/pr498 não mexem nesses arquivos. |  |
| A.10.36 | A1010 NotificationsContext sem consumidor | INICIADO (verificação: confirmado) | idem A0804 | Idem. — ajuste: Duplicata do A.10.35 (A0804). |  |
| A.10.52 | A0712 contexto de notificações sem leitor | INICIADO (verificação: ajustado) | idem A0804; comentário InAppNotificationWatcher:12-14 promete sino que não existe | Idem. — ajuste: O sino existe, mas não lê o contexto. O comentário está errado porque aponta a fonte errada, não porque falte o sino. O contexto continua sem leitor, como no A0804. Nenhuma PR mexe em InAppNotificationWatcher.tsx. |  |
| A.10.53 | A0695 contexto de notificações sumidouro | INICIADO (verificação: confirmado) | idem A0804 | Idem. — ajuste: Duplicata do A.10.35. pr500 mantém o add em usePriorityEscalation sem leitor. |  |
| A.10.83 | A0696 ToastWithUndo sem chamador | INICIADO (verificação: confirmado) | grep addToast fora do componente = 0; container montado (AppProviders:67) | Ligar a um fluxo reversível ou remover. — ajuste: Pequena imprecisão de linha: a prop está em AppProviders.tsx:66, e o render do container em ProductDesignProvider.tsx:52. Nenhuma PR toca esses arquivos. |  |
| A.10.10 | Push abre deep link correto | PARCIAL | useWebPushNotifications.ts:197 já /security (#362); sw.js:174 e new-device-alert:285 ainda '/seguranca' (rota inexistente) | Corrigir fallback do SW e do alerta de novo dispositivo; deep link por job. |  |
| A.10.12 | Marcar lida sem perder lugar + desfazer | PARCIAL | useNotifications.ts markAsRead: invalidate no onSuccess, sem onMutate/undo | Atualização otimista, desfazer e teste e2e. |  |
| A.10.14 | F-002 aviso em tempo real de reset de senha | PARCIAL | snapshot realtime.md lista public.password_reset_requests na supabase_realtime; useRealtimeResetRequests.tsx:13 assina; efeito ponta a ponta não testado ao vivo | — — rebaixado na verificação: Em useRealtimeResetRequests.tsx:13 usar [{ table: 'password_reset_requests', event: 'INSERT' }]. Trazer para a main a migration 20261203140000_publicar_password_reset_requests.sql, idempotente, para o repo bater com produção. |  |
| A.10.16 | F-008 push_notifications não viram Web Push sozinhas | PARCIAL | único chamador servidor: new-device-alert:293; sem trigger/cron de push (cron.md, triggers.md) | Dispatcher (trigger pg_net/cron) se for o comportamento desejado. |  |
| A.10.20 | F-011 botão de teste de e-mail no painel TPM | PARCIAL | useTPMNotifications.ts:207-224 grava status provider_not_configured + toast.error honesto; não invoca send-tpm-email | Chamar a função de envio no canal e-mail. | #500 resolve |
| A.10.29 | A1383 fan-out só para quem salvou preferências | PARCIAL | stats.md user_notification_settings 0 linhas; send-tpm-email:68, send-loss-risk-alert:105, cron-alert-email:203 inalterados | Padrão (opt-out) ou semear preferências; hoje ninguém recebe. |  |
| A.10.30 | A1245 limites de alerta só em localStorage | PARCIAL | SettingsPage.tsx:47-64,130 (toast + localStorage); nada em supabase/ | Persistir no banco e fazer alertas lerem. |  |
| A.10.32 | A0705 canal WhatsApp na UI sem envio | PARCIAL | TPMNotificationSettings.tsx tem toggle/número; tpm-notifications trata como provider_not_configured | Provedor real ou esconder o toggle. |  |
| A.10.33 | A0693 testes de notificação | PARCIAL | existem useNotifications.test, useTPMNotifications.test, webpushEncrypt.test, emailDelivery.test; zero teste de InAppNotificationWatcher/SmartAlertsWatcher/BIAlertsWatcher | Testar os watchers e o Web Push no front. |  |
| A.10.34 | A0715 componentes/funções de notificação mortos | PARCIAL | NotificationCard e AlertSummaryStats não existem mais; seguem sem consumidor: PushNotificationManager, useNotificationPreferences, useFeedback; security-alert e send-email-report sem chamador | Remover ou ligar o que sobrou. | #500 parcial |
| A.10.37 | A0616 cron-alert-email sem chave | PARCIAL | cron.md job 39 ativo; opt-out implementado; sem RESEND_API_KEY | Dono: secret RESEND_API_KEY. |  |
| A.10.38 | A0713 badge x Central de Notificações | PARCIAL | useNotifications.ts:118-138 unreadCount só de push_notifications | Contar as 3 outras fontes no sino. |  |
| A.10.39 | A1197 send-loss-risk-alert notified fabricado | PARCIAL | send-loss-risk-alert:210-212 corrigido (success:false); :215 notified: subscriberEmails.length ignora sentCount; :185 resend.dev | Reportar sentCount real e remetente. |  |
| A.10.40 | A1196 send-tpm-email só mentia menos | PARCIAL | send-tpm-email:143 resend.dev; sem secret | Secret + domínio. |  |
| A.10.43 | A1211 send-email-report sem chamador/erro ignorado | PARCIAL | erro do insert agora conferido (upsert, :374-394); continua sem chamador e sem RESEND_API_KEY | Agendar/remover e ter chave. |  |
| A.10.46 | Etapa 286 contagem e 'marcar todas' | PARCIAL | markAllAsRead cobre push+manutenção+previsões (useNotifications.ts:~175-210); unreadCount :118-138 só push | Contador do sino somar as mesmas fontes. |  |
| A.10.51 | A0043 tabela de preferências x tipo TS | PARCIAL | user_notification_settings 11 colunas; types/index.ts:20-32 ainda descreve quiet_hours/categories inexistentes | Alinhar tipo ao banco ou criar colunas. |  |
| A.10.57 | A0573 push/e-mail de turno e ranking | PARCIAL | VAPID existe; sem cron de ranking/turno; calculate-rankings só em useGamification.ts | Agendar e disparar push/e-mail. | #500 parcial |
| A.10.58 | A0709 teste de push com sucesso falso | PARCIAL | caminho sem VAPID corrigido; useWebPushNotifications.ts:188-203 toast.success sem checar sent (0 inscrições dá 'enviada') | Checar sent>0 no teste. |  |
| A.10.59 | A1355 push do sistema e gate de broadcast | PARCIAL | new-device-alert:289-304 envia push real; gate conflitante persiste (ver 17) | Unificar gate; dispatcher geral. |  |
| A.10.61 | A1149 URL /seguranca | PARCIAL | sw.js:174 e new-device-alert:285 ainda '/seguranca'; /security restrita a coordinator/manager (AppRoutes:261) | Trocar para /security. |  |
| A.10.62 | A1225 realtime com tabelas faltando | PARCIAL | realtime.md lista 26 tabelas incl. password_reset_requests; migration 20261130092000 | — — rebaixado na verificação: Levar para a main a migration 20261203140000_publicar_password_reset_requests.sql. |  |
| A.10.63 | A0691 password_reset_requests fora da realtime | PARCIAL | realtime.md: tabela publicada (ver 14) | — — rebaixado na verificação: Trazer a migration para a main e restringir o hook a event:'INSERT'. |  |
| A.10.65 | A1350 realtime sem fallback | PARCIAL | useRealtimeChannel sem polling/retry; error_logs/query_telemetry não publicadas | Fallback se o canal cair (opcional). |  |
| A.10.66 | A0683 cron-alert-email | PARCIAL | job 39 ativo; sem RESEND_API_KEY | Secret. |  |
| A.10.68 | A1140 triggers TPM/risco sem e-mail | PARCIAL | triggers integrados (trigger_send_tpm_email, notify_loss_risk); sem secret | Secret. |  |
| A.10.69 | A0585 e-mail novo dispositivo | PARCIAL | new-device-alert:51,251,272 trata ausência; sem secret | Secret. |  |
| A.10.71 | A0632 RESEND_API_KEY em 6 funções | PARCIAL | idem | Secret. |  |
| A.10.72 | A0700 send-loss-risk-alert | PARCIAL | trigger on_tpm_execution_alert -> notify_loss_risk; sem secret | Secret. |  |
| A.10.73 | A0702 cron-alert-email | PARCIAL | idem A0683 | Secret. |  |
| A.10.74 | A0703 send-tpm-email | PARCIAL | trigger on_maintenance_alert_insert integrado; sem secret | Secret. |  |
| A.10.75 | A0039 domínio próprio e webhook de bounce | PARCIAL | emailDelivery.ts só classifica envio; from resend.dev nas 6; sem webhook de bounce | Domínio e webhook Resend. |  |
| A.10.78 | A0499 trigger de risco de perda sem e-mail | PARCIAL | trigger ativo; sem RESEND_API_KEY/WEBHOOK_API_KEY nos secrets | Secrets. |  |
| A.10.80 | A0498 send-tpm-email | PARCIAL | requireCronSecret ok; sem secret | Secret. |  |
| A.10.82 | A1070 limites do Settings sem consumidor | PARCIAL | só bottleneckRiskMinutes lido fora; demais campos só em SettingsPage/SettingsAlertsTab | Fazer Kanban/alertas lerem os limites. |  |
| A.10.84 | A0974 TPM teste e cron | PARCIAL | useTPMNotifications.ts:207-224 status provider_not_configured; sem cron de tpm-notifications; sem secret | Cron + secret. | #500 parcial |
| A.10.85 | A0711 tpm-notifications sem agendador | PARCIAL | cron.md sem job tpm-notifications; fila reprocessa falhas (e953178c) | Criar cron. | #500 parcial |
| A.10.86 | A0497 tpm-notifications sem caller | PARCIAL | produtor existe (tr_parameter_alert_notification); sem cron/secret; fila 0 linhas | Cron + secret. | #500 parcial |
| A.10.89 | A1039 VAPID hardcoded | PARCIAL | mesma chave nos 2 arquivos; secrets VAPID existem; sem VITE_VAPID_PUBLIC_KEY | Mover para env. |  |
| A.10.90 | A1354 VAPID hardcoded / 0 inscrições | PARCIAL | idem; push_subscriptions 0 | Idem. |  |
| A.10.91 | A1136 fallback VAPID no front | PARCIAL | usePushSubscription.ts:21,41 | Idem. |  |
| A.10.92 | A0308 declarar VITE_VAPID_PUBLIC_KEY | PARCIAL | usePushSubscription.ts:41,193 ('modo simulado'); .env.example sem VAPID | Declarar variável e tirar fallback. |  |
| A.10.93 | A0707 VAPID hardcoded | PARCIAL | vercel-deploy.md:65 diz variável não existe | Idem. |  |
| A.10.94 | A0041 dois hooks de Web Push | PARCIAL | usePushSubscription e useWebPushNotifications ainda divergentes; toast 'modo simulado' | Unificar hooks. |  |
| A.10.95 | A0698 prompt sem subscribe real + chave fixa | PARCIAL | PushNotificationPrompt.tsx:69; VAPID fixa no front | Subscribe real. |  |
| A.10.15 | F-008 Web Push nunca verificado em produção | NÃO VERIFICÁVEL | stats.md push_subscriptions 0 linhas; chave pública fixa no front (useWebPushNotifications.ts:15) | Precisa de dispositivo real inscrito + envio com 201 do push service. |  |
| A.10.18 | F-011 push com inscrição real e envio em massa | NÃO VERIFICÁVEL | stats.md push_subscriptions 0 linhas | Alguém aceitar notificação em dispositivo real e disparar teste. |  |
| A.10.28 | A0637 webhook de alertas VITE_ALERT_WEBHOOK_URL | NÃO VERIFICÁVEL | logger.ts:392 lê a variável; .env.example:40 vazio; valor no Vercel não visível | Dono: conferir/preencher no painel Vercel. |  |
| A.10.88 | Duas chaves VAPID no cliente x secret | NÃO VERIFICÁVEL | mesma string em useWebPushNotifications.ts:15 e usePushSubscription.ts:21; valor do secret oculto | Dono/painel: comparar chave pública. |  |

### A.11 — IA: assistente técnico e previsões — 56 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.11.15 | A0628 AuditAIAdvisor fixo | COM FALHA (verificação: confirmado) | AuditAIAdvisor.tsx:7-32 quatro insights hardcoded, usado em AuditTrailPage:193 | Dados reais ou selo de demonstração. — ajuste: Nenhuma PR toca AuditAIAdvisor.tsx nem AuditTrailPage.tsx. |  |
| A.11.17 | A0728 Diagnostic Mode | COM FALHA (verificação: confirmado) | ChatArea.tsx:49,329-332 só troca estilo/texto | Dar comportamento ou remover. — ajuste: pr500/pr489/pr498 reescrevem ChatArea.tsx (~180 linhas: exportação de PDF, diagnosticParameters), mas diagnosticMode continua só visual: pr500/pr489 ChatArea.tsx:50, :382 e :463-466. |  |
| A.11.19 | A0729 CPU 4% / LAT 12ms / ELITE | COM FALHA (verificação: confirmado) | ChatArea.tsx:124-129 literais | Remover ou medir. — ajuste: pr489/pr498/pr500 só trocam 'ELITE 10/10' por 'ELITE' (ainda literal). 'CPU: 4%' e 'LAT: 12ms' continuam literais (pr500/pr489 ChatArea.tsx:247-248). |  |
| A.11.26 | A1200 ml-predictions fallback com marca de IA | COM FALHA (verificação: confirmado) | ml-predictions:208 confidence 60 e :245 model_version 'v1.0-lovable-ai' também no fallback | Marcar fallback; secret. — ajuste: Gravar model_version própria no fallback (ex.: 'heuristic-fallback') e uma confidence que reflita a heurística. Tratar o !ok da IA também com fallback, ou registrar o erro. As três PRs só sobem @supabase/supabase-js de 2.119.0 para 2.120.0 (linha 1). |  |
| A.11.28 | A0730 'Exportar SPC' fictício | COM FALHA (verificação: confirmado) | TechnicalAssistantPage.tsx:174-181 toast.info 'gerado' sem gerar | Gerar de verdade ou remover. — ajuste: Remover o botão ou gerar o PDF de verdade (as PRs criam 'Gerar PDF Técnico' em ChatArea com jsPDF, mas não mexem neste botão falso). |  |
| A.11.29 | A0723 FileAnalyzer não lê arquivo | COM FALHA (verificação: confirmado) | FileAnalyzer.tsx:9-11 repassa File; ChatArea só escreve o nome | Enviar conteúdo à IA ou remover. — ajuste: Ler o arquivo (texto/base64 ou upload ao storage) e enviá-lo à edge technical-assistant, ou remover o anexo. |  |
| A.11.35 | A1313 'Versão' fixa | COM FALHA (verificação: confirmado) | MLPredictionsDashboard.tsx:301 texto fixo | Ler da previsão. — ajuste: Exibir o model_version da previsão carregada, ou remover a linha. |  |
| A.11.42 | A0722 alerta '800 mm/s' fixo | COM FALHA (verificação: confirmado) | ChatMessage.tsx:85-91 | Limites reais por máquina. — ajuste: Extrair o parâmetro e o valor da resposta e comparar com limites reais por máquina, ou remover o alerta. |  |
| A.11.43 | A1288 idem | COM FALHA (verificação: confirmado) | idem | Idem. — ajuste: Igual ao A.11.42. |  |
| A.11.45 | SSE perde fragmentos | COM FALHA (verificação: confirmado) | TechnicalAssistantPage.tsx:99-100,119 sem buffer | Acumular resto de linha. — ajuste: Guardar num buffer o último pedaço sem '\n' e prefixá-lo ao próximo chunk. Tratar '[DONE]' saindo do laço externo. |  |
| A.11.46 | A1062 idem | COM FALHA (verificação: confirmado) | idem | Idem. — ajuste: Igual ao A.11.45. |  |
| A.11.47 | A0731 'Status: Online'/'Sincronizado com SPC' | COM FALHA (verificação: confirmado) | TechnicalAssistantPage.tsx:163-166 estático | Remover ou ligar. — ajuste: Remover, ou ligar a um health check real da edge technical-assistant. |  |
| A.11.48 | A1287 System Online/CPU/LAT | COM FALHA (verificação: confirmado) | ChatArea.tsx:127-129 | Idem. — ajuste: Remover as métricas falsas ou medir a latência real da chamada SSE. |  |
| A.11.55 | A0718 SSE página x widget | COM FALHA (verificação: confirmado) | página sem buffer; widget TechnicalAssistant.tsx:78-103 com buffer | Corrigir a página. — ajuste: Nenhuma PR toca TechnicalAssistantPage.tsx. pr500/489/498 mexem em ChatArea/ChatMessage/diagnosticParameters, mas não no streamChat da página. |  |
| A.11.56 | A1248 telemetria Math.random | COM FALHA (verificação: ajustado) | TechnicalTelemetryPanel.tsx:15-34; 'Visualizar Logs' sem onClick | Dados reais ou remover. — ajuste: Versão correta: os gráficos e KPIs do painel continuam 100% gerados por Math.random; a parte 'Visualizar Logs sem onClick' já está resolvida na main (o botão é link para /admin/telemetria). |  |
| A.11.57 | A1153 telemetria demonstração | COM FALHA (verificação: confirmado) | rotulada 'DADOS SIMULADOS' (:48-51) mas exibida por padrão | Idem. — ajuste: Nenhuma PR toca TechnicalTelemetryPanel.tsx nem TechnicalAssistantPage.tsx. |  |
| A.11.59 | A1266 telemetria 12ms/4 active | COM FALHA (verificação: confirmado) | TechnicalTelemetryPanel idem | Idem. — ajuste: Nenhuma PR toca o arquivo. |  |
| A.11.61 | A0732 telemetria 100% sintética | COM FALHA (verificação: confirmado) | idem | Idem. — ajuste: Nenhuma PR toca o arquivo. |  |
| A.11.62 | A1305 telemetria sem selo | COM FALHA (verificação: ajustado) | idem (agora há selo, ainda fabricada) | Idem. — ajuste: A falha 'sem selo' está resolvida. O que sobra é a mesma falha de A.11.57/61: os dados continuam simulados e aparecem por padrão. Este item é duplicado deles. |  |
| A.11.1 | Destino do assistente técnico (LOVABLE_API_KEY) | PENDENTE | technical-assistant/index.ts:506-509 throw; Secrets sem LOVABLE_API_KEY | Dono: chave/provedor ou desligar /assistant. |  |
| A.11.5 | Menções viram deep links | PENDENTE | ChatMessage.tsx:72 components sem link; bloco '800 mm/s' :85 | Renderizar job/máquina como link. |  |
| A.11.12 | A0755 sem RAG | PENDENTE | customKnowledge nunca enviado (grep src = 0) | Busca em documentos reais. |  |
| A.11.13 | A0758 base de documentos desconectada | PENDENTE | idem | Idem. |  |
| A.11.32 | A1002 LOVABLE_API_KEY | PENDENTE | idem | Secret. |  |
| A.11.37 | A0989 ml-predictions sem chave | PENDENTE | ml-predictions:22 | Secret. |  |
| A.11.38 | A0446 ml-predictions aborta | PENDENTE | idem | Secret. |  |
| A.11.39 | A0447 gateway inatingível | PENDENTE | idem | Secret. |  |
| A.11.41 | A0449 prediction_history nunca gravada | PENDENTE | nenhum insert em supabase/functions/src; stats.md:101 0 linhas | Gravar acurácia. |  |
| A.11.50 | A0716 toda pergunta falha | PENDENTE | sem LOVABLE_API_KEY | Secret. |  |
| A.11.52 | A0754 sem chave | PENDENTE | idem | Secret. |  |
| A.11.53 | A0757 sem chave | PENDENTE | idem | Secret. |  |
| A.11.22 | A0720 ParameterTable morto | INICIADO (verificação: confirmado) | só TechnicalArtifacts.tsx e ParameterTable.test.tsx | Usar ou remover. — ajuste: pr500 dá ação ao botão de copiar linha dentro do ParameterTable (TechnicalArtifacts.tsx, diff :128-141) e cria extrairParametros (diagnosticParameters.ts), usado no ChatMessage. Mesmo assim, nenhum código de produção importa ParameterTable em pr500, pr489 ou pr498 (git grep só acha a definição), então o componente segue morto. |  |
| A.11.49 | A0717 customKnowledge nunca enviado | INICIADO (verificação: confirmado) | backend aceita (index.ts); front 0 | Alimentar. — ajuste: Nenhuma PR toca o tema: pr500/pr489/pr498 só mudam a versão do supabase-js e o `if (import.meta.main)` em technical-assistant/index.ts; git grep customKnowledge em src nas 3 PRs = 0. |  |
| A.11.4 | ml-predictions desativa antes de inserir | PARCIAL | ml-predictions:228-262 insere antes e desativa depois; erro do update de desativação não conferido | Checar erro da desativação (ou RPC transacional). |  |
| A.11.6 | INT-07 sem rate limit | PARCIAL | idem item 3 | — — rebaixado na verificação: Antes de montar o body, fazer messages = messages.filter(m => m && ['user','assistant'].includes(m.role)). |  |
| A.11.7 | Cartões 'IA' inventados | PARCIAL | grep Ricardo Silva/Expresso Veloz só em testes | — — rebaixado na verificação: No OEEDashboard, escolher o Studio de menor OEE (ou omitir a frase) e ler a meta de kpi_thresholds.oee_target. Retirar o rótulo 'Studio Intelligence 10/10'. |  |
| A.11.8 | A0771 rota /assistant inoperante | PARCIAL | rota integrada; sem LOVABLE_API_KEY | Secret. |  |
| A.11.9 | A0733 TechnicalAssistant sem persistência | PARCIAL | components/assistant/TechnicalAssistant.tsx estado local; sem secret | Persistir conversas e chave. |  |
| A.11.11 | A0756 conhecimento hardcoded | PARCIAL | techniqueKnowledge fixo no arquivo da função | Fonte editável no banco. |  |
| A.11.14 | A0759 casca de chat | PARCIAL | TechnicalAssistant.tsx sem fonte dinâmica | Idem. |  |
| A.11.18 | A0727 👍/👎 só local | PARCIAL | ChatMessage.tsx:21,115-121 useState sem gravação | Tabela de feedback. |  |
| A.11.23 | A0766 parser SSE duplicado | PARCIAL | TechnicalAssistantPage.tsx:95-120 e TechnicalAssistant.tsx:56-98 | Unificar. |  |
| A.11.24 | A1370 LOVABLE_API_KEY ausente | PARCIAL | ml-predictions:22; technical-assistant:509; prediction_history e machine_predictions 0 linhas (stats.md:101,117) | Secret. |  |
| A.11.25 | A1201 assistente dá 500 | PARCIAL | idem | Secret. |  |
| A.11.27 | Etapa 37 schema de messages | PARCIAL | validação de tamanho; sem allowlist de role/tipo (index.ts:~476-515) | Filtrar role em user/assistant. |  |
| A.11.30 | A0630 RateLimiter/CircuitBreaker/retry | PARCIAL | rateLimiter só em PublicTrackingPage (GlobalSearch removido #472); circuitBreaker e retryWithBackoff sem chamador | Ligar ou remover. |  |
| A.11.31 | A0634 LOVABLE_API_KEY | PARCIAL | idem | Secret. |  |
| A.11.33 | A0765 mermaid nunca pedido | PARCIAL | grep mermaid na função = 0 | Instruir no prompt. |  |
| A.11.34 | A0045 ml-predictions fallback 50 / sem sanitização | PARCIAL | ml-predictions:241,245; technical-assistant sem requireRole | Sanitizar/limitar. |  |
| A.11.36 | A0448 fallback confidence 60 | PARCIAL | ml-predictions:208,245 | Diferenciar. |  |
| A.11.40 | A0767 órfãos assistente | PARCIAL | BiometricSecurity removido; ParameterTable e VoiceFeedbackButton sem consumidor; technical_sheet_audit_logs só em types.ts | Remover ou usar. |  |
| A.11.44 | A0760 idem | PARCIAL | idem | Idem. |  |
| A.11.51 | A0719 mermaid | PARCIAL | idem A0765 | Idem. |  |
| A.11.54 | A1304 botão flutuante 'Beta' falha | PARCIAL | MainLayout monta AssistantButton; sem chave | Secret ou esconder. |  |
| A.11.58 | A1263 VirtualSensor/AutonomousEventLog | PARCIAL | AutonomousEventLog:63-65 DemoDataBadge + 'LIVE'; VirtualSensorPanel sem selo | Selo no sensor virtual; tirar LIVE. |  |
| A.11.60 | A1269 AutonomousEventLog | PARCIAL | idem A1263 | Idem. |  |

### A.12 — Base de conhecimento e documentos — 18 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.12.1 | Editar materiais e dicas da ficha | PENDENTE | useTechnicalSheetMutations.ts: materiais/dicas só insert (:157,:199) e delete (:182,:222); update só de passos (:123) | Mutation de update + edição inline |  |
| A.12.2 | A0749 approve/rejectDocument sem consumidor | PENDENTE | useDocuments.ts:209,234; grep em src/**/*.tsx: 0 | Botões Aprovar/Rejeitar para coordenador |  |
| A.12.5 | A0750 versionamento sem UI | PENDENTE | useDocuments.ts:129,295; sem consumidor em componentes | Aba Versões + 'Nova versão' |  |
| A.12.6 | A0761 aprovação/versão = código morto | PENDENTE | idem | idem |  |
| A.12.8 | A0542 approve/reject sem UI | PENDENTE | idem A.12.2 | idem |  |
| A.12.10 | A0543 createVersion/useDocumentVersions sem UI | PENDENTE | idem A.12.5 | idem |  |
| A.12.17 | A0741 technical_sheet_audit_logs sem leitor | PENDENTE | grep fora de types.ts: 0 | Tela de histórico ou descartar |  |
| A.12.18 | A0861 audit_logs/versions só por trigger | PENDENTE | idem | idem |  |
| A.12.19 | A1165 useDocumentVersions sem consumidor | PENDENTE | useDocuments.ts:129,295 | idem A.12.5 |  |
| A.12.3 | A0738 progresso do checklist só em useState | PARCIAL | TechnicalSheetViewer.tsx:36 | Persistir em banco |  |
| A.12.4 | A0739 consumables nunca exibido | PARCIAL | grep consumables em TechnicalSheetViewer/Tab: 0 | Mostrar no viewer |  |
| A.12.9 | A0541 URL expira / erro / órfão no delete | PARCIAL | URL e link morto resolvidos (A.12.7); useDocuments.ts:262-268 delete só da linha, sem storage.remove | Apagar objeto do bucket no delete |  |
| A.12.11 | A0748 excluir documento não apaga objeto | PARCIAL | useDocuments.ts:262-268 | idem A.12.9 |  |
| A.12.12 | A0740 referência visual só URL digitada | PARCIAL | EditorBasicInfo.tsx:449 input texto; sem storage em components/knowledge | Upload de imagem |  |
| A.12.13 | A0744 versão da ficha não incrementa | PARCIAL | EditorBasicInfo.tsx:114 disabled; TechnicalSheetEditor.tsx payload sem version | Bump de versão ao salvar |  |
| A.12.14 | A0743 sem UI p/ status da ficha | PARCIAL | só KnowledgeStatusBadge leitura; sem update de status | Seletor draft/published |  |
| A.12.15 | A1336 increment_sheet_view_count exposto a anon | PARCIAL | useRegisterSheetView.ts:21 chama a RPC (integrado); migration 20261129230000 só GRANT authenticated, não revoga anon; lints.md:129 ainda aponta anon | REVOKE anon (DDL, dono) |  |
| A.12.16 | A0745 edição restrita a coordinator | PARCIAL | TechnicalKnowledgeBase.tsx:96, DocumentsList.tsx:44 `role === 'coordinator'`; /knowledge sem allowedRoles; RLS de technical_documents permite manager | Alinhar manager/admin (decisão do dono) |  |

### A.13 — Integrações: Bitrix24, ERP e webhooks — 75 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.13.22 | A0360 sync grava 'cancelled' sem cancel_reason | COM FALHA (verificação: confirmado) | grep cancel_reason em bitrix24-sync = 0; index.ts:451-452 LOSE/APOLOGY→cancelled; trigger trg_validate_job_cancel_reason ativo (SNAP triggers.md); agora o erro aparece no histórico (A.13.5), mas a OS cancelada no Bitrix não entra | Gravar cancel_reason padrão ('Cancelado no Bitrix24') no jobData; UI de cancelamento já ok (PR #297) — ajuste: pr489/pr498 só fazem o bump do supabase-js em bitrix24-sync; pr500 adiciona paginação (pagination.ts) mas não cancel_reason (git grep cancel_reason em bitrix24-sync nas 3 PRs = 0). Pela memória do usuário (nota project_bitrix24_saida.md, 2026-11-28), o dono disse que o Bitrix24 vai sair do ecossistema e que não se deve investir em hardening dele. A correção ainda é viável (cancel_reason padrão nos 4 caminhos), mas a decisão é do dono. |  |
| A.13.51 | A1246 IntegrationHub com dados fixos | COM FALHA (verificação: confirmado) | IntegrationHub.tsx:28-42 ERP 'connected' + lastSync=new Date(); Switch sem onCheckedChange; 'Em breve' em :155,:169 | Ler status real (erp_api_keys ativas, histórico de sync) ou tirar o card — ajuste: Nenhuma PR toca IntegrationHub.tsx. Detalhe a acrescentar: o card do Bitrix24 também é fixo ('Desconectado'), não só o do ERP. |  |
| A.13.52 | A1300 Configurações > Integrações estática | COM FALHA (verificação: ajustado) | Idem A.13.51; SettingsPage.tsx:117,127 | Idem — ajuste: Duplicado de A.13.51: a aba Configurações > Integrações só renderiza o IntegrationHub estático. As linhas corretas são SettingsPage.tsx:123 e :133. |  |
| A.13.86 | A1364 IntegrationHub/Backup com status fixo | COM FALHA (verificação: confirmado) | IntegrationHub.tsx:38-44; SettingsBackupTab.tsx:31-33 array fixo | Status real — ajuste: Nenhuma PR aberta (pr500/pr489/pr498) toca IntegrationHub.tsx nem SettingsBackupTab.tsx. Observação: o card 'Email (Resend)' = 'Configurar' por acaso bate com a realidade (não há secret RESEND_* em edge-functions.md). A memória do usuário diz que o Bitrix24 vai sair do ecossistema; não vale investir em status real dele. |  |
| A.13.1 | Destino da integração Bitrix24 (sem segredos) | PENDENTE | SNAP edge-functions.md Secrets: 12 nomes, nenhum BITRIX24_*; AppRoutes.tsx:259 rota e sidebarNavConfig.ts:120 item 'Bitrix24' ainda ativos | Dono decidir manter (criar credenciais) ou desativar (tirar rota/menu/chamada). Memória do dono diz que Bitrix sai, sem registro no repo |  |
| A.13.6 | Paginação de crm.deal.list | PENDENTE | index.ts:601-604 chamada sem start; :607 ignora result.next | Laço start/next com teto e comparação com o total da API | #500 resolve |
| A.13.8 | RESTRICTIVE em bitrix24_oauth_tokens | PENDENTE | SNAP policies.md:23 ainda PERMISSIVE | DDL em produção, exige aprovação do dono (e Bitrix pode sair) |  |
| A.13.9 | RESTRICTIVE em bitrix24_oauth_states | PENDENTE | SNAP policies.md:22 ainda PERMISSIVE | Idem |  |
| A.13.10 | Bitrix24/Integrações: Voltar padrão e links externos | PENDENTE | IntegrationHub.tsx:60-62 botão manual '← Voltar para Integrações'; sem target=_blank/aria | Trocar por BackButton/Link e sinalizar links externos |  |
| A.13.17 | pullFromBitrix ignora paginação | PENDENTE | Igual A.13.6 (index.ts:601-607) | Igual A.13.6 | #500 resolve |
| A.13.19 | A0282 doc ARCHITECTURE lista tabelas do bridge inventadas | PENDENTE | docs/ARCHITECTURE.md:128-135 ainda lista job_status_audit, machine_event_audit, production_losses (fora da ALLOWED_TABLES, policy.ts) | Reescrever a seção com ALLOWED_TABLES/ALLOWED_RPCS reais e regra "escrita só admin" |  |
| A.13.20 | A1265 sem editar mapeamento Bitrix | PENDENTE | index.ts:1301 availableActions sem edit/update-mapping; Bitrix24ConfigPage só save/delete | Ação de edição (se Bitrix for mantido) |  |
| A.13.23 | A0419 pull Bitrix→jobs sem secrets | PENDENTE | SNAP secrets sem BITRIX24_*; cron.md sem bitrix24-sync | Dono: credenciais ou desativar |  |
| A.13.24 | A1362 sem editar mapeamento (UI) | PENDENTE | Bitrix24ConfigPage.tsx:83,91 só save/delete | Igual A.13.20 |  |
| A.13.26 | A1000 secrets BITRIX24_* ausentes | PENDENTE | SNAP edge-functions.md Secrets (12 nomes) | Dono (ver A.13.1) |  |
| A.13.28 | A1361 secrets ausentes, oauth_tokens 0 linhas | PENDENTE | SNAP stats.md bitrix24_oauth_tokens 0; secrets sem BITRIX24_* | Dono |  |
| A.13.30 | A0327 estado mutável de módulo (needsReauthorization, mappingCache) | PENDENTE | index.ts:99, :337 `let` de módulo | Mover para escopo de request/tabela |  |
| A.13.34 | A0030 contratos Zod sem .strict e sem check OpenAPI | PENDENTE | contracts.ts: 1 `.strict()`; sem script/CI que compare openapi | .strict nos demais schemas; check CI do OpenAPI |  |
| A.13.37 | A0280 sem hook useDataBridge/chamador do external-db-bridge | PENDENTE | grep src: só src/test/externalDbBridge*.test.ts; docs/ARCHITECTURE.md:7-35 ainda descreve o hook | Implementar o fluxo ou apagar o diagrama; decidir se a EF segue |  |
| A.13.38 | A0868 external-db-bridge órfã | PENDENTE | EF ACTIVE 355 (SNAP); sem chamador em src/; REGISTRY.md:43 'órfã' | Dono decidir manter/remover |  |
| A.13.42 | A1204 image-optimizer stub 501 | PENDENTE | EF image-optimizer ACTIVE 340 (SNAP), index.ts só 501, config.toml:80, sem chamador | Dono: remover ou implementar |  |
| A.13.48 | Etapa 49 v1/v2 em erp-api e webhook-handler | PENDENTE | erp-api/index.ts:82 só version "1.0.0" estático; nenhum roteamento por versão | Roteamento por versão |  |
| A.13.61 | A0347 openapi diz verify_jwt=true para bitrix24-sync | PENDENTE | openapi-edge-functions.yaml:197,213 inalterado | Corrigir texto e security |  |
| A.13.62 | A0348 openapi do external-db-bridge sem security/400/403 | PENDENTE | openapi-edge-functions.yaml:241-244 só 200 | Documentar security e erros |  |
| A.13.63 | A0350 openapi sem security em send-email-report/security-alert | PENDENTE | openapi-edge-functions.yaml:275-282 | Documentar security |  |
| A.13.64 | A0346 openapi: 'verify_jwt=true em todas exceto csp-report' | PENDENTE | openapi-edge-functions.yaml:22 inalterado; SNAP: bitrix24-sync também 'não' | Citar bitrix24-sync |  |
| A.13.66 | webhook-handler: schemas órfãos em validation.ts | PENDENTE | validation.ts:3-19 webhookPayloadSchema/bitrix24DataSchema/stripeDataSchema; grep fora do arquivo vazio | Remover ou usar |  |
| A.13.67 | bitrix24-sync responde 200 em erro | PENDENTE | index.ts:1126,1145,1168,1176,1195,1251,1281,1301 `result={error}` com Response final sem status | Status 4xx/5xx por ramo |  |
| A.13.68 | bitrix24-sync sem Zod por ação | PENDENTE | grep zod em bitrix24-sync = 0; index.ts:1124-1130 desestruturação crua | Schema por ação |  |
| A.13.69 | bitrix24-sync sem Zod do payload do webhook | PENDENTE | handleBitrixWebhook index.ts:735-745 usa payload.data?.FIELDS?.ID sem validar | Schema do payload |  |
| A.13.70 | erp-api: JSON inválido vira 500 | PENDENTE | erp-api/index.ts:225,279,328 `await req.json()` sem catch; catch geral só trata código pg 22/23 (:155-170) | Responder 400 |  |
| A.13.71 | erp-api: limites de tamanho nos schemas | PENDENTE | _shared/contracts.ts: único `.max(` é external_ref (:44) | .max() nos campos de texto |  |
| A.13.72 | erp-api: validar status/date/UUID | PENDENTE | erp-api/index.ts:177-205 status/date/jobId crus (limit/offset já têm clamp) | Validar enum, data e UUID |  |
| A.13.73 | erp-api: GET /jobs/:id inexistente deve ser 404 | PENDENTE | erp-api/index.ts:185 `.single()`; vira 500 | maybeSingle + 404 |  |
| A.13.74 | erp-api: import morto ERPListResponseSchema | PENDENTE | erp-api/index.ts:6 | Remover import |  |
| A.13.75 | external-db-bridge: Zod no lugar da validação manual | PENDENTE | policy.ts:58-90 validateBridgeRequest manual; sem zod | Schema Zod |  |
| A.13.76 | external-db-bridge: allowlist de colunas em match() | PENDENTE | index.ts:149,156 `.match(params?.match as any)` | Validar chaves contra colunas da tabela |  |
| A.13.77 | external-db-bridge: limit/offset e teto de data[] | PENDENTE | index.ts:133-134 `params.limit/offset` sem clamp; insert/upsert sem teto | Clamp e teto |  |
| A.13.78 | A0231 README das EFs sem exceção bitrix24-sync | PENDENTE | supabase/functions/README.md:3-6,37 inalterado | Corrigir texto |  |
| A.13.79 | README linhas 3-5 afirma verify_jwt=true exceto csp-report | PENDENTE | Idem | Idem |  |
| A.13.88 | A1297 Stripe stub | PENDENTE | webhook-handler/index.ts:193-204 'not yet implemented'; sem WEBHOOK_SECRET_* no SNAP | Dono: implementar ou tirar cenário do simulador |  |
| A.13.89 | A1298 TWILIO_* citado e sem uso | PENDENTE | .env.example:17-18 e docs/agentes/vercel-deploy.md:61 citam TWILIO_*; código 0 | Tirar menção ou implementar |  |
| A.13.2 | Autenticação x-api-key do erp-api | PARCIAL | SNAP erp_api_keys: sem expires_at/scopes; policy agora 'Managers and admins can manage API keys' (authenticated, manager/admin; migration 20261130000100); 0 linhas (stats.md); tela ErpApiKeysPanel (PR #431) | Falta expires_at/scopes, registrar verificação 200/401 com chave válida/inválida e decisão do dono sobre haver ERP consumidor |  |
| A.13.3 | bitrix24-sync atualiza só status na OS existente | PARCIAL | bitrix24-sync/index.ts:647-650 e :755-766 só gravam status/updated_at; erro agora conferido (commit 4ef7a5a7) | Reaproveitar jobData completo no update (campo a campo que o dono aceitar) — só se Bitrix for mantido | #500 resolve |
| A.13.11 | Linha de base: integração inoperante (webhook-handler logged_only, sem segredos) | PARCIAL | webhook-handler/index.ts:175,187,199 'logged_only'; SNAP secrets sem BITRIX24_*; /simulation agora no menu (sidebarNavConfig.ts:96) | Dono fornecer segredos ou desativar; webhook-handler remover/redirecionar |  |
| A.13.12 | EDG-06 update só propaga status e ignora erro | PARCIAL | Erro agora conferido (index.ts:647-650, :755-766); update segue só status | Idem A.13.3 | #500 resolve |
| A.13.13 | INT-01 e-mail/Bitrix24/assistente desligados, registrando 'enviado' | PARCIAL | tpm-notifications grava provider_not_configured (migration 20261129234500); cron-alert-email decidirRegistroAlerta; VAPID_* agora no SNAP; sem RESEND_API_KEY/LOVABLE_API_KEY/BITRIX24_* | Dono: criar RESEND_API_KEY, LOVABLE_API_KEY, APP_URL (e BITRIX24_* se mantiver) |  |
| A.13.21 | A1126 refresh de token só on-demand, sem cron | PARCIAL | SNAP cron.md sem bitrix; secrets ausentes; refresh em index.ts:60-65 | Depende do dono/Bitrix: credenciais e (se mantiver) cron de refresh |  |
| A.13.25 | A0036 refresh sem lock, segredo compartilhado, sem anti-loop | PARCIAL | Rate limit entrou (A.13.16); refresh sem single-flight (index.ts:60-65); webhook ainda por segredo compartilhado | Single-flight no refresh, anti-loop na escrita (se Bitrix ficar) |  |
| A.13.27 | A1312 webhook-handler logged_only + IntegrationHub hardcoded | PARCIAL | webhook-handler/index.ts:175,187,199; IntegrationHub.tsx:28-42 array fixo (Bitrix 'disconnected', ERP 'connected' com lastSync=new Date()) | Status real em IntegrationHub; decidir webhook-handler |  |
| A.13.29 | A0192 comparação de segredo não timing-safe | PARCIAL | Webhook agora tempo constante (bitrixWebhookAuth.ts timingSafeEqual); HMAC do state OAuth segue `sig !== expectedHex` (index.ts:213) | Trocar a comparação do state OAuth |  |
| A.13.31 | A1202 webhook com dois segredos; push silencioso | PARCIAL | Duplo segredo resolvido (A.13.14); jobsService.ts:290-297 syncToBitrix24 fire-and-forget; secrets ausentes | Dono: segredos; decidir push |  |
| A.13.32 | Integração Bitrix24 verify_jwt=false sem segredos e sem rate limit | PARCIAL | Rate limit entrou (PR #462); config.toml:34-45 documenta verify_jwt=false; secrets ausentes; sem decisão registrada | Decisão do dono (reativar ou desativar) |  |
| A.13.33 | A0165 sem timing-safe, idempotência, retry | PARCIAL | Timing-safe feito no webhook (bitrixWebhookAuth.ts); idempotência de reentrega/retry/teste com payload real ausentes | Idempotência e observabilidade de falha (se Bitrix ficar) | #500 parcial |
| A.13.39 | A1220 6 EFs sem _shared/auth | PARCIAL | Ainda inline auth.getUser: bitrix24-sync, calculate-inventory-intelligence, check-login-lockout, erp-api, security-alert, send-push-notification (0 imports _shared/auth); papéis divergentes em send-push-notification | Migrar para _shared/auth |  |
| A.13.40 | A0322 EFs sem chamador/agendamento | PARCIAL | SNAP cron.md: cron-alert-email(39), health-monitor(40), metrics-collector(41) ativos; backup-scheduler, cleanup-security-logs, security-alert, tpm-notifications, cron-cleanup sem cron | Agendar ou remover as 5 restantes | #500 parcial |
| A.13.41 | A0129 só 2 EFs com teste e CI não os roda | PARCIAL | ci.yml:222-239 passo 'Edge Function contract tests' roda supabase/functions/*/index.test.ts; só 4 EFs têm teste (auto-promote-jobs, technical-assistant, tpm-notifications, webhook-handler) | Testes para as demais EFs críticas | #500, 489, 498 parcial |
| A.13.43 | Etapa 296 — decisão do dono sobre a API do ERP | PARCIAL | 05-PROGRESSO.md:137 marca [x] e diz entregue pela PR #431; tabela existe e há tela de chaves; falta a resposta do dono sobre existir ERP consumidor (0 chaves) | Dono registrar a decisão |  |
| A.13.44 | A0035 erp-api sem versionamento/idempotência/escopos | PARCIAL | Tabela existe e RLS ok; config.toml verify_jwt=true; sem /v1, escopos, sandbox; POST /jobs idempotente por external_ref (erp-api/index.ts) | Versionar /v1, escopos/rotação de chave |  |
| A.13.49 | A1142 external-db-bridge sem chamador, escreve com service_role | PARCIAL | Endurecido: policy.ts ALLOWED_TABLES 13 tabelas (sem user_roles/audit_log), escrita só admin (index.ts:85-93), match não vazio, testes (PR #478); segue órfã e ACTIVE | Dono decidir manter/remover |  |
| A.13.50 | A1076 sem Idempotency-Key | PARCIAL | grep Idempotency-Key = 0; erp-api POST /jobs idempotente por external_ref; bitrix24-sync sem | Cabeçalho Idempotency-Key onde não há external_ref |  |
| A.13.60 | MasterAPIPage sem integração real / endpoints inventados | PARCIAL | Idem (ligada ao erp-api real, PR #431) | Nada — rebaixado na verificação: Remover os dois cards (MasterAPIPage.tsx:93-120) ou trocá-los por algo real, e corrigir o subtítulo 'padrão JSON:API' em :152. |  |
| A.13.80 | A0046 CircuitBreaker/retry sem consumidor; sem x-request-id/Retry-After | PARCIAL | Sem consumidor fora de src/test (barrel src/lib/index.ts removido); edgeFunctionFetch.ts sem x-request-id/Retry-After | Ligar ou remover; enviar x-request-id |  |
| A.13.82 | A1295 secrets ausentes (RESEND, LOVABLE, BITRIX24…) | PARCIAL | SNAP: VAPID_* presentes; RESEND/LOVABLE/BITRIX24/WEBHOOK_*/BACKUP ausentes | Dono criar os secrets |  |
| A.13.83 | A1033 secrets ausentes | PARCIAL | Idem | Idem |  |
| A.13.84 | A1177 *Service sem consumidor | PARCIAL | IntegrationsService, MaintenanceService, OperatorsService removidos (cb2429be); ReportsService e TraceabilityService seguem só exportados | Remover os 2 restantes |  |
| A.13.85 | A1156 simulador: rota inalcançável / webhook-handler stub | PARCIAL | /simulation agora no menu (sidebarNavConfig.ts:96); agregação por scenarioBaseId (simulation.ts:184); webhook-handler segue logged_only | Dono: destino do webhook-handler |  |
| A.13.87 | A0386 undo/rework do Kanban não sincroniza Bitrix | PARCIAL | KanbanBoard.tsx:188 (undo) e :233 (rework em lote) usam jobsService.update, não updateStatus | Usar updateStatus (se Bitrix ficar) |  |
| A.13.90 | A0230 comparação !== no bitrix24-sync | PARCIAL | Webhook corrigido (A.13.29); state OAuth index.ts:213 ainda `!==` | Idem A.13.29 |  |
| A.13.91 | A1367 webhook-handler só loga | PARCIAL | webhook-handler/index.ts:69,175-199; único chamador simulation.ts:117 | Idem A.13.85 |  |
| A.13.92 | A1203 webhook-handler 401 sem secrets e stubs | PARCIAL | index.ts:72,117,175-201; SNAP sem WEBHOOK_SECRET_* | Dono |  |
| A.13.93 | A0638 webhook-handler só chamado pelo simulador | PARCIAL | index.ts:23-34 rate limit; simulation.ts:117 | Idem |  |
| A.13.35 | A0377 ERP/Promo Design chama erp-api em produção? | NÃO VERIFICÁVEL | erp_api_keys 0 linhas (SNAP stats.md); sem chamador em src/ | Dono confirmar se há ERP externo consumindo; logs de invocação |  |
| A.13.36 | A0420 consumo externo real do erp-api | NÃO VERIFICÁVEL | Idem; EF erp-api ACTIVE 352 verify_jwt sim | Idem |  |
| A.13.47 | A1141 tráfego real do erp-api | NÃO VERIFICÁVEL | Idem A.13.36 | Dono/logs |  |

### A.14 — Relatórios e exportação — 29 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.14.32 | A1231 Report Builder com colunas inexistentes | COM FALHA (verificação: confirmado) | reportBuilder.ts:17 display_name, :19 start_time/end_time, :27 filtro start_time; snapshot profiles sem display_name, maintenance_records started_at/completed_at | Corrigir colunas (relatórios 'Equipe' e 'Manutenção' falham) — ajuste: Trocar display_name por full_name e start_time/end_time por started_at/completed_at, inclusive no filtro. As 3 PRs só passam userEmail no ReportBuilderPage. |  |
| A.14.2 | Relatório por e-mail agregado no banco | PENDENTE | send-email-report/index.ts:133-147 select de jobs sem limit, soma em memória; sem rpc | Função SQL agregadora (DDL, dono) | #500 resolve |
| A.14.5 | Templates de relatório e presets com gestão | PENDENTE | ReportBuilderPage.tsx:25 Trash2 sem uso, só select/insert em report_templates; useDashboardPresets.ts só insert/delete | Excluir/renomear template, atualizar preset |  |
| A.14.6 | Painel de navegação em docs/ por rotina | PENDENTE | docs/relatorios não existe; sem workflow | Criar relatório/rotina |  |
| A.14.7 | Relatório com link de volta ao recorte | PENDENTE | ReportBuilderPage.tsx sem useSearchParams/location | Guardar origem + 'Ver dados na tela' |  |
| A.14.8 | Impressão sem chrome de navegação | PENDENTE | só calendar-print.css tem @media print | @media print global |  |
| A.14.9 | send-email-report sobre jobs truncados | PENDENTE | index.ts:133-147 sem limit/range/aviso | Paginar e avisar truncamento | #500 resolve |
| A.14.12 | A0372 excel-export órfã | PENDENTE | grep 'excel-export' em src: 0; REGISTRY.md:42,98 'manter por ora'; ainda ACTIVE (edge-functions.md) | Decisão do dono: manter ou remover |  |
| A.14.13 | A1214 excel-export sem chamador e devolve CSV | PENDENTE | idem; index.ts devolve text/csv | idem |  |
| A.14.14 | A0752 excel-export sem chamador | PENDENTE | idem | idem |  |
| A.14.15 | A0654 send-email-report sem chamador/cron | PENDENTE | grep em src: 0 (só teste); cron.md só cron-alert-email | Ligar à UI/cron ou descontinuar |  |
| A.14.16 | A0648 excel-export sem chamador | PENDENTE | idem | idem |  |
| A.14.17 | A1359 excel-export e pdf-generator job/quality-report sem chamador | PENDENTE | pdf-generator só 'maintenance-report' (ExecutionDetailsModal.tsx:148); types job/quality sem caller | Remover tipos mortos ou usar |  |
| A.14.20 | A0467 excel-export órfã | PENDENTE | idem A.14.12 | idem |  |
| A.14.22 | A0427 downloadReport('excel') stub com toast de sucesso | PENDENTE | useOEE.ts:532-535 só logger.debug; OEEDashboard.tsx:213-216 toast.success incondicional | Gerar Excel de verdade ou tirar opção |  |
| A.14.24 | A0751 oeeExport.ts sem chamador | PENDENTE | src/lib/oeeExport.ts só em testes; OEEDashboard usa features/analytics/lib/oeeReportExport | Remover duplicata ou migrar |  |
| A.14.30 | A0454 Report Builder sem agendamento por e-mail | PENDENTE | ReportBuilderPage.tsx sem UI de agendar; send-email-report sem chamador | Tela de agendamento + cron |  |
| A.14.33 | A0625 ReportsService sem consumidor | PENDENTE | reportsService.ts sem importador | Remover ou usar |  |
| A.14.18 | Etapa 35 excel-export allowlist de colunas | PARCIAL | index.ts:9 allowlist de tabela, :75 COLUMN_RE só regex; sem allowlist por tabela | Allowlist de colunas + tipos de filtro |  |
| A.14.19 | Etapa 36 pdf-generator sem Zod / ecoa payload | PARCIAL | index.ts:71 allowlist sem Zod; :114,:119 JSON.stringify(data) em job/quality; maintenance sanitiza | Zod por tipo; parar de ecoar |  |
| A.14.21 | A0044 excel-export/image-optimizer órfãs; PDF 30 dias | PARCIAL | órfãs confirmadas; URL de 30 dias resolvida por caminho (A.6.13) | Decisão das 2 funções |  |
| A.14.23 | A1124 exports pesados no cliente | PARCIAL | 19 arquivos com exceljs/jspdf/html2canvas; excel-export sem chamador | Decisão arquitetural (mover ao servidor ou aceitar) |  |
| A.14.25 | A0763 excel-export/image-optimizer órfãs | PARCIAL | idem A.14.21 | idem |  |
| A.14.26 | A0313 pdf-generator devolve texto, não PDF | PARCIAL | pdf-generator/index.ts:14-17,98 text/plain; PDF real via jsPDF no modal | Corrigir doc ou gerar PDF no servidor |  |
| A.14.27 | A0468 idem | PARCIAL | idem | idem |  |
| A.14.28 | A1081 idem | PARCIAL | idem | idem |  |
| A.14.29 | pdf-generator text/plain | PARCIAL | idem | idem |  |
| A.14.31 | A1256 Automação SLA desabilitada; template sem excluir | PARCIAL | ReportSourcePanel.tsx:231,241 disabled fixo; report_templates sem update/delete | Implementar ou remover; gestão de templates |  |
| A.14.10 | A0209 cobertura ≥70% dos módulos de export | NÃO VERIFICÁVEL | testes existem; sem medição | Rodar cobertura |  |

### A.15 — Login, 2FA e sessão — 55 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.15.10 | F-002 — link do e-mail de reset cai fora de /reset-password | COM FALHA (verificação: confirmado) | approve-password-reset/index.ts:9 APP_URL default fastgravacoes.com.br; :132-145 descarta redirectUrl de outra origem; APP_URL não está nos secrets (edge-functions.md:42-54); sem commit desde 0292a5e | Definir APP_URL real ou validar redirect contra allow-list/tratar PASSWORD_RECOVERY; teste real em produção — ajuste: A pr500 (approve-password-reset/index.ts) troca para `APP_URL = ALLOWED_ORIGINS[0]`. Em _shared/cors.ts da pr500, DEFAULT_ORIGINS[0] = APP_URL \|\| 'https://fast-gravacoes-v2.vercel.app', e esse domínio está na uri_allow_list viva (auth.md:291). O link passa a cair em fast-gravacoes-v2.vercel.app/reset-password. Ainda falta teste real em produção. | #500, 489, 498 parcial |
| A.15.14 | AUT-01 — recuperação de senha/confirmação de e-mail não concluem | COM FALHA (verificação: ajustado) | auth.md:10,261 site_url errado; secrets sem APP_URL; authService.ts:30-34 já passa redirectTo (parcial, mas sem chamador) | Mesmo do A.15.1/A.15.10: site_url + APP_URL — ajuste: Versão correta: a recuperação de senha aprovada falha porque APP_URL não existe e o default fastgravacoes.com.br está fora da allow-list. site_url (alias juca1) não está comprovadamente errado, e a confirmação de e-mail não é usada (operadores nascem confirmados). A pr500 corrige o default da EF (resolve a recuperação) e adiciona [auth] site_url/additional_redirect_urls em supabase/config.toml. Nenhum workflow faz push de config de auth (grep 'config push' em .github/workflows vazio), então o site_url remoto não muda: parcial. | #500, 489, 498 parcial |
| A.15.15 | AUT-01 — domínio do e-mail protegido pela Vercel e APP_URL não responde | COM FALHA (verificação: ajustado) | auth.md:10,261; approve-password-reset/index.ts:9; edge-functions.md secrets sem APP_URL | Apontar site_url e APP_URL para domínio público real — ajuste: O defeito comprovado é o APP_URL sem secret, que cai em fastgravacoes.com.br. O site_url aponta para o domínio juca1 em vez de fast-gravacoes-v2.vercel.app (vercel-deploy.md:10). Não há evidência no repo de que o juca1 tenha proteção da Vercel. | #500, 489, 498 parcial |
| A.15.35 | A0606 — erro na tela de login não é registrado | COM FALHA (verificação: confirmado) | AuthErrorBoundary.tsx:35-46 insert com catch vazio; policies.md:70 error_logs INSERT exige auth.uid() IS NOT NULL (sessão anônima falha em silêncio) | Permitir/rotear log anônimo (RPC ou edge) para erros da tela de login | #500, 489, 498 parcial |
| A.15.2 | Impedir bloqueio de conta alheia via record_failure | PENDENTE | check-login-lockout/index.ts:436-460 record_failure sem JWT/prova de posse (record_success valida em :326-339); sem mudança desde 0292a5e | Exigir prova de tentativa real (hook de verificação de senha ou id de tentativa assinado); qualquer um ainda trava a conta de outro | #500 resolve |
| A.15.4 | Bloqueio de login no servidor (hook de verificação de senha) | PENDENTE | auth.md:138 hook_password_verification_attempt_enabled=false; authService.ts:80-85 ainda fail-open | Dono aprovar e habilitar o hook; testar em projeto descartável; atualizar dossiês F-004/005/006 | #500 parcial |
| A.15.6 | Mínimo de senha maior e captcha | PENDENTE | auth.md:236 password_min_length=6; :249 captcha false; :251 secret null | Dono aprovar mínimo 10-12 e fornecer chave hCaptcha; aplicar no Auth e no cliente |  |
| A.15.7 | Stepper e h1 no MfaEnrollmentPage | PENDENTE | src/pages/MfaEnrollmentPage.tsx:13-20 sem Stepper/h1 (CardTitle=h3) e <main> aninhado; src/components/ui/stepper.tsx nem existe mais; arquivo sem commits desde 0292a5e | Criar/adotar stepper, h1 e e2e de voltar etapa mantendo o QR |  |
| A.15.11 | F-002 — e-mail de reset depende do SMTP padrão | PENDENTE | auth.md:285 smtp_host null; :239 rate_limit_email_sent=2; :141 hook_send_email false | Dono configurar SMTP próprio (ou Send Email Hook) e validar envio real a operador comum |  |
| A.15.12 | F-002 — AuthService.resetPassword sem chamador | PENDENTE | authService.ts:30-35 definido; grep AuthService.resetPassword fora de testes vazio; AuthPage.tsx:167 insere em password_reset_requests direto | Remover o método (ou religar); correção da etapa 006 segue sem efeito |  |
| A.15.13 | Etapa 255 — verificar em produção o acesso pós-onda de segurança | PENDENTE | docs/qa/05-PROGRESSO.md:135 '[ ] 255', sem seção de evidência | Executar e registrar a verificação em produção |  |
| A.15.16 | AUT-02 — sem SMTP próprio, 2 e-mails/h, textos em inglês | PENDENTE | auth.md:239 rate_limit_email_sent=2; :284-288 smtp null; :161,188 mailer_subjects em inglês | Dono: SMTP (custo) + traduzir templates |  |
| A.15.17 | AUT-03 — cadastro público só bloqueado no app (1) | PENDENTE | auth.md:29 disable_signup=false; AuthProvider.tsx:466-467 só erro cosmético | Ligar disable_signup no Auth (dono); create-operator já usa admin.createUser |  |
| A.15.18 | AUT-03 — /auth/v1/signup aceito direto pelo GoTrue (2) | PENDENTE | auth.md:29 disable_signup=false (idêntico ao A.15.17) | Idem A.15.17 |  |
| A.15.19 | Admin sem policy de escrita em jobs/role_permissions no banco | PENDENTE | jobs.md policies só coordinator/manager/operator; app_private.has_role (snapshot functions/app_private/has_role__*.sql) compara papel exato; front trata admin como bypass (ProtectedRoute.tsx:169-171) | Dar policy ao admin (ou mapear admin→papel/has_permission) — decisão do dono + DDL | #500 resolve |
| A.15.20 | Lockout/IP/geo só no cliente, burlável via /auth/v1/token | PENDENTE | auth.md:135-140 hooks false; authService.ts:80,85 fail-open em erro/exceção (429 já tratado fail-closed :67-77) | Hook password_verification_attempt (dono) e só então fail-closed | #500 parcial |
| A.15.22 | Cadastro público continua habilitado (disable_signup false) | PENDENTE | auth.md:29; handle_new_user (snapshot functions/public/handle_new_user__*.sql) dá role 'operator' automático | Desligar signup e revisar handle_new_user (decisão do dono) |  |
| A.15.23 | Guarda anti-flood do reset não existe em produção | PENDENTE | indexes.md/tables/public/password_reset_requests.md: só idx_email/reviewed_by/status/pkey, sem triggers; migration 20260719210000 (índice único parcial) consta como aplicada em migrations.md:191 mas o índice NÃO existe no snapshot (drift); AuthPage.tsx:176 depende do erro 23505 | Recriar o índice único parcial por migration nova (DDL → dono) e investigar por que o aplicado sumiu | #500 resolve |
| A.15.25 | check-login-lockout record_failure sem prova de posse | PENDENTE | check-login-lockout/index.ts:442-460; sem commit desde 0292a5e (duplicata de A.15.2) | Idem A.15.2 | #500 resolve |
| A.15.29 | A0187 — runbook de recuperação de admin com MFA | PENDENTE | docs/runbooks inexistente; RUNBOOK.md sem 'mfa/aal2' (grep 0); db-admin.yml só trata E2E_EMAIL | Escrever runbook de recuperação de admin sem fator |  |
| A.15.31 | A0589 — AuthService.resetPassword/getUser sem chamador | PENDENTE | authService.ts:30,45; só authService.test.ts os usa; AuthPage.tsx:154-196 não chama | Remover ou religar |  |
| A.15.37 | Etapa 297 — teste do fluxo de recuperação de senha | PENDENTE | grep forgot/recover/reset/esqueci em tests/e2e/*.ts: 0; sem verificação de site_url em CI | Criar e2e de recuperação e checagem de site_url | #500, 489, 498 parcial |
| A.15.42 | A1084 — handleGoogleLogin sem checagem prévia | PENDENTE | AuthPage.tsx:152 sem checkLockout/checkDevice | Idem A.15.41 |  |
| A.15.55 | A1047 — useSessionManager.tsx vazio | PENDENTE | arquivo de 2 linhas 'export {}' ainda existe; features/auth/index.ts:6 reexporta | Apagar arquivo e o export |  |
| A.15.56 | A1183 — useSessionManager vazio + lista de métricas | PENDENTE | idem; useCodeQualityMetrics.ts não existe mais no caminho citado (sem referência a 'useSessionManager' no src além do barrel) | Apagar arquivo e export do barrel |  |
| A.15.1 | site_url do Auth no host que serve o app | PARCIAL | auth.md:10,261 site_url ainda fast-gravacoes-v2-juca1.vercel.app; :291 uri_allow_list já tem host novo+previews; docs/agentes/banco.md sem registro de site_url | Dono definir endereço oficial e trocar site_url (painel/Management API); registrar em banco.md; provar com e-mail de reset real | #500, 489, 498 parcial |
| A.15.5 | Exigir senha de novo nas ações sensíveis | PARCIAL | requireReauth só em UserManagement.tsx:268/284/294 e MFASettings.tsx:42; useOperators.ts:82 (delete user_roles) e :131 (is_active) sem reauth | Ligar reauth em remover/desativar operador; não há tela de trocar senha/e-mail para ligar; prova no navegador não registrada |  |
| A.15.8 | Rascunho por usuário e limpeza no logout | PARCIAL | AuthProvider.tsx:57,62 só 'fg-new-job-draft:'; CommandPaletteAdvanced.tsx:49-50,78,83 command_recent/favorites globais; grep 'fg-draft' vazio | Prefixo comum fg-draft:, limpar/escopar command_recent e favorites por usuário, teste A→logout→B |  |
| A.15.9 | Sincronizar logout entre abas (tabSync) | PARCIAL | src/lib/tabSync.ts não existe; grep BroadcastChannel em src vazio; AuthProvider.tsx SIGNED_OUT limpa cache | tabSync + aviso 'Sessão encerrada em outra aba' + e2e com 2 contextos |  |
| A.15.21 | requireReauth morto e ResetPasswordPage aceita qualquer sessão | PARCIAL | requireReauth tem consumidores (UserManagement.tsx:51, MFASettings.tsx:24); ResetPasswordPage.tsx:59-61 'else if (session)' sem checar recovery; auth.md:255-256 flags false; página sem commit desde 0292a5e | Exigir recovery na página e ligar security_update_password_require_reauthentication/current_password (dono) |  |
| A.15.26 | A0071 — AAL2 nas funções elevadas | PARCIAL | requireElevatedAal2 só em create-operator e update-operator; approve-password-reset:39, excel-export:35, pdf-generator:44, ml-predictions:29, send-email-report:42, external-db-bridge:65 comentam 'sem AAL2' | Aplicar requireElevatedAal2 nas 6 funções restantes |  |
| A.15.27 | A0006 — AAL2 server-side e recuperação MFA | PARCIAL | mesmas 6 funções sem AAL2; RESTRICTIVE aal2 só em user_roles (policies.md:317-319); sem runbook/break-glass | AAL2 nas 6 funções + procedimento de recuperação de admin sem fator |  |
| A.15.28 | A1379 — AAL2 só em user_roles; delete de role silencioso | PARCIAL | policies.md aal2 só 3 linhas de user_roles; useOperators.ts:82-86 delete sem .select()/contagem (aal1 filtrado pela RLS não dá erro); user_mfa_settings 0 linhas (stats.md:84) | Checar linhas afetadas no delete; decidir AAL2 em mais tabelas |  |
| A.15.30 | A0110 — testes de auth (refresh concorrente, isolamento de cache) | PARCIAL | AuthProvider.test.tsx:210,298,339,375 lockout e :778 limpeza no logout; grep concurrent/race/simultaneous em src/features/auth/**/*.test.* vazio | Teste de refresh concorrente e de isolamento de cache entre usuários |  |
| A.15.32 | A0326 — validate-login-ip sem chamador | PARCIAL | grep fora da pasta da função: só README/REGISTRY e comentário em check-login-lockout:38; snapshot edge-functions.md ACTIVE; REGISTRY.md:59 'órfã' | Decidir: ligar ao login ou remover (função + secret inexistente) |  |
| A.15.33 | A0070 — migrar functions para authenticate() | PARCIAL | authenticate( em 11 index.ts de 33 funções; jsonOk/jsonError fora de _shared: 0 usos | Migrar as 22 restantes; adotar jsonOk/jsonError |  |
| A.15.34 | A0229 — functions com auth.getUser local | PARCIAL | getUser local ainda em auto-promote-jobs:35, bitrix24-sync:829/845, calculate-inventory-intelligence:34, check-login-lockout:332, erp-api:30, security-alert:33, send-push-notification:201; 11/33 importam _shared/auth | Trocar por _shared/auth nas 7 |  |
| A.15.36 | Etapa 106 — user_mfa_settings desatualizada | PARCIAL | useMFA.ts:129-145 unenroll/verifyEnrollment sem user_mfa_settings (window.prompt :136); upsert só em TwoFactorSetup.tsx:116,166; tabela com 0 linhas | Centralizar escrita em useMFA e trocar window.prompt por diálogo |  |
| A.15.38 | Etapa 39 — check-login-lockout: validação dupla/código morto | PARCIAL | parseOrError único (:115); ramo morto 'Invalid action' e catch 'Internal error' fail-open ainda em :581-594; mensagens em inglês | Remover ramo morto e traduzir mensagens |  |
| A.15.39 | A0034 — external-db-bridge órfã e sem AAL2 | PARCIAL | grep src: só src/test/externalDbBridge*.test.ts; index.ts:65 comenta AAL2 como futuro; REGISTRY.md:97 | Decidir ligar ou remover; aplicar AAL2 |  |
| A.15.40 | A0012 — geo-bloqueio ligado ao login | PARCIAL | check-login-lockout/index.ts:238-304 aplica geo; testes AuthProvider.test.tsx:234-269; validate-login-ip órfã; sem teste RLS negativo geo_blocking_* | Remover validate-login-ip e adicionar teste RLS negativo |  |
| A.15.41 | Google OAuth bypassa lockout/device-check | PARCIAL | AuthPage.tsx:152 handleGoogleLogin direto; AuthProvider.tsx:290-346 re-gate geo/IP só depois da sessão; checkDevice só em signIn (:422) | checkDevice no caminho OAuth; checar IP/geo antes da sessão |  |
| A.15.43 | A0587 — indicador de força de senha | PARCIAL | PasswordStrengthIndicator só em CreateOperatorModal.tsx:13 (cb2429be mexeu no arquivo); ResetPasswordPage.tsx:203 texto estático | Usar o indicador na ResetPasswordPage |  |
| A.15.44 | A1375 — checkLockout fail-open | PARCIAL | authService.ts:67-77 429 fail-closed; :79-85 demais erros {locked:false}; auth.md:138 hook false | Hook no servidor (dono); fail-closed no cliente depois | #500 parcial |
| A.15.45 | A0590 — login Google fora do pipeline de lockout/IP/geo | PARCIAL | AuthPage.tsx:152; lovable/index.ts:14-15 | Idem A.15.41 |  |
| A.15.48 | A0890 — AAL2 fora do RLS | PARCIAL | update-operator:41/create-operator:41 + archive_jobs/get_finished_jobs_for_evolution (20261128130000:91-97,479-480); RLS aal2 só user_roles (policies.md:317-319) | Decidir AAL2 nas demais escritas sensíveis |  |
| A.15.49 | A0149 — teste/rollback/runbook do AAL2 RESTRICTIVE | PARCIAL | 3 policies RESTRICTIVE user_roles (policies.md:317-319); sem teste aal1×aal2, sem runbook (docs/runbooks inexistente) | Teste negativo/positivo, ensaio de rollback, runbook |  |
| A.15.50 | A0575 — useMFA duplica TwoFactorSetup | PARCIAL | useMFA.ts sem user_mfa_settings; TwoFactorSetup.tsx:116,166 grava; consumidores de useMFA (MFASettings, MFAEnroll, SecurityOverviewCard, SecurityDashboard) | Unificar em um fluxo |  |
| A.15.51 | A1041 — unenroll deixa user_mfa_settings.totp_enabled stale | PARCIAL | useMFA.ts:129-145 challenge+verify ok mas sem gravar tabela; window.prompt | Gravar tabela e diálogo próprio |  |
| A.15.52 | useMFA.unenroll não grava user_mfa_settings | PARCIAL | useMFA.ts:129-145 (duplicata de A.15.51) | Idem A.15.51 |  |
| A.15.53 | A0088 — auth/segredo heterogêneo nas functions | PARCIAL | requireAal2 sem uso fora de _shared; 11/33 usam authenticate(); sem teste matriz papel×rota×edge×RLS | Matriz de testes e uniformizar auth |  |
| A.15.54 | A0877 — nenhuma tabela de negócio exige aal2 | PARCIAL | policies.md aal2 só nas 3 linhas de user_roles | Decisão do dono sobre AAL2 em tabelas críticas |  |
| A.15.57 | validate-login-ip aceitava IP do cliente (fix desconectado) | PARCIAL | código lê IP de header, mas função sem chamador, exige WEBHOOK_API_KEY/CRON_API_KEY inexistentes nos secrets (validate-login-ip/index.ts:49-60) e sempre devolve 401 | Ligar ao login ou remover |  |
| A.15.46 | A0591 — pacote @lovable.dev/cloud-auth-js | NÃO VERIFICÁVEL | src/integrations/lovable/index.ts:3 dependência externa hospedada | Dono confirmar o que o provedor externo aplica (MFA etc.) |  |
| A.15.47 | A0636 — integração Lovable Cloud Auth em produção | NÃO VERIFICÁVEL | lovable/index.ts:1-15 usado por AuthPage.tsx; configuração externa fora do repo/snapshot | Dono confirmar se está ativo |  |

### A.16 — Segurança: IP, geobloqueio, limite de tentativas e trilha de auditoria — 96 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.16.14 | F-006 — gate geo ignora o campo mode | COM FALHA (verificação: confirmado) | check-login-lockout/index.ts:248 seleciona mode mas :271-277 '!rule → geoBlocked=true' sempre (comporta-se como allowlist); sem commit desde 0292a5e | Usar mode (blocklist/allowlist) no país sem regra |  |
| A.16.68 | A1282 — AuditAIAdvisor com dados fixos | COM FALHA (verificação: confirmado) | AuditAIAdvisor.tsx:11 'Coordenador_01', :17 '5.000 logs', :70 'Chain Health: 100% Secure' literais; renderizado em AuditTrailPage.tsx:193 | Ligar a dados reais (verify_audit_chain) ou remover |  |
| A.16.1 | Desligar o cadastro público no backend | PENDENTE | auth.md:29 disable_signup=false | Dono confirmar e ligar; provar com 422 signup_disabled |  |
| A.16.2 | Pedido de reset via RPC controlada, sem INSERT anon | PENDENTE | policies.md:172 INSERT anon/authenticated WITH CHECK status='pending'; AuthPage.tsx:167 insert direto | RPC SECURITY DEFINER com limite por e-mail/24h e remover policy anon (DDL → dono) | #500 resolve |
| A.16.3 | Tirar do cliente a gravação das trilhas de segurança | PENDENTE | policies.md:76,100,203,205,218,293 INSERT 'Users can insert own log entries' ainda ativo (4 com user_id IS NULL); nenhuma migration nova | Migration removendo as 6 policies; gravação por servidor (DDL → dono) | #500 resolve |
| A.16.6 | Fechar escrita direta em security_events | PENDENTE | policies.md:218 INSERT authenticated; triggers.md:73 só limita severidade (20261129200000); ElectronicSignatureDialog.tsx:91, ReauthContext.tsx:142/165, useSecurityEvents.ts:62 inserem do navegador | Mover gravação ao servidor e remover policy (DDL → dono) | #500 resolve |
| A.16.7 | Fechar escrita direta em login_audit | PENDENTE | policies.md:100; único gravador servidor validate-login-ip/index.ts:155 (órfã); login_audit 0 linhas (stats.md:91) | Servidor gravar no login e restringir policy | #500 parcial |
| A.16.8 | Fechar escrita direta em geo_blocking_logs | PENDENTE | policies.md:76 ramo user_id IS NULL ainda presente; gravador servidor check-login-lockout:288-292 | Remover ramo/policy (DDL → dono) | #500 resolve |
| A.16.9 | Fechar escrita direta em rate_limit_logs | PENDENTE | policies.md:205 ('Users can insert own log entries' com user_id IS NULL); gravador servidor _shared/rateLimit.ts | Remover policy (DDL → dono) | #500 resolve |
| A.16.10 | Tornar RESTRICTIVE o bloqueio em login_lockouts | PENDENTE | policies.md:102 'Service role only' ALL PERMISSIVE USING false; 20261129233000 só cria RPCs list/release | Recriar como RESTRICTIVE (DDL → dono) | #500 resolve |
| A.16.16 | BD-12 — seis tabelas de log graváveis pelo cliente | PENDENTE | policies.md:76,100,203,205,218,293 inalterado (duplicata de A.16.3) | Idem A.16.3 | #500 parcial |
| A.16.17 | SEG-02 — fila de pedidos de reset pode ser inundada (1) | PENDENTE | policies.md:172; password_reset_requests.md sem índice único/trigger (migration 20260719210000 no repo, índice ausente no snapshot) | Índice único parcial + rate limit (DDL → dono) | #500 parcial |
| A.16.18 | SEG-02 — password_reset_requests com e-mail arbitrário (2) | PENDENTE | idem A.16.17 | Idem | #500 parcial |
| A.16.22 | Allowlist de IP inócua (validate-login-ip sem chamador) | PENDENTE | sem chamador; REGISTRY.md:59,101; lógica duplicada em check-login-lockout | Remover função e doc ou ligar |  |
| A.16.23 | A1102 — corrida na cadeia de hash do audit_log | PENDENTE | functions/public/audit_trigger_func__*.sql:44 SELECT hash ... LIMIT 1 sem advisory lock/FOR UPDATE; process_audit_log_hashing igual | Lock transacional no cálculo do hash (DDL → dono) |  |
| A.16.25 | A1206 — cleanup-security-logs sem cron/CRON_API_KEY | PENDENTE | cron.md: 10 jobs, nenhum chama a função; secrets sem CRON_API_KEY; blocked_ips.unblocked_at não roda | Agendar via pg_cron+secret ou mover lógica para purge_old_logs | #500 resolve |
| A.16.26 | A0344 — cleanup-security-logs sem agendamento | PENDENTE | idem A.16.25 | Idem | #500 resolve |
| A.16.27 | cleanup-security-logs nunca é acionada | PENDENTE | cron.md sem job; grep migrations 'cleanup-security-logs' vazio; REGISTRY.md afirma 'painel' | Idem | #500 resolve |
| A.16.28 | A1111 — CORS libera lovableproject.com | PENDENTE | _shared/cors.ts:20-24 DEFAULT_ORIGINS inclui xxroejpvloldkmqdydar.lovableproject.com (ref proibido); sem commit desde 0292a5e | Remover da lista (usar EXTRA_ALLOWED_ORIGINS) |  |
| A.16.29 | CORS: origem Lovable em DEFAULT_ORIGINS | PENDENTE | idem A.16.28 | Idem |  |
| A.16.30 | A0366 — retenção de blocked_ips sem cron | PENDENTE | cron.md job 7 só purge_old_logs; blocked_ips live=0 e ~20,7k mortas (stats.md:39) | Rodar limpeza via cron | #500 resolve |
| A.16.31 | A0369 — security-alert sem chamador/cron | PENDENTE | grep src: só queryKey SecurityAlertsPanel.tsx:39; cron.md job 39 chama cron-alert-email, não security-alert | Decidir: agendar/ligar ou remover | #500 parcial |
| A.16.39 | A0600 — cleanup-security-logs sem caller | PENDENTE | cron.md sem job (idem A.16.25) | Idem | #500 resolve |
| A.16.40 | A0653 — security-alert sem chamador/cron | PENDENTE | grep invoke vazio; cron.md sem job | Decisão: criar cron ou remover | #500 parcial |
| A.16.41 | A1210 — security-alert exige x-cron-secret que ninguém envia | PENDENTE | security-alert/index.ts requireCronSecret failClosed; sem chamador/webhook (webhooks.md vazio) | Idem | #500 parcial |
| A.16.42 | A0658 — validate-login-ip órfã | PENDENTE | REGISTRY.md:59,101; authService.ts só chama check-login-lockout | Decidir ligar ou remover |  |
| A.16.44 | A0599 — security-alert sem caller | PENDENTE | SecurityAlertsPanel.tsx lê new_device_alerts direto; sem invoke | Idem A.16.40 | #500 parcial |
| A.16.45 | A1358 — security-alert sem caller | PENDENTE | idem | Idem A.16.40 | #500 parcial |
| A.16.46 | A0646 — cleanup-security-logs sem job | PENDENTE | edge-functions.md ACTIVE; cron.md sem job | Idem A.16.25 | #500 resolve |
| A.16.47 | A0647 — cron-cleanup redundante e sem job | PENDENTE | supabase/functions/cron-cleanup existe; jobs 7 e 22 chamam as RPCs direto; sem chamador | Remover a function |  |
| A.16.48 | A1212 — validate-login-ip exige secret inexistente | PENDENTE | validate-login-ip/index.ts:49-60; secrets sem WEBHOOK_API_KEY/CRON_API_KEY | Remover ou configurar | #500 resolve |
| A.16.49 | A0593 — validate-login-ip sem caller/cron | PENDENTE | config.toml:119 só deploy; cron.md sem job | Idem |  |
| A.16.52 | A0376 — validate-login-ip sem ligação ao login | PENDENTE | authService.ts:57,92 só check-login-lockout | Idem A.16.42 |  |
| A.16.54 | Etapa 98 — origem de preview Lovable no CORS | PENDENTE | cors.ts:23 (idem A.16.28) | Idem |  |
| A.16.55 | Etapa 100 — rel=noopener nos 15 window.open | PENDENTE | 15 window.open em src (JobInstructionsTab:204, Bitrix24SyncPanel:47, QRLabelModal:21, KnowledgeSheetQRCode:28, TechnicalSheetTab:140, TechnicalSheetVisualReference:23/48, JobQRCode:52, LotLabelPrint:92, LotQRCode:26, PackagingThermalLabel:40, ToastWithUndo:246, BatchQRLabelModal:21, LogisticsPage:132/313); nenhum com noopener; helper openExternal inexistente | Criar helper openExternal com noopener,noreferrer |  |
| A.16.56 | Etapa 101 — sanitizar SVG do mermaid | PENDENTE | TechnicalArtifacts.tsx:66 dangerouslySetInnerHTML={{__html: svg}}; dompurify já está em package.json:107 mas não é usado ali | Passar o SVG pelo DOMPurify |  |
| A.16.57 | Etapa 102 — rate limit server-side no pedido de reset | PENDENTE | AuthPage.tsx:167 insert direto; policy anon ativa (policies.md:172) | Edge/RPC com rate limit e revogar INSERT anon | #500 parcial |
| A.16.58 | Etapa 103 — checar papel nas functions com service-role | PENDENTE | technical-assistant/index.ts:441 e new-device-alert:36 'sem role gate'; health-check sem authenticate/requireRole/cron (usa service role :49); bitrix24-sync papel só para config | Aplicar requireRole/cron secret nas 4 | #500 parcial |
| A.16.63 | Etapa 38 — csp-report: envelope canônico | PENDENTE | csp-report/index.ts:216-226 erros 400 sem campo details | Alinhar ao envelope mantendo 204 |  |
| A.16.64 | Etapa 84 — autoria nula em tabelas de configuração | PENDENTE | IPAllowlist.tsx:75 created_by: user?.id; useRateLimitLogs.ts:241; useOperatorGoals.ts:98; ReauthContext.tsx:142,165 inserts sem checar {error} | Guardar user antes do insert, tratar erro, avaliar NOT NULL |  |
| A.16.65 | A0875 — log_security_violation sem trigger | PENDENTE | functions.md lista a função; triggers.md: 0 gatilhos a usam | Anexar a trigger ou remover |  |
| A.16.67 | A1179 — useToggleCountryRule sem chamador | PENDENTE | useGeoBlocking.ts:237 só definição; GeoBlockingSettings usa add/remove | Ligar toggle na UI ou apagar |  |
| A.16.69 | A0166 — inventário/política de rotação de credenciais | PENDENTE | find docs -iname '*credenc*' vazio; docs/operacoes sem o documento | Criar docs/estado/credenciais-integracao.md (dono define cadência) |  |
| A.16.72 | A1131 — login_audit vazio | PENDENTE | idem; stats.md:91 login_audit 0 | Idem |  |
| A.16.75 | A0601 — logSecurityEvent sem chamador | PENDENTE | useSecurityEvents.ts:57 só definição; ReauthContext duplica insert | Usar ou remover |  |
| A.16.94 | A1219 — verifyWebhook/hmacSha256Hex/timingSafeEqual sem caller | PENDENTE | _shared/auth.ts:255,270,293 só usados em auth.test.ts; bitrix24-sync:213 e cronAuth.ts:49 comparam com !==/=== | Adotar helpers ou apagar |  |
| A.16.96 | A1180 — logSecurityEvent morto | PENDENTE | useSecurityEvents.ts:57; ReauthContext.tsx:142,165 inserem direto | Usar/remover |  |
| A.16.97 | A0202 — inventário de credenciais de integração | PENDENTE | find docs -iname '*credenc*' vazio | Criar documento (dono define cadência) |  |
| A.16.4 | Rate limit no webhook público do Bitrix | PARCIAL | PR #462 (40126fea): bitrix24-sync/index.ts:6 guardPublicRequest, :11 RATE_PER_IP_MAX=120, :907-912; _shared/publicRateGuard.ts. Obs. (memória do dono, 2026-11-28): Bitrix24 sairá do ecossistema | — — rebaixado na verificação: Falta consertar o job 'Validate Supabase Target (dry-run)' do deploy.yml, reimplantar bitrix24-sync e confirmar a nova versão no snapshot ou num 429 real. Obs. da memória do dono (2026-11-28): o Bitrix24 vai sair do ecossistema e não se deve investir em hardening dele, então o dono pode preferir não priorizar isso. |  |
| A.16.11 | Paginação da trilha de auditoria e eventos de segurança | PARCIAL | AuditTrailPage.tsx:27 limit:100; useAuditTrail.ts:25 só .limit; SecurityEventsLog.tsx:76 useSecurityEvents(200); SecurityDashboard.tsx:50 (100); filtros existem | Carregar mais/cursor nas 3 telas |  |
| A.16.12 | F-004 — bloqueio de IP só vale no SPA | PARCIAL | auth.md:138; authService.ts:80-86 fail-open; check-login-lockout:123-151 aplica blocked_ips; policies.md:27-28 manager só vê | Enforcement servidor (hook); alinhar permissão de manager | #500 parcial |
| A.16.13 | F-005 — allowlist de IP só vale no SPA | PARCIAL | check-login-lockout/index.ts:39-56 ipv4ToInt/CIDR só IPv4, :173-239; auth.md:138 | Hook no servidor; suporte IPv6/CIDR | #500 parcial |
| A.16.15 | F-006 — geo-blocking só vale no SPA | PARCIAL | auth.md:138; authService.ts:80-86; check-login-lockout:245-310 | Enforcement servidor | #500 parcial |
| A.16.19 | SEG-03 — varredura de OS no rastreamento público | PARCIAL | PublicTrackingPage.tsx:64 trackingLimiter só de UI; get_public_tracking (20261128130000:374-436) GRANT anon sem throttle | Throttle server-side (edge com rate limit ou reserva atômica) | #500 resolve |
| A.16.20 | SEG-08 — rate limiter do cliente nunca usado | PARCIAL | só trackingLimiter em uso (PublicTrackingPage.tsx:64); GlobalSearch removido (#472); apiLimiter/searchLimiter/authLimiter sem consumidor (rateLimiter.ts:67-76) | Apagar exports mortos ou ligá-los | #500 parcial |
| A.16.21 | A0382 — csp-report: filtro de hosts não documentado no ADR | PARCIAL | csp-report/index.ts:230-262 filtro e buckets; docs/adr/0002-csp-report-publico.md: 0 menções a ALLOWED_HOSTS | Documentar no ADR |  |
| A.16.24 | A1380 — auditoria faltando em tabelas sensíveis | PARCIAL | triggers.md: user_roles tr_audit_role_changes só INSERT/UPDATE (:95); machines só UPDATE (:40); maintenance_records só UPDATE (:43-45); role_permissions/business_config/geo_blocking_rules só updated_at | Triggers de audit (DELETE/INSERT e tabelas de config) |  |
| A.16.32 | A1092 — CSP com 'unsafe-eval' | PARCIAL | vercel.json:49 script-src 'self' 'unsafe-eval'; Report-Only removido | Remover unsafe-eval (Mermaid) ou aceitar o risco por escrito |  |
| A.16.33 | A0153 — CSP unsafe-eval/unsafe-inline sem Report-Only | PARCIAL | vercel.json:49; cspSync.test.ts:66-72 proíbe Report-Only | Idem |  |
| A.16.34 | A0097 — unsafe-eval global por causa do Mermaid | PARCIAL | vercel.json:49; index.html:20,26; TechnicalArtifacts.tsx import dinâmico sem CSP por rota/cache | Idem |  |
| A.16.35 | A0055 — CSP e scanner de origens | PARCIAL | vercel.json:49; index.html:26; nenhum workflow csp/cors em .github/workflows | Remover unsafe-*; criar scanner |  |
| A.16.36 | A0007 — verificação automatizada de headers | PARCIAL | vercel.json:49; sem script/CI de headers | Idem |  |
| A.16.37 | CSP: 'unsafe-eval' em script-src | PARCIAL | vercel.json:48-49 | Idem |  |
| A.16.38 | A0072 — unsafe-eval/unsafe-inline na CSP | PARCIAL | vercel.json:48-49; Report-Only duplicado já removido | Idem |  |
| A.16.50 | A1221 — rate limit só em parte das functions | PARCIAL | hoje importam rateLimit/publicRateGuard: approve-password-reset, bitrix24-sync (#462), check-login-lockout, create-operator, csp-report, technical-assistant (07f8e962), update-operator (ab73646b), validate-login-ip, webhook-handler; sem: ml-predictions, excel-export, pdf-generator, external-db-bridge, erp-api, send-push-notification | Rate limit nas 6 restantes |  |
| A.16.51 | A1223 — validação de body só em parte das functions | PARCIAL | _shared/validat* importado por approve-password-reset, check-login-lockout, csp-report, ml-predictions, send-loss-risk-alert, send-tpm-email, update-operator, validate-login-ip (8 de 33) | Schemas nas demais (bitrix24-sync, create-operator, excel-export, pdf-generator, send-push-notification, new-device-alert, security-alert, technical-assistant, external-db-bridge) |  |
| A.16.59 | Etapa 104 — rate limit nas funções sensíveis sem | PARCIAL | technical-assistant (07f8e962, 30/h) e update-operator (ab73646b) já limitam; faltam excel-export, pdf-generator, ml-predictions, external-db-bridge, erp-api, send-push-notification | Rate limit nas 6 restantes |  |
| A.16.60 | Etapa 110 — reduzir log de dados sensíveis | PARCIAL | new-device-alert corrigido (loga só id); bitrix24-sync/index.ts:128 ainda console.error com responseText cru | Trocar por status/tamanho/requestId |  |
| A.16.61 | Etapa 33 — new-device-alert: Zod em deviceInfo | PARCIAL | new-device-alert/index.ts:55-62 só checa objeto e faz cast; identidade/IP vêm do JWT/headers (:66-71) | Schema Zod com .max()/regex |  |
| A.16.62 | Etapa 34 — security-alert: identidade forjada | PARCIAL | security-alert/index.ts: bloqueio por JWT/cron ok; sem actor_source e sem teto em details (:91) | actor_source + limite de tamanho | #500 parcial |
| A.16.66 | rate-limit-check e validate-login-ip órfãs | PARCIAL | rate-limit-check removida; validate-login-ip segue ACTIVE sem chamador | Decidir validate-login-ip |  |
| A.16.70 | A0608 — ipify no cliente com valor descartado | PARCIAL | useDeviceDetection.ts:89 fetch api.ipify.org ainda; new-device-alert:70-71 sobrescreve IP por x-forwarded-for | Remover a chamada externa inútil |  |
| A.16.71 | A0603 — LoginAuditLog sem produtor | PARCIAL | único INSERT em login_audit: validate-login-ip:155 (órfã); check-login-lockout não grava; login_audit 0 linhas (stats.md:91); tela LoginAuditLog.tsx lê | Gravar login_audit no fluxo real |  |
| A.16.73 | A1376 — allowlist ok, login_audit vazio | PARCIAL | allowlist enforçada em check-login-lockout:173-239; login_audit 0 | Gravar login_audit |  |
| A.16.74 | A0037 — lockout atômico e IP confiável | PARCIAL | check-login-lockout:14 forwardedFor.split(',')[0]; upserts/updates não atômicos (:477-564); sem commit desde 0292a5e | UPDATE...RETURNING/RPC atômica | #500 resolve |
| A.16.76 | A0001 — pós-mortem migrate-helper: rotação | PARCIAL | função removida (ls vazio); post-mortem:1 'ações manuais pendentes'; ENVIRONMENTS.md:35 aberto | Dono: rotação e auditoria de logs |  |
| A.16.77 | A0997 — new-device-alert: e-mail não sai | PARCIAL | edge-functions.md secrets: VAPID_* presentes, sem RESEND_API_KEY; new-device-alert:51,271-273 | Dono configurar RESEND_API_KEY |  |
| A.16.78 | Comparação de segredos em tempo constante | PARCIAL | bitrixWebhookAuth.ts:36-62 usa timingSafeEqual local (e3863452/45a4195f); _shared/cronAuth.ts:49 ainda '==='; bitrix24-sync:213 'sig !== expectedHex' | secretEquals compartilhado em cronAuth e HMAC do state |  |
| A.16.79 | A1378 — blocked_ips ok, rate_limit_settings sem efeito | PARCIAL | blocked_ips enforçado (check-login-lockout:123-151); nenhuma edge lê rate_limit_settings (grep vazio) | Ligar rate_limit_settings aos limites ou remover a UI |  |
| A.16.80 | A0597 — UI de rate_limit_settings sem enforcement | PARCIAL | useRateLimitLogs.ts:110-265 CRUD; grep rate_limit_settings em supabase/functions vazio | Idem |  |
| A.16.81 | A0596 — searchLimiter/authLimiter mortos | PARCIAL | só trackingLimiter em uso; GlobalSearch (apiLimiter) removido em #472; rateLimiter.ts:67-76 | Apagar exports mortos |  |
| A.16.82 | A0651 — new-device-alert persiste, e-mail não sai | PARCIAL | secrets sem RESEND_API_KEY; useDeviceDetection.ts:104 chama | Dono: RESEND_API_KEY |  |
| A.16.83 | A0685 — VAPID ok, e-mail de alerta sem Resend | PARCIAL | edge-functions.md:42-54 VAPID presentes, sem RESEND_API_KEY | Idem |  |
| A.16.84 | A1175 — libs src/lib sem consumidor | PARCIAL | rateLimiter: só trackingLimiter vivo; circuitBreaker/retryWithBackoff/validation sem chamadores (cb2429be limpou parte de lib/index.ts) | Remover ou usar |  |
| A.16.85 | A0574 — RESTRICTIVE AAL2 só em user_roles | PARCIAL | policies.md aal2 só user_roles; role_permissions/ip_allowlist/blocked_ips/geo_* só PERMISSIVE | Decisão do dono sobre AAL2 nessas tabelas |  |
| A.16.98 | A0075 — URL do projeto hardcoded no CSP | PARCIAL | vercel.json:49 report-uri com host *.supabase.co (1 ocorrência); migrations antigas imutáveis | Parametrizar report-uri |  |
| A.16.53 | ENVIRONMENTS.md: rotacionar service-role e senha do banco | NÃO VERIFICÁVEL | supabase/ENVIRONMENTS.md:35 checkbox '[ ]' aberto; ação de painel | Dono confirmar a rotação |  |
| A.16.86 | A1032 — rotação service-role/senha DB | NÃO VERIFICÁVEL | ação de painel; sem registro | Dono confirmar |  |
| A.16.87 | A0051 — rotacionar service-role e senha DB | NÃO VERIFICÁVEL | ENVIRONMENTS.md:35 '[ ]'; post-mortem pendente | Dono confirmar |  |
| A.16.88 | A0052 — pendências de segredos/CI | NÃO VERIFICÁVEL | resto já resolvido (contexto.yml roda; cron 13 ativo); só rotação | Dono confirmar rotação |  |
| A.16.89 | A0058 — migrate-helper removido; rotação pendente | NÃO VERIFICÁVEL | deploy.yml remove a função; ls vazio; só rotação em aberto | Dono confirmar rotação |  |
| A.16.90 | A0185 — rotação não registrada | NÃO VERIFICÁVEL | post-mortem:1,41-48 sem 'Rotação concluída' | Dono confirmar rotação e auditoria de logs |  |
| A.16.91 | A0355 — rotação e auditoria x-access-key | NÃO VERIFICÁVEL | post-mortem:42-56 itens abertos | Dono confirmar |  |
| A.16.92 | A0049 — rotação/auditoria de logs | NÃO VERIFICÁVEL | post-mortem:41-48; ENVIRONMENTS.md:35 | Dono confirmar |  |
| A.16.93 | A0186 — rotação BITRIX24_*/RESEND/Twilio | NÃO VERIFICÁVEL | sem registro em docs; segredos fora do repo (Bitrix sairá do ecossistema, memória do dono) | Dono confirmar/registrar |  |
| A.16.95 | A0151 — rotação service-role/senha DB | NÃO VERIFICÁVEL | ENVIRONMENTS.md:35 | Dono confirmar |  |

### A.17 — Administração: usuários, permissões e configurações — 40 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.17.10 | Excluir usuário mostra sucesso falso | COM FALHA (verificação: confirmado) | UserManagement.tsx:183-199 delete em profiles sem .select(); SNAP: nenhuma policy DELETE em profiles | Edge function admin de remoção ou conferir linhas afetadas — ajuste: Nenhuma PR aberta toca UserManagement.tsx nem cria EF de remoção (as EFs novas da pr500 são só auth-hooks-password-verification e tpm-notification-test). |  |
| A.17.29 | A1069 convite chama admin.inviteUserByEmail no navegador | COM FALHA (verificação: confirmado) | UserManagement.tsx:206-226 usa client publishable (API exige service_role); sem EF de convite | EF com service_role + erro real ao usuário — ajuste: Ajuste fino: o usuário não vê 'sucesso falso', vê um aviso genérico; o convite nunca é enviado. Nenhuma PR aberta trata isso. |  |
| A.17.30 | Convite com client publishable | COM FALHA (verificação: confirmado) | Idem | Idem — ajuste: Duplicata de A.17.29; consolidar. |  |
| A.17.32 | Etapa 105 convite que nunca funciona | COM FALHA (verificação: confirmado) | UserManagement.tsx:209; tipo AppRole local :33 sem 'admin' | EF de convite e AppRole canônico — ajuste: Nenhuma PR aberta toca UserManagement.tsx. |  |
| A.17.34 | Etapa 55 status de infraestrutura fixo | COM FALHA (verificação: confirmado) | SettingsGeneralTab.tsx:136,144 'Lovable Cloud/Conectado', 'Ativa e segura' | Status real (Supabase) — ajuste: Nenhuma PR aberta toca SettingsGeneralTab.tsx. |  |
| A.17.59 | A0927 cards de infraestrutura fixos | COM FALHA (verificação: confirmado) | SettingsGeneralTab.tsx:136,144 | Status real — ajuste: Duplicata de A.17.34. |  |
| A.17.60 | A1301 Settings Geral/Backup com texto fixo | COM FALHA (verificação: confirmado) | SettingsGeneralTab.tsx:136,144; SettingsBackupTab.tsx:31-33 | Status real — ajuste: Une A.17.34 e A.13.86 (parte Backup). Nenhuma PR aberta toca esses arquivos. |  |
| A.17.11 | AUT-05 'admin' desconhecido em parte do banco | PENDENTE | SNAP policies.md: jobs, audit_log, role_permissions, blocked_ips, ip_allowlist, rate_limit_settings sem 'admin'; app_private.has_role compara papel exato | DDL (aprovação do dono) ou has_role tratar admin como superset | #500 parcial |
| A.17.13 | A0621 ActivityLog sempre vazio | PENDENTE | Index.tsx:192 só lê entries; addEntry sem chamador (grep) | Alimentar o log ou remover o bloco |  |
| A.17.14 | A0985 ActivityLog sem produtor | PENDENTE | Idem | Idem |  |
| A.17.24 | A0827 src/schemas barrel e settingsSchema mortos | PENDENTE | src/schemas/index.ts e settingsSchema.ts existem; grep '@/schemas' fora = 0 | Apagar os 2 arquivos |  |
| A.17.26 | A0802 dois useFeatureFlags sem uso | PENDENTE | grep `useFeatureFlags(` fora das definições = 0; SNAP feature_flags 3 linhas | Ligar a alguma feature ou remover |  |
| A.17.33 | Etapa 109 rotas sem allowedRoles | PENDENTE | AppRoutes.tsx:196,205,230,247-255,258,266,270 (e /design-system :191) sem allowedRoles | Definir papéis (decisão do dono) |  |
| A.17.35 | A0975 FeatureFlagsProvider sem leitor | PENDENTE | AppProviders.tsx:78 monta; 0 consumidores | Idem A.17.26 |  |
| A.17.36 | A0619 useFeatureFlags (admin) sem consumidor | PENDENTE | Só barrel admin/index.ts | Idem |  |
| A.17.38 | A1299 dois sistemas de flags sem consumidor | PENDENTE | Idem | Idem |  |
| A.17.39 | A0620 provider montado sem uso | PENDENTE | Idem | Idem |  |
| A.17.40 | FeatureFlagsContext/useFeatureFlags sem consumidor | PENDENTE | Idem | Idem |  |
| A.17.42 | A0342 eliminação completa de usuário | PENDENTE | UserManagement.tsx:185 só apaga profiles; sem EF de ban/anonimização; update-operator só nome/telefone | EF service_role de eliminação (dono) |  |
| A.17.46 | create-operator: Zod com tipo e tamanho | PENDENTE | create-operator/index.ts:65-100 checagens manuais, sem typeof password, sem .max; erro do Auth → 400 (:111-117) | Zod + 502/409 |  |
| A.17.50 | A0842 UserPreferencesProvider sem leitor | PENDENTE | AppProviders.tsx:77 monta; grep useUserPreferences fora do contexto = 0 | Remover ou usar |  |
| A.17.51 | A0999 query_telemetry vazia | PENDENTE | SNAP stats.md query_telemetry 0 linhas; único escritor external-db-bridge (órfã) | Ligar escritor real ou tirar a leitura do painel |  |
| A.17.53 | A1182 RoleGate sem uso | PENDENTE | useRBAC.tsx:177-183 exportado; nenhum <RoleGate> | Remover ou usar |  |
| A.17.54 | A0577 RoleGate sem consumidor | PENDENTE | Idem | Idem |  |
| A.17.56 | A0624 useSavedFilters sem consumidor | PENDENTE | Só barrel admin/index.ts | Dono decidir |  |
| A.17.57 | A0803 settingsSchema só reexportado | PENDENTE | Idem A.17.24 | Apagar |  |
| A.17.61 | A0955 useDashboardSettings sem consumidor | PENDENTE | Só barrel | Dono decidir |  |
| A.17.62 | A0622 useVersionHistory sem consumidor | PENDENTE | Só barrel | Dono decidir |  |
| A.17.2 | Atualização Automática / Notificações Visuais sem efeito | PARCIAL | src/lib/queryConfig.ts:188-255 lê autoRefresh; lib/visualNotifications.ts + VisualToasters.tsx lêem notifications (commits b8eb670c, 0e35fe5c) | Nada — rebaixado na verificação: Fazer os refetchInterval explícitos respeitarem isAutoRefreshEnabled() (ex.: refetchInterval: () => isAutoRefreshEnabled() ? N : false) e decidir se o realtime também obedece, ou então mudar o texto do switch para 'Recarregar dados periodicamente'. Observação: com Notificações Visuais desligada, os toasts de erro também somem (VisualToasters.tsx:38). |  |
| A.17.3 | Tela de permissões reflete o que o sistema verifica (PR #256) | PARCIAL | useRBAC.tsx lê role_permissions sem filtrar is_granted (grep is_granted=0); escrita só coordinator (SNAP policies.md role_permissions) | Filtrar is_granted, teste de revogar→perde acesso, aprovação do dono |  |
| A.17.5 | Destino de hooks/componentes nunca integrados | PARCIAL | useDataImport usado em AuditDataImportTab.tsx (PR #459); useSPC.ts:350 grava spc_capability_history; seguem sem consumidor: useSavedFilters, useDashboardSettings, useVersionHistory, useProductionLot, useSearchLots | Dono decidir os 5 restantes |  |
| A.17.6 | Deep link sem permissão explica a negativa | PARCIAL | ProtectedRoute.tsx:16-54 toast 8s + redirect; sem tela 'Sem acesso'/'Pedir acesso' | Tela dedicada + e2e com operador |  |
| A.17.7 | F-007 tela de permissões quase não afeta autorização | PARCIAL | Só /energy usa requiredPermission (AppRoutes) e has_permission em 3 policies; demais rotas allowedRoles fixo; is_granted não filtrado no front | Ligar matriz às rotas/RLS ou reduzir a matriz |  |
| A.17.9 | F-016 editar perfil de outro usuário | PARCIAL | UserManagement.tsx:107-120 agora confere linhas afetadas e erra com mensagem (sem sucesso falso); SNAP policies.md: UPDATE de profiles só do próprio | Policy/RPC de staff (DDL) para editar perfil alheio; troca não atômica |  |
| A.17.37 | A0119 feature_flags do banco não ligadas ao runtime | PARCIAL | FeatureFlagsContext.tsx defaults fixos; hook do banco sem uso; SNAP feature_flags 3 linhas | Idem |  |
| A.17.41 | A0341 export por titular (LGPD) | PARCIAL | useDataExport.ts sem filtro por usuário (arquivo não mudou desde 0292a5e) | Export escopado por titular |  |
| A.17.43 | A0610 limiares de alerta só em localStorage | PARCIAL | SettingsPage.tsx:47-64 'alert-thresholds'/'entity-thresholds' em localStorage | Persistir no banco (DDL) |  |
| A.17.48 | A0609 preferências só em localStorage | PARCIAL | SettingsPage.tsx:22-38 app-settings-<uid> em localStorage | Persistir no banco |  |
| A.17.58 | A1351 secrets ausentes | PARCIAL | SNAP: VAPID_* ok; RESEND/LOVABLE/BITRIX24/WEBHOOK_*/BACKUP/CRON_API_KEY ausentes | Dono criar os secrets |  |
| A.17.8 | F-007 'verificado em produção' não cumprido | NÃO VERIFICÁVEL | Só testes unitários/CI registrados | Teste real: revogar energy:read e ver bloqueio (rota e RLS) em produção |  |

### A.18 — Navegação, acessibilidade e idioma — 259 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.18b.83 (A1311) | Chaves jobs.statusUpdated/viewDetailsAndManage ausentes | COM FALHA | ausentes nos 3 locales; RecentJobsTable.tsx:101 e JobDetailsModal.tsx:257 sem texto padrão → mostram chave crua | Adicionar as 2 chaves (pt/en/es). |  |
| A.18.5 | Varredura dos demais botões sem ação | PENDENTE | src/pages/InventoryPage.tsx:262 onClick toast.success("AI analisando...") + sugestão fixa :258; ExecutiveNorthStar.tsx:15 toast.info("Drill-down: OEE Global") | Ligar ou remover esses botões de enfeite e varrer os demais | #500 parcial |
| A.18.23 | Ícone do Voltar unificado em ArrowLeft | PENDENTE | BackButton.tsx:7,92 ainda ChevronLeft; PackagingKioskPage.tsx:3,59 ChevronLeft | Trocar por ArrowLeft nos dois e atualizar baseline visual |  |
| A.18.24 | Mapa de hierarquia de rotas src/lib/routeHierarchy.ts (parentOf/ROUTE_PARENT) | PENDENTE | ls src/lib/routeHierarchy.ts → inexistente; grep parentOf/ROUTE_PARENT vazio | Criar mapa de rota-pai + teste |  |
| A.18.25 | Hook único useBackNavigation | PENDENTE | ls src/hooks/use-back-navigation.ts → inexistente | Criar hook único de voltar |  |
| A.18.26 | Migrar os 5 pontos de saída para useBackNavigation | PENDENTE | sequência trackNavBack/sentinela/confirmIfDirty segue duplicada (BackButton.tsx:46-60, MainLayout.tsx:112-120, use-navigation-hotkeys.ts) | Depende do item 25 |  |
| A.18.27 | BackButton com destino de rota-pai | PENDENTE | BackButton.tsx:33 fallbackTo = "/"; use-smart-back.ts fallback "/" | Resolver destino pela rota-pai |  |
| A.18.29 | Voltar padronizado no KioskPage | PENDENTE | KioskPage.tsx:133 Button ghost sm opacity-50 com navigate("/operator") direto | Usar BackButton com variante kiosk (alvo ≥44px) |  |
| A.18.30 | Voltar nas rotas públicas /track e /install | PENDENTE | PublicTrackingPage.tsx e InstallAppPage.tsx sem Voltar/Link/navigate (grep vazio) | Adicionar Voltar em /track e link "Ir para o sistema" em /install |  |
| A.18.33 | Módulo único src/lib/routeLabels.ts | PENDENTE | ls src/lib/routeLabels.ts → inexistente; Breadcrumbs.tsx:37 e usePageTitle.ts:10 seguem com dicionários separados | Criar módulo único de rótulos + teste de cobertura |  |
| A.18.35 | PageHeader nas páginas de analytics (onda 1) | PENDENTE | grep -rln PageHeader src/pages src/features → só NewJobPage.tsx | Adotar PageHeader nas 8 páginas de analytics |  |
| A.18.36 | PageHeader nas páginas de operação (onda 2) | PENDENTE | idem: PageHeader só em NewJobPage.tsx | Adotar PageHeader nas 8 páginas de operação |  |
| A.18.37 | PageHeader nas páginas de time, inteligência e sistema (onda 3) | PENDENTE | idem: PageHeader só em NewJobPage.tsx | Adotar PageHeader nas 14 páginas e teste anti-h1 solto |  |
| A.18.39 | aria-current="page" na sidebar | PENDENTE | grep aria-current em sidebar/*.tsx (fora de teste) vazio; NavButton.tsx:51-53 só aria-label | Adicionar aria-current="page" no item ativo |  |
| A.18.40 | TopProgressBar ligado ao carregamento real | PENDENTE | TopProgressBar.tsx:14-18 ainda setTimeout fixo de 500ms por troca de rota | Ligar ao carregamento real (Suspense/queries) |  |
| A.18.43 | useDirtyForm em todos os formulários de criação/edição | PENDENTE | grep useDirtyForm( → só DirtyFormContext.tsx e NewJobPage.tsx | Ligar o guard nos demais formulários de criação/edição |  |
| A.18.44 | Hook useTabParam (?tab=) | PENDENTE | ls src/hooks/use-tab-param.ts → inexistente; 50 arquivos com <Tabs | Criar useTabParam |  |
| A.18.45 | ?tab= nas páginas de maior tráfego (onda 1) | PENDENTE | SettingsPage/BIDashboard/OEEDashboard/JobDetailsModal: useSearchParams = 0 | Usar ?tab= nas páginas de maior tráfego |  |
| A.18.46 | ?tab= nas páginas restantes (onda 2) | PENDENTE | useSearchParams só em use-modal-param.ts, InventoryPage, TechnicalKnowledgeBase, PublicTrackingPage, DailyCalendar | Estender ?tab= às demais abas |  |
| A.18.47 | Hook useFilterParams (filtros na URL) | PENDENTE | ls src/hooks/use-filter-params.ts → inexistente | Criar useFilterParams |  |
| A.18.48 | Filtros na URL em KanbanBoard e PendingQueue | PENDENTE | KanbanBoard.tsx:65-73 useState/localStorage; PendingQueue.tsx:54-59 useState | Mover filtros para a URL |  |
| A.18.50 | Paginação de tabela na URL (?page=/?per=) | PENDENTE | ScanHistory.tsx:50 useState(1) para página; sem ?page= | Paginação na URL |  |
| A.18.51 | ErrorBoundary por rota com Voltar e 'Tentar de novo' | PENDENTE | AppRoutes.tsx:120-150 ProtectedPage/PublicPage sem boundary; grep RouteErrorBoundary/errorElement vazio | Boundary por rota com Voltar e Tentar de novo |  |
| A.18.54 | Unificar os dois toasters em um | PENDENTE | VisualToasters.tsx:39-40 monta <Toaster/> e <Sonner/> juntos; use-toast ainda importado em 10 arquivos | Unificar em um só toaster |  |
| A.18.56 | MotionConfig global com reducedMotion='user' | PENDENTE | grep MotionConfig/reducedMotion em src e tests vazio | Adicionar MotionConfig reducedMotion="user" | #500 resolve |
| A.18.58 | Transição com View Transitions API, atrás de flag | PENDENTE | grep startViewTransition vazio; PageTransition.tsx segue framer-motion | View Transitions atrás de flag |  |
| A.18.59 | Gesto de avançar (swipe à esquerda): avaliar e decidir | PENDENTE | MainLayout.tsx:112-123 só onSwipeRight; sem registro de decisão | Decisão do dono sobre swipe-avançar |  |
| A.18.60 | Zona de borda para o swipe-back (conflito com drag do Kanban) | PENDENTE | MainLayout.tsx:112-123 swipe no <main> inteiro, threshold 80; use-swipe-gesture.tsx:61-67 sem zona de borda | Zona de borda no swipe-back (conflito com arrastar do Kanban) |  |
| A.18.61 | Indicador de swipe coerente com a decisão de borda e com rótulo do destino | PENDENTE | SwipeIndicator.tsx:13-28 instância própria e só ícone | Alinhar com a decisão de borda e mostrar destino |  |
| A.18.63 | Contraste de --muted-foreground | PENDENTE | index.css:60 --muted-foreground 20 10% 50% sobre fundo claro (inalterado) | Escurecer o cinza de texto secundário (contraste AA) |  |
| A.18.64 | Contraste de texto branco sobre --primary | PENDENTE | index.css:50-51 --primary 24 95% 53% + branco; accessibility.spec.ts:5-9 reconhece 2.74:1 | Ajustar cor/texto do botão primário |  |
| A.18.65 | Piso de fonte: eliminar text-[8px]/text-[9px] | PENDENTE | 4 ocorrências de text-[8px]/[9px] em navigation+layout (grep) | Piso de fonte nos menus |  |
| A.18.66 | Alvo de toque de 44px no size='icon' do Button | PENDENTE | button.tsx:121 icon h-10 w-10; ~162 usos de size="icon" | Alvo de toque 44px |  |
| A.18.67 | Foco visível padronizado nos controles de navegação | PENDENTE | AppSidebar.tsx:190,214,320 focus:ring-2; NavButton.tsx focus-visible; sem token focus-nav | Padronizar foco visível |  |
| A.18.68 | Rotular botões-ícone sem nome acessível (começando pelo kiosk) | PENDENTE | KioskMode.tsx:164,167 size="icon" sem aria-label | Rotular botões-ícone (kiosk primeiro) |  |
| A.18.69 | Cartões clicáveis acessíveis por teclado | PENDENTE | cursor-pointer sem teclado: OperatorView.tsx:164, OperatorReadyJobCard.tsx:23, OperatorProductionCard.tsx:27, ExecutiveNorthStar.tsx:15 | Tornar cartões clicáveis acessíveis por teclado |  |
| A.18.70 | Hierarquia de títulos consistente (h1/h2/h3) | PENDENTE | PageHeader em 1 página; axe só 4 rotas (accessibility.spec.ts:9) | Hierarquia de títulos + verificação heading-order |  |
| A.18.71 | Posição padronizada da ação primária (PageHeader actions) | PENDENTE | PageHeader em 1 página; sem documentação de ação primária | Padronizar posição da ação primária |  |
| A.18.76 | Posição e duração únicas para toasts | PENDENTE | sonner.tsx sem position/duration; ToastWithUndo.tsx:301 bottom-right | Posição e duração únicas |  |
| A.18.77 | Diferenciar link interno de ação (remover seta-texto) | PENDENTE | "← Voltar" em IntegrationHub.tsx:61, TechnicalKnowledgeBase.tsx:225, SystemOnboarding.tsx:203 | Trocar seta-texto por ícone |  |
| A.18.78 | Animação de entrada só no conteúdo, não na sidebar | PENDENTE | AppSidebar.tsx:225 StaggeredList sem initial={false} | Animar só o conteúdo, não a sidebar |  |
| A.18.80 | Skeleton no lugar de spinner (kiosk) | PENDENTE | KioskPage.tsx:124 spinner de página; PackagingKioskPage.tsx:70 Loader2 "Carregando fila…" | Skeleton no kiosk |  |
| A.18.82 | Carimbo 'Atualizado às HH:MM' nas telas de operação | PENDENTE | grep dataUpdatedAt / "Atualizado às" vazio | Carimbo de última atualização |  |
| A.18.83 | Badge de contagem com rótulo acessível no NavButton | PENDENTE | NavButton.tsx:61-66 spans do badge sem aria-hidden/rótulo | Rótulo acessível no badge |  |
| A.18.84 | Densidade via compactMode | PENDENTE | compactMode só em UserPreferencesContext.tsx:10,20 e settingsSchema.ts:9; sem consumidor | Ligar ou remover a preferência |  |
| A.18.85 | Unificar as 4 classes de ErrorBoundary | PENDENTE | 4 classes: ui/error-boundary.tsx:18, GlobalErrorBoundary.tsx:17, section-error-boundary.tsx:26, AuthErrorBoundary.tsx:16 | Unificar boundaries |  |
| A.18.88 | Ordem de DOM/tab coerente no cabeçalho global | PENDENTE | MainLayout.tsx:155,194 toolbar fixed antes do <header> :227 | Corrigir ordem de tab do cabeçalho |  |
| A.18.89 | lang dinâmico no <html> | PENDENTE | grep documentElement.lang/languageChanged vazio; html lang fixo | Atualizar lang ao trocar idioma |  |
| A.18.90 | Skip links fora do MainLayout | PENDENTE | SkipLinks só em MainLayout.tsx:132 (alvo #main-content existe via MainContent MainLayout.tsx:217); sem skip em auth/kiosk/públicas | Skip link nas telas fora do MainLayout |  |
| A.18.91 | Escape registrado sem ação | PENDENTE | KeyboardShortcuts.tsx:72 Escape com action: () => {} | Remover ou implementar |  |
| A.18.93 | Rótulo único entre sidebar, breadcrumb e título (routeLabels.ts) | PENDENTE | sidebarNavConfig.ts:47 "KPIs e Ocupação" vs Breadcrumbs.tsx:54 "KPIs"; sem routeLabels.ts | Rótulo único (ver item 33) |  |
| A.18.95 | Preferência de tamanho de fonte | PENDENTE | grep fontSize/fontScale em UserPreferencesContext/settingsSchema vazio | Preferência de tamanho de fonte |  |
| A.18.96 | Layout usável em zoom 200% | PENDENTE | sem e2e 640x512; 1000+ text-[Npx] | Layout em zoom 200% |  |
| A.18.98 | Foco correto em modais empilhados | PENDENTE | grep onCloseAutoFocus vazio | Foco em modais empilhados |  |
| A.18.101 | Rótulos associados nos campos de busca/filtro | PENDENTE | NotFound.tsx:123 Input sem label; CommandPaletteAdvanced.tsx:131 CommandInput sem aria-label | Rotular campos de busca |  |
| A.18.103 | Alvos de 56px no kiosk (size="kiosk") | PENDENTE | button.tsx:116-124 sem size kiosk; KioskMode ícones h-10 | Alvos 56px no kiosk |  |
| A.18.106 | Tabelas com scope/caption/aria-sort | PENDENTE | scope=/aria-sort = 0 em src; TableCaption 2 usos | scope, caption e aria-sort nas tabelas |  |
| A.18.109 | Atalhos de teclado desativáveis (shortcutsEnabled) | PENDENTE | grep shortcutsEnabled vazio | Opção de desligar atalhos |  |
| A.18.113 | Foco não obscurecido pelo cabeçalho fixo | PENDENTE | grep scroll-padding/scroll-mt vazio; barras fixed z-40 | Foco não obscurecido pelo cabeçalho fixo |  |
| A.18.114 | Textos de navegação via i18next | PENDENTE | BackButton.tsx:88,94,98 "Voltar" literal; MobileNavigation.tsx:379 literal | Textos de navegação via i18next |  |
| A.18.115 | Leitura falada de números e horários | PENDENTE | DraggableJobCard.tsx:89 aria-label sem forma falada; grep toSpoken vazio | Leitura falada de números/horários |  |
| A.18.116 | Modo de uma mão no tablet (barra inferior) | PENDENTE | MobileNavigation.tsx:343 if (!isMobile) return null | Barra inferior no tablet |  |
| A.18.119 | Foco inicial padronizado em modal de job | PENDENTE | dialog.tsx/JobDetailsModal sem onOpenAutoFocus/autoFocus | Foco inicial padronizado em modal de job |  |
| A.18.121 | Progresso 'Etapa X de N' no stepper | PENDENTE | NewJobPage.tsx:239 nav só número/título, sem "Etapa X de N" | Texto de progresso no stepper |  |
| A.18.122 | useFormDraft para todos os formulários longos | PENDENTE | grep useFormDraft vazio; rascunho só em NewJobPage | Rascunho nos demais formulários longos |  |
| A.18.124 | Modais longos com ?modal= | PENDENTE | useModalParam só em InventoryPage.tsx:93-94; KioskPage/OperatorView modais por useState | ?modal= nos modais longos |  |
| A.18.125 | Deep link ?modal=job&id= | PENDENTE | JobDetailsModal.tsx sem useSearchParams/modal=job | Deep link ?modal=job&id= |  |
| A.18.126 | Confirmação de ação irreversível nomeando objeto e quantidade | PENDENTE | KanbanBoard.tsx:465 window.confirm("Excluir permanentemente estes jobs?") sem quantidade/nome | Confirmação nomeando objeto e quantidade |  |
| A.18.128 | Pós-criação ir ao registro criado com replace | PENDENTE | NewJobPage.tsx:199-221 insert sem .select(); navigate("/") sem replace | Ir ao registro criado com replace |  |
| A.18.129 | Dirty-guard com 'Salvar e sair' | PENDENTE | DirtyFormContext.tsx:137-138 só "Continuar editando"/"Sair sem salvar" | Opção "Salvar e sair" |  |
| A.18.130 | Card 'Continuar onde parou' no Dashboard | PENDENTE | grep "continuar onde parou"/ResumeCard em Index.tsx/dashboard vazio | Card de retomada no Dashboard |  |
| A.18.133 | Etapa 'Revisar e confirmar' | PENDENTE | NewJobPage.tsx:69-80 STEPS com 2 itens; "Criar Job" na última etapa | Etapa Revisar e confirmar |  |
| A.18.134 | Timeout de fluxo no kiosk com retomada | PENDENTE | KioskPage/KioskMode sem idle/timeout (só relógio) | Timeout com retomada no kiosk |  |
| A.18.135 | PIN para sair do kiosk | PENDENTE | KioskPage.tsx:133 sair sem PIN | PIN para sair do kiosk |  |
| A.18.136 | Guard de leitura em andamento (scanner/kiosk) | PENDENTE | useDirtyForm só em NewJobPage; sem useBlocker/beforeunload em scanner/kiosk (beforeunload só ScrollRestoration) | Guard de leitura em andamento |  |
| A.18.137 | Anterior/Próximo dentro do JobDetailsModal | PENDENTE | JobDetailsModal.tsx sem anterior/próximo (grep 0) | Navegar entre jobs no modal |  |
| A.18.139 | Onboarding contextual por fluxo | PENDENTE | SystemOnboarding.tsx:8 STORAGE_KEY sem userId; sem dicas contextuais | Onboarding por fluxo |  |
| A.18.140 | Etapa do fluxo no breadcrumb | PENDENTE | grep useBreadcrumbLabel( fora do contexto vazio | Etapa do fluxo no breadcrumb |  |
| A.18.143 | Resultados de busca com a rota-pai visível | PENDENTE | render da paleta sem rota-pai; routeHierarchy inexistente | Mostrar rota-pai nos resultados |  |
| A.18.145 | Histórico/favoritos da paleta por usuário | PENDENTE | CommandPaletteAdvanced.tsx:49-50,78,83 chaves command_recent/command_favorites sem userId | Histórico por usuário e limpar no logout |  |
| A.18.146 | Botão de busca visível (tablet sem teclado) | PENDENTE | CommandPaletteTriggerAdvanced definido (:215) sem nenhum uso | Botão de busca visível no tablet | #500 parcial |
| A.18.149 | Central de notificações com filtro na URL | PENDENTE | NotificationsPage.tsx:58-60 filtros em useState | Filtros na URL |  |
| A.18.151 | Botão 'Copiar link desta visão' | PENDENTE | grep "Copiar link"/"Link copiado" vazio | Botão copiar link da visão |  |
| A.18.152 | Link 'Ver status do sistema' nos estados de erro | PENDENTE | sem link para /status nos estados de erro (grep) | Link "Ver status do sistema" no erro |  |
| A.18.153 | Pré-requisito: zona de borda no swipe-back | PENDENTE | use-swipe-gesture.tsx:61-67 handleTouchStart sem checagem de borda | Zona de borda (pré-requisito do item 60) |  |
| A.18.154 | Base do Voltar (2→5), títulos, estado em URL | PENDENTE | routeHierarchy.ts, routeLabels.ts, useFilterParams, useTabParam, useBackNavigation inexistentes | Criar a base (itens 24,25,33,44,47) |  |
| A.18.155 | Voltar com destino certo (routeHierarchy) | PENDENTE | routeHierarchy.ts inexistente; use-smart-back.ts fallback "/" | Voltar com destino pela rota-pai |  |
| A.18b.1 (A0930) | Atalho Escape é no-op | PENDENTE | src/components/shortcuts/KeyboardShortcuts.tsx:72 `action: () => {}` | Esc ainda não fecha modal/paleta; implementar ou tirar o atalho da lista de ajuda. |  |
| A.18b.4 (A0086) | Registro único de paths com metadados | PENDENTE | grep ROUTE_PATHS/routeConfig em src vazio; `/new-job` hardcoded em 8 arquivos | Criar fonte única de rotas (papéis/prefetch) e testes derivados. |  |
| A.18b.7 (A0815) | useMediaQuery sem consumidor | PENDENTE | src/hooks/useMediaQuery.ts existe; grep -w só acha o próprio arquivo (barrel removido) | Excluir o arquivo órfão. |  |
| A.18b.8 (A0816) | useInfiniteScroll sem consumidor | PENDENTE | src/hooks/useInfiniteScroll.ts existe; só o próprio arquivo o referencia | Excluir o arquivo órfão. |  |
| A.18b.9 (A0817) | useThrottle sem consumidor | PENDENTE | src/hooks/useThrottle.ts existe; só comentário em useDebounce.ts | Excluir o arquivo órfão. |  |
| A.18b.11 (A0813) | use-dirty-state-guard sem consumidor | PENDENTE | src/hooks/use-dirty-state-guard.ts existe; grep só acha o próprio arquivo | Excluir o arquivo órfão. |  |
| A.18b.14 (A0826) | LoadingSpinner.tsx e 10 exports sem uso | PENDENTE | src/components/loading/LoadingSpinner.tsx existe; DotsLoader/PulseLoader/… 0 importadores fora de components/loading | Excluir o arquivo e os re-exports. |  |
| A.18b.15 (A0824) | layout/ResponsiveContainer.tsx órfão | PENDENTE | arquivo existe; único hit é ele mesmo | Excluir o arquivo. |  |
| A.18b.17 (A0460) | dashboard/QuickActions órfão | PENDENTE | src/components/dashboard/QuickActions.tsx existe; grep `dashboard/QuickActions` vazio | Excluir ou montar no dashboard. |  |
| A.18b.18 (A1013) | useSearchContext sem consumidor | PENDENTE | grep -w só em src/contexts/SearchContext.tsx | Remover SearchProvider (AppProviders.tsx). |  |
| A.18b.19 (A1014) | useSidebarContext sem consumidor | PENDENTE | grep -w só em src/contexts/SidebarContext.tsx | Remover SidebarProvider. |  |
| A.18b.20 (A1015) | useThemeContext sem consumidor | PENDENTE | grep -w só em src/contexts/ThemeContext.tsx | Remover ThemeContextProvider (tema real é next-themes). |  |
| A.18b.21 (A1016) | useUserPreferences sem consumidor | PENDENTE | grep -w só em src/contexts/UserPreferencesContext.tsx | Remover UserPreferencesProvider ou usá-lo. |  |
| A.18b.22 (A1018) | useFeedback sem consumidor | PENDENTE | grep -w só em src/components/feedback/FeedbackProvider.tsx | Remover FeedbackProvider. |  |
| A.18b.23 (A0800) | ThemeContext montado sem consumidor | PENDENTE | idem A1015; AppProviders.tsx:74 | Remover. |  |
| A.18b.24 (A0801) | UserPreferencesContext sem consumidor | PENDENTE | idem A1016; AppProviders.tsx:77 | Remover. |  |
| A.18b.25 (A0780) | FeedbackProvider sem leitor | PENDENTE | idem A1018; AppProviders.tsx:93 | Remover. |  |
| A.18b.27 (A0787) | LiveRegion sem consumidor | PENDENTE | src/components/accessibility/index.tsx:81; grep -w só ali | Remover o componente. |  |
| A.18b.28 (A0784) | LoadingSpinner re-exportado sem uso | PENDENTE | mesmo achado de A0826 | Excluir (ver A0826). |  |
| A.18b.29 (A0783) | ContentTransition: Fade/ScaleFade/Slide/Overlay sem uso | PENDENTE | ContentTransition usado em pages/Index.tsx; FadeTransition/ScaleFade/SlideTransition/LoadingOverlay 0 usos fora de components/loading | Remover os 4 exports mortos. |  |
| A.18b.30 (A0782) | ResponsiveContainer.tsx e helpers órfãos | PENDENTE | idem A0824 | Excluir. |  |
| A.18b.31 (A0925) | animations/index.ts barrel sem importador | PENDENTE | src/components/design-system/sections/animations/index.ts existe; grep do barrel vazio | Excluir ou passar a usar. |  |
| A.18b.37 (Etapa 114) | ErrorBoundary por rota | PENDENTE | AppRoutes.tsx ProtectedPage/PublicPage só `<Suspense>`; sem boundary | Envolver cada rota num boundary com retry. |  |
| A.18b.38 (Etapa 115) | Consolidar 4 classes de ErrorBoundary | PENDENTE | GlobalErrorBoundary.tsx, ui/error-boundary.tsx, ui/section-error-boundary.tsx, auth/AuthErrorBoundary.tsx ainda separados | Unificar em uma implementação por escopo. |  |
| A.18b.39 (Etapa 116) | Recuperar sem recarregar a página | PENDENTE | error-boundary.tsx:80,84 e GlobalErrorBoundary.tsx:40,45 `window.location.reload/href`; grep resetQueries vazio | Reset de estado + invalidação de queries antes do reload. |  |
| A.18b.40 (Etapa 117) | Mensagens de erro com causa (PGRST/23505/42501) | PENDENTE | grep PGRST | 23505 |  |
| A.18b.43 (Etapa 120) | Padronizar confirmação de exclusão | PENDENTE | 3 confirm() nativos + AlertDialog direto + useConfirm convivem | useConfirm como caminho único. |  |
| A.18b.44 (Etapa 121) | Unificar bibliotecas de toast | PENDENTE | use-toast em 11 arquivos; sonner em 149; VisualToasters.tsx:36-37 monta Toaster e Sonner | Migrar 11 arquivos para sonner e remover o toaster do shadcn. |  |
| A.18b.45 (Etapa 122) | Escape sem ação e feed sem histórico | PENDENTE | KeyboardShortcuts.tsx:72 no-op; ActivityFeedWidget.tsx só `.subscribe()` (:108), sem fetch inicial | Esc funcional + carga inicial do feed. |  |
| A.18b.46 (Etapa 123) | Contraste dos tokens de tema | PENDENTE | src/index.css:50 --primary 24 95% 53%; :60 --muted-foreground 20 10% 50% (inalterados) | Escurecer tokens para 4,5:1. |  |
| A.18b.47 (Etapa 124) | Textos de 8–10px | PENDENTE | `text-[8 | 9 |  |
| A.18b.48 (Etapa 125) | Nome acessível em botões de ícone | PENDENTE | AuthPage.tsx:~262 botão de tema sem aria-label; MasterAPIPage sem aria-label; AccessibleIconButton não existe | Adicionar aria-label (ou componente tipado). |  |
| A.18b.49 (Etapa 126) | Elementos clicáveis que não são botões | PENDENTE | ShiftHandoverPage.tsx:314-319 `<Card onClick>` sem role/tabIndex/teclado | role="button"+tabIndex+Enter/Espaço. |  |
| A.18b.50 (Etapa 127) | Rótulos associados a campos | PENDENTE | 411 `<Label` vs 195 `htmlFor` | Associar rótulos (htmlFor/useId/Form shadcn). |  |
| A.18b.51 (Etapa 128) | Anel de foco removido | PENDENTE | PublicTrackingPage.tsx:175, CommandPaletteAdvanced.tsx:144, knowledge/TechnicalSheetMaterialCalculator.tsx:44 ainda com ring-0 | Restaurar indicador de foco nos 3. |  |
| A.18b.53 (Etapa 130) | Skip-link fora do MainLayout | PENDENTE | SkipLinks só em accessibility/index.tsx e MainLayout.tsx:132; sem <main>/skip em AuthPage, KioskPage, PublicTrackingPage, OperatorView | Skip-link e landmark nas 4 telas. |  |
| A.18b.54 (Etapa 131) | lang do documento acompanha idioma | PENDENTE | index.html:2 lang="pt-BR"; grep documentElement.lang/languageChanged em src vazio | Listener languageChanged atualizando lang/dir. |  |
| A.18b.55 (Etapa 132) | prefers-reduced-motion no framer-motion | PENDENTE | grep MotionConfig em src vazio | Envolver a app em <MotionConfig reducedMotion="user">. |  |
| A.18b.56 (Etapa 133) | Alvos de toque em tablet | PENDENTE | ui/button.tsx:122-123 icon-xs h-6 / icon-sm h-8; public/manifest.json:9 portrait-primary; KioskPage.tsx:133 size="sm" opacity-50 | Alvos ≥44px, manifest sem orientação fixa, botão Sair visível. |  |
| A.18b.57 (Etapa 134) | Grids que não quebram em tela pequena | PENDENTE | SettingsPage.tsx:114 `grid-cols-9`; SecurityDashboard.tsx:160 `grid-cols-11` sem breakpoints | Classes responsivas nos TabsList. |  |
| A.18b.60 (Etapa 137) | Data do quiosque nunca atualiza | PENDENTE | PackagingKioskPage.tsx:50 `format(new Date(), …)` sem setInterval/useEffect | Relógio com intervalo. |  |
| A.18b.61 (Etapa 138) | Unificar mecanismos de título de página | PENDENTE | document.title ainda em AuditTrailPage.tsx, NotFound.tsx, DocumentViewer.tsx e usePageTitle.ts; react-helmet-async em 25 arquivos | Usar só usePageTitle e remover helmet. |  |
| A.18b.63 (Etapa 143) | Mensagens de validação em português | PENDENTE | grep setErrorMap/errorMap em src (sem testes) vazio | Zod errorMap em PT-BR. |  |
| A.18b.65 (Etapa 149) | Enxugar árvore de providers | PENDENTE | AppProviders.tsx:74 ThemeContextProvider e :98 next-themes ThemeProvider coexistem; PermissionsProvider removido (538af1a0) mas array tem 20 itens | Remover o ThemeContextProvider morto e demais sem leitor. |  |
| A.18b.66 (Etapa 150) | 43 TooltipProvider redundantes | PENDENTE | `<TooltipProvider` fora de ui/ = 44 ocorrências | Remover montagens locais. |  |
| A.18b.67 (Etapa 155) | Fetch manual em useEffect → TanStack Query | PENDENTE | useDashboardLayout.ts:49, useQuickFavorites.ts:93,146, useRBAC.tsx:41 ainda useEffect | Migrar para useQuery. |  |
| A.18b.68 (Etapa 156) | Fábrica de chaves de query | PENDENTE | find queryKeys* vazio; `queryKey:` ≈412 literais | Criar fábrica de chaves. |  |
| A.18b.69 (Etapa 157) | Quebrar ciclos de import | PENDENTE | cycle-report 4 SCC [8,3,24,27] (mesmo estado) | Quebrar os ciclos. |  |
| A.18b.74 (A0831) | SwipeActionPresets sem consumidor | PENDENTE | só src/components/mobile/SwipeActions.tsx | Remover. |  |
| A.18b.75 (A0833) | Fade/Scale/Slide/LoadingOverlay sem consumidor | PENDENTE | idem A0783 | Remover. |  |
| A.18b.76 (A0835) | LiveRegion sem consumidor | PENDENTE | idem A0787 | Remover. |  |
| A.18b.82 (A0811) | html lang fixo pt-BR | PENDENTE | index.html:2; LanguageSwitcher.tsx:22 só `i18n.changeLanguage`; grep documentElement.lang vazio | Atualizar lang ao trocar idioma. |  |
| A.18b.87 (A0332) | en/es deveriam ser stubs (ADR 0004) | PENDENTE | en-US 392 e es-ES 331 chaves (quase completos, ADR pede stub); locales sem alteração desde a auditoria | Reduzir a stubs ou atualizar a ADR. |  |
| A.18b.92 (A1020) | en-US sem logistics.freightCost | PENDENTE | en-US.json sem a chave; pt-BR tem | Adicionar 1 chave em en-US. |  |
| A.18b.93 (A1021) | es-ES sem seção gamification | PENDENTE | es-ES.json sem `gamification` (20 chaves) nem logistics(23)/tracking(19) | Traduzir. |  |
| A.18b.95 (A0794) | TranslationKey sem uso | PENDENTE | src/i18n/index.ts só a definição | Remover o tipo. |  |
| A.18b.97 (A0219) | Barrels e regra de lint de imports profundos | PENDENTE | sem `no-restricted-imports`/`boundaries` em eslint.config.js; imports profundos @/features/x/(components | hooks…) = 389 (era 339) |  |
| A.18b.99 (A0797) | KioskModeButton sem consumidor | PENDENTE | só src/components/kiosk/KioskMode.tsx | Remover/usar. |  |
| A.18b.100 (A0854) | lib/validation.ts só em testes | PENDENTE | src/lib/validation.ts; importado só por src/test/authFlow.test.ts e validation.test.ts | Remover ou adotar em produção. |  |
| A.18b.101 (A1162) | Link /docs/HOOKS_API.md quebrado | PENDENTE | HooksExamplesSection.tsx:31; arquivo inexistente em public/docs e docs/ | Publicar o doc ou remover o link. |  |
| A.18b.102 (A0087) | Teste/crawler de links órfãos | PENDENTE | só tests/e2e/navigation.spec.ts (10 testes); nenhum crawler onClick/navigate x AppRoutes | Teste automático de rotas. |  |
| A.18b.103 (A0796) | PullToRefresh/MobilePullToRefresh sem consumidor | PENDENTE | só src/components/mobile/PullToRefresh.tsx | Integrar no OperatorView ou remover. |  |
| A.18b.104 (A0795) | SwipeActionPresets sem consumidor | PENDENTE | idem A0831 | Remover. |  |
| A.18b.107 (A1190) | usePrefetchRoute/prefetchRoutes… sem consumidor | PENDENTE | useRoutePrefetch.ts usePrefetchRoute e prefetch.ts:45,52,59 só definições | Remover ou usar. |  |
| A.18b.108 (A0950) | prefetchRoutes sem consumidor | PENDENTE | src/lib/prefetch.ts:45 | Remover. |  |
| A.18b.109 (A0951) | getPrefetchHandler sem consumidor | PENDENTE | src/lib/prefetch.ts:52 | Remover. |  |
| A.18b.110 (A0952) | isRoutePrefetched sem consumidor | PENDENTE | src/lib/prefetch.ts:59 | Remover. |  |
| A.18b.111 (A0846) | FeedbackProvider sem leitor | PENDENTE | AppProviders.tsx:93; useFeedback 0 usos | Remover. |  |
| A.18b.113 (A0837) | KeyboardShortcutsProvider sem register | PENDENTE | idem A0798 | Idem. |  |
| A.18b.114 (A0839) | SearchProvider sem leitor | PENDENTE | idem A1013 | Remover. |  |
| A.18b.115 (A0840) | SidebarProvider sem leitor | PENDENTE | idem A1014 | Remover. |  |
| A.18b.116 (A0841) | ThemeContextProvider sem leitor | PENDENTE | idem A1015 | Remover. |  |
| A.18b.118 (A1072) | 4 providers + useSessionManager + image-optimizer | PENDENTE | WebSocket/Search/ThemeContext/Feedback ainda em AppProviders.tsx:74-93 sem hook usado; useSessionManager.tsx 87 B; image-optimizer stub 501 | Remover os 4, o arquivo vazio e o stub. |  |
| A.18b.119 (A0180) | Justificar posição dos providers | PENDENTE | array sem comentários por item; docs/agentes/arquitetura.md sem justificativa | Documentar/rebaixar providers de rota única. |  |
| A.18b.121 (A1005) | useFeatureFlags (contexto) sem consumidor | PENDENTE | src/contexts/FeatureFlagsContext.tsx só importado por AppProviders.tsx | Remover FeatureFlagsProvider ou consumir. |  |
| A.18b.124 (A0953) | sanitizeControlChars só em testes | PENDENTE | src/lib/sanitize.ts:89; usado só em src/test/* | Aplicar em produção ou remover. |  |
| A.18b.125 (A0777) | SearchProvider sem leitor | PENDENTE | idem A1013 | Remover. |  |
| A.18b.127 (A0778) | SidebarProvider sem leitor | PENDENTE | idem A1014 | Remover. |  |
| A.18b.128 (A0799) | ToastContainer/ToastWithUndo sem uso | PENDENTE | ProductDesignProvider.tsx:52 monta <ToastContainer/>; 0 chamadas de showToast fora do módulo | Remover ou adotar o toast com desfazer. |  |
| A.18b.130 (A0921) | ui/responsive-table.tsx órfão | PENDENTE | arquivo existe; 0 importadores | Excluir. |  |
| A.18b.131 (A1185) | Hooks de use-device sem consumidor | PENDENTE | use-device.tsx: useIsTablet/useIsDesktop/useIsTouch/useOrientation/usePrefersReducedMotion só definição | Remover os 5. |  |
| A.18b.132 (A1186) | useHapticButton/useHapticInteraction sem uso | PENDENTE | src/hooks/use-haptic-feedback.tsx só definições | Remover os 2. |  |
| A.18b.133 (A1187) | useDebounce: 4 variantes sem uso | PENDENTE | useDebouncedCallback/State/WithLoading/useSearchDebounce só em src/hooks/useDebounce.ts | Remover. |  |
| A.18b.134 (A1188) | useFuseSearch: 3 exports sem uso | PENDENTE | useFuseSearchWithDetails/createFuseInstance/highlightMatches só em useFuseSearch.ts | Remover. |  |
| A.18b.135 (A1169) | use-pull-to-refresh/PullToRefresh sem consumidor | PENDENTE | ambos arquivos existem, 0 consumidores | Integrar no OperatorView ou remover. |  |
| A.18b.137 (A0736) | VoiceFeedbackButton sem importador | PENDENTE | VoiceCommands.tsx:363; 0 importadores | Remover. |  |
| A.18b.138 (A0735) | Voz responde "8 jobs" fixo (fabricado) | PENDENTE | src/components/voice/VoiceCommands.tsx:201 `No momento temos 8 jobs em produção ativa.` | Consultar jobs reais ou remover a resposta. |  |
| A.18.34 | Alimentar o BreadcrumbContext nas páginas de detalhe | INICIADO (verificação: confirmado) | BreadcrumbContext.tsx:53 useBreadcrumbLabel existe; grep em src só acha definição e comentário Breadcrumbs.tsx:145 (nenhuma página chama) | Chamar o hook em job/máquina/operador |  |
| A.18.4 | Estado de erro nas páginas restantes | PARCIAL | Feito: Logistics, TPM, Gamification, SPC, ABC, SystemMonitoring, SystemStatus, AuditTrail, Documents (DocumentsList.tsx:93). Sem bloco de erro: InventoryPage, TraceabilityPage, EnergyDashboard, SimulationDashboard, ShiftHandover, MachinesPage, NotificationsPage, ReportBuilder, SecurityDashboard (grep isError/error/variant="error" em src/pages) | Aplicar bloco de erro com retry nas telas de inventário, rastreabilidade, energia, simulação e as demais acima; registrar contagem no progresso | #500 parcial |
| A.18.12 | Títulos de página em português iguais ao menu, sem '10/10'/'12/10' | PARCIAL | Energia/Produtividade/Rastreabilidade ficaram iguais ao menu (EnergyDashboard.tsx:62, OperatorProductivityPage.tsx:110, TraceabilityPage.tsx:307); MasterAPIPage.tsx:68 "Master API Hub" = menu; ainda: DigitalTwin.tsx:76 "Gêmeo Digital (IA Quântica)" vs menu "Digital Twin" (sidebarNavConfig.ts:90) | Alinhar título do Gêmeo Digital ao menu; tirar "(IA Quântica)" | #500 resolve |
| A.18.21 | Remover componentes de biblioteca de UI sem uso | PARCIAL | Removidos em cb2429be/4c66dcfb (#367, #472): accordion, carousel, drawer, input-otp, resizable, sidebar, stepper, toggle-group. Resta src/components/ui/responsive-table.tsx sem nenhum importador | Remover responsive-table.tsx (1 arquivo órfão) | #500 resolve |
| A.18.22 | Destino dos componentes órfãos de apoio e acessibilidade | PARCIAL | Removidos: AccessibleIconButton, FocusTrap, BiometricSecurity, AlertCard, AlertSummaryStats, CelebrationMoment, GlobalSearch, AIInsights, NotificationCard, AuthSignupForm (#367/#472/f78d2b92). AuditTrailDrawer e DelaysAnalysis agora têm importador. Seguem órfãos: calendar/CalendarSkeleton.tsx, mobile/PullToRefresh.tsx, dashboard/QuickActions.tsx, layout/ResponsiveContainer.tsx (grep import) | Decidir com o dono: usar ou apagar os 4 órfãos restantes |  |
| A.18.28 | Mostrar o Voltar em /operator | PARCIAL | MainLayout.tsx:225 já não exclui /operator; BackButton.tsx:43 ainda exclui "/operator" | Tirar /operator da lista do BackButton + e2e |  |
| A.18.32 | usePageTitle com as 14 rotas sem título | PARCIAL | usePageTitle.ts:30-34 adicionou só /logistics, /simulation, /status; faltam /calendar/monthly, /packaging, /packaging/kiosk, /report-builder, /digital-twin, /inventory, /mfa-enrollment, /master-api, /admin/monitoring, /audit, /track; NotFound.tsx:58 ainda seta document.title manual | Cadastrar as 11 rotas restantes e tirar o título manual do NotFound |  |
| A.18.38 | h1 nas páginas sem título visível | PARCIAL | h1 existe em CalendarHeader.tsx:51, BIHeader.tsx:20, KioskMode; grep <h1 = 0 em MfaEnrollmentPage, ResetPasswordPage, TechnicalAssistantPage, AuthPage (h1 só de marca BrandLogo.tsx:45) | Dar h1 às 3 telas + AuthPage e ligar regra page-has-heading-one no axe |  |
| A.18.41 | Remover window.confirm (usar useConfirm) | PARCIAL | Restam 3: KanbanBoard.tsx:465 window.confirm, TechniqueManagement.tsx:244 confirm(msg), PackagingSlaOverridesManager.tsx:120 confirm(...); JobDetailsModal.tsx:159,178 já usa useConfirmation | Trocar os 3 por diálogo de confirmação do sistema |  |
| A.18.42 | Texto padronizado do diálogo do dirty-guard | PARCIAL | DirtyFormContext.tsx:131-138 mantém textos "Descartar alterações não salvas?" / "Continuar editando" / "Sair sem salvar"; sem mudança desde a auditoria | Confirmar se o texto atende ao plano; sem opção de salvar (ver item 129) |  |
| A.18.49 | Filtros na URL nas demais listas | PARCIAL | Só InventoryPage usa useSearchParams; OperatorsPage, DocumentsPage, TraceabilityPage, LogisticsPage, AuditTrailPage, AlertsDashboard = 0 | Filtros na URL nas 6 listas restantes |  |
| A.18.52 | Estado de erro de query nas páginas (QueryState / isError) | PARCIAL | Sem componente QueryState, mas as telas listadas ganharam bloco de erro uma a uma (itens 2,3,14-17); PackagingKioskPage.tsx:72 já trata erro. Faltam páginas do item 4 | Fechar as telas restantes (item 4); opcionalmente extrair componente único | #500 parcial |
| A.18.57 | Skeleton com a forma da tela em todas as rotas | PARCIAL | AppRoutes.tsx: 15 DashboardPageSkeleton, 20 KPIPageSkeleton, 14 ListPageSkeleton (genéricos ainda em muitas rotas) | Skeleton com a forma de cada tela | #500 parcial |
| A.18.62 | Documentar o padrão de navegação no design system | PARCIAL | design-system/sections/navigation/ só BreadcrumbExamples, NavigationMenuExamples, TabsExamples; sem BackButton/PageHeader | Documentar o padrão real de Voltar/PageHeader |  |
| A.18.72 | Estados padronizados do botão (hover/active/disabled/loading) | PARCIAL | button.tsx base active:scale; LoadingButton sem aria-busy; grep aria-busy (fora de teste) = 0 | Padronizar estados e aria-busy |  |
| A.18.73 | Feedback em menos de 100ms em todo controle que navega (useNavFeedback) | PARCIAL | NavButton.tsx tem háptico+som no onClick; grep useNavFeedback/onPointerDown vazio | Feedback <100ms nos demais controles de navegação |  |
| A.18.74 | Indicador de 'carregando' nos botões de submit (isPending + aria-busy) | PARCIAL | NewJobPage.tsx:493-495 disabled+"Criando..."; ~48 disabled={isPending}; aria-busy = 0 | Adicionar aria-busy/rótulo de carregando |  |
| A.18.75 | Toast com Desfazer nas ações reversíveis | PARCIAL | KanbanBoard.tsx:183-196 toast com Desfazer, mas só restaura status (não zera actual_start/end); sem teste e2e | Desfazer completo nas ações reversíveis |  |
| A.18.79 | Animação de modal padronizada | PARCIAL | dialog.tsx:40/alert-dialog/sheet com animate-bounce-in; sem MotionConfig | Padronizar animação de modal e reduced-motion |  |
| A.18.81 | Estado vazio com próxima ação | PARCIAL | PackagingKioskPage.tsx:72 já trata erro; :90 "Fila zerada" ainda sem ação | Próxima ação nos estados vazios |  |
| A.18.86 | Texto de erro orientado a ação, via i18n, com código de suporte | PARCIAL | GlobalErrorBoundary.tsx:69 "Ops! Algo deu errado" literal; sem i18n/código de suporte nos 4 | Texto orientado a ação, i18n e código |  |
| A.18.87 | aria-live para mudanças assíncronas (useLiveAnnounce) | PARCIAL | usePageTitle.ts:73 chama useLiveAnnounce (anuncia título na troca de rota); nenhum outro consumidor | Anunciar mudanças assíncronas (carga, erro, salvar) |  |
| A.18.92 | Lista de atalhos verdadeira, de um único mapa; Alt+R sem reload | PARCIAL | GLOBAL_NAV_SHORTCUTS manual (KeyboardShortcuts.tsx:31-38); Alt+R ainda window.location.reload (use-navigation-hotkeys.ts:66) | Lista única de atalhos; Alt+R sem reload |  |
| A.18.97 | Sidebar colapsada operável por teclado | PARCIAL | AppSidebar.tsx:190 botão recolher com aria-label mas sem aria-expanded | Adicionar aria-expanded |  |
| A.18.99 | Anunciar troca de rota em região aria-live | PARCIAL | usePageTitle.ts:73-81 anuncia nome da rota na região aria-live; só para rotas presentes em ROUTE_TITLES (ver item 32) | Completar rotas sem título |  |
| A.18.100 | Landmarks completos e únicos em cada rota | PARCIAL | MainLayout.tsx:140 <main> único; AppSidebar.tsx:224 <nav> interna sem aria-label; axe desliga regra region (accessibility.spec.ts:24) | Rotular nav e reativar regra region |  |
| A.18.102 | Mensagem de erro de campo ligada ao campo (NewJobPage) | PARCIAL | NewJobPage.tsx:181 trigger(fields) sem foco; :283-297 mensagens sem aria-describedby | Foco no 1º erro e ligar mensagem ao campo |  |
| A.18.104 | Modo de alto contraste | PARCIAL | index.css:366-380 só prefers-contrast; sem tema alto contraste | Modo alto contraste manual |  |
| A.18.105 | Não depender só de cor para estado de job | PARCIAL | DraggableJobCard.tsx:130-133 prioridade só ícone em modo compacto | Texto/forma além da cor |  |
| A.18.107 | Swipe-back com alternativa por botão no mobile | PARCIAL | BackButton.tsx:70-71 retorna null no mobile; MobileNavigation.tsx:379 tem item Voltar, escondido com a barra | Garantir Voltar sempre visível no mobile + teste |  |
| A.18.108 | Tempo suficiente em avisos e sessões | PARCIAL | useSessionTimeout.tsx aviso 25/30; sonner.tsx sem duration por tipo | Duração de avisos e sessão |  |
| A.18.110 | Rótulo e foco no MobileQuickActions (FAB) | PARCIAL | MobileQuickActions.tsx:148-149 aria-label/aria-expanded; sem Escape/FocusTrap | Foco e Escape no FAB |  |
| A.18.111 | Som e háptico respeitando preferência | PARCIAL | soundFeedback lê preferência; use-haptic-feedback.tsx:28-29 enabled local (default true), sem ligar à preferência | Háptico respeitar preferência do usuário |  |
| A.18.112 | Sidebar sem depender de tooltip no tablet | PARCIAL | NavButton.tsx tooltip só quando colapsada; AppSidebar sem isTablet | Sidebar sem depender de tooltip no tablet |  |
| A.18.118 | Rótulo acessível no indicador de rede/offline | PARCIAL | OfflineReadyIndicator com aria-label; KioskMode.tsx:154 WifiOff sem rótulo; useNetworkStatus.tsx sem role/aria-live | Rotular indicadores de rede/offline |  |
| A.18.120 | Nome acessível distinto para controles repetidos | PARCIAL | DraggableJobCard.tsx:89 nome distinto; TemplateCard.tsx:42-58 aria-label fixos "Editar template"/"Excluir template" | Nome acessível distinto nos controles repetidos |  |
| A.18.123 | Aviso de rascunho restaurado com Descartar | PARCIAL | NewJobPage.tsx:132 toast "Rascunho restaurado" sem ação Descartar | Botão Descartar rascunho |  |
| A.18.127 | Detectar e cortar loops de voltar | PARCIAL | AppRoutes.tsx usa <Navigate replace/>; grep navLoop vazio | Detecção de loop de voltar |  |
| A.18.131 | Validação por etapa com foco no primeiro erro | PARCIAL | NewJobPage.tsx:181 trigger(fields) sem shouldFocus; mensagens inline :286-297 | Foco/anúncio do primeiro erro |  |
| A.18.132 | Voltar etapas sem perder o preenchido | PARCIAL | useForm único e botão Anterior; indicadores do stepper sem onClick | Navegar clicando nas etapas |  |
| A.18.138 | Destacar item e devolver foco ao fechar modal | PARCIAL | use-deeplink-focus.ts usado só em MainLayout.tsx:69; modais não devolvem foco/destaque | Destacar item e devolver foco ao fechar modal |  |
| A.18.141 | Busca devolve o foco ao ponto anterior ao fechar | PARCIAL | CommandPaletteAdvanced.tsx:128 sem onCloseAutoFocus | Devolver foco ao fechar a busca |  |
| A.18.142 | Busca navega preservando o contexto de origem | PARCIAL | CommandPaletteAdvanced.tsx navigateTo→navigate(path); sem state.from | Preservar origem ao navegar pela busca |  |
| A.18.144 | Busca encontra registros, não só telas | PARCIAL | useCommandEntities.tsx cobre estoque, máquinas, jobs (todos navegam à lista); sem operadores | Buscar operadores e abrir o registro | #500 parcial |
| A.18.147 | QuickFavoritesBar: revisar 500 linhas e custo | PARCIAL | QuickFavoritesBar.tsx 501 linhas; useQuickFavorites.ts 291 (leitura agora lança erro) | Revisar custo/tamanho da barra |  |
| A.18.148 | Favoritar tela atual com filtro (pathname+search) e nome do usuário | PARCIAL | FavoritesManager.tsx:25 localStorage "user_favorites" só {path,name}; FavoriteButton com path fixo | Favoritar visão com filtro e por usuário |  |
| A.18.150 | Propagar preferências entre abas | PARCIAL | VisualToasters.tsx:20-24 escuta storage de app-settings-*; UserPreferencesContext e useLocalStorage sem listener | Propagar demais preferências entre abas |  |
| A.18.167 | Titulos de pagina em ingles/marketing (Sustainable Intelligence 10/10, Hyper-Traceability Ul... | PARCIAL | Removidos: "Sustainable Intelligence 10/10", "Hyper-Traceability Ultra", "SECURE HASH". Restam sufixos de marketing: OEEDashboard.tsx:436,496, SecurityDashboard.tsx:76, MachineComparisonPage.tsx:148, OperatorsPage.tsx:140, LotGenealogyView.tsx:40, MaterialEfficiencyChart.tsx:33 | Limpar "10/10"/"Hyper" restantes | #500 parcial |
| A.18.168 | A0094 | PARCIAL | accessibility.spec.ts:9 ainda 4 rotas (/ /operator /kpis /oee); job e2e advisory na Quality Gate (ci.yml); axe só em e2e | Ampliar rotas (/auth,/kiosk,/track), reduced-motion e teclado; decisão do dono sobre bloquear merge |  |
| A.18b.2 (A0853) | Barrels sem importador | PARCIAL | `@/constants` 6 importadores; `@/schemas` 0 importadores (src/schemas/index.ts existe); src/hooks/utils/index.ts removido (cb2429be, #472) | Remover/usar src/schemas/index.ts. |  |
| A.18b.3 (A0080) | Ciclo páginas↔layout/prefetch e rotas sem registro | PARCIAL | graphify cycle-report: 4 SCC [8,3,24,27]; AppRoutes.tsx 57 `<Route>`; src/hooks/useRoutePrefetch.ts mantém lista própria de rotas | Registro único de rotas e quebra do ciclo de 27 arquivos; sem avanço desde a auditoria. |  |
| A.18b.5 (A0079) | Ciclos de domínio ≠ 0 e barrel próprio | PARCIAL | cycle-report 4 SCC (8+3+24+27); .github/workflows/graphify.yml:70-73 `graph:ratchet --mode report` (não bloqueia) | Ciclos continuam; falta gate bloqueante no CI (CI/workflow = decisão do dono). |  |
| A.18b.12 ((sem ID)) | ~50 itens de código morto (providers sem leitor, useSessionManager, image-optimizer stub) | PARCIAL | #472/#367/538af1a0 removeram parte; restam: providers em AppProviders.tsx:74-93 sem leitor, src/features/auth/hooks/useSessionManager.tsx (87 B) + auth/index.ts:6, supabase/functions/image-optimizer (stub 501, config.toml:82) | Remover providers/stubs restantes ou implementar o image-optimizer. |  |
| A.18b.16 (A1160) | Paleta de comandos: papel + comandos vazios | PARCIAL | Papel resolvido (filterCommandsByRole). Ainda `setOpen(false)` em CommandPaletteCommands.tsx:92 (Exportar), :93 (Filtros), :95 (Atalhos), :104,108,109,113 (contextuais) | Ligar ou remover os 7 comandos que não fazem nada. |  |
| A.18b.33 (A1161) | /documents sem allowedRoles na rota | PARCIAL | AppRoutes.tsx:249 `<Route path="/documents" … <ProtectedPage …>` sem allowedRoles; menu e paleta já restringem | Aplicar allowedRoles na rota (proteção só no menu). |  |
| A.18b.34 (A0095) | Boundaries sem requestId; e2e de erro raso | PARCIAL | 0 ocorrências de requestId/eventId em error-boundary.tsx e GlobalErrorBoundary.tsx; tests/e2e/error-states.spec.ts 3 testes; dashboard.spec.ts:22 e maintenance.spec.ts:20 usam `.or(emptyState)` | Incluir id de ocorrência na tela de erro e endurecer os e2e. |  |
| A.18b.36 (Etapa 113) | Estado de erro nas páginas mais usadas | PARCIAL | KPIDashboard.tsx:105 trata erro (EmptyState variant=error); páginas de A1164 corrigidas (#474 17f8c477 e lotes 2026-12-02); componente QueryState não existe (grep vazio) | Sem componente padrão QueryState; cobertura caso a caso. |  |
| A.18b.41 (Etapa 118) | Ligar/remover 14 botões sem handler | PARCIAL | LogisticsPage: filtro morto removido (0ac065ea). WeeklyCalendar.tsx:363 ainda `onExportPdf={() => {}}` (DailyCalendar.tsx:265 usa handler real) | Implementar exportar PDF/iCal do calendário semanal; demais botões não triados. |  |
| A.18b.42 (Etapa 119) | Trocar window.confirm por diálogo da app | PARCIAL | Restam: pages/KanbanBoard.tsx:465 window.confirm, settings/TechniqueManagement.tsx:244, packaging/PackagingSlaOverridesManager.tsx:120 | Migrar os 3 para useConfirm. |  |
| A.18b.52 (Etapa 129) | Ligar infraestrutura de acessibilidade | PARCIAL | useLiveAnnounce agora usado (usePageTitle.ts:73). FocusTrap.tsx removido (resta hooks/use-focus-trap.tsx). VisuallyHidden/AccessibleIconButton: 0 usos/não existem | Falta VisuallyHidden/AccessibleIconButton ou remover o que sobrou. |  |
| A.18b.58 (Etapa 135) | Larguras fixas forçam rolagem | PARCIAL | Corrigidos: RecentJobsTable.tsx:134 overflow-x-auto; FactoryHeatmap.tsx:70-73 wrapper overflow-auto. Restam CalendarTimeline.tsx:303,306,342 (container overflow-hidden, min-w-[1200px]) e WeeklyCalendar.tsx:401 (ScrollArea) | Rolagem horizontal garantida no CalendarTimeline. |  |
| A.18b.59 (Etapa 136) | Tabelas cruas sem contêiner de rolagem | PARCIAL | SystemMonitoringPage.tsx:304,342,380,418 e AdminTelemetriaPage.tsx:392 continuam `<table>` cru, agora dentro de ScrollArea (altura fixa) | Confirmar rolagem horizontal ou trocar por <Table> shadcn. |  |
| A.18b.62 (Etapa 142) | RHF+Zod nos 15 formulários manuais | PARCIAL | 23 arquivos com `<form`, 15 sem `useForm` | Migrar os 15. |  |
| A.18b.64 (Etapa 144) | Lacunas de chave do i18n | PARCIAL | pt-BR 393, en-US 392 (falta logistics.freightCost), es-ES 331 (62 faltando: logistics 23, gamification 20, tracking 19) | Fechar es-ES/en-US ou ajustar a ADR 0004. |  |
| A.18b.70 (Etapa 158) | Quebrar god components | PARCIAL | sidebar.tsx removido; mas OEEDashboard 664 (era 647), KanbanBoard 579 (561), Index 558 (541), AdminTelemetriaPage 629 (563), useOfflineSync 804, useOEE 539 | Dividir os arquivos grandes (cresceram). |  |
| A.18b.73 (Etapa 66) | Datas e moeda sem locale pt-BR | PARCIAL | src/lib/format.ts não existe; 66 `.toFixed(2)` em .tsx; sem regra ESLint de toLocale | Criar format.ts (Intl pt-BR/BRL) e migrar moeda. |  |
| A.18b.81 (A1170) | useInfiniteScroll/useClickOutside/useMediaQuery só via barrel morto | PARCIAL | barrel e useClickOutside removidos (#472); useInfiniteScroll.ts e useMediaQuery.ts seguem sem importador | Excluir os 2 arquivos restantes. |  |
| A.18b.84 (A0793) | Cobertura de useTranslation baixa | PARCIAL | 41 de 710 .tsx (≈5,8%) usam useTranslation | Decisão ADR 0004 (pt-BR oficial); migração não iniciada. |  |
| A.18b.85 (A0849) | i18n raso | PARCIAL | 44 arquivos .ts/.tsx com i18n; locales 393/392/331 | Idem A0793 + es-ES. |  |
| A.18b.86 (A1138) | Fachada i18n (ADR 0004) | PARCIAL | docs/adr/0004-i18n-ptbr.md existe; LanguageSwitcher oferece 3 idiomas sem aviso de cobertura | Aviso de cobertura parcial ou ocultar es/en. |  |
| A.18b.88 ((sem ID)) | i18n es-ES com 59 chaves faltando | PARCIAL | es-ES falta 62 (logistics 23, gamification 20, tracking 19) | Traduzir as 62 chaves. |  |
| A.18b.89 (A0792) | Gap entre locales aumentou | PARCIAL | pt 393 / en 392 / es 331; sem mudança | Fechar es-ES. |  |
| A.18b.90 (A1094) | Cobertura i18n e es-ES incompleto | PARCIAL | 41/710 .tsx; es-ES -62 | Idem. |  |
| A.18b.91 (A0093) | i18n em páginas e lint de string literal | PARCIAL | 13 de 77 páginas com useTranslation; sem regra de lint i18n em eslint.config.js | Idem; sem regra de lint. |  |
| A.18b.94 (A1006) | es-ES -62 / en-US -1 | PARCIAL | idem acima | Idem. |  |
| A.18b.96 (A0333) | ADR 0004 vs cobertura real | PARCIAL | 41 .tsx e 13/77 páginas usam useTranslation | Idem A0793. |  |
| A.18b.98 (A0798) | KeyboardShortcuts: register sem chamador | PARCIAL | KeyboardShortcutsProvider montado em ProductDesignProvider.tsx; useRegisterShortcut/useKeyboardShortcuts só no próprio arquivo | Usar o registro ou remover. |  |
| A.18b.112 (A1120) | Árvore de 21 providers e zustand | PARCIAL | APP_PROVIDERS agora 20 itens (PermissionsProvider removido, 538af1a0); zustand ^5.1.0 em package.json:144, 0 usos em src | Remover providers sem leitor e a dependência zustand. |  |
| A.18b.117 (A1073) | Providers aninhados sem redução | PARCIAL | 20 no array (era 21) + ThemeProvider next-themes por fora | Reduzir de fato (remover os mortos). |  |
| A.18b.120 (A1004) | 9 providers sem hook consumido | PARCIAL | PermissionsProvider removido (538af1a0); restam UserPreferences, ThemeContext, WebSocket, FeatureFlags, Sidebar, Search, Celebration, Feedback sem leitor externo | Remover os 8 restantes. |  |
| A.18b.122 (A0848) | Providers sem leitor (7) | PARCIAL | PermissionsProvider removido (538af1a0); restam Sidebar, ThemeContext, UserPreferences, WebSocket, Celebration (useCelebration só em ui/celebration.tsx), Feedback, FeatureFlags | Remover os 7. |  |
| A.18b.126 (A1243) | `<SelectItem value="">` quebra Radix v2 | PARCIAL | 6 restantes: TemplateForm.tsx:67, OccurrencesPanel.tsx:170, CreateHandoverModal.tsx:153, LotComponentsTab.tsx:61, CreateLotModal.tsx:70, DocumentUploadModal.tsx:182 (TraceabilityPage corrigido) | Trocar por sentinela e converter para null. |  |
| A.18b.136 (A0734) | VoiceButton sem onCommand (9 de 11) | PARCIAL | onCommand só em ExecutiveDashboard.tsx:276 e OperatorView.tsx:132; OEE, Efficiency, TPM, Gamification, Security, Traceability, Index, Machines, KPI sem | Ligar ação real ou tirar o botão de voz. |  |
| A.18b.139 (A1115) | onFID depreciada ao lado de onINP | PARCIAL | src/main.tsx:4,42 onFID; :45 onINP | Remover onFID. |  |
| A.18b.32 ((sem ID)) | 14 botões sem handler e 30 componentes órfãos | NÃO VERIFICÁVEL | graphify-out/dead-code-candidates.json = 176 candidatos (era 164, exigem triagem manual). Botões: WeeklyCalendar.tsx:363 `onExportPdf={() => {}}` ainda vazio; filtro de LogisticsPage removido (0ac065ea) | Triagem manual dos candidatos; contagem exata de botões sem handler não reproduzível por grep. |  |

### A.19 — Offline, app instalável e desempenho — 50 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.19.6 | Predictive back no PWA Android | PENDENTE | manifest.json:6; nenhuma ocorrência de 'predictive' de navegação | decisão do dono (etapa [DONO]) |  |
| A.19.7 | Atalho /jobs do PWA abre 404 | PENDENTE | manifest.json:71 "/jobs"; AppRoutes.tsx:273 path="*" → NotFound; sem rota /jobs | redirect /jobs→/kanban ou trocar o atalho |  |
| A.19.8 | PullToRefresh órfão nas telas de operação | PENDENTE | só src/hooks/use-pull-to-refresh.tsx e src/components/mobile/PullToRefresh.tsx; nenhum uso | adotar em /operator,/pending,/packaging,/kiosk ou apagar | #500 parcial |
| A.19.9 | Orientação livre no PWA | PENDENTE | manifest.json:9 "portrait-primary" | trocar para "any" + e2e 1280×800/800×1280 |  |
| A.19.14 | Atalho '/jobs' abre NotFound (duplicata de A.19.7) | PENDENTE | idem A.19.7 | idem A.19.7 |  |
| A.19.15 | error_logs lido com RLS que nunca casa (user_id NULL) | PENDENTE | logger.ts sem user_id no insert (:115); snapshot policies.md:70-71 só SELECT own; stats error_logs ~2.9M/1.3GB | gravar user_id + policy de leitura p/ staff + índice | #500 resolve |
| A.19.21 | Gate de budget por rota ignora imports estáticos | PENDENTE | scripts/bundle-report.mjs sem leitura de imports/dynamicImports; PR #498 (aberta) ataca | fechamento transitivo via manifest | #498 resolve |
| A.19.27 | A0820 MobilePullToRefresh sem importador | PENDENTE | src/components/mobile/PullToRefresh.tsx sem importadores | excluir ou adotar | #500 resolve |
| A.19.29 | A0785 OfflineOverlay/NetworkStatusIcon sem consumidor | PENDENTE | useNetworkStatus.tsx:278,340 sem import fora do arquivo | excluir |  |
| A.19.32 | Etapa 139 manifest e ícones | PENDENTE | manifest.json:8,9,17,71 (orientation, purpose "maskable any", /jobs); index.html theme-color diferente | corrigir manifest/ícones |  |
| A.19.33 | Etapa 140 robots.txt interno | PENDENTE | public/robots.txt todos "Allow: /"; sem noindex | bloquear indexação (sistema interno) |  |
| A.19.36 | Etapa 147 framer-motion no shell | PENDENTE | src/routes/AppRoutes.tsx:4 import estático AnimatePresence | reduzir uso no shell |  |
| A.19.37 | Etapa 148 fontes sem bloquear pintura | PENDENTE | index.html:74-76 Google Fonts; public/fonts não existe | self-host/preload |  |
| A.19.38 | Etapa 151 SystemMonitoringPage x wrapper recharts | PENDENTE | SystemMonitoringPage.tsx:36 `from "recharts"`; src/lib/recharts.ts existe | trocar import |  |
| A.19.39 | Etapa 152 joyride/confetti/exceljs sob demanda | PENDENTE | SettingsGeneralTab.tsx:8 import estático de SystemOnboarding; TPMReports.tsx:11 e ReportBuilderPage.tsx:51 lib/excel estático | import() dinâmico |  |
| A.19.40 | Etapa 153 orçamento de bundle x chunks reais | PENDENTE | bundle-budget.json vendor-forms/vendor-i18n sem chunk; sem vendor-dnd/sentry; vite.config.ts:150 'dayjs' | alinhar budget (PR #498 aberta) | #498 resolve |
| A.19.41 | Etapa 154 virtualizar listas | PENDENTE | react-virtual só em PendingJobsView, CalendarTimeline, PendingQueue, TraceabilityPage | virtualizar as 6 telas citadas |  |
| A.19.42 | Etapa 159 unificar offline | PENDENTE | AppProviders.tsx:86-87 OfflineSyncProvider + NetworkStatusProvider | unificar |  |
| A.19.44 | A0832 OfflineOverlay (dup A.19.29) | PENDENTE | idem A.19.29 | idem |  |
| A.19.52 | A1189 OfflineOverlay (dup) | PENDENTE | idem A.19.29 | idem |  |
| A.19.56 | A1191 requestPersistentStorage sem chamador | PENDENTE | offlineStorage.ts:283-289 só testes usam | chamar na inicialização offline |  |
| A.19.4 | Prefetch de rota no mobile (touchstart) | PARCIAL | NavButton.tsx:35 só hover/foco; MobileNavigation.tsx sem prefetch/touchstart | prefetch no toque e limite de 2 simultâneos |  |
| A.19.5 | Aviso quando o chunk da rota falha | PARCIAL | lazyWithRetry.ts:84-92 ainda faz `throw` após o reload único; sem boundary por rota | tela "Não consegui carregar" por rota + evento + teste |  |
| A.19.10 | Fila offline com estado por item | PARCIAL | useOfflineSync.ts retorna failedActions; nenhum .tsx usa failedActions/clearFailedActions | lista por item (aguardando/enviando/falhou) + e2e |  |
| A.19.12 | Avisar nova versão do app | PARCIAL | sw.js:24 skipWaiting automático; sem updatefound/controllerchange em src/ | faixa "Nova versão — Recarregar" preservando rota |  |
| A.19.17 | SystemMonitoringPage: 4 hooks em polling sem enabled | PARCIAL | useCronHealth.ts:35 agora 300_000 (6b9b9110 #481); useMonitoringData.ts:31 30_000; useSystemStatusSummary.ts:61 120_000; SystemMonitoringPage sem `enabled` | condicionar por aba visível |  |
| A.19.19 | jobsService.getAll sem limit + joins | PARCIAL | getAll (jobsService.ts:137-148) sem join de techniques (JobListRow) e realtime agrupado (4a651eca), mas sem .limit/.range; useJobs.ts:122-124,142-144,162-164 ainda 3 invalidates por mutação | paginar consumidores (usePaginatedJobs) | #500 parcial |
| A.19.22 | Fotos de evidência (compressão/limite/upload serial) | PARCIAL | src/lib/imageCompression.ts; ProductionRegistrationModal.tsx:156-157 compressImage + mapComLimite(…,3); 00b65919; buckets 10MB (snapshot storage.md) | — — rebaixado na verificação: Aplicar compressImage + mapComLimite em LotInspectionsTab.tsx:53-67 e compressImage em packagingService.uploadDefectPhoto (antes da checagem de 10 MB). |  |
| A.19.23 | A0099 watchers/prefetch saveData | PARCIAL | AppProviders.tsx:26-28 imports estáticos; prefetch.ts/useRoutePrefetch.ts sem saveData/effectiveType | lazy dos watchers; respeitar Data Saver; medir LCP/INP |  |
| A.19.24 | A0096 budget dedicado de CSS / exceção aprovada | PARCIAL | bundle-budget.json:5 maxAssetKb 500, "/":800; sem fluxo de exceção | budget de CSS, entrypoint "/" ≤250, waiver | #498 parcial |
| A.19.25 | A0132 baixar budget "/" e lazy do DashboardExport | PARCIAL | lazy feito (Index.tsx:43); bundle-budget.json "/":800 | reduzir budget para 250 |  |
| A.19.30 | A0235 doc diz vite-plugin-pwa | PARCIAL | docs/agentes/arquitetura.md:75 ainda "PWA via vite-plugin-pwa"; PWA real manual (sw.js, main.tsx) | corrigir texto |  |
| A.19.31 | A0517 tipos create_lot/record_maintenance sem fluxo | PARCIAL | offlineStorage.ts:12 tipos; nenhum produtor; replay cai em default 'retry' | implementar ou remover os tipos |  |
| A.19.34 | Etapa 141 SW versão e aviso de update | PARCIAL | BUILD_ID feito (#372); sem updatefound/controllerchange; console.log sw.js:20,113,166,195 | aviso de atualização, remover logs |  |
| A.19.45 | A0331 fetchAllRows / getAll | PARCIAL | fetchAllRows em 5 consumidores + useCronHealthHistory (cursor); jobsService.getAll sem limit; sem regra de lint | migrar lista da ADR 0003 + guard | #500 parcial |
| A.19.46 | A0104 fila offline/quota/e2e | PARCIAL | offlineQueue.ts quarentena por ownerId; tests/e2e/offline.spec.ts 1 test | teste de quota cheia, de SW, e2e |  |
| A.19.47 | A0102 fontes/avif/ícones | PARCIAL | index.html:74-76; sem public/fonts; sem .avif | self-host de fontes |  |
| A.19.48 | A0098 libs pesadas estáticas | PARCIAL | html2canvas/jspdf agora dinâmicos; qrcode.react estático em 9 arquivos | lazy do qrcode |  |
| A.19.49 | A0025 offline: listeners e criptografia | PARCIAL | navigator.onLine em 6 arquivos; sem criptografia; quarentena no SIGNED_OUT ok | centralizar listeners |  |
| A.19.50 | A1109 dois providers offline | PARCIAL | AppProviders.tsx:12,16,86-87 | consolidar |  |
| A.19.51 | A1382 registerProductionOffline sem chamador | PARCIAL | useOfflineSync.ts:653,796 só no hook | ligar na UI do operador |  |
| A.19.53 | OfflineProvider citado no doc não existe | PARCIAL | arquitetura.md:54,75 ainda citam OfflineProvider | corrigir doc |  |
| A.19.54 | A1123 paginação (.range / infinite) | PARCIAL | 14 usos de .range(, 1 useInfiniteQuery; max_rows 1000 (snapshot) | paginar listagens grandes |  |
| A.19.55 | A0081 providers globais / zustand | PARCIAL | AppProviders.tsx:74-96 (21 itens); zustand package.json:144 com 0 imports | decidir zustand; mover providers de feature |  |
| A.19.58 | A0103 SW Workbox/prompt de update | PARCIAL | cache versionado e SWR feitos; sw.js:24 skipWaiting automático; main.tsx register sem onupdatefound | prompt de atualização |  |
| A.19.59 | A0175 upgrade de SW sem teste/doc | PARCIAL | tests/e2e/offline.spec.ts:44 aborta o SW; arquitetura.md:75 | teste de troca de versão + doc |  |
| A.19.11 | Teste de carga de navegação no tablet real | NÃO VERIFICÁVEL | depende do dono liberar o tablet; docs/relatorios não existe | medição em dispositivo real |  |
| A.19.16 | PERF-01/02/03 custo do painel de erros / polling / truncamento | NÃO VERIFICÁVEL | EXPLAIN em produção não feito; partes de código: ver A.19.17/18 | medir custo real da query de error_logs |  |
| A.19.26 | A0208 cobertura offlineStorage ≥70% | NÃO VERIFICÁVEL | testes existem; sem relatório de cobertura | rodar cobertura |  |
| A.19.57 | A0133 Core Web Vitals sem gate/relatório | NÃO VERIFICÁVEL | main.tsx:4,41-45 envia ao Sentry; sem lighthouserc | metas p75 + coleta (depende de Sentry) |  |

### A.20 — Banco: regras de acesso (RLS), funções, triggers, grants e migrations — 144 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.20.109 | A1229 FKs de auditoria apontam p/ auth.users (embed profiles) | COM FALHA (verificação: ajustado) | tables/public/job_status_audit.md:35, machine_event_audit.md:33, technical_sheet_audit.md:35 → auth.users; embeds em src/features/admin/hooks/useDetailedAuditTrail.ts:52,71 e src/hooks/technical-sheets/useTechnicalSheetsQueries.ts:218 `profiles:user_id (display_name, avatar_url)`; profiles não tem display_name | Apontar FKs p/ public.profiles e corrigir a coluna (quebra o histórico da ficha técnica) — ajuste: display_name só aparece em useTechnicalSheetsQueries:218. O useDetailedAuditTrail usa full_name, que existe; nele a quebra é só a FK para auth.users. A correção pode ser mudar as FKs ou buscar profiles à parte, como pr489 fez para a OS. | PR #500 parcial |
| A.20.1 | SET search_path nas 5 funções SECURITY DEFINER | PENDENTE | lint:7-11 ainda 5 ALTA secdef_mutable_search_path; fn:25,42,81,107,108 coluna search_path vazia | Migration ALTER FUNCTION ... SET search_path nas 5 (DDL, dono aprova) | #500 resolve |
| A.20.3 | Retenção de error_logs 7–14 dias + VACUUM | PENDENTE | functions/public/purge_old_logs__*.sql:26 ainda `INTERVAL '30 days'`; stats.md:18 error_logs ~2,9M linhas / 1,3 GB; só #356 (agrupar repetições no front) entrou | CREATE OR REPLACE purge_old_logs com 7–14 dias + janela de VACUUM FULL combinada com o dono | #500 parcial |
| A.20.4 | Banco reconhecer admin nas policies que o front libera | PENDENTE | pol:93-97 jobs, :27-28 blocked_ips, :88-89 ip_allowlist, :206-207 rate_limit_settings, :216 role_permissions sem 'admin'; app_private.has_role compara papel exato; só erp_api_keys ganhou admin (20261130000100) | Migration incluindo admin nessas policies + teste com conta admin | #500 resolve |
| A.20.5 | Remover policy 'Anyone can see defects' | PENDENTE | pol:156 `packaging_defects | Anyone can see defects | #500 resolve |
| A.20.6 | Permissão por coluna em jobs p/ operador | PENDENTE | gr: public.jobs authenticated com UPDATE na tabela inteira; pol:97 só por linha | Levantar colunas gravadas pelo front, REVOKE/GRANT UPDATE por coluna | #500 resolve |
| A.20.7 | is_staff() sem is_active | PENDENTE | functions/public/is_staff__*.sql: `WHERE user_id = auth.uid() AND role IN (...)` sem is_active (has_role tem) | Recriar is_staff com `AND is_active = true` | #500 resolve |
| A.20.9 | INSERT aberto a autenticado em error_logs/shift_handovers/telemetry_traces | PENDENTE | pol:70, :224, :279 `(SELECT auth.uid()) IS NOT NULL` | Trocar por has_any_active_role() (+ participante em shift_handovers) | #500 resolve |
| A.20.10 | Índice único de reset pendente por e-mail | PENDENTE | tables/public/password_reset_requests.md índices: só email/status/reviewed_by/pkey, nenhum único parcial; anon pode INSERT (pol:172) | CREATE UNIQUE INDEX ... WHERE status='pending' após checar duplicatas | #500 resolve |
| A.20.11 | Default privileges de public dão tudo a anon/authenticated | PENDENTE | gr (seção Default privileges): `public | postgres | #500 resolve |
| A.20.12 | Policies de bloqueio como RESTRICTIVE | PENDENTE | pol: 334 PERMISSIVE vs 3 RESTRICTIVE (as 3 são AAL2 de user_roles); audit_log :18, bitrix24_oauth_* :22-23, job_status_audit :90, login_lockouts :102 ainda PERMISSIVE false | Recriar como AS RESTRICTIVE só p/ escrita | #500 resolve |
| A.20.13 | Remover índices e CHECKs duplicados | PENDENTE | idx:35,37,38 audit_log 3 índices idênticos; tables/public/inventory_items.md:38,40,41 3 CHECKs iguais; nenhum DROP INDEX em migrations desde 2026-06 | DROP INDEX dos 2 não usados + DROP CONSTRAINT de 2 CHECKs | #500 resolve |
| A.20.14 | auth.uid()/jwt() em subselect nas policies | PENDENTE | lint: 81 policy_auth_fn_not_wrapped (era 80; +1 da nova policy de erp_api_keys) | Migrations por lote de tabelas (itens 30–36) | #500 resolve |
| A.20.15 | Índices nas FKs packaging_defects/packaging_task_checklist | PENDENTE | lint: 4 fk_without_index (reported_by, checked_by, item_id + erp_api_keys.created_by) | 4 CREATE INDEX | #500 parcial |
| A.20.16 | REPLICA IDENTITY FULL em packaging_defects/tasks | PENDENTE | realtime.md:26-27 `default`; lint: 25 realtime_replica_identity (subiu; entrou password_reset_requests) | ALTER TABLE ... REPLICA IDENTITY FULL (idem demais 23 tabelas) | #500 resolve |
| A.20.17 | Mover pg_net de public p/ extensions | PENDENTE | extensions.md:6 pg_net schema public; lint extension_in_public; cron.md 4 jobs net.http_post (ids 13,39,40,41) | Decisão do dono; se aprovar, ALTER EXTENSION pg_net SET SCHEMA extensions fora do pico |  |
| A.20.19 | RLS por operação em lot_quality_inspections | PENDENTE | pol:107 ALL has_any_active_role | Migration por comando | #500 resolve |
| A.20.20 | RLS por operação em machine_downtime | PENDENTE | pol:110 ALL has_any_active_role | Migration por comando; DELETE só elevado | #500 resolve |
| A.20.21 | RLS por operação em maintenance_item_responses | PENDENTE | pol:126 ALL has_any_active_role | Migration por comando | #500 resolve |
| A.20.22 | RLS por operação em shift_handover_checklist | PENDENTE | pol:221 ALL has_any_active_role | Migration por comando restrita a participante/autor | #500 resolve |
| A.20.23 | RLS por operação em shift_occurrences | PENDENTE | pol:227 ALL amplo ao lado das finas :230-232 (anula) | DROP da policy ALL | #500 resolve |
| A.20.24 | RLS por operação em shift_pending_tasks | PENDENTE | pol:233 ALL amplo ao lado das finas :236-239 | DROP da policy ALL | #500 resolve |
| A.20.25 | RLS por operação em tpm_execution_alerts | PENDENTE | pol:280 ALL has_any_active_role | Migration por comando | #500 resolve |
| A.20.26 | RLS por operação em tpm_execution_parts | PENDENTE | pol:283 ALL has_any_active_role | Migration por comando | #500 resolve |
| A.20.27 | RLS por operação em tpm_execution_supplies | PENDENTE | pol:286 ALL has_any_active_role (+ INSERT :285) | Migration; UPDATE/DELETE restritos | #500 resolve |
| A.20.28 | RLS por operação em tpm_notification_queue | PENDENTE | pol:294 ALL é a única policy | Migration por comando | #500 resolve |
| A.20.29 | RLS por operação em tpm_severity_configs | PENDENTE | pol:301 ALL has_any_active_role (operador altera severidade) | Escrita só p/ papel elevado | #500 resolve |
| A.20.30 | Subselect nas 5 policies de user_roles | PENDENTE | lint: 5 linhas user_roles (ex.: pol:325-326 usam auth.uid() cru) | Migration _rls_subselect_user_roles | #500 resolve |
| A.20.31 | Subselect nas policies de embalagem (6 tabelas) | PENDENTE | lint: packaging_defects 4, tasks 3, sla_overrides 3, task_checklist 1, settings 1, checklist_items 1 = 13 | Migration do grupo | #500 resolve |
| A.20.32 | Subselect nas policies de turno | PENDENTE | lint: shift_occurrences 3 + shift_pending_tasks 3 | Migration do grupo | #500 resolve |
| A.20.33 | Subselect nas policies de manutenção (8 tabelas) | PENDENTE | lint: 13 alertas (tpm_executions 3, schedules 2, alerts 2, parameter_alerts 2, +4×1) | Migration do grupo | #500 resolve |
| A.20.34 | Subselect nas policies de storage.objects | PENDENTE | lint: 6 linhas storage.objects | Migration das 6 policies | #500 resolve |
| A.20.35 | Subselect nas policies de registro/telemetria (11 tabelas) | PENDENTE | lint: 1 alerta em cada das 11 tabelas | Migration do grupo | #500 resolve |
| A.20.36 | Subselect nas policies restantes | PENDENTE | lint: restantes 17 + energy_* 9 + erp_api_keys 1 (novo) | Migration do grupo, incluindo energy_* e erp_api_keys fora do plano | #500 resolve |
| A.20.37 | Descontinuar gatilho tr_audit_job_changes | PENDENTE | trg:27 enabled em public.jobs | Comparar corpos e DROP TRIGGER (depende da etapa 108) | #500 resolve |
| A.20.38 | Descontinuar gatilho trigger_log_job_status_change | PENDENTE | trg:35 enabled; job_status_history com 0 linhas | DROP TRIGGER + migrar leitores | #500 parcial |
| A.20.39 | Descontinuar gatilho audit_jobs | PENDENTE | trg:25 enabled (audit_trigger_func); tr_audit_job_status :28 também | Confirmar corpo e DROP TRIGGER | #500 parcial |
| A.20.40 | Restringir escrita de query_telemetry | PENDENTE | pol:203 WITH CHECK ainda com `(user_id IS NULL)` | Remover ramo NULL, exigir papel ativo, limite de volume | #500 parcial |
| A.20.41 | RESTRICTIVE no bloqueio de escrita em audit_log | PENDENTE | pol:18 ALL PERMISSIVE false | Recriar AS RESTRICTIVE p/ INSERT/UPDATE/DELETE |  |
| A.20.42 | RESTRICTIVE no bloqueio de escrita em job_status_audit | PENDENTE | pol:90 ALL PERMISSIVE false p/ anon, authenticated | Recriar AS RESTRICTIVE sem travar o gatilho definer | #500 resolve |
| A.20.45 | Admin/superusuário no front sem policy de escrita no banco | PENDENTE | ProtectedRoute.tsx:168-169 bypass total p/ admin; pol:93-97, :216 sem admin | Decidir: admin nas policies ou remover bypass; idem item 4 | #500 resolve |
| A.20.46 | AUT-05 front libera admin, RLS não reconhece | PENDENTE | mesmo estado do item 45 (jobs, role_permissions, blocked_ips) | Idem 4/45 | #500 resolve |
| A.20.48 | BD-03 produção sem PITR | PENDENTE | project-config.md:17 `"pitr_enabled": false`; dbAllowedCidrs 0.0.0.0/0 (:35) | Dono decide custo do PITR e fecha CIDR do banco |  |
| A.20.49 | BD-04 cinco SECURITY DEFINER sem search_path | PENDENTE | lint:7-11 idem item 1 | Idem item 1 | #500 resolve |
| A.20.50 | Cinco funções sem SET search_path (migration prometia cobrir) | PENDENTE | lint:7-11; fn:25,42,81,107,108 config vazia vs fn:66 `search_path=public` | Idem item 1 | #500 resolve |
| A.20.51 | packaging_defects 'Anyone can see defects' anula escopo | PENDENTE | pol:156 true + :157,159,160 restritas por OR sem efeito | Idem item 5 | #500 resolve |
| A.20.52 | BD-05 policy USING(true) ainda ativa | PENDENTE | pol:156 | Idem item 5 | #500 resolve |
| A.20.54 | is_staff() ignora is_active (staff desativado lê tudo) | PENDENTE | pol:188 e :326 usam is_staff(); função sem is_active | Idem item 7 | #500 resolve |
| A.20.55 | BD-07 is_staff não filtra papel ativo | PENDENTE | idem | Idem item 7 | #500 resolve |
| A.20.57 | Escrita só por auth.uid() IS NOT NULL (3 tabelas) | PENDENTE | pol:70, :224, :279 | Idem item 9 | #500 resolve |
| A.20.58 | Índice único de reset pendente inexistente (anônimo inunda fila) | PENDENTE | índices de password_reset_requests sem único; pol:172 anon INSERT (status='pending'); tabela agora no Realtime (20261203140000, sem REPLICA IDENTITY FULL) | Idem item 10 | #500 resolve |
| A.20.59 | BD-11 default privileges dão DML/EXECUTE a anon/authenticated | PENDENTE | gr Default privileges public (postgres e supabase_admin) com anon=arwdDxtm/X | Idem item 11 | #500 parcial |
| A.20.60 | BD-13 bloqueio PERMISSIVE false em vez de RESTRICTIVE | PENDENTE | 334 PERMISSIVE / 3 RESTRICTIVE | Idem item 12 | #500 resolve |
| A.20.62 | Cron health: 2 varreduras ordenadas por job | PENDENTE | functions/public/get_cron_health__*.sql: laço com `ORDER BY d.start_time DESC LIMIT 1` por job; purge_old_logs sem cron.job_run_details | Reescrever em 1 consulta por job + podar job_run_details | #500 resolve |
| A.20.63 | BD-17 shipments sem UNIQUE(job_id) nem CHECK de status | PENDENTE | tables/public/shipments.md constraints só pkey + 2 FKs (a FK RESTRICT de 20261128120000 é outra coisa) | UNIQUE(job_id) + CHECK em status | #500 resolve |
| A.20.64 | BD-18 índices/CHECKs duplicados | PENDENTE | idx:35-38; stats.md:156-157 idx_audit_log_entity/_created 128 KB sem uso | Idem item 13 | #500 resolve |
| A.20.65 | Policies reavaliam auth.uid() por linha | PENDENTE | lint: 81 | Idem item 14 | #500 resolve |
| A.20.66 | Três FKs sem índice | PENDENTE | lint: 4 fk_without_index | Idem item 15 | #500 resolve |
| A.20.67 | packaging_* no Realtime sem REPLICA IDENTITY FULL | PENDENTE | realtime.md:26-27 default | Idem item 16 | #500 resolve |
| A.20.68 | pg_net no schema public | PENDENTE | extensions.md:6 | Idem item 17 |  |
| A.20.71 | Race no hash do audit log (sem advisory lock) | PENDENTE | functions/public/audit_trigger_func__*.sql e process_audit_log_hashing__*.sql sem pg_advisory/FOR UPDATE (grep vazio) | Lock antes de ler o último hash |  |
| A.20.72 | A0810 src/schemas/index.ts morto | PENDENTE | src/schemas/index.ts (7 linhas) existe; grep `@/schemas` e imports relativos fora do próprio arquivo = 0 | Remover o arquivo (ou usar) |  |
| A.20.76 | anon com DELETE/INSERT/UPDATE/TRUNCATE em tabelas public | PENDENTE | gr: 126 tabelas public com anon `DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE` (únicas exceções são storage.*) | Migration REVOKE por domínio com rls-regression de rede |  |
| A.20.78 | 5 funções SECURITY DEFINER sem SET search_path | PENDENTE | lint:7-11 | Idem item 1 | #500 resolve |
| A.20.82 | A0159 relatório de drift schema vivo × migrations | PENDENTE | `find docs -iname '*drift*'` vazio; novo: 4 versões no banco sem arquivo (ver Achados novos) | Gerar relatório de drift e migrations corretivas |  |
| A.20.86 | ENVIRONMENTS.md: extrair DDL do ref whnnzdreuwxczxelvqjh | PENDENTE | ENVIRONMENTS.md:34 `[ ]`; sem DDL extraída no repo | Dono (acesso ao projeto externo) |  |
| A.20.88 | Etapa 288 REVOKE anon em escrita de embalagem/alerta | PENDENTE | lint: assign_packaging_task, record_packaging_defect, check_and_notify_kpi_alert, increment_sheet_view_count ainda rpc_anon_executable; 20261129230000 reforça GRANT p/ authenticated sem REVOKE anon | REVOKE anon nas 4 | #500 resolve |
| A.20.89 | Etapa 86 grants amplos de anon | PENDENTE | gr idem item 76 | Idem item 76 |  |
| A.20.90 | Etapa 87 default privileges anon | PENDENTE | gr Default privileges | Idem item 11 | #500 parcial |
| A.20.91 | Etapa 88 search_path nas 5 funções | PENDENTE | lint:7-11 | Idem item 1 | #500 resolve |
| A.20.93 | Etapa 90 policy true de packaging_defects | PENDENTE | pol:156 | Idem item 5 | #500 resolve |
| A.20.94 | Etapa 91 policies duplicadas em profiles/user_roles | PENDENTE | pol:187-193 profiles 4 SELECT + 2 UPDATE iguais; :320-327 user_roles 4 SELECT e vários ALL/UPDATE sobrepostos | Consolidar em 1 policy por operação |  |
| A.20.95 | Etapa 92 roles=public em vez de authenticated | PENDENTE | pol: 107 policies com role public (era 108); jobs :94-96, profiles :189-190, user_roles :322 | Trocar TO public por authenticated |  |
| A.20.101 | A0198 lint SQL / template de migration / audit no CI | PENDENTE | grep squawk\|sqlfluff = 0; `grep audit/run .github/workflows` = 0; sem template de migration | Job de lint SQL, regra de timestamp duplicado e template com rollback |  |
| A.20.102 | A0161 DROP INDEX de índices sem uso | PENDENTE | stats.md:156-158 idx_audit_log_entity e _created (128 KB), idx_telemetry_traces_trace_id (760 KB) nunca usados; sem DROP INDEX novo | Migration DROP INDEX ou justificativa | #500 parcial |
| A.20.108 | A1118 baseline/consolidação das migrations | PENDENTE | 285 arquivos no repo, 288 no banco; 194 com nome UUID | Baseline ou decisão de manter |  |
| A.20.110 | A1119 audit_trigger_func sem lock | PENDENTE | audit_trigger_func__*.sql lê último hash e insere sem lock; 20261121110000 tratou outro bug | Idem item 71 |  |
| A.20.115 | A0188 teste SQL de AAL2 em user_roles | PENDENTE | supabase/tests inexistente; db-admin.yml só simula | pgTAP/script CI aal1×aal2 |  |
| A.20.118 | A0232 policy true + docs de tabelas dropadas | PENDENTE | pol:156 true; docs/estado/rls-inventario.md:17,19,20 e docs/ARCHITECTURE.md:209 ainda citam packaging_waste/equipment (dropadas em 20261001150000:23-24) | DROP da policy + limpar docs | #500 parcial |
| A.20.120 | A0660 policy 'Operators view defects' sem efeito | PENDENTE | pol:156 + :159 (OR inócuo) | Idem item 5 | #500 resolve |
| A.20.125 | A0857 rls_test_results sem uso | PENDENTE | tables.md:94 existe; grep src = só types.ts; função test_rls_policies ausente | Dropar a tabela ou dar uso |  |
| A.20.128 | 5 funções SECDEF sem search_path (lint ALTA) | PENDENTE | lint:7-11 | Idem item 1 | #500 resolve |
| A.20.129 | A0876 mesmos 5 lints ALTA | PENDENTE | lint:7-11 | Idem item 1 | #500 resolve |
| A.20.130 | A1337 5 funções sem SET search_path | PENDENTE | lint:7-11; 20261008160000_runtime_config_edge_auth.sql e 20261108000001_business_rules_ddl.sql sem SET | Idem item 1 | #500 resolve |
| A.20.132 | A0126 backup-scheduler fora do pg_cron + 5 funções | PENDENTE | cron.md ids 3,7,9,12,13,22,35,39,40,41 (sem backup-scheduler); supabase/functions/REGISTRY.md:30 `painel — não versionado`; lint ALTA 5 | Versionar o agendamento e item 1 | #500 resolve |
| A.20.133 | A1105 5 lints ALTA | PENDENTE | lint:7-11 | Idem item 1 | #500 resolve |
| A.20.136 | A0078 lint de fronteiras entre módulos + ADR | PENDENTE | eslint.config.js sem restricted-imports/boundaries/no-cycle; docs/adr sem ADR de módulos | Regra de fronteira + ADR |  |
| A.20.140 | A0858 technical_sheet_audit_logs sem uso | PENDENTE | tables.md:113 existe; só types.ts referencia | Dropar/usar |  |
| A.20.141 | A0859 technical_sheet_versions sem uso | PENDENTE | só types.ts referencia | Dropar/usar |  |
| A.20.2 | Migração de dados p/ evidências com link expirado | PARCIAL | supabase/migrations/20261129250000_etapa022_normalizar_evidencias.sql (PR #386) listada em migrations.md do snapshot; src/lib/storage.ts:25 uploadOwnedFile + :54 parseStoredFileRef; resgate extra em 20261204120000 (PR #461, ainda não no snapshot) | Nada; amostra de 10 linhas pré-UPDATE não comprovável — rebaixado na verificação: Descobrir por que o deploy.yml não aplicou a migration 20261204120000 e aplicá-la pelo fluxo oficial (DDL em produção: item 8, com o dono). |  |
| A.20.8 | Policies ALL amplas com has_any_active_role() | PARCIAL | pol: ALL restantes em 11 tabelas (lot_quality_inspections :107, machine_downtime :110, maintenance_item_responses, shift_handover_checklist, shift_occurrences, shift_pending_tasks, tpm_execution_alerts/parts/supplies, tpm_notification_queue, tpm_severity_configs :301); energy_alerts já por comando | Separar por comando nas 11 tabelas (uma migration por tabela) | #500 resolve |
| A.20.18 | RLS por operação em energy_alerts | PARCIAL | pol:54-56 INSERT/UPDATE/DELETE por papel (inclui operator no DELETE), pol:57 SELECT has_any_active_role() ao lado de pol:58 has_permission('energy:read') | Tirar operator do DELETE, remover SELECT amplo, testes | #500 parcial |
| A.20.43 | Revogar de anon as funções de papel | PARCIAL | fn:70 has_role só service_role (ok); fn:63 get_user_role, :68 has_any_active_role, :75 is_staff ainda `anon, authenticated, service_role`; lint rpc_anon_executable p/ as 3 | REVOKE EXECUTE FROM anon/PUBLIC nas 3 | #500 resolve |
| A.20.44 | F-002 admin puro não vê lista de solicitações | PARCIAL | supabase/functions/approve-password-reset/index.ts:40 aceita admin; pol:173-175 SELECT/UPDATE só coordinator/manager; docs/pendencias/F-002 `status: resolvida` (marcador, não prova) | Incluir admin nas policies SELECT/UPDATE de password_reset_requests |  |
| A.20.47 | Funções de papel executáveis por anon via RPC | PARCIAL | has_role corrigido; fn:63,68,75 + has_permission :69 e update_shipment_status :110 ainda c/ anon; lint rpc_anon 12 (era 13) | REVOKE nas funções de papel e revisão ampla das 12 | #500 resolve |
| A.20.53 | BD-06 quatro trilhas de auditoria em jobs | PARCIAL | trg:25,27,28,35 todos enabled; 20261121110000_fix_audit_triggers_old_values corrigiu só colunas old/new | Consolidar trilhas (itens 37–39) | #500 parcial |
| A.20.56 | Policy ALL anula policies finas / libera DELETE | PARCIAL | energy_alerts feito; 11 tabelas restantes (ver 8); em shift_occurrences/pending_tasks a ALL anula as finas | Idem item 8 | #500 resolve |
| A.20.61 | BD-14 painel de erros vazio (logger sem user_id) | PARCIAL | src/lib/logger.ts:149-168 enqueuePersist sem user_id (sem grep de user_id no arquivo); pol:71 SELECT exige user_id=auth.uid(); #356 só agrupou repetições | Gravar user_id do usuário logado nos logs persistidos | #500 resolve |
| A.20.70 | A0194 doc de policies ALL/contagem | PARCIAL | docs/ARCHITECTURE.md:196 ainda `326 policies` (snapshot 337); sem decisão registrada sobre cmd=ALL | Atualizar contagem e registrar decisão |  |
| A.20.77 | RPCs SECURITY DEFINER executáveis por anon | PARCIAL | lint: 12 (era 13): verify_audit_chain() removida em prod (CHANGELOG 2026-12-04), restam assign_packaging_task, check_and_notify_kpi_alert, get_public_tracking, get_user_role, has_any_active_role, has_permission, increment_sheet_view_count, is_staff, record_packaging_defect, rollup_cron_p95_daily, snapshot_cron_health, update_shipment_status | REVOKE anon nas 11 que não precisam (manter get_public_tracking) | #500 resolve |
| A.20.79 | A0381 doc diz DDL pendente (já aplicada) | PARCIAL | trg:29,31 trg_job_cancelled_hold_packaging e trg_validate_job_cancel_reason enabled; cron.md id 12 ativo; docs/contexto/regras/manual/regras-implementadas-2026-11.md:14-15 ainda `DDL pendente / aguardando dono` | Atualizar o doc para "implementada" |  |
| A.20.80 | A0011 schema-drift check só manual/informativo | PARCIAL | .github/workflows/migration-repair.yml:14 `workflow_dispatch`; :177 `Schema drift check (informativo)`, :179 `continue-on-error: true` | Rodar agendado/PR e falhar em drift |  |
| A.20.81 | A1338 create_operator/exec_sql/is_staff/log_role_changes sem CREATE nas migrations | PARCIAL | grep CREATE FUNCTION dessas 4 em supabase/migrations = 0 (só REVOKE/GRANT em 20260514211713 e 20260905120000); fn:75 is_staff sem migration | Versionar as 4 definições (rebuild limpo quebra policies de profiles/user_roles) | #500 parcial |
| A.20.83 | A1339 objetos só no banco, sem migration | PARCIAL | trg:19,95; pol:77,79,80,82,188,324,326; idx:95-96 idx_geo_blocking_logs_*; nenhuma migration cria | Versionar triggers/policies/índices fantasmas | #500 parcial |
| A.20.84 | A0893 migrations nos dois padrões de nome | PARCIAL | `ls supabase/migrations`: 285 arquivos, 194 no padrão UUID antigo + 91 descritivos | Consolidar/baselinar ou aceitar por escrito |  |
| A.20.85 | ENVIRONMENTS.md: inspecionar cron auto-promote-jobs-fallback | PARCIAL | cron.md id 13 ativo (net.http_post); supabase/ENVIRONMENTS.md:32 checkbox `[ ]` não marcado | Marcar o checkbox / formalizar |  |
| A.20.87 | Etapa 287 REVOKE anon em rotina/verificação | PARCIAL | verify_audit_chain: overload sem args removido em prod (migration 20261203120000, ver Achados novos); lint ainda lista rollup_cron_p95_daily e snapshot_cron_health | REVOKE anon em rollup/snapshot; investigar por que REVOKEs antigos não valem em prod | #500 resolve |
| A.20.92 | Etapa 89 13 RPCs executáveis por anon | PARCIAL | lint: 12 rpc_anon_executable (-1 verify_audit_chain) | REVOKE nas demais exceto get_public_tracking | #500 resolve |
| A.20.96 | Etapa 93 índices em FK e auth.uid() embrulhado | PARCIAL | parte das policies de jobs/profiles/user_roles já usa `(SELECT auth.uid())`; ainda 4 FKs sem índice, 81 policies, pg_net em public, 25 tabelas sem REPLICA IDENTITY FULL | Itens 14–17 | #500 parcial |
| A.20.97 | A0002 exec_sql sem teste de regressão | PARCIAL | fn:55 exec_sql só service_role; grep exec_sql em tests/.github/scripts = 0 | Teste CI que falhe se EXECUTE voltar a anon/authenticated |  |
| A.20.98 | A0152 teste de regressão do exec_sql | PARCIAL | scripts/rls-regression.mjs (201 linhas, não mudou desde 0292a5e) só testa technical_conversations | Idem 97 |  |
| A.20.99 | A0584 get_user_role exposta a anon | PARCIAL | fn:63 anon, authenticated, service_role (has_role :70 só service_role) | REVOKE anon em get_user_role | #500 resolve |
| A.20.100 | A0891 funções órfãs | PARCIAL | grep em src/ e supabase/functions/ (fora types.ts): check_tpm_schedules_notifications, create_operator, get_packaging_manifest, packaging_task_sla_status, process_tpm_notifications_cron = 0 chamadores (is_staff é usada por policies, não órfã) | Decidir remover/documentar as 5 |  |
| A.20.103 | A0196 índices nunca usados > 64 KB | PARCIAL | mesmos 3 índices (escopo já tinha caído de ~95 p/ 3) | Idem 102 | #500 parcial |
| A.20.104 | A1348 lints BAIXA/INFO abertos | PARCIAL | lint hoje: 5 ALTA, 1 extension_in_public, 4 fk_without_index, 81 policy_auth_fn_not_wrapped, 25 realtime_replica_identity, 12 rpc_anon_executable | Zerar por lote (itens 1, 14–17, 43/77) | #500 parcial |
| A.20.105 | A1087 matriz RLS completa | PARCIAL | scripts/rls-regression.mjs 201 linhas só cenários pontuais; sem matriz das 132 tabelas | Matriz tabela × operação × papel |  |
| A.20.106 | A0162 lint/rollback/db reset na CI de migrations | PARCIAL | grep `db reset\|db lint\|squawk` .github = 0; deploy.yml só guarda project_id | Lint SQL, template com rollback, reset efêmero |  |
| A.20.111 | A0004 refs legados / ENVIRONMENTS.md pendências | PARCIAL | vercel.json: 1 ocorrência do ref (report-uri); ENVIRONMENTS.md:30-34 mantém 4 `[ ]`; refs legados nas migrations 20260512110942 e 20260508115941 | Dono: secrets do CI, cron, DDL fantasma, rotação de chaves |  |
| A.20.112 | A1335 REVOKE anon em 5 RPCs | PARCIAL | verify_audit_chain() removida (fn:118 só a versão `_limit` c/ authenticated, service_role); fn:63 get_user_role, check_and_notify_kpi_alert, snapshot_cron_health, rollup_cron_p95_daily ainda com anon | REVOKE nas 4 restantes | #500 resolve |
| A.20.113 | A0061 RLS-regression/AAL2 | PARCIAL | scripts/rls-regression.mjs 1 cenário; sem supabase/tests; AAL2 server-side só em create-operator/update-operator | Suíte por tabela; decidir AAL2 nas demais functions |  |
| A.20.114 | A1108 AAL2 só em user_roles | PARCIAL | pol:317-319 únicas RESTRICTIVE; nenhuma outra tabela exige AAL2 | Decisão de produto do dono |  |
| A.20.116 | A1116 escrita livre p/ papel ativo | PARCIAL | energy_alerts corrigido; pol: 21 policies de escrita em public + 5 uploads em storage.objects ainda com has_any_active_role() | Restringir por dono/papel (itens 8, 117, 122) | #500 parcial |
| A.20.117 | RLS permissivo (hardening geral) | PARCIAL | pol: lot_movements INSERT, maintenance_records INSERT, pre_production_checklists INSERT/UPDATE, production_losses INSERT, spc_measurements INSERT, tpm_execution_supplies INSERT sem vínculo com o registro | Vincular escrita ao job/máquina do operador | #500 parcial |
| A.20.119 | A0880 policies sem TO role | PARCIAL | pol: 107 `public` (era 108), 228 `authenticated`, 2 `anon, authenticated` | Trocar TO public por authenticated (item 95) |  |
| A.20.121 | A0195 ampliar rls-regression | PARCIAL | scripts/rls-regression.mjs:162 só technical_conversations; ci.yml mudou (#485, #473) mas não o script | Cobrir user_roles, profiles, audit_log, packaging_* |  |
| A.20.122 | Resíduo RLS: 19 policies de escrita has_any_active_role | PARCIAL | mesma lista dos itens 8/116 (energy_alerts fora) | Restringir a coordenador/gestor | #500 parcial |
| A.20.123 | A0015 matriz manual de RLS | PARCIAL | docs/estado/rls-inventario.md datado 2026-09-24 (326 policies; hoje 337) | Matriz tabela×operação com dono/justificativa |  |
| A.20.124 | A0127 matriz +/- e app_private.runtime_config sem RLS | PARCIAL | tables/app_private/runtime_config.md RLS não, 0 policies; rls-regression 1 caso | Matriz + justificar schema privado |  |
| A.20.126 | A1238 runtime_config sem RLS | PARCIAL | runtime_config.md RLS não; schemas expostos `public,graphql_public` (project-config.md); runtime_config_get ainda sem search_path (lint) | Habilitar RLS + item 1 | #500 parcial |
| A.20.127 | A0060 gate de schema drift | PARCIAL | migration-repair.yml:14 só workflow_dispatch, :179 continue-on-error | Idem item 80 |  |
| A.20.131 | A0017 search_path + REVOKE anon | PARCIAL | lint ALTA 5 intactas; rpc_anon: verify_audit_chain() sumiu, restam snapshot_cron_health, rollup_cron_p95_daily, check_and_notify_kpi_alert, increment_sheet_view_count | Itens 1 e 87/88 | #500 resolve |
| A.20.134 | A0145 EXECUTE anon em RPCs sensíveis | PARCIAL | fn:44 check_and_notify_kpi_alert, :102 rollup, :105 snapshot_cron_health, :71 increment_sheet_view_count, :63 get_user_role com anon; verify_audit_chain corrigida; exec_sql ok (fn:55) | REVOKE ou checagem de papel no corpo | #500 resolve |
| A.20.135 | A0100 select('*') / N+1 / sem views | PARCIAL | `grep select('*') src` = 109 (era 116); fetchAllRows em 6 arquivos; views = 0 (README) | Colunas explícitas, views/RPCs agregadas, lint de limit | #500 parcial |
| A.20.137 | A0887 tabelas sem consumidor | PARCIAL | restam 4 sem `.from(...)` em src/ e supabase/functions/: technical_sheet_audit_logs, technical_sheet_versions, tpm_execution_audit_logs, rls_test_results; kpi_alerts tem leitor (useKPIAlerts.ts:47) | Dono decide dropar ou usar as 4 |  |
| A.20.138 | A0982 tabelas sem consumidor (4) | PARCIAL | idem 137 | Idem 137 |  |
| A.20.139 | A1139 tabelas sem consumidor, 0 linhas | PARCIAL | idem 137 (0 linhas em stats.md) | Idem 137 |  |
| A.20.142 | A0496 tpm_execution_audit_logs sem leitor | PARCIAL | trg: trigger_audit_tpm_execution enabled (escritor vivo), 0 linhas, sem leitor no app | Criar leitor ou aceitar como trilha técnica |  |
| A.20.144 | A0014 gen types vs remoto / casts `as never` | PARCIAL | `grep 'as never' src` (sem testes) = 28 (era 26); sem job de gen types + diff no CI | Job de diff de types.ts e tipar as RPCs |  |
| A.20.145 | A0054 teste funcional da RLS AAL2 de user_roles | PARCIAL | pol:317-319 ativa em prod; scripts/rls-regression.mjs sem user_roles/aal2; supabase/functions/_shared/auth.test.ts só testa o helper | Teste aal1 nega / aal2 permite no Postgres |  |
| A.20.69 | A0314 Security Advisor / contagem de migrations | BLOQUEADO NO BANCO | A contagem do documento ja foi corrigida (`prod-readiness.md:128` = **360** migrations, commit `b3ed35db5`; o conjunto atual tem 360 arquivos, zero sha256 repetido e zero timestamp repetido, depois de removidas 11 copias byte-identicas em `d80e1f2fc`). O que falta - reconciliar arquivos x versoes aplicadas e rodar o Security Advisor - exige banco no ar, e o Postgres de `uoujzvpecohinketylud` esta fora desde 05/12/2026 (ver `docs/estado/BLOQUEIO-BANCO-2026-12-05.md`). | Assim que `/health?services=db` voltar `healthy: true`: comparar `supabase_migrations.schema_migrations` com `supabase/migrations/` e rodar o Advisor |  |
| A.20.73 | A0884 operator_rankings CREATE IF NOT EXISTS | NÃO VERIFICÁVEL | migration 20260512174926:26; tabela existe em tables.md:70; comparar rebuild × produção exige rodar migrations | Rodar db reset efêmero e comparar |  |
| A.20.74 | A0885 operator_status_audit CREATE IF NOT EXISTS | NÃO VERIFICÁVEL | migration 20260512174926:47; tables.md:72 | Idem 73 |  |
| A.20.75 | A0158 CI de supabase start/db reset ×2 | NÃO VERIFICÁVEL | grep `db reset | supabase start` em .github scripts package.json = 0; precisa runner com Docker (decisão do dono) |  |
| A.20.107 | A0892 IF NOT EXISTS divergente | NÃO VERIFICÁVEL | achado original sem arquivo:linha | Reapresentar com alvo concreto |  |

### A.21 — Funções de servidor (Edge Functions) — 62 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.21.1 | Segredo APP_URL e domínio morto como padrão | PENDENTE | approve-password-reset/index.ts:9 e _shared/cors.ts:21 ainda ` |  | #500 resolve |
| A.21.3 | Decidir túnel external-db-bridge | PENDENTE | ACTIVE v355; config.toml:73; 0 chamadores em src; houve endurecimento (a88f67f2, 3cd00cbd: tabelas/admin) | Dono: desativar ou dar credencial por consumidor | #500 parcial |
| A.21.5 | Destino das dez funções sem uso | PENDENTE | Todas ACTIVE no snapshot; 05-PROGRESSO.md:284 `[ ]` | Lista ao dono + desativar/agendar | #500 parcial |
| A.21.8 | Destino de cleanup-security-logs | PENDENTE | ACTIVE; 05-PROGRESSO.md:308 `[ ]` | Dono decidir retenção/agendar | #500 resolve |
| A.21.9 | Destino de excel-export | PENDENTE | ACTIVE v355; 0 chamadores; REGISTRY.md:42,98 "manter por ora" | Dono confirmar e remover |  |
| A.21.10 | F-005 validate-login-ip órfã | PENDENTE | ACTIVE v357; 0 chamadores em src | Remover ou documentar |  |
| A.21.11 | Linha de base image-optimizer stub | RESOLVIDO `332280fdc` | Idem A.1.39 — função removida; item da linha de base fechado. | Feito | `332280fdc` |
| A.21.12 | Etapa 241 destino de image-optimizer | PENDENTE | 05-PROGRESSO.md:310 `[ ]` | Dono decidir |  |
| A.21.13 | Etapa 243 destino de security-alert | PENDENTE | 05-PROGRESSO.md:312 `[ ]`; sem cron; src só falso-positivo | Dono decidir | #500 resolve |
| A.21.14 | Etapa 244 destino de send-email-report | PENDENTE | 05-PROGRESSO.md:313 `[ ]`; sem cron/chamador (commit cf455bcf só ajustou idempotência) | Dono decidir | #500 resolve |
| A.21.15 | Etapa 245 destino de validate-login-ip | PENDENTE | 05-PROGRESSO.md:314 `[ ]` | Dono decidir |  |
| A.21.16 | Etapa 247 destino de cron-cleanup | PENDENTE | 05-PROGRESSO.md:316 `[ ]` | Dono decidir |  |
| A.21.21 | Seis functions leem segredos inexistentes | PENDENTE | Secrets sem RESEND/BACKUP/SENTRY/LOVABLE etc. | Dono criar ou desativar funções | #500 parcial |
| A.21.22 | A0330 verify_jwt=false (config.toml/ADR) | PENDENTE | config.toml:34-41 bitrix24-sync `verify_jwt=false` e :131 csp-report; comentário "Única function sem JWT" no config; ADR 0002:1,7 ainda "única" | Atualizar ADR/comentário (baixa prioridade: Bitrix sai) |  |
| A.21.23 | A1104 agregação em JS | PENDENTE | calculate-rankings:132-163 e send-email-report:164-187 forEach/reduce | Mover para SQL/RPC | #500 parcial |
| A.21.24 | A0155 CORS curinga sem CI | PENDENTE | `grep audit .github/workflows` vazio; package.json:56 só script manual | Rodar `npm run audit` no CI |  |
| A.21.25 | A0379 cron das demais funções | PENDENTE | cron.md 10 jobs; migration 20261129190000 só agenda 3 | Dono decidir/agendar | #500 parcial |
| A.21.29 | A0373 external-db-bridge órfã/ARCHITECTURE | PENDENTE | 0 chamadores; docs/ARCHITECTURE.md:16,144,163 ainda descrevem `invoke('external-db-bridge')` | Dono decidir; corrigir ARCHITECTURE |  |
| A.21.31 | A0753 image-optimizer stub | RESOLVIDO `332280fdc` | Idem A.1.39. | Feito | `332280fdc` |
| A.21.38 | A0374 image-optimizer 501 | RESOLVIDO `332280fdc` | Idem A.1.39. | Feito | `332280fdc` |
| A.21.41 | Etapa 40 schema nas 11 funções | PENDENTE | As 11 sem zod/safeParse (a maioria sem body) | Schema mínimo ou dispensar documentando |  |
| A.21.43 | Etapa 47 contratos no cliente | PENDENTE | `src/contracts/` não existe; 0 imports de _shared em src | Criar espelho de contratos |  |
| A.21.45 | A0312 image-optimizer | RESOLVIDO `332280fdc` | Idem A.1.39. | Feito | `332280fdc` |
| A.21.46 | A1082 image-optimizer deploy | PENDENTE | v340 ACTIVE, recebe deploy a cada mudança | Idem |  |
| A.21.49 | Envelope de erro `_shared/httpError.ts` | PENDENTE | arquivo não existe; `_shared` sem helper de envelope | Criar e migrar os 4 helpers |  |
| A.21.50 | deno.json / import map | PENDENTE | `supabase/functions/deno.json` ausente; nenhum workflow/config referencia import_map | Ligar ou remover import_map |  |
| A.21.51 | Helper readJsonBody | PENDENTE | Nenhum `readJsonBody` em supabase/ | Criar e migrar leituras de body |  |
| A.21.52 | Helper assertMethod | PENDENTE | Nenhum `assertMethod` | Criar e aplicar |  |
| A.21.58 | A0967 validate_contract.ts morto | PENDENTE | 79 linhas, 0 referências | Remover |  |
| A.21.60 | A1106 validate-login-ip morta | PENDENTE | Idem A.21.10 | Idem |  |
| A.21.62 | A0964 webhookPayloadSchema | PENDENTE | validation.ts:3, 0 importadores | Remover |  |
| A.21.63 | A0965 bitrix24DataSchema | PENDENTE | validation.ts:11, 0 importadores | Remover |  |
| A.21.64 | A0966 stripeDataSchema | PENDENTE | validation.ts:17, 0 importadores | Remover |  |
| A.21.2 | Chaves de máquina (CRON/WEBHOOK/BACKUP_API_KEY) | PARCIAL | backup-scheduler:42 `BACKUP_API_KEY`, cleanup-security-logs:17 `CRON_API_KEY`, validate-login-ip:49 `WEBHOOK_API_KEY\|\|CRON_API_KEY`: nenhuma existe → 401 sempre (falha fechada) | Padronizar em CRON_SECRET + par de provas 401/200 | #500 resolve |
| A.21.6 | Fixar versões supabase-js e zod | PARCIAL | import_map.json fixa 2.119.0/4.6.7 e 24+5 imports pinados (#377); restam 9 arquivos com `from 'npm:@supabase/supabase-js'` (aspas simples: approve-password-reset, cleanup-security-logs, tpm-notifications, update-operator, new-device-alert, daily-maintenance-summary, security-alert, create-operator, check-login-lockout) e `npm:resend` (new-device-alert:2) | Pinar esses 10 imports |  |
| A.21.7 | Destino de backup-scheduler | PARCIAL | Backup real via db-backup.yml (RUNBOOK.md:80-94); função ACTIVE, sem bucket `backups` | Dono registrar remoção e retirar config.toml/REGISTRY/openapi | #500 parcial |
| A.21.17 | DEP-02 funções sem chamador | PARCIAL | Restam sem chamador/cron: backup-scheduler, cleanup-security-logs, cron-cleanup, excel-export, external-db-bridge, image-optimizer, security-alert, send-email-report, tpm-notifications, validate-login-ip, health-check; metrics-collector/health-monitor/cron-alert-email já têm cron | Decidir as 11 |  |
| A.21.18 | Funções documentadas como pg_cron sem job | PARCIAL | cron.md 10 jobs; REGISTRY.md:30-57 ainda marca ~9 como "painel" sem job | Corrigir REGISTRY; agendar ou remover | #500 parcial |
| A.21.20 | INF-07 npm sem versão | PARCIAL | Idem A.21.6 (pin existe no import_map e em 29 imports; 9+1 sem versão) | Pinar os 10 |  |
| A.21.26 | A0029 imports/versões | PARCIAL | import_map pinado; deno.land/std@0.224.0 em 17 arquivos (`http/server.ts`) e 16 testes; aliases do import_map não usados | Migrar para `Deno.serve`/aliases; pinar |  |
| A.21.27 | A1122 lock/pins | PARCIAL | `deno.lock` na raiz (174 linhas); 9 imports sem versão (ver A.21.6) | Pinar; confirmar que o deploy usa o lock | #500 parcial |
| A.21.28 | A0378 README: contagem e exceção JWT | PARCIAL | Contagem 33 correta (README.md:3, 33 pastas); README.md:3-6 e :68-77 ainda dizem só csp-report sem JWT, mas bitrix24-sync também (config.toml:41) | Corrigir README |  |
| A.21.30 | A1215 bridge genérica | PARCIAL | Ainda select/insert/update/delete/upsert/rpc genéricos com service role; agora com allowlist de RPC/tabelas e testes (src/test/externalDbBridgePolicy.test.ts, a88f67f2) | Decisão do dono (desativar) | #500 parcial |
| A.21.32 | A0047 órfãs | PARCIAL | rate-limit-check removida (REGISTRY.md:100); metrics/health/cron-alert com cron; restam excel-export, external-db-bridge, validate-login-ip, image-optimizer, etc. | Decidir restantes |  |
| A.21.33 | A1129 órfãs (15) | PARCIAL | Idem; calculate-rankings só em useGamification.ts:133 | Idem |  |
| A.21.34 | A0053 authenticate()/jsonOk | PARCIAL | `authenticate(` em 11 de 33 index.ts; `jsonOk/jsonError` em 0 | Migrar as 22 restantes |  |
| A.21.35 | A0980 funções sem chamador | PARCIAL | Idem A.21.17 (11 de 33) | Decidir |  |
| A.21.36 | A0164 getUser local | PARCIAL | getUser local: erp-api 1, send-push-notification 1, check-login-lockout 1, bitrix24-sync 2, auto-promote-jobs 2, calculate-inventory-intelligence 1, security-alert 1; calculate-rankings 0 | Trocar por `authenticate()` |  |
| A.21.37 | A1103 Zod em edge | PARCIAL | 9 de 33 index.ts usam safeParse/_shared/validation (update-operator entrou) | Validar as 24 restantes |  |
| A.21.39 | A0364 READMEs e REGISTRY | PARCIAL | READMEs por função do snapshot: 12 linhas só metadados; REGISTRY.md 102 linhas mas :30,35,37,38,51 ainda "painel" | Atualizar REGISTRY; enriquecer READMEs |  |
| A.21.40 | Etapa 276 exportação em planilha | PARCIAL | excel-export/index.ts:89,93 `EXPORT_ROW_LIMIT=20000`, `.limit()`; função órfã (0 chamadores); 05-PROGRESSO marca "enunciado desatualizado" | Decidir destino (A.21.9) antes de paginar |  |
| A.21.42 | Etapa 44 validar resposta | PARCIAL | webhook-handler:51 valida resposta; erp-api/index.ts:6 importa `ERPListResponseSchema` sem usar; `ERPJobResponseSchema` só em teste | Aplicar em erp-api |  |
| A.21.44 | A1113 timeout em fetch | PARCIAL | Sem `AbortSignal.timeout`: check-login-lockout (1 fetch), health-monitor (2), cron-alert-email (1) | Acrescentar timeout nos 3 |  |
| A.21.47 | A0005 padrão auth/rate/cron | PARCIAL | authenticate 11, checkRateLimit 8, requireCronSecret 13, jsonOk 0; rateLimit.ts continua fail-open | Padronizar |  |
| A.21.48 | A0962 parseOrError | PARCIAL | 6 de 33 (approve-password-reset, ml-predictions, send-loss-risk-alert, validate-login-ip, send-tpm-email, check-login-lockout) | Adotar nas demais |  |
| A.21.53 | Padronizar preflight CORS | PARCIAL | `handleCorsPreflight` em 31 arquivos; 17 index.ts sem ele (ex.: tpm-notifications:65 `OPTIONS` manual) | Padronizar nas 17 |  |
| A.21.54 | CORS nas 4 funções sem header | PARCIAL | backup-scheduler e metrics-collector: 0 menções a cors/OPTIONS (cron-only); send-tpm-email e send-loss-risk-alert já têm | Decidir se cron-only dispensa CORS e documentar |  |
| A.21.55 | A0156 README bitrix24-sync hmac | PARCIAL | README.md:37 diz "user + hmac"; código usa token estático (bitrixWebhookAuth; commits 45a4195f, e3863452); `edge-sem-config` não é bloqueante em CI | Corrigir README (baixa prioridade: Bitrix sai) |  |
| A.21.56 | A0193 README verify_jwt | PARCIAL | README.md:3,5,68,70 vs config.toml:34-41 | Corrigir README |  |
| A.21.57 | A0031 REGISTRY com owner/AAL/timeout/SLO | PARCIAL | REGISTRY.md:26 ainda 4 colunas; sem script que valide o REGISTRY | Colunas + validação em CI |  |
| A.21.59 | A0091 contrato front↔edge | PARCIAL | 10 funções usam helpers _shared (era 9); 0 em src (produção) | Compartilhar schemas com o front |  |
| A.21.61 | A0963 schemas sem importador | PARCIAL | `_shared/validation.ts`: 10 schemas, 7 usados; webhookPayloadSchema, bitrix24DataSchema, stripeDataSchema com 0 importadores | Remover os 3 |  |

### A.22 — Testes e portão de qualidade (CI) — 226 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.22.1 | Quality Gate falhar fechado (CI-01/Et.035) | PENDENTE | .github/workflows/ci.yml:616-690: skipped/cancelled/abandoned seguem como aprovação (linha ~665); e2e saiu do needs (#473, :621-627) e só ganhou aviso no resumo (#492), sem issue automática | Reprovar 'skipped' causado por dependência falha e abrir issue quando o E2E estiver vermelho (workflow: aprovação do dono) | #500 resolve |
| A.22.5 | CI roda test:scripts e ci:test | PENDENTE | grep 'test:scripts/ci:test' em .github/workflows = 0; ci.yml:71 só quality:any; vitest.config.ts:34 ainda exclui **/scripts/** | Ligar os dois comandos no job lint (workflow: aprovação do dono) | #500 489  498 resolve |
| A.22.6 | Orçamento de pacote por rota com fechamento transitivo | PENDENTE | scripts/bundle-report.mjs:79-107 ainda casa chunk por nome (matched.reduce); sem imports/closure; nenhum commit no arquivo desde 0292a5e | Somar dependências estáticas do manifesto e reajustar bundle-budget.json | #500  498 resolve |
| A.22.11 | Testes da cadeia de alerta (cron-alert-email e health-monitor) | PENDENTE | ls supabase/functions/cron-alert-email e health-monitor = só index.ts; latestPerJob/isProblem (index.ts:66,75) sem export | Exportar funções puras e criar index.test.ts (ficam cobertos pelo glob novo do CI) | #500  489  498 resolve |
| A.22.12 | Trava de 'any' estendida às funções de servidor | PENDENTE | scripts/check-any-baseline.mjs:30 SRC_DIR=src; .any-baseline.json baseline 2; supabase/functions tem 54 any fora de teste | Incluir supabase/functions na varredura e recalibrar baseline (mexe no portão: dono) | #500  489  498 resolve |
| A.22.14 | deploy.yml dependente do Quality Gate | PENDENTE | deploy.yml:3-6 push main sem workflow_run; sem 'environment:'; :68 só npm run test; needs :74,:109,:155,:180 | workflow_run/needs do Quality Gate, environment com reviewer, lint/tsc antes do db push (dono) |  |
| A.22.15 | Tirar o E2E da quarentena | PENDENTE | ci.yml:621-627 e2e fora do needs do quality-gate (#473); e2e vira check próprio e não bloqueia | Medir 5 execuções estáveis e tornar bloqueante o subconjunto crítico (dono) |  |
| A.22.21 | Remover test.skip condicional que esconde falha | PENDENTE | tests/e2e/jobs.spec.ts:64 `if (!await addBtn.isVisible()) return test.skip()`; auth.spec.ts:71 skip por credencial | Trocar por asserção de presença do botão |  |
| A.22.22 | mobile-chrome no CI | PENDENTE | ci.yml:~527 roda só --project=chromium; comentário diz mobile-chrome local | Subconjunto mobile no CI (custo de minutos: dono) |  |
| A.22.25 | Endurecer o scan de segredos e de dependências | PENDENTE | ci.yml:108-114 trufflehog sem --only-verified e sem varredura histórica; dependency-review.yml só pull_request; audit-gate.mjs sem data de validade | Decisão do dono sobre --only-verified; job histórico; validade nas exceções |  |
| A.22.26 | Revisão, enforce_admins e squash-only na main | PENDENTE | scripts/ci/github-settings-baseline.json medido_em 2026-11-08: enforce_admins false, merge commit/rebase permitidos, sem revisão | Decisão do dono e atualizar baseline |  |
| A.22.27 | noUnusedLocals e lint de fronteiras e ciclos | PENDENTE | tsconfig.app.json:18-19 noUnusedLocals/Parameters false; eslint.config.js sem boundaries/no-cycle/no-restricted-imports | Ligar flags e regra de fronteira |  |
| A.22.28 | Catraca plano-190-ratchet.mjs | PENDENTE | ls scripts/ci sem ratchet; ainda 3 confirm() nativos (TechniqueManagement.tsx:244, PackagingSlaOverridesManager.tsx:120, KanbanBoard.tsx:465) | Criar script e ligar ao job lint (dono) |  |
| A.22.29 | Sweep axe nas rotas de kiosk e públicas | PENDENTE | accessibility.spec.ts:9 só 4 rotas | Incluir /kiosk, /packaging/kiosk, /track, /install, /mfa-enrollment |  |
| A.22.30 | Lint para aria-label em botão-ícone | PENDENTE | eslint.config.js:60-72 sem control-has-associated-label | Configurar a regra |  |
| A.22.32 | Verificação automatizada de contraste dos tokens | PENDENTE | sem scripts/check-contrast.mjs | Criar script (4,5:1) e ligar ao CI |  |
| A.22.33 | e2e: Voltar fecha o modal antes de sair | PENDENTE | grep goBack em tests/ só comentário navigation.spec.ts:46 | Caso abrir modal → goBack |  |
| A.22.34 | e2e: Voltar preserva filtro e aba | PENDENTE | sem use-filter-params/use-tab-param em src (ls src/hooks: só use-modal-param) | Criar hooks e o teste |  |
| A.22.36 | e2e: fallback de rota-pai por rota | PENDENTE | grep routeHierarchy em src/tests = 0 | Mapa de rotas-pai e suíte parametrizada |  |
| A.22.38 | e2e: swipe-back não dispara no Kanban | PENDENTE | grep touchstart/swipe em tests/ = 0 | 2 casos mobile |  |
| A.22.39 | e2e: foco no h1 depois de navegar | PENDENTE | MainLayout.tsx:71-98 implementa; nenhum teste de document.activeElement | Teste em 5 rotas |  |
| A.22.40 | e2e: títulos únicos por rota | PENDENTE | grep page.title/toHaveTitle em tests/ = 0 | Teste percorrendo rotas protegidas |  |
| A.22.42 | Unidade para routeHierarchy e routeLabels | PENDENTE | Breadcrumbs.tsx:38 routeLabels privado; routeHierarchy inexistente; src/test/routePathMaps.test.ts cobre outros mapas (título/prefetch), não estes | Extrair mapas e testá-los contra AppRoutes |  |
| A.22.43 | Unidade para use-tab-param e use-filter-params | PENDENTE | hooks não existem | Criar hooks + 2 testes |  |
| A.22.44 | Baseline visual das telas de navegação | PENDENTE | continuam 4 PNGs | Gerar via visual-baselines.yml |  |
| A.22.46 | Navegação e acessibilidade bloqueantes no Quality Gate | PENDENTE | e2e fora do quality-gate (ci.yml:621-627) | PR tornando bloqueantes navigation+accessibility (dono) |  |
| A.22.48 | Dois contextos Playwright para 184-187 | PENDENTE | grep newContext/newPage em tests/ = 0 | e2e multi-contexto (logout, contadores, kiosk, fila offline) |  |
| A.22.49 | e2e deixar de ser advisory no Quality Gate | PENDENTE | ci.yml:621-627: e2e removido do needs (#473), aviso em :632 (#492) | Dono decide tornar bloqueante |  |
| A.22.50 | Et.252 Travar gatilhos de auditoria de OS | PENDENTE | scripts/rls-regression.mjs (201 linhas) só cobre technical_conversations; sem cenário de status de OS | Cenário no rls-regression (status de OS de teste) | #500  489  498 resolve |
| A.22.51 | Et.253 Travar regra de exclusão de OS com produção | PENDENTE | rls-regression.mjs sem DELETE em jobs | Cenário: DELETE recusado com produção, aceito em fila | #500  489  498 resolve |
| A.22.53 | CI-01 Quality Gate aprova com pulados e E2E vermelho | PENDENTE | ci.yml ~665 skipped=aprovado; e2e fora do needs | Igual ao item 1 | #500 resolve |
| A.22.54 | E2E advisory dentro do único check obrigatório | PENDENTE | ci.yml:621-627 (hoje nem entra no needs; check próprio) | Dono decidir bloquear |  |
| A.22.55 | CI-01 job e2e advisory | PENDENTE | idem; docs/agentes/github-ci.md ainda descreve e2e advisory | Dono: estabilizar suíte E2E antes de bloquear |  |
| A.22.59 | INF-04 Gate não roda os 15 testes dos scripts | PENDENTE | nenhum workflow chama test:scripts/ci:test | Passo no job lint (dono) | #500 489  498 resolve |
| A.22.64 | Cadeia de alerta de cron sem teste | PENDENTE | sem *.test.ts em cron-alert-email/health-monitor; isProblem/latestPerJob sem export (index.ts:66,75) | Exportar e testar | #500  489  498 resolve |
| A.22.65 | Ratchet de any ignora 33 Edge Functions | PENDENTE | check-any-baseline.mjs:30; .any-baseline.json=2; 56 any em supabase/functions (54 fora de teste) | Incluir supabase/functions e recalibrar | #500  489  498 resolve |
| A.22.70 | A0211 sweep axe só 4 rotas | PENDENTE | accessibility.spec.ts:9 | Ampliar rotas |  |
| A.22.71 | A0213 registrar 0 violações pós-ampliação | PENDENTE | depende do item anterior | Ampliar e registrar |  |
| A.22.79 | A0234 suíte E2E não determinística, gate advisory | PENDENTE | ci.yml:621-627 | Dono: estabilizar e bloquear |  |
| A.22.80 | A0907 resumo de simulação com números fixos | PENDENTE | ci.yml:270-277 echo com 500+/~50/1000/10k-50k | Extrair contagem real do vitest |  |
| A.22.82 | A0150 secrets de deploy sem Environment | PENDENTE | grep environment: em deploy.yml/ci.yml = 0 | Environment production com reviewer (dono) |  |
| A.22.83 | A1090 sem reconstrução do banco do zero | PENDENTE | sem db reset/supabase start em .github; db-backup.yml restore-test é restore de dump, não migrations | Job com 285 migrations em Postgres efêmero |  |
| A.22.84 | A0010 sem job db reset sobre as migrations | PENDENTE | idem; supabase/migrations = 285 | Idem |  |
| A.22.85 | A0210 sem testes de integração contra banco local | PENDENTE | idem | Idem + integração dos hooks |  |
| A.22.86 | A0897 resumo com números literais (if: always) | PENDENTE | ci.yml:270-277 | Idem item 80 |  |
| A.22.101 | A0829 src/lib/validation.ts morto | PENDENTE | arquivo existe; só authFlow.test.ts e validation.test.ts o importam | Apagar ou integrar |  |
| A.22.103 | A0167 coverage.include ausente | PENDENTE | vitest.config.ts:50-69 sem include | Incluir src/**/*.{ts,tsx} e remedir |  |
| A.22.104 | A0203 baseline de cobertura com include | PENDENTE | idem | Idem e publicar baseline |  |
| A.22.116 | A0189 deploy sem environment | PENDENTE | grep environment: = 0 | Environment com reviewers (dono) |  |
| A.22.117 | Reviewers de Environments nunca acionados | PENDENTE | idem | Idem |  |
| A.22.118 | A1036 deploy.yml sem environment | PENDENTE | idem | Idem |  |
| A.22.120 | A0358 AUTOMACAO_LOCAL lista 7 workflows | PENDENTE | docs/AUTOMACAO_LOCAL.md:95-102 ainda 7; ls .github/workflows = 13 (faltam branch-hygiene-audit, db-backup, dependency-review, inventario-estado-semanal, settings-guard) | Atualizar lista |  |
| A.22.121 | A0357 AUTOMACAO_LOCAL sem audit.unit.mjs | PENDENTE | docs/AUTOMACAO_LOCAL.md:35-38 4 suítes; automation.config.json tem 5 | Acrescentar audit.unit.mjs |  |
| A.22.122 | A0302 github-ci.md cita --max-warnings 9999 | PENDENTE | docs/agentes/github-ci.md:49,:95; ci.yml:61 usa 0 | Corrigir para 0 (9999 só no lint-staged) |  |
| A.22.123 | A0305 SETTINGS_GUARD_TOKEN fora da lista de secrets | PENDENTE | grep em docs/agentes/github-ci.md = 0 | Acrescentar na lista |  |
| A.22.124 | A1091 drift de schema só manual | PENDENTE | migration-repair.yml:13-14 workflow_dispatch | Checagem periódica de drift |  |
| A.22.125 | A0200 relatório de drift versionado | PENDENTE | find docs -iname '*drift*' vazio; migration-repair.yml drift informativo continue-on-error | Rodar diff e versionar relatório |  |
| A.22b.7 | A0171 waitForTimeout | PENDENTE | tests/e2e: 24 ocorrências (accessibility 6, dashboard 2, maintenance 1, navigation 12, visual 3) | Trocar esperas fixas por espera de condição | #500 parcial |
| A.22b.8 | A0173 axe só em 4 rotas | PENDENTE | tests/e2e/accessibility.spec.ts:9 `ROUTES` com 4 rotas | Ampliar rotas e tornar gate bloqueante |  |
| A.22b.15 | A0906 guards `if isVisible` sem else | PENDENTE | jobs.spec.ts:22,29,40,71; visual-regression.spec.ts:70 | Falhar quando o elemento não aparece | #500 parcial |
| A.22b.17 | A1317 packaging.spec indicador ativo | PENDENTE | tests/e2e/packaging.spec.ts:~93 `hasIndicator` calculado e não usado | Assert real do item ativo da sidebar |  |
| A.22b.21 | A0212 CI só chromium, sem repeat-each | PENDENTE | ci.yml:526; playwright.config.ts:7 `retries: 2` | Decisão formal sobre mobile; medir flakiness |  |
| A.22b.23 | A0112 Supabase E2E dedicado/local | PENDENTE | tests/e2e/README.md; grep `supabase start | db reset` em workflows = 0 |  |
| A.22b.24 | A1322 mobile-chrome fora do CI, retries 2 | PENDENTE | playwright.config.ts:7,22; ci.yml:526 | Cobertura mobile automatizada; retries mascara flaky |  |
| A.22b.25 | A0903 jobs.spec skip silencioso | PENDENTE | tests/e2e/jobs.spec.ts:64 | Trocar skip por assert |  |
| A.22b.26 | A1315 jobs.spec validação de form só se botão visível | PENDENTE | jobs.spec.ts:64,71 | Idem |  |
| A.22b.27 | A1192 5 funções de errorHandling mortas | PENDENTE | src/lib/errorHandling.ts: showSuccessToast, withErrorHandling, isErrorCode, isNetworkError, isAuthError sem consumidor de produção (barrel src/lib/index.ts já removido) | Remover ou usar |  |
| A.22b.28 | A0914 eslint ignora scripts/ | PENDENTE | eslint.config.js:9 | Lintar scripts/ |  |
| A.22b.29 | A1095 sem regra de boundaries/no-cycle | PENDENTE | eslint.config.js: grep `boundaries | no-restricted-imports |  |
| A.22b.30 | A0233 imports profundos de features | PENDENTE | 377 ocorrências `@/features/X/(components | hooks |  |
| A.22b.31 | A0168 estratégia de testes por camada | PENDENTE | `docs/estrategia-testes.md` inexistente; docs/agentes/arquitetura.md:44-47 só descreve layout | Escrever documento com metas por camada |  |
| A.22b.32 | Etapa 289 alinhar types.ts às 9 tabelas com drift | PENDENTE | origin/contexto baseline.json `tabelas_com_drift_migration_vs_types` ainda 9 tabelas (archived_jobs, business_config, jobs, operator_rankings, operator_skills, operator_status_audit, pre_production_checklists, technical_sheets, tpm_execution_supplies); types.ts só tocado por #382 | Regenerar types.ts e registrar conferência |  |
| A.22b.35 | Etapa 299 travar rota×menu em CI | PENDENTE | ci.yml sem `gerar-rotas`/`menu_sem_destino`; só aparece no gerador de contexto (scripts/ai-context/gerar.mjs:1059, alerta, não gate) | Gate que falhe com menu apontando rota inexistente | #500 resolve |
| A.22b.39 | Etapa 45 gate de cobertura de contrato | PENDENTE | nenhum `*edge-contract*`; scripts/ci sem script equivalente | Script que falhe se função sem index.test.ts |  |
| A.22b.41 | Etapa 50 compat. retroativa/depreciação | PENDENTE | sem `*golden*`; grep `Deprecation | Sunset` em supabase/functions e src = 0 |  |
| A.22b.42 | A0662 validar grant de exec_sql no CI | PENDENTE | grep `exec_sql` em .github e scripts = 0; snapshot functions.md: exec_sql com grant só service_role (migration 20260905120000) | Passo de CI com has_function_privilege |  |
| A.22b.43 | A1194 símbolos exportados sem consumidor | PENDENTE | amostra de 11 símbolos (cronHealthRowSchema, SessionTimeoutDialog, JOBS_STALE_TIME, classifyOEE, saveTPMNotificationPreferences, MODAL_PUSHED_STATE, PASSWORD_MIN_LENGTH, auditActionSchema, auditFiltersSchema, generateFuzzPayload, overallStatusSchema) só aparecem no arquivo que os define | Remover `export` ou código morto |  |
| A.22b.45 | A0266 graphify-baseline.json desatualizado | PENDENTE | graphify-baseline.json:3 `reviewed_on 2026-10-05`, 3415/490, sem commit desde a auditoria | Revisar baseline (747 grupos paralelos) |  |
| A.22b.46 | A0262 contexto.yml engole falha do grafo | PENDENTE | contexto.yml:149 `continue-on-error: true`, sem warning | Anotação visível quando grafo falhar |  |
| A.22b.47 | A0260 job Architecture graph não obrigatório | PENDENTE | ci.yml quality-gate needs sem graphify; branch protection NÃO reverificada (API 403) | Decisão do dono (item 8) |  |
| A.22b.48 | A0261 teste de rename/move no graphify | PENDENTE | scripts/graphify/tests/test_integration.py sem caso de rename | Adicionar teste |  |
| A.22b.49 | A0276 graphify.yml sem gatilho em push main | PENDENTE | graphify.yml:3-18 só dispatch + pull_request; 0 runs em main (gh api) | Adicionar push/schedule (item 8) |  |
| A.22b.50 | A0940 useDebouncedCallback morto | PENDENTE | src/hooks/useDebounce.ts só a definição | Remover |  |
| A.22b.51 | A0941 useDebouncedState morto | PENDENTE | idem | Remover |  |
| A.22b.52 | A0942 useDebounceWithLoading morto | PENDENTE | idem | Remover |  |
| A.22b.53 | A0943 useSearchDebounce morto | PENDENTE | idem | Remover |  |
| A.22b.54 | A0944 useFuseSearchWithDetails morto | PENDENTE | src/hooks/useFuseSearch.ts só a definição | Remover |  |
| A.22b.55 | A0945 createFuseInstance morto | PENDENTE | idem | Remover |  |
| A.22b.56 | A0946 highlightMatches morto | PENDENTE | idem | Remover |  |
| A.22b.57 | A0948 withErrorHandling só em teste | PENDENTE | errorHandling.ts; uso só src/test/errorHandling.test.ts | Remover ou usar |  |
| A.22b.58 | A0949 isErrorCode só em teste | PENDENTE | idem | Remover ou usar |  |
| A.22b.59 | A0947 showSuccessToast sem uso | PENDENTE | errorHandling.ts só definição | Remover |  |
| A.22b.60 | A0808 src/lib/validation.ts só em testes | PENDENTE | importado só por src/test/validation.test.ts:3 e authFlow.test.ts:129; barrel src/lib/index.ts não existe mais | Remover ou adotar nas telas |  |
| A.22b.61 | A1328 lint-staged tolera 9999 warnings | PENDENTE | package.json:184 vs ci.yml `--max-warnings 0` | Alinhar hook local ao CI |  |
| A.22b.67 | A0154 `--ignore-scripts` + supply-chain.md | PENDENTE | só automation-local.yml:36; 14 `npm ci` nos demais workflows; docs/estado/supply-chain.md inexistente | Adicionar flag (workflow = item 8) e doc |  |
| A.22b.68 | A0083 páginas grandes sem decomposição | PENDENTE | OEEDashboard.tsx 664, PendingQueue 633, AdminTelemetriaPage 629 linhas (cresceram); eslint sem max-lines/complexity | Decompor + gate de tamanho |  |
| A.22b.69 | A1074 páginas >300 linhas | PENDENTE | 29 arquivos em src/pages/*.tsx >300 (eram 22) | Idem |  |
| A.22b.71 | pgTAP ausente no CI | PENDENTE | grep pgtap em .github/supabase/scripts = 0 | Suíte pgTAP/RLS |  |
| A.22b.72 | A1088 pgTAP ausente | PENDENTE | idem | Duplicado do 71 |  |
| A.22b.74 | Harness runContractSuite | PENDENTE | grep runContractSuite = 0; testContract (_shared/test-utils.ts) usado só no webhook-handler | Harness genérico por função |  |
| A.22b.78 | A0913 quality:gate não usado em CI | PENDENTE | package.json:23; grep em workflows = 0 | Usar no CI ou remover |  |
| A.22b.81 | A0085 baseline de linhas/ciclos | PENDENTE | graphify-baseline.json:9 modo report; sem gate de tamanho/ciclo | Gate de regressão |  |
| A.22b.86 | SBOM e license-scan | PENDENTE | grep sbom/cyclonedx = 0; dependency-review.yml:10 "Licenças não bloqueiam" | Gerar SBOM/scan de licença |  |
| A.22b.87 | A1089 SBOM/licenças | PENDENTE | idem | Duplicado do 86 |  |
| A.22b.88 | A0895 loadStress com schema próprio | PENDENTE | src/test/loadStress.test.ts:19-24 `event: z.string().min(1)` vs _shared/contracts.ts:15 `z.string()` | Importar contrato real |  |
| A.22b.89 | A1326 `audit:pdf` stub | PENDENTE | package.json:25 | Remover script ou implementar |  |
| A.22b.90 | A1327 script `ci` incompleto | PENDENTE | package.json:44 sem lint/typecheck/vitest | Alinhar ao ci.yml |  |
| A.22b.92 | A0201 `supabase db reset` em CI | PENDENTE | grep `db reset` = 0 | Job que valide migrations em banco limpo |  |
| A.22b.93 | A0205 estratégia de testes | PENDENTE | idem item 31 | Duplicado do 31 |  |
| A.22b.94 | A0106 fixtures/factories | PENDENTE | sem *fixture*/*factory*/*builder* em src/test e tests/e2e/helpers | Criar |  |
| A.22b.95 | A0218 Lighthouse CI | PENDENTE | grep lighthouse/lhci = 0 | Criar |  |
| A.22b.96 | A0013 lint de migrations (nome/ordem) | PENDENTE | nenhum script em scripts/ci; nomes hoje conformes, sem gate | Script de verificação |  |
| A.22b.97 | A0105 teste de carga real | PENDENTE | sem k6/lighthouse; só loadStress.test.ts em memória | Teste de carga |  |
| A.22b.100 | A0008 SBOM/licenças/audit-gate | PENDENTE | audit-gate.mjs ALLOWED_PACKAGES sem owner/expiração | Idem |  |
| A.22b.101 | A0073 SBOM, licenças, exceções ociosas | PENDENTE | audit-gate.mjs "Informativo" sem exit 1 | Idem |  |
| A.22b.102 | A1234 tabela rls_test_results sem uso | PENDENTE | só types.ts; snapshot ainda lista a tabela | Remover tabela (DDL = item 8) |  |
| A.22b.103 | A1099 tailwind v3 | PENDENTE | package.json:177 `^3.4.17`; isenções no audit-gate.mjs | Migrar para v4 |  |
| A.22b.104 | A0901 loadStress espelha schema | PENDENTE | loadStress.test.ts:18-24 | Importar contrato |  |
| A.22b.105 | A0902 drift `event` min(1) | PENDENTE | loadStress.test.ts:21 vs contracts.ts:15 | Alinhar |  |
| A.22b.110 | A1325 testes de scripts fora do CI | PENDENTE | grep `test:scripts | scripts/*.test.mjs` em workflows = 0 (package.json:24) | #500 resolve |
| A.22b.113 | A1093 noUnusedLocals/Parameters | PENDENTE | tsconfig.app.json:18-19 `false` | Ligar |  |
| A.22.2 | Remover os trinta componentes órfãos | PARCIAL | snapshot contexto baseline.json alertas.componentes_orfaos=5 (era 30); #367 removeu 13; MachineDetailsModal/CreateLotModal/LotLabelPrint agora importados (MachinesPage, TraceabilityPage) | Restam CalendarSkeleton, QuickActions, ResponsiveContainer, PullToRefresh, ui/responsive-table sem importador: apagar ou ligar | #500  489 498 parcial |
| A.22.3 | Quebrar os nove ciclos de importação | PARCIAL | snapshot baseline.json alertas.ciclos_de_import=4 (era 9); maior ciclo 27 arquivos (AppSidebar/MainLayout/prefetch/páginas) | Resolver os 4 ciclos restantes, um por PR |  |
| A.22.9 | Testes E2E reprovam quando o acesso é negado | PARCIAL | dashboard.spec.ts:13-17, maintenance.spec.ts:13-17, system-status.spec.ts:19-22, production.spec.ts:33-38, simulation.spec.ts:25-28 agora exigem conteúdo e falham em 'acesso negado'; auth.spec.ts:70-87 só cobre operador em /settings | Faltam casos de conta operador (E2E_OPERATOR_*) por tela: dashboard, maintenance, system-status, packaging |  |
| A.22.13 | Remover o código morto confirmado | PARCIAL | sidebar.tsx, GlobalSearch, AuthSignupForm, carousel, barril animations não existem mais; useSessionManager.tsx (2 linhas, 'Empty file') ainda reexportado em features/auth/index.ts:6; 5 órfãos restantes; 5 nomes duplicados (baseline) | Apagar useSessionManager+re-export, os 5 órfãos e renomear os 5 pares de nome duplicado | #500 parcial |
| A.22.16 | Cobertura exigida e subindo em degraus | PARCIAL | vitest.config.ts:53-61 thresholds 34/27/26/32 inalterados; ci.yml:155-158 'Enforce coverage' continua só echo (enforcement real em test:coverage :153) | Subir degraus (+3 pts) e trocar o echo por checagem real ou remover |  |
| A.22.17 | Testes para as 15 maiores telas sem teste | PARCIAL | Agora existem TraceabilityPage.lote, ShiftHandoverPage.detalhes, GamificationPage.error, SystemMonitoringPage.test; seguem sem teste NewJobPage, OEEDashboard, Index, WeeklyCalendar, KPIDashboard, VoiceCommands; AuthPage só mfaBlocked | Testes de render/caminho principal/erro das 6 telas e do login do AuthPage |  |
| A.22.18 | Regressão de fuso horário e lint contra toISOString().split | PARCIAL | src/test/dateUtils.test.ts TZ=America/Sao_Paulo; 17 ocorrências de toISOString().split/slice(0,10) fora de teste (OEELoadTrendWidget.tsx:29); eslint.config.js sem regra | Suíte 22h/23h59 nos 11 pontos e regra de lint (ou catraca) |  |
| A.22.19 | axe nas 12 telas principais | PARCIAL | tests/e2e/accessibility.spec.ts:9 ROUTES=['/','/operator','/kpis','/oee'] inalterado | Ampliar para as demais telas e anexar relatório |  |
| A.22.20 | Regressão visual das 12 telas principais | PARCIAL | 4 PNGs em visual-regression.spec.ts-snapshots (dashboard desktop/mobile, sidebar x2); tests/e2e/README.md:12-41 documenta a atualização | Baselines das outras 11 telas desktop e mobile |  |
| A.22.23 | Um lockfile só e versão de Node fixada | PARCIAL | bun.lock/bun.lockb removidos (cc1e652f #370); package.json:5 packageManager npm@11.17.0; sem 'engines' e sem .nvmrc/.node-version | Adicionar engines.node e .nvmrc com 24 |  |
| A.22.24 | Versão exata das actions e permissions por job | PARCIAL | comentários '# v2' (ci.yml:199) e '# v1' (setup-cli) já presentes; ci.yml tem 11 jobs e só 3 com permissions próprio (:344,:393,:447); deploy.yml tem permissions só no topo (:8) e concurrency cancel false | permissions explícito nos 8 jobs restantes do ci.yml; decidir concurrency do deploy | #500 parcial |
| A.22.31 | Lint onClick em não interativo, com baseline | PARCIAL | eslint.config.js:61-63 só 'warn'; package.json:185 lint-staged --max-warnings 9999; ci.yml:61 lint usa --max-warnings 0 (warnings já travam no CI) | Baseline estilo check-any para casos novos |  |
| A.22.35 | e2e: deep link com modal e item | PARCIAL | navigation.spec.ts:144 só ?modal=batch-qr | Casos ?modal=job&id, ?focus, id inválido |  |
| A.22.37 | e2e: dirty-guard em todos os formulários | PARCIAL | navigation.spec.ts só /new-job; sem expectDirtyGuard | Helper e casos dos outros 4 formulários |  |
| A.22.41 | e2e: aria-current único | PARCIAL | navigation.spec.ts:64 e packaging.spec.ts:86, sem contagem | Suíte em 8 rotas contando [aria-current] |  |
| A.22.45 | axe por rota com orçamento zero nas críticas | PARCIAL | accessibility.spec.ts:9,:48 zero para 4 rotas; /traceability excluída por comentário; e2e fora do needs | Cobrir /kiosk, /packaging/kiosk, /pending, /kanban e lista de exceções datada |  |
| A.22.56 | CI-03 métrica de dívida errada e desatualizada | PARCIAL | any/console corrigidos (89281ffe). Snapshot edges_orfas=13 inclui cron-alert-email, health-monitor, metrics-collector que cron.md confirma chamadas por pg_cron; gerar.mjs:718 só casa 'functions/v1/' | Reconhecer chamada via cron (net.http_post) e tirar falsas órfãs |  |
| A.22.57 | 30 componentes não usados | PARCIAL | igual ao item 2: 5 órfãos no snapshot | Apagar/ligar os 5 | #500  489 parcial |
| A.22.58 | 9 ciclos de importação | PARCIAL | igual ao item 3: 4 ciclos | Resolver 4 |  |
| A.22.60 | .lovable/plan.md §1 E2E auth/offline/admin não bloqueiam | PARCIAL | specs existem (auth 122, offline 125, admin 28 linhas) mas e2e não bloqueia | Só ganha efeito com e2e bloqueante |  |
| A.22.61 | 705 linhas de teste Deno nunca rodam | PARCIAL | ci.yml:213-238 roda os 4 index.test.ts; external-db-bridge migrado para vitest | — — rebaixado na verificação: Atualizar o deno.lock (deno install --frozen=false), para o type-check com --frozen passar e o passo dos testes de contrato rodar verde na main. |  |
| A.22.67 | A0320 checagem de allowed_actions dentro do Actions | PARCIAL | settings-guard.yml:7-9 agendado no próprio Actions; github-settings-guard.mjs:239-270 | Monitor fora do Actions (pg_cron+edge ou externo) |  |
| A.22.68 | A0181 any em supabase/functions e TODO | PARCIAL | eslint.config.js:93-96 no-explicit-any off; 56 any (54 sem teste); exportSimulation.test.ts:198 TODO | Ligar regra/baseline para funções; resolver TODO | #500  489  498 parcial |
| A.22.69 | A0056 SBOM, licenças e validade das exceções | PARCIAL | pin por SHA ok; sem sbom/cyclonedx/license-checker; audit-gate.mjs sem data de expiração | SBOM, checagem de licença e validade das exceções |  |
| A.22.72 | A0179 fronteiras entre features só documentadas | PARCIAL | docs/agentes/arquitetura.md:65-66; sem lint de fronteira; imports profundos subiram para 377 (era 330) | Regra eslint de fronteira com baseline |  |
| A.22.74 | A0111 testes Deno + testes de banco | PARCIAL | testes Deno de funções agora no CI (ci.yml:223-238); sem pgTAP/supabase test db | Testes de banco em instância efêmera |  |
| A.22.76 | A0157 plano-mestre 🟨 e diff do histórico | PARCIAL | docs/plano-mestre-10-10.md ainda com 10 🟨; ci.yml:111-112 e deploy.yml:47-48 base=github.event.before | Fechar 🟨 com evidência; varrer histórico completo |  |
| A.22.77 | A0354 docs/ci/README promete --check no CI | PARCIAL | grep render-workflow/ci:docs em .github = 0; package.json:50-51 existem | Chamar ci:docs:check no CI ou corrigir o texto |  |
| A.22.81 | A0148 gate trata skipped como não-falha; visual-baselines sem concurrency | PARCIAL | ci.yml skipped aprova; visual-baselines.yml sem concurrency; sem ensaio de 3 runs | Ajustar gate (dono) e adicionar concurrency | #500 parcial |
| A.22.87 | Cobertura abaixo da meta de 60% | PARCIAL | vitest.config.ts:53-61 34/27/26/32 | Elevar cobertura crítica antes de subir catraca |  |
| A.22.89 | A1121 thresholds abaixo de 60% | PARCIAL | vitest.config.ts:53-61 | Subir degraus |  |
| A.22.90 | A1134 gate real de cobertura | PARCIAL | test:coverage falha abaixo do threshold (ci.yml:153); meta 60% não atingida | Subir cobertura |  |
| A.22.91 | A0107 cobertura mínima por pasta (jobs) | PARCIAL | thresholds só globais | Threshold por pasta e testes RBAC/offline/cache |  |
| A.22.92 | A0170 threshold para offlineStorage | PARCIAL | thresholds só globais | Threshold por arquivo |  |
| A.22.93 | A0172 threshold por arquivo para exports | PARCIAL | idem | Threshold por arquivo |  |
| A.22.94 | A1086 thresholds longe de 60% | PARCIAL | idem | Subir degraus |  |
| A.22.95 | A0130 cobertura ≥70/80% | PARCIAL | idem | Subir cobertura |  |
| A.22.96 | A1114 thresholds abaixo da meta | PARCIAL | idem | Subir degraus |  |
| A.22.97 | A0114 sem mutation/flaky; retries silencioso | PARCIAL | playwright.config.ts:7 retries 2; sem stryker | Mutation testing e detecção de flaky |  |
| A.22.102 | A0084 arquivos grandes e ciclos | PARCIAL | ciclo Maintenance↔Regulagem resolvido e ui/sidebar.tsx removido; useOfflineSync.ts 804 linhas, useOEE.ts 539, MaintenanceExecutionModal.tsx 486 (features/maintenance/components/) | Quebrar os grandes e medir complexidade |  |
| A.22.105 | A0204 recalibrar thresholds e echo cosmético | PARCIAL | ci.yml:155-158 echo | Recalibrar após include; remover echo |  |
| A.22.106 | A1323 denominador de cobertura sem include | PARCIAL | vitest.config.ts:62-68 só exclude | Adicionar include |  |
| A.22.107 | A0236 coverage.include e passo-echo | PARCIAL | idem | Idem |  |
| A.22.109 | A1193 exports sem consumidor | PARCIAL | STATIC_STALE_TIME removido (useJobs.ts:22 comentário); GOAL_TYPE_ICONS (useOperatorGoals.ts:55), resolveEffectiveSlaSettings (usePackagingSlaOverrides.ts:107), __resetRealtimeRegistryForTests (realtimeChannel.ts:103) e barril maintenance/hooks/index.ts sem importador | Apagar os 3 exports e o barril |  |
| A.22.110 | A0163 testes 401/403/200 das funções com _shared/auth | PARCIAL | 11 funções usam _shared/auth; só technical-assistant tem index.test.ts entre elas; contract tests agora no CI | Testes de auth das demais 10 | #500 parcial |
| A.22.111 | Deploy com gates próprios além do Quality Gate | PARCIAL | deploy.yml:3-6,74,109,155,180 refaz security-scan/test | Amarrar ao Quality Gate (dono) |  |
| A.22.112 | A0900 deploy sem lint/tsc/e2e | PARCIAL | deploy.yml:52-68 só npm run test | Lint/tsc no deploy ou workflow_run |  |
| A.22.113 | A0908 deploy sem gate do ci.yml | PARCIAL | deploy.yml:1-14 sem workflow_run | Idem |  |
| A.22.114 | A1096 deploy por push sem rechecar Quality Gate | PARCIAL | deploy.yml:3-6 | Idem |  |
| A.22.115 | A1112 ordem migration→functions | PARCIAL | deploy.yml:155,180 ordem correta; sem gate do Quality Gate | Idem | #500 parcial |
| A.22.119 | A1330 DDL sem gate completo | PARCIAL | deploy.yml:68 só npm run test; apply-migrations needs :155 | Lint/tsc/deno antes do db push (dono) |  |
| A.22.127 | A0909 E2E sem bloquear merge | PARCIAL | ci.yml:621-627 e2e fora do needs, documentado; efeito igual | Dono: bloquear quando estável |  |
| A.22b.1 | A0911 e2e advisory | PARCIAL | ci.yml:635-645 (e2e fora de `needs`, só aviso no resumo); ci.yml:437-446 job e2e | Suíte E2E segue sem bloquear merge; tornar determinística e reentrar no gate | #500 parcial |
| A.22b.2 | A1098 e2e em quarentena | PARCIAL | idem; PR #473 | Mesmo: não saiu da quarentena |  |
| A.22b.3 | A1320 e2e não bloqueia | PARCIAL | idem | Falha real de E2E não derruba a PR |  |
| A.22b.4 | A1085 gate trata e2e como advisory | PARCIAL | ci.yml:527 (continue-on-error removido) e quality-gate sem e2e | Falta decisão do dono de bloquear |  |
| A.22b.5 | E2E segue advisory (auditorias-anteriores D6) | PARCIAL | idem; docs/agentes/github-ci.md | Idem |  |
| A.22b.6 | A0057 e2e em quarentena + rotação de chave | PARCIAL | ci.yml quality-gate sem e2e; rotação SERVICE_ROLE_KEY é painel do dono | Bloqueio do E2E + confirmar rotação (fora do repo) |  |
| A.22b.9 | A0174 visual regression | PARCIAL | visual-regression.spec.ts (4 toHaveScreenshot); baseline regenerada no PR #423 | Sem critério de estabilidade (10 execuções) nem gate |  |
| A.22b.10 | A0896 e2e não bloqueia | PARCIAL | ci.yml:437-446 | Idem item 1 |  |
| A.22b.11 | A0898 prerequisitos E2E falham fechado mas não bloqueiam | PARCIAL | ci.yml:487-503 (exit 1); gate sem e2e | Falha de pré-requisito não derruba a PR |  |
| A.22b.13 | A0905 "Estado geral OU indisponível" | PARCIAL | system-status.spec.ts:25-27 ainda `estadoGeral.or(indisponivel)` | Decidir o estado esperado da conta E2E |  |
| A.22b.14 | A1316 dashboard.spec asserts soltos | PARCIAL | dashboard.spec.ts: return em acesso negado removido (#442); ainda `if (await periodButton.isVisible…)` (~:46) e `expect(...)` sem await (~:51) | Colocar await e remover guard silencioso |  |
| A.22b.16 | A0131 mobile-chrome / backend determinístico | PARCIAL | ci.yml:526 `--project=chromium --workers=1`; playwright.config.ts projetos chromium+mobile-chrome | Rodar mobile no CI; backend de teste dedicado |  |
| A.22b.18 | A0147 e2e em quarentena, mobile, skips | PARCIAL | ci.yml:526; auth.spec.ts:71 e jobs.spec.ts:64 `test.skip` | Mesmo do item 16 + remover skips condicionais |  |
| A.22b.19 | A0009 e2e + rotação cron_secret | PARCIAL | gate sem e2e; db-admin.yml rotação sem prova de execução | Execução da rotação só verificável em painel/logs |  |
| A.22b.20 | A0065 e2e quarentena + cobertura | PARCIAL | vitest.config.ts:57-60 thresholds 34/27/26/32 inalterados | Subir limiares e destravar E2E |  |
| A.22b.22 | A1318 asserts só dentro de `if` | PARCIAL | `return` em acesso negado removidos (#442); restam guards logistics.spec.ts:18 e maintenance.spec.ts:30 | Transformar guards em asserts | #500 parcial |
| A.22b.36 | Etapa 41 rodar testes Deno das funções no CI | PARCIAL | ci.yml:225-237 `deno test … supabase/functions/*/index.test.ts` (PR do "Etapa 300") | — (external-db-bridge/index.test.ts foi removido em a9594c30, não roda mais) — rebaixado na verificação: Atualizar o deno.lock para o --frozen passar e confirmar um run verde da main com o passo 'Run Edge Function contract tests' executado. |  |
| A.22b.38 | Etapa 43 suíte de contrato por função | PARCIAL | index.test.ts em 4 de 36 funções (webhook-handler, auto-promote-jobs, technical-assistant, tpm-notifications) | Cobrir as demais 32 (priorizar erp-api, csp-report, send-*) | #500 parcial |
| A.22b.40 | Etapa 46 webhooks com assinatura e replay | PARCIAL | webhook-handler/index.test.ts cobre assinatura ausente/errada; sem teste de replay/idempotência; erp-api e csp-report sem teste. Bitrix24: dono decidiu retirar do ecossistema (memória 2026-11-28) — não investir | Replay/idempotência de webhook-handler; contrato de erp-api/csp-report |  |
| A.22b.44 | ghcr rate-limit mitigação parcial | PARCIAL | deploy.yml retry 5x60s; migration-repair.yml:146-154 `supabase db dump` sem retry | Retry no dump (workflow = decisão do dono, item 8) |  |
| A.22b.63 | Matriz RLS ~137 tabelas | PARCIAL | scripts/rls-regression.mjs cobre só technical_conversations INSERT (201 linhas; só #406 retry) | Matriz por tabela/papel |  |
| A.22b.65 | A1332 módulos lib sem teste | PARCIAL | testados: pending-queue, auditLog, simulation, fetchAllRows (4/21); sem teste de import real: replayPendingAction, productivityReport, oeeReportExport, shiftReportPdf, passwordPolicy, file-validation, edgeFunctionFetch, realtimeChannel, navigation, a11y, envGuard, navTelemetry, prefetch, recharts, reportBuilder, soundFeedback, transitions/index | Testes dos 17 restantes (passwordPolicy e file-validation primeiro) |  |
| A.22b.66 | A0769 testes do domínio conhecimento/IA | PARCIAL | agora: useRegisterSheetView.test.ts, components/technical-assistant/ChatArea.test.tsx, TechnicalKnowledgeBase.error.test.tsx, DocumentsList.error.test.tsx; voz (useVoice/VoiceCommand) sem teste | Teste de comandos de voz |  |
| A.22b.70 | A0178 budget de bundle / Web Vitals / Lighthouse | PARCIAL | bundle-budget.json + ci.yml gate de bundle; web-vitals→Sentry em src/main.tsx; sem Lighthouse CI | Limiar de Web Vitals/Lighthouse |  |
| A.22b.73 | A0912 deploy independente do CI | PARCIAL | deploy.yml:3-6 push main; needs [security-scan, test] (linhas 74,109,155,180); sem lint/simulation/e2e | Exigir o mesmo gate do ci.yml antes do deploy |  |
| A.22b.75 | A0113 e2e: skip, mobile, asserts de URL, registry | PARCIAL | jobs.spec.ts:64 skip; admin.spec e dashboard.spec com 0 `toHaveURL`; sem registry; só chromium | Itens listados | #500 parcial |
| A.22b.76 | RESOLVIDO em `975aa7072` - PRs #184/#189 / prod-readiness | RESOLVIDO | As duas PRs estao **CLOSED** (`mergedAt: null`, confirmado por `gh pr view 184/189 --json state`). O `dependabot.yml` entrou pela #420 (`5548dc72e`) e o `dependency-review.yml` esta na main. `docs/prod-readiness.md` corrigido: cabecalho com data 2026-12-05 e HEAD `5548dc72e`, linha 17, lista com **13** workflows (faltavam `db-backup` e `dependency-review`) e linhas 166-167/178 riscadas com a explicacao. | Nada pendente |  |
| A.22b.77 | A0115 tornar gate e2e bloqueante | PARCIAL | ci.yml quality-gate needs sem e2e | Depende do 23 |  |
| A.22b.79 | A0899 gate tolera skipped/cancelled | PARCIAL | ci.yml:667 `skipped | cancelled | #500 parcial |
| A.22b.80 | A1321 e2e/rls só em main/PR | PARCIAL | ci.yml:446 (e2e) e rls-regression `if: main | pull_request` |  |
| A.22b.82 | A1097 retry ghcr no dump | PARCIAL | igual ao 44 | Idem |  |
| A.22b.83 | A0661 rls-regression cobre 1 tabela | PARCIAL | scripts/rls-regression.mjs:162-182; ci.yml:583-611 | Mais tabelas/operações | #500 parcial |
| A.22b.84 | A0160 suíte RLS por papel | PARCIAL | supabase/tests inexistente | Idem |  |
| A.22b.85 | A0016 matriz RLS positiva/negativa | PARCIAL | idem | Idem |  |
| A.22b.98 | A0459 SimulationDashboard | PARCIAL | entrada de menu criada (sidebarNavConfig.ts:96, STAFF_ONLY); webhook-handler não trata `X-Simulation-Mode` (só cors.ts:36 libera header); rota exige coordinator/manager (AppRoutes.tsx:267) | Tratar header no handler e rever papéis |  |
| A.22b.99 | A1329 continue-on-error | PARCIAL | ci.yml:359,392; contexto.yml:149; migration-repair.yml:179; inventario-estado-semanal.yml:120,166 | Justificar/limpar |  |
| A.22b.106 | A0910 webhookSimulation reimplementa handler | PARCIAL | webhookSimulation.test.ts:10 importa schemas reais; :20 `simulateWebhookHandler` local | Testar handler real (webhook-handler/index.test.ts já cobre parte) |  |
| A.22b.107 | A0984 espelhos de contrato | PARCIAL | 3 testes importam contrato real; loadStress e simulador local persistem | Remover espelhos restantes |  |
| A.22b.108 | A1133 simulador espelha lógica | PARCIAL | webhookSimulation.test.ts:20,35 | Idem |  |
| A.22b.109 | A0144 extrair lógica do webhook-handler | PARCIAL | idem; handler exportado `handler` já testado via Deno | Remover simulador local |  |
| A.22b.111 | A1324 deno tests de function nunca rodam | PARCIAL | ci.yml:225-237 roda `supabase/functions/*/index.test.ts`; teste do external-db-bridge removido (a9594c30) | external-db-bridge fica sem teste Deno (coberto por src/test/externalDbBridgePolicy.test.ts) — rebaixado na verificação: Regenerar o deno.lock e confirmar o job Deno verde na main com os 4 index.test.ts executados. |  |
| A.22b.115 | A0894 webhookSimulation não chama handler | PARCIAL | idem 106 | Idem |  |
| A.22b.116 | A0317 lista de workflows em prod-readiness | PARCIAL | docs/prod-readiness.md:132 lista 11; existem 13 (+dependency-review.yml, db-backup.yml) | Atualizar lista |  |
| A.22b.117 | A0323 execução de workflows em main | PARCIAL | branch-hygiene-audit 1 run success (23/11, achado anterior); graphify.yml 0 runs em main (gh api) | Disparar/ajustar graphify |  |
| A.22.47 | Teste em tablet real | NÃO VERIFICÁVEL | depende de equipamento e decisão do dono; nenhum registro no repo | Dono decidir e dar acesso ao tablet |  |
| A.22.73 | A0301 SETTINGS_GUARD_TOKEN | NÃO VERIFICÁVEL | settings-guard.yml:60 usa token do secret se existir; baseline ainda sem required_conversation_resolution; existência do secret só no painel do GitHub | Dono criar PAT e conferir required_conversation_resolution |  |
| A.22.75 | A0191 CI determinístico em 3 reruns | NÃO VERIFICÁVEL | exige re-run no Actions e registro | Dono/agente rodar 3x e registrar |  |
| A.22.78 | A1100 workflows todos verdes no HEAD | NÃO VERIFICÁVEL | depende de run do Actions de hoje; HEAD mudou (5548dc72) e e2e saiu do gate | Conferir último run no GitHub |  |
| A.22.88 | A0206 branches de scheduling ≥80% | NÃO VERIFICÁVEL | exige rodar test:coverage (sem node_modules); testes existem | Medir cobertura por arquivo |  |
| A.22.108 | A0199 supabase db reset 2x idêntico | NÃO VERIFICÁVEL | exige execução com Docker; migration-repair.yml drift informativo continue-on-error | Rodar e registrar hash |  |
| A.22b.91 | A1331 secrets de CI ausentes | NÃO VERIFICÁVEL | `gh secret list` 403; referências ainda existem (ci.yml:305, contexto.yml:208, db-admin.yml:77,358, deploy.yml:92, settings-guard.yml:60) | Dono conferir SUPABASE_DB_URL, VITE_ALERT_WEBHOOK_URL, SUPABASE_SERVICE_ROLE_KEY, SETTINGS_GUARD_TOKEN |  |
| A.22b.112 | A0359 timer local repo-maintenance | NÃO VERIFICÁVEL | serviço fora do repo | Dono conferir no host |  |
| A.22b.114 | A0125 typecheck/deno check/eslint 0 warnings | NÃO VERIFICÁVEL | sem node_modules; não executei | Rodar CI |  |

### A.23 — Deploy, monitoramento, operação e LGPD — 82 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.23.1 | SENTRY_DSN (decisão do dono) | PENDENTE | snapshot edge-functions.md Secrets sem SENTRY_DSN; main.tsx:18-19; health-monitor/index.ts:124 | decisão do dono + segredos Vercel/Supabase |  |
| A.23.3 | Diagnóstico da origem do volume de error_logs | PENDENTE | 05-PROGRESSO.md:473 só lista o pedido; stats error_logs ~2.9M (caiu de 3,1M) | rodar as 2 consultas e registrar | #500 parcial |
| A.23.6 | error_logs: user_id + policy staff + índice | PENDENTE | logger.ts sem user_id; policies.md:70-71 inalterado | as 3 partes | #500 resolve |
| A.23.7 | backup-scheduler grava em tabela inexistente | PENDENTE | backup-scheduler/index.ts:60,76-77 ainda quebrado; RUNBOOK.md admite "desativada/quebrada"; backup real é db-backup.yml | decisão do dono: remover a função (backup já coberto) | #500 resolve |
| A.23.9 | Build de produção espera o deploy.yml | PENDENTE | vercel.json sem ignoreCommand | script de espera (item 8 Fluxo Git) | #500 resolve |
| A.23.11 | Verificação pós-deploy no deploy.yml | PENDENTE | deploy.yml sem health-check | passo final (item 8 Fluxo Git) | #500 resolve |
| A.23.16 | Enviar exceções ao monitoramento externo | PENDENTE | captureException só em comentário main.tsx:17; boundaries sem Sentry | decisão do dono + chamadas | #500 parcial |
| A.23.17 | Remover onFID | PENDENTE | main.tsx:4,42 | tirar onFID, medir de outra forma |  |
| A.23.18 | Voltar como métrica contável | PENDENTE | navTelemetry.ts:11,20 só addBreadcrumb | captureMessage amostrado/metrics |  |
| A.23.19 | KPI nav.back.streak | PENDENTE | sem 'streak' em navHistory.ts | contar voltas seguidas |  |
| A.23.20 | KPI tempo até 1ª ação | PENDENTE | 0 performance.mark em src | marks por rota |  |
| A.23.21 | KPI nav.404 | PENDENTE | NotFound sem evento | emitir nav.404 |  |
| A.23.23 | KPI rage click | PENDENTE | 0 ocorrências | listener amostrado |  |
| A.23.24 | KPI abandono por etapa NewJobPage | PENDENTE | 0 'flow.step' | emitir flow.step |  |
| A.23.25 | KPI uso de atalhos/gestos | PENDENTE | todas as vias só viram breadcrumb | depende de A.23.18 |  |
| A.23.28 | Etapa 258 avisar falha de deploy | PENDENTE | deploy.yml sem step `if: failure()` | alerta (item 8 Fluxo Git) | #500 resolve |
| A.23.29 | error_logs RLS x user_id (dup A.23.6) | PENDENTE | idem A.23.6 | idem | #500 resolve |
| A.23.30 | Rotina de backup grava em 'backups' (dup A.23.7) | PENDENTE | index.ts:76-77 bucket 'backups' inexistente (snapshot storage.md: 4 buckets) | idem A.23.7 | #500 resolve |
| A.23.31 | Front e backend sem ordenação de deploy | PENDENTE | deploy.yml:3-6; vercel.json sem ignoreCommand | decisão de arquitetura do dono | #500 resolve |
| A.23.32 | deploy.yml sem verificação pós-migration | PENDENTE | sem health-check em deploy.yml | idem A.23.11 | #500 resolve |
| A.23.34 | Sentry nunca recebe exceção | PENDENTE | 0 captureException em src | idem A.23.16 | #500 parcial |
| A.23.41 | A0226 calendário de manutenção | PENDENTE | nenhum doc consolidado em docs/operacoes | criar calendário |  |
| A.23.42 | A0336 snapshot-cron-health-15min sem cron.schedule | PENDENTE | cron.md id 3 existe; nenhuma migration agenda 'snapshot-cron-health-15min' | versionar o cron |  |
| A.23.43 | A0190 CSP Report-Only sem unsafe-eval | PENDENTE | vercel.json sem Report-Only | item 8 Fluxo Git (headers) |  |
| A.23.44 | A0223 dashboard operacional/escalonamento | PENDENTE | docs/operacoes sem o doc | escrever doc |  |
| A.23.45 | A0334 db-admin.yml BASE_URL legado | PENDENTE | db-admin.yml:379 supabase.atomicabr.com.br | trocar pela URL derivada (workflow: dono) |  |
| A.23.48 | A0118 environment protegido/smoke test | PENDENTE | deploy.yml sem environment:/smoke | idem |  |
| A.23.49 | CSP com unsafe-eval | PENDENTE | vercel.json:49 | isolar Mermaid ou registrar aceite |  |
| A.23.50 | deploy.yml migra sem Quality Gate (dup A.23.46) | PENDENTE | idem | idem |  |
| A.23.51 | A0307 doc vercel-deploy.md cita atomicabr | PENDENTE | vercel-deploy.md:76 | corrigir connect-src |  |
| A.23.57 | A0640 VITE_SUPABASE_PROJECT_ID morta | PENDENTE | .env.example:8 | remover |  |
| A.23.58 | A0641 VITE_APP_DEBUG morta | PENDENTE | .env.example:23 | remover |  |
| A.23.59 | A0642 GOOGLE_* mortas | PENDENTE | .env.example:31-32 | remover |  |
| A.23.60 | Etapa 160 Sentry sem captura | PENDENTE | idem A.23.16 | idem | #500 parcial |
| A.23.62 | Etapa 95 CSP restrita | PENDENTE | vercel.json:49 | item 8 |  |
| A.23.63 | Etapa 96 COOP/COEP/CORP | PENDENTE | vercel.json sem Cross-Origin-* | item 8 |  |
| A.23.72 | A1034 PITR desligado | PENDENTE | project-config.md pitr_enabled false | decisão do dono |  |
| A.23.76 | A1145 query_telemetry sem produtor | PENDENTE | external-db-bridge/index.ts:26 único insert, sem chamador em src; stats 0 linhas | remover ponte ou ligar produtor |  |
| A.23.82 | A0117 ambiente de staging | PENDENTE | sem staging em workflows; só main no Supabase | staging (custo: dono) |  |
| A.23.85 | A0321 verificador das envs da Vercel | PENDENTE | só envGuard.ts em runtime | script via API Vercel |  |
| A.23.2 | PITR no banco | PARCIAL | snapshot project-config.md pitr_enabled false; mitigação: db-backup.yml diário + restore drill (#416); RUNBOOK.md:3-22 registra o risco | decisão de custo do dono |  |
| A.23.4 | Dedup no logger antes de gravar | PARCIAL | logger.ts:57-88 janela 60s + contador; e39dcf58 (#356) | — — rebaixado na verificação: Manter a chave na janela de 60 s mesmo depois da descarga (ex.: depois do flush, acumular as ocorrências e gravar um UPDATE/linha-resumo ao fim da janela, ou descartar as repetições dentro de 60 s e só incrementar contador local até expirar). |  |
| A.23.8 | health-monitor grava em security_events | PARCIAL | health-monitor/index.ts:109-121 contrato corrigido, insert sem checar `{ error }` | checar erro + provar linha em produção | #500 parcial |
| A.23.13 | Consulta de error_logs nos painéis | PARCIAL | useMonitoringData.ts:44-48 limit(200)+período; painel ainda vazio por RLS (A.23.6) | resolver A.23.6 | #500 resolve |
| A.23.22 | KPI fallback de deep-link | PARCIAL | navTelemetry.ts:27-33; chamado só em BackButton.tsx:63 | MobileHeader/Breadcrumbs/swipe + relatório |  |
| A.23.33 | Telemetria com "captura imediata" | PARCIAL | AdminTelemetriaPage.tsx usa refetchInterval; assinantes realtime de log removidos (12bca1c4) | decisão do dono (custo do realtime) |  |
| A.23.35 | A0146 checklist de secrets/refs em ENVIRONMENTS.md | PARCIAL | supabase/ENVIRONMENTS.md:30 ainda `[ ]`; secrets já existem no GitHub | atualizar o checklist; declarar staging |  |
| A.23.37 | backup-scheduler sem cron/bucket | PARCIAL | cron.md sem backup; função quebrada; substituída por db-backup.yml | remover/arrumar a função | #500 resolve |
| A.23.38 | A1080 metrics-collector ok, backup-scheduler não | PARCIAL | cron.md id 41 ativo; backup-scheduler idem A.23.37 | idem | #500 resolve |
| A.23.39 | Tabelas fantasma backup_logs etc. | PARCIAL | stats.md backup_logs 0 linhas; só backup-scheduler escreve | decidir tabela/rotina | #500 parcial |
| A.23.40 | A0019 backup/drill/PITR | PARCIAL | backup diário + drill automático (#416); PITR off; backup_logs vazio | PITR (dono) |  |
| A.23.46 | A0135 deploy sem Quality Gate | PARCIAL | deploy.yml needs [security-scan,test]; sem 'Quality Gate' | gate/environment (dono) |  |
| A.23.47 | A0063 deploy sem lint/tsc | PARCIAL | deploy.yml:74,109,155,180 | idem |  |
| A.23.54 | A1222 CORS/logger compartilhado nas functions | PARCIAL | sem _shared/cors: backup-scheduler, metrics-collector; sem _shared/logger: 12 functions | migrar |  |
| A.23.55 | A1309 .env.example com vars sem uso | PARCIAL | .env.example:8,23,31,32 | limpar |  |
| A.23.61 | Etapa 94 chave/webhook no bundle | PARCIAL | VITE_MASTER_API_DISPLAY_KEY não é mais lida em src (31f4d998 #431), resíduo .env.example:28; VITE_ALERT_WEBHOOK_URL em logger.ts:392 e deploy.yml:92 | mover webhook p/ Edge Function (segredo: dono) |  |
| A.23.64 | A0120 SLO/error budget/alertas com runbook | PARCIAL | cron.md ids 39,40 ativos; sem SLO em docs | definir SLOs |  |
| A.23.66 | A1218 health-check cobre poucos secrets | PARCIAL | health-check/index.ts:17-21 só 3 | ampliar lista |  |
| A.23.67 | A0033 /live /ready e monitor externo | PARCIAL | health-check sem roteamento; sem monitor externo | endpoints + monitor |  |
| A.23.68 | A0177 medição p95 do logger | PARCIAL | dedup/buffer no código (logger.ts:40-88); p95 sem medição | medir em produção |  |
| A.23.71 | A0182 SLIs/dashboard/severidade | PARCIAL | alertas existem (cron 39/40); sem SLI/doc de severidade | documentar |  |
| A.23.73 | PITR/restore/SLO (item composto) | PARCIAL | restore testado agora (#416); PITR/SLO/monitor externo não | PITR+SLO (dono) |  |
| A.23.74 | PITR e SLOs nunca implementados | PARCIAL | idem A.23.73 | idem |  |
| A.23.78 | A0338 RUNBOOK desatualizado vs deploy.yml | PARCIAL | RUNBOOK.md:36-50 só CLI manual; deploy.yml:174,231 | descrever fluxo real |  |
| A.23.80 | A0224 runbooks de rotação/MFA/Bitrix | PARCIAL | docs/runbooks não existe; RUNBOOK sem MFA/rotação (Bitrix saindo do ecossistema, sem prioridade) | runbooks de rotação e MFA |  |
| A.23.81 | A0183 runbook sem Bitrix/drills | PARCIAL | drill automático ok; sem runbooks dedicados; Bitrix fora de escopo (decisão do dono) | runbook de incidente |  |
| A.23.84 | A0134 SLO, drill, rollback | PARCIAL | drill automático (#416); sem SLO; rollback não comprovado; PITR off | SLO + ensaio de rollback |  |
| A.23.86 | A1310 Sentry opcional | PARCIAL | main.tsx:18-21; secrets sem SENTRY_DSN | idem A.23.1 |  |
| A.23.88 | A1037 regras de alerta no Sentry | PARCIAL | só painel Sentry | — |  |
| A.23.89 | A1125 Sentry/SLO | PARCIAL | main.tsx:18-19; sem SLO | idem |  |
| A.23.91 | A0066 SLO e uptime agendado | PARCIAL | SLO só em plano-mestre; nenhum workflow de uptime (db-backup.yml agenda só backup) | healthcheck externo |  |
| A.23.92 | A1130 query_telemetry órfão | PARCIAL | AdminTelemetriaPage lê a tabela; produtor (external-db-bridge) sem chamador | idem A.23.76 |  |
| A.23.56 | A1117 .env no histórico git | NÃO VERIFICÁVEL | exige varrer histórico remoto | — |  |
| A.23.65 | A0339 health-monitor em painel | NÃO VERIFICÁVEL | exige painel/produção | — |  |
| A.23.69 | A0315 logs pós-deploy | NÃO VERIFICÁVEL | sem acesso a logs | — |  |
| A.23.75 | A0319 envs Vercel em produção | NÃO VERIFICÁVEL | exige API/painel Vercel | — |  |
| A.23.77 | Rotação de credenciais | NÃO VERIFICÁVEL | ação de painel | — |  |
| A.23.83 | A1035 monitor externo/SLO | NÃO VERIFICÁVEL | fora do repo | — |  |
| A.23.87 | A0635 DSN na Vercel | NÃO VERIFICÁVEL | painel Vercel | — |  |
| A.23.90 | A0222 SLIs/alertas Sentry | NÃO VERIFICÁVEL | painel Sentry | — |  |
| A.23.93 | A0310 domínio fastgravacoes.com.br na Vercel | NÃO VERIFICÁVEL | exige API Vercel | — |  |
| A.23.94 | A0306 vínculo repo×projeto Vercel | NÃO VERIFICÁVEL | vercel-deploy.md:8-16 diz confirmado por comportamento dos checks; não revalidado via MCP | — |  |

### A.24 — Documentação e processo — 65 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.24.2 | Diagnóstico do plano desatualizado | PENDENTE | docs/qa/04-PLANO.md sem commits desde 0292a5e | corrigir o plano |  |
| A.24.4 | Checklist de navegação no PR template | PENDENTE | .github/PULL_REQUEST_TEMPLATE.md sem itens de nav | item 8 Fluxo Git (.github) |  |
| A.24.5 | docs/agentes/acessibilidade.md | PENDENTE | docs/agentes tem 7 arquivos, sem ele | criar + citar no AGENTS.md |  |
| A.24.6 | Roteiro de teste com usuários reais | PENDENTE | docs/relatorios não existe | decisão/agenda do dono |  |
| A.24.7 | docs/agentes/navegacao.md | PENDENTE | não existe | criar |  |
| A.24.33 | A0304 github-ci.md cron | PENDENTE | github-ci.md:72 `3-59/10` | corrigir |  |
| A.24.34 | A0069 plano-mestre "Deno check NAO_VERIFICADO" | PENDENTE | plano-mestre-10-10.md:41 | corrigir |  |
| A.24.39 | A0068 "npm ci quebrado" | PENDENTE | plano-mestre-10-10.md:24,40 | corrigir |  |
| A.24.45 | A0228 idem | PENDENTE | idem | idem |  |
| A.24.46 | Etapa 300 regerar contexto e conferir alertas | PENDENTE | 05-PROGRESSO.md:333 `[ ]` | tabela antes/depois |  |
| A.24.47 | Etapa 48 ADR de versionamento | PENDENTE | docs/adr só 0001–0005 | escrever ADR |  |
| A.24.51 | A0264 bloco copiável p/ Cline/Codex | PENDENTE | sem menção em docs/graphify | criar |  |
| A.24.56 | A0343 encarregado LGPD | PENDENTE | LGPD.md:56 "[PREENCHER]" | nome+e-mail (dono) |  |
| A.24.60 | OpenAPI: Error, contagem, verify_jwt | PENDENTE | openapi-edge-functions.yaml:6,21,40-44 inalterado | atualizar |  |
| A.24.63 | A0274 referência ao motor local | PENDENTE | docs/graphify sem graphify-local/automation:graph | referência cruzada |  |
| A.24.64 | A0268 2º pipeline Graphify (contexto.yml) | PENDENTE | sem citação em docs/graphify/README.md | documentar |  |
| A.24.65 | A0124 scorecard final 10/10 | PENDENTE | prod-readiness.md:3 sem atualização; sem pentest/carga | scorecard com evidência |  |
| A.24.68 | A0138 zustand sem uso | PENDENTE | package.json:144; 0 imports; arquitetura.md:81 | remover dep + doc |  |
| A.24.3 | Ondas de execução | PARCIAL | queryConfig.ts:249 QueryCache onError (etapa 111 feita); QuickChat.tsx:44 ainda ascending:true; lints.md com 12 rpc_anon | etapas 170 e 89 |  |
| A.24.12 | A0285 ARCHITECTURE.md nº de policies | PARCIAL | ARCHITECTURE.md:196 "326"; snapshot README 337 policies/132 tabelas | atualizar número |  |
| A.24.13 | A0286 exemplo packaging_defects | PARCIAL | ARCHITECTURE.md:204-206 sem ressalva da policy USING true | avisar no doc |  |
| A.24.14 | A0283 RPC de exemplo inexistente | PARCIAL | ARCHITECTURE.md:185 calculate_efficiency_metrics | trocar exemplo |  |
| A.24.15 | A0284 formato de erro da Bridge | PARCIAL | ARCHITECTURE.md:27,130 | corrigir |  |
| A.24.16 | A0281 pasta /src/services/ | PARCIAL | ARCHITECTURE.md:51 | corrigir |  |
| A.24.17 | A0289 domínio packaging ausente | PARCIAL | arquitetura.md:65 lista 8; src/features tem packaging | incluir |  |
| A.24.18 | A0287 `npm run ci` | PARCIAL | arquitetura.md:27 | corrigir |  |
| A.24.19 | A0288 OfflineProvider no main.tsx | PARCIAL | arquitetura.md:54,75 | corrigir |  |
| A.24.20 | A0267 AUTOMACAO_LOCAL.md | PARCIAL | sem commits no arquivo desde a auditoria; audit.unit.mjs fora da lista :38-42 | alinhar lista |  |
| A.24.21 | A0067 backlog rastreável do plano-mestre | PARCIAL | issues abertas = PRs e relatórios automáticos (#264,#263,#176,#453/454); nenhuma do plano | abrir backlog com owners |  |
| A.24.23 | A0139 linha F–J do BALANCO 10-28 | PARCIAL | BALANCO-DOCS-2026-10-28.md:13 intacto | anotar defasagem |  |
| A.24.24 | A0311 "a cada 10 min" | PARCIAL | contexto.yml:46 cron '3,33'; AGENTS.md:43 e contexto.md:38 "10 min" | corrigir p/ 30 min |  |
| A.24.25 | A0082 Zustand no doc | PARCIAL | arquitetura.md:81; 0 imports | corrigir doc/dep |  |
| A.24.26 | A0216 vite-plugin-pwa no doc | PARCIAL | arquitetura.md:75 | corrigir |  |
| A.24.27 | A0137 idem | PARCIAL | idem | idem |  |
| A.24.28 | A0292 nº de migrations (mapa-repo) | PARCIAL | mapa-repo.md:45 "243"; hoje 285 | atualizar |  |
| A.24.29 | A0295 nº de migrations (banco.md) | PARCIAL | banco.md:36 "243" | atualizar |  |
| A.24.30 | A0297 policies/tabelas (banco.md) | PARCIAL | banco.md:59 "326/137" vs 337/132 | atualizar |  |
| A.24.31 | A0293 testes/arquivos src | PARCIAL | mapa-repo.md:47,52 | atualizar |  |
| A.24.32 | A0296 cron contexto (banco.md) | PARCIAL | banco.md:52; AGENTS.md:43 | corrigir |  |
| A.24.35 | A0298 linhas do deploy.yml no banco.md | PARCIAL | banco.md:81 deploy.yml:170 (hoje 174) | corrigir |  |
| A.24.36 | A0290 noUnused* no doc | PARCIAL | arquitetura.md:84 | corrigir |  |
| A.24.37 | A0291 VITE_BITRIX no doc | PARCIAL | arquitetura.md:93 (Bitrix saindo; baixa prioridade) | corrigir |  |
| A.24.38 | A0303 tabela de workflows | PARCIAL | github-ci.md:69-77 sem automation-local, branch-hygiene, dependency-review, inventario, settings-guard, db-backup | incluir |  |
| A.24.40 | A0356 "10 min" (inventario README) | PARCIAL | AGENTS.md:43; inventario/estado/README.md:7 | corrigir |  |
| A.24.41 | A0361 caminho stateMachine | PARCIAL | regras-implementadas-2026-11.md:19 cita utils/stateMachine.ts | caminho real services/jobStateMachine.ts |  |
| A.24.42 | A0294 tabela de scripts | PARCIAL | mapa-repo.md:58-70 | completar |  |
| A.24.43 | A0121 validar OpenAPI/REGISTRY no CI | PARCIAL | nenhum workflow/script valida | check no CI |  |
| A.24.44 | A0184 datas de ESTADO_ATUAL/ANALISE | PARCIAL | ESTADO_ATUAL.md:3 2026-08-16; ANALISE:3 2026-05-20 | atualizar |  |
| A.24.48 | A0048 backlog/owners Etapa 1 | PARCIAL | plano-mestre-10-10.md:11,186 | idem A.24.21 |  |
| A.24.49 | A0122 ADRs Vercel/TPM/MFA e runbooks | PARCIAL | docs/adr 0001–0005 | ADRs faltantes |  |
| A.24.50 | A0269 hooks no plano graphify | PARCIAL | plano-graphify:552; VALIDACAO.md:143 | atualizar |  |
| A.24.52 | A0263 VALIDACAO.md desatualizado | PARCIAL | VALIDACAO.md:3-7 05/10/2026, 15/15 | atualizar |  |
| A.24.53 | A0265 idem | PARCIAL | idem | idem |  |
| A.24.57 | A0123 LGPD: direitos do titular/consentimento | PARCIAL | LGPD.md:27-46 SQL manual; docs/post-mortems tem 1 arquivo | automatizar export/anonimização |  |
| A.24.58 | A0227 prod-readiness antes/depois | PARCIAL | prod-readiness.md:3 2026-11-17 | atualizar |  |
| A.24.59 | A0136 OpenAPI no CI + ADRs | PARCIAL | idem A.24.43/49 | idem |  |
| A.24.61 | A0000 plano-mestre subetapas 8-10 | PARCIAL | plano-mestre-10-10.md:4,11,186 | idem A.24.21 |  |
| A.24.62 | A0271 "seção 9 do AGENTS.md" | PARCIAL | graphify.md:5 | corrigir |  |
| A.24.66 | 'sk_live_fast_XXXX' em docs/estado | PARCIAL | _meta-00-consolidado.md:72; placeholder sem risco | opcional limpar |  |
| A.24.10 | A1030 (extração corrompida) | NÃO VERIFICÁVEL | achado sem texto | descartar |  |
| A.24.11 | A1031 (extração corrompida) | NÃO VERIFICÁVEL | achado sem texto | descartar |  |
| A.24.22 | A0275 contagem Graphify em BALANCO 10-28 | NÃO VERIFICÁVEL | documento histórico | — |  |
| A.24.54 | A0299 guard extra de refs proibidos | NÃO VERIFICÁVEL | doc correto; ideia opcional | — |  |
| A.24.55 | .hermes.md project-guard | NÃO VERIFICÁVEL | comportamento do agente | — |  |
| A.24.67 | Worktree pr116 removido | NÃO VERIFICÁVEL | máquina do dono | — |  |

### A.25 — Graphify: grafo de código e automação local — 28 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| A.25.8 | A0243 grafo de documentação | PENDENTE | graphify.config.json:6 sem .md | corpus docs |  |
| A.25.22 | A0255 MCP do graphify | PENDENTE | .mcp.json não existe | decidir/implementar |  |
| A.25.1 | A0253 hooks pós-commit/merge/checkout | PARCIAL | .husky só commit-msg e pre-commit | instalar/integrar |  |
| A.25.2 | A0254 benchmark com/sem grafo | PARCIAL | enrich.py _benchmark só presença de termos | medição real |  |
| A.25.4 | A0258 permissões do graphify.yml | PARCIAL | graphify.yml:20-21 contents: read | resto do item não reverificado |  |
| A.25.5 | A0250 código morto sem classificação | PARCIAL | dead-code-candidates.json 176 candidatos, razão única | classificar |  |
| A.25.7 | A0237 benchmark de 20 perguntas | PARCIAL | graphify-benchmark.json 20 itens, sem deploy | ampliar |  |
| A.25.9 | A0249 ciclos (SCC) | PARCIAL | cycle-report.json 4 SCCs, sem classificação/teste | classificar + teste |  |
| A.25.10 | A0245 ligação .from/.rpc ao snapshot | PARCIAL | enrich.py:269-273 | ligar às tabelas |  |
| A.25.11 | A0240 mapa de Edge Functions | PARCIAL | enrich.py:68-90 | CORS/cron/logger |  |
| A.25.12 | A0248 notificações | PARCIAL | enrich.py:93-114,274 | modelar fluxo |  |
| A.25.13 | A0238 alias/barrel | PARCIAL | test_integration.py:264-279 sintético | teste real |  |
| A.25.14 | A0244 rastreabilidade de requisitos | PARCIAL | enrich.py:175-194 | IDs de subetapas |  |
| A.25.15 | A0239 rotas/providers por regex | PARCIAL | enrich.py:44-65 | AST |  |
| A.25.16 | A0246 mapa de segurança x policies reais | PARCIAL | enrich.py:286-292 | usar snapshot |  |
| A.25.17 | A0247 simulações Math.random | PARCIAL | enrich.py:273 | classificar |  |
| A.25.18 | A0242 parser SQL/PL-pgSQL | PARCIAL | graphify-local.mjs:511 | fixtures |  |
| A.25.19 | A0241 contratos de teste | PARCIAL | enrich.py:218-235 | resolver imports |  |
| A.25.21 | A0251 visualização por jornada | PARCIAL | journey-views.json só JSON | HTML |  |
| A.25.23 | A0272 "218 migrations" no plano | PARCIAL | plano-graphify-50-etapas.md:395; hoje 285 | atualizar |  |
| A.25.24 | A0252 baseline/ratchet | PARCIAL | baseline 2026-10-05 (3415/490); graphify-out/overview.json hoje 3547/886 (pior); CI em --mode report | revisar baseline, ligar enforce |  |
| A.25.25 | A0273 ordem de checagem do ratchet | PARCIAL | run.py:49,55 antes de :69 | mover checagem |  |
| A.25.26 | A0270 hooks PreToolUse no README | PARCIAL | README.md:163-165 diz "lembrete" | descrever os 2 hooks reais |  |
| A.25.27 | A0256 artefatos do ensaio | PARCIAL | VALIDACAO.md:46-99 só narrativa | anexar logs |  |
| A.25.28 | A0259 VALIDACAO.md datado | PARCIAL | VALIDACAO.md:3-4,30 | atualizar |  |
| A.25.3 | A0279 perfis graph:build | NÃO VERIFICÁVEL | graphify-out/profiles não existe; build proibido | rodar build por perfil |  |
| A.25.6 | A0278 ensaio upgrade graphifyy | NÃO VERIFICÁVEL | exige instalação | — |  |
| A.25.20 | A0257 homologação por outro dev | NÃO VERIFICÁVEL | depende de pessoa | — |  |

### AT — Auditoria técnica 10/10 (2026-11-28) — 104 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| AT.3 | R3 `tr_audit_profile_change` quebra rename | COM FALHA (verificação: confirmado) | `triggers.md:68` trigger ativo; `functions/public/audit_profile_change*.sql` grava `previous_data/new_data/changed_by` em `operator_status_audit` (colunas inexistentes); nenhuma migration nova | Migration: derrubar ou reescrever a função; hoje atualizar `profiles.full_name/avatar_url` dá erro 42703 — ajuste: Nenhuma PR conserta. pr500 só cita a função em 20261204040200_f287_f288_revoke_anon_public_functions.sql:44, para tirar o EXECUTE do papel anon; ela continua gravando colunas que não existem. pr489 e pr498 não têm migration que a toque. Falta uma migration que derrube o trigger ou reescreva a função para o esquema real (ou para audit_log). |  |
| AT.43 | Integridade: derrubar/consertar `tr_audit_profile_change` | COM FALHA (verificação: confirmado) | ver AT.3 | idem — ajuste: Igual ao AT.3. Nenhuma das PRs abertas derruba nem reescreve a função ou o trigger. |  |
| AT.2 | R2 redirect com curinga (`fast-*-gravacoes-v2`) | PENDENTE | `auth.md:291` `uri_allow_list` ainda com `fast-*` (snapshot 12-04) | Remover os 4 curingas no painel Auth (dono) |  |
| AT.4 | R4 força bruta só no cliente / senha 6 | PENDENTE | `auth.md:138` `hook_password_verification_attempt_enabled:false`, `:236` `password_min_length:6`, `:235` HIBP off, `:249` captcha off; F-004/005/006 reconfirmam (`docs/pendencias/F-004*.md`) | Ligar o hook de verificação de senha, senha ≥8, HIBP, captcha (dono, painel) | #500 parcial |
| AT.5 | R5 saída de estoque negativa aumenta saldo | PENDENTE | `src/features/inventory/components/inventory-page/InventoryCard.tsx:192` `<Input type="number">` sem `min`; handler `:48` só barra `OUT > estoque`; sem CHECK `quantity>0` em nenhuma migration | `min`/validação `>0` no handler + CHECK NOT VALID/VALIDATE em `inventory_movements` (DDL: dono) |  |
| AT.8 | R8 monitor de cron cego a HTTP | PENDENTE | nenhuma ocorrência de `net._http_response` em functions/migrations além de comentário em `20261126120000`; `cron.md:11,14-16` jobs `net.http_post` ainda monitorados só por enfileiramento | `snapshot_cron_health` contar `status_code>=400` + push `cron_http_failure` (DDL: dono) |  |
| AT.9 | R9 DDL sem gate; front antes do backend | PENDENTE | `.github/workflows/deploy.yml` sem `environment:`, sem filtro de paths, `needs:[security-scan,test]` (linhas 74,109,155,180); front sobe pela Vercel independente | Environment com revisor, ordem backend→front, smoke pós-deploy (workflow: dono) | #500 parcial |
| AT.10 | R10 CI/E2E contra produção | PENDENTE | `ci.yml:300-304` usa secrets `VITE_SUPABASE_*` de produção; job `rls-regression` ainda contra produção (#485 só trata banco fora do ar) | Banco efêmero/staging (custo: dono) |  |
| AT.11 | R11 nenhum alerta sai (RESEND/SENTRY ausentes) | PENDENTE | `edge-functions.md:42-53` lista só 12 segredos (CRON_SECRET, VAPID_*, SUPABASE_*, CSP_REPORT_ALLOWED_HOSTS); sem `RESEND_API_KEY`/`SENTRY_DSN`/`BACKUP_API_KEY`/`LOVABLE_API_KEY` | Criar segredos (dono). O código já não mente "enviado" (etapas 014–016) |  |
| AT.12 | R12 mapa do banco em repo público | PENDENTE | `gh api repos/adm01-debug/Fast_Gravacoes_V2` → `private:false`; `contexto.yml` segue publicando a cada 30 min | Decisão do dono: repo privado ou publicar o mapa em repo privado |  |
| AT.13 | Arq: `no-restricted-imports` do client Supabase na UI | PENDENTE | `eslint.config.js` sem a regra; 53 arquivos de `src/components`+`src/pages` importam `@/integrations/supabase/client` | Regra + allowlist com ratchet |  |
| AT.14 | Arq: `import/no-cycle` e quebrar ciclo de 24 nós | PENDENTE | `eslint.config.js` sem `import/no-cycle` | Trocar barrels por imports diretos e ativar a regra |  |
| AT.16 | Arq: corrigir `docs/ARCHITECTURE.md` + ADR 0006 | PENDENTE | `docs/ARCHITECTURE.md:51` ainda lista `src/services/`; `docs/adr/` termina em 0005 | Atualizar doc e criar ADR 0006 |  |
| AT.17 | Auth: `disable_signup=true` | PENDENTE | `auth.md:29` `disable_signup:false` (etapa 010) | Painel Auth (dono) | #500 resolve |
| AT.18 | Auth: senha ≥8, HIBP, captcha | PENDENTE | `auth.md:235-237,249` | Painel Auth (dono) | #500 parcial |
| AT.19 | Auth: lockout no servidor (hook) | PENDENTE | `auth.md:138-140` hook desligado; `check-login-lockout/index.ts:430-436` ainda é chamado pelo cliente | Ligar hook (etapa 231) | #500 parcial |
| AT.20 | Auth: SMTP próprio + reautenticação + notificações | PENDENTE | `auth.md:285` `smtp_host:null`, `:256` reauth false, `:151-157` notificações false | Resend + painel Auth (dono) |  |
| AT.21 | Auth: timeout de sessão no servidor | PENDENTE | `auth.md:257,260` `sessions_inactivity_timeout:0`, `sessions_timebox:0` | Painel Auth (dono) |  |
| AT.22 | Auth: `record_failure` bloqueia conta alheia | PENDENTE | `check-login-lockout/index.ts:436` só limita >20 falhas por IP; qualquer e-mail ainda é travável (etapa 058) | Exigir prova do cliente / mover para hook | #500 resolve |
| AT.23 | Auth: `approve-password-reset` contornável via `/auth/v1/recover` | PENDENTE | `auth.md:29` signup/recover públicos; sem hook `send_email` | Fechar recover público ou bloquear no hook | #500 parcial |
| AT.24 | Autz: REVOKE EXECUTE de anon nas RPCs SECURITY DEFINER + default privileges | PENDENTE | `lints.md:123-134` 12× `rpc_anon_executable`; `check_and_notify_kpi_alert` sem guarda de papel; migration `20261129230000` até re-concedeu `increment_sheet_view_count` | Migration de REVOKE + guarda nas 4 RPCs de escrita (DDL: dono) | #500 parcial |
| AT.25 | Autz: DROP policy "Staff can update non-privileged roles" | PENDENTE | `policies.md:325` ainda existe, anulando o limite do coordinator | DROP POLICY (DDL: dono) |  |
| AT.27 | Autz: fechar `shift_handovers`, `chat_messages`, `packaging_defects`, `get_packaging_manifest` | PENDENTE | `policies.md:224` INSERT só `auth.uid() IS NOT NULL`; `:156` `packaging_defects` SELECT `true` | Policies com `has_any_active_role()` e dono (DDL: dono) | #500 parcial |
| AT.28 | Autz: assinatura eletrônica validada no servidor | PENDENTE | `src/components/traceability/ElectronicSignatureDialog.tsx:68,91` fetch cru + insert em `security_events` pelo cliente | Edge function que valida e grava (etapa 091/218) | #500 parcial |
| AT.29 | Autz: matriz RLS papel×tabela em `rls-regression.mjs` | PENDENTE | `scripts/rls-regression.mjs` (201 linhas) só mudou retry de login (#406) | Estender a suíte | #500 parcial |
| AT.30 | Autz: auditoria de DELETE em `user_roles` e tabelas de segurança | PENDENTE | `triggers.md:95` `tr_audit_role_changes` só INSERT/UPDATE; sem trigger em `role_permissions`, `erp_api_keys`, `blocked_ips`, `business_config` | Triggers de auditoria (DDL: dono) |  |
| AT.31 | Banco: RLS initPlan `(SELECT has_any_active_role())` | PENDENTE | `policies.md`: 113/113 ocorrências de `has_any_active_role()` sem `SELECT` (etapas 150, 184–190) | Migration em lote (DDL: dono) | #500 parcial |
| AT.32 | Banco: higiene (search_path em 5 funções, FKs NOT VALID, índices/CHECKs duplicados) | PENDENTE | `lints.md:7-11` 5× `secdef_mutable_search_path` (etapas 012, 107) | Migration de higiene | #500 parcial |
| AT.34 | Banco: CHECK em status livres, dinheiro ≥0, `numeric(12,2)` | PENDENTE | `inventory_movements.type` ainda `text` sem CHECK (`tables/public/inventory_movements.md:22`); nenhuma migration nova | Migrations NOT VALID + VALIDATE (etapa 105) | #500 parcial |
| AT.35 | CI: `environment: production` com revisor no `apply-migrations` | PENDENTE | nenhum `environment:` em `.github/workflows/*.yml` | Workflow + settings (dono) |  |
| AT.36 | CI: Quality Gate só conta `success` | PENDENTE | `ci.yml:667-671` ainda trata `skipped/cancelled/abandoned` como OK (decisão explícita); E2E fora do `needs` (#473) | Decidir; hoje gate cancelado deixa PR verde | #500 parcial |
| AT.37 | CI: smoke pós-deploy | PENDENTE | `deploy.yml` sem job de health-check (etapas 138/140) | Job de smoke | #500 parcial |
| AT.39 | CI: banco efêmero p/ E2E/RLS e E2E bloqueante | PENDENTE | ver AT.10; E2E segue advisory | Alto esforço |  |
| AT.41 | CI: credenciais de prod em environment protegido | PENDENTE | sem environments nos workflows; API de environments bloqueada pelo proxy | Dono |  |
| AT.42 | CI: todo push na main redeploya as functions | PENDENTE | `deploy.yml` sem `paths:` | Filtrar por path |  |
| AT.44 | Integridade: estoque `min` + validação + CHECK | PENDENTE | ver AT.5 | idem |  |
| AT.46 | Integridade: `useABCMutations` checa erro + RPC transacional + UNIQUE | PENDENTE | `src/hooks/abc/useABCMutations.ts:38` `delete()` sem checar erro; `:65` `durationHours * 1.2`; `indexes.md:14-17` sem UNIQUE `(job_id, activity_id)` | Checar erro, RPC, UNIQUE |  |
| AT.47 | Integridade: UNIQUE `shipments.job_id`; FKs de auditoria SET NULL | PENDENTE | `indexes.md:291` `idx_shipments_job_id` não único (etapa 106); `relationships.md:29` `job_status_audit→jobs CASCADE` | DDL (dono) | #500 parcial |
| AT.48 | Integridade: cadeia de hash do `audit_log` sem lock + verificador só 1000 | PENDENTE | `functions/public/process_audit_log_hashing*.sql` sem lock; `useAuditTrail.ts:96` `_limit:1000` | Advisory lock; verificar tudo |  |
| AT.50 | Logging: contar `net._http_response` no `snapshot_cron_health` | PENDENTE | ver AT.8 | idem |  |
| AT.52 | Logging: rate limit no webhook critical; amostragem de "query lenta" | PENDENTE | `src/lib/logger.ts:392` `VITE_ALERT_WEBHOOK_URL` sem limite | Rate limit |  |
| AT.53 | Logging: monitor de uptime externo | PENDENTE | nenhum artefato no repo; NÃO VERIFICÁVEL fora dele | Dono contratar/configurar |  |
| AT.54 | Logging: migrar edges restantes p/ `createLogger` | PENDENTE | 15 de 36 `index.ts` usam `createLogger`; 213 `console.*` em functions | Migrar |  |
| AT.55 | Observ: Sentry (release, tracing, `captureException`, sourcemaps) | PENDENTE | `src/main.tsx` sem `browserTracingIntegration`/`replayIntegration`/`release`; `vite.config.ts:38,55` `sourcemap:false`; 0 `captureException`; `onFID` ainda em `main.tsx:42` | Decisão de custo (etapa 020/210) | #500 parcial |
| AT.56 | Observ: SLOs com runbook nos alertas | PENDENTE | nenhum doc de SLO | Definir |  |
| AT.57 | Observ: feature flags reais ou remover contexto | PENDENTE | `FeatureFlagsContext` só referenciado em `providers/AppProviders.tsx` | Ligar ou remover |  |
| AT.60 | Negócio: atraso/escalonamento no banco; remover montagem duplicada | PENDENTE | `useSmartDelayAlerts` montado em `src/pages/Index.tsx:127` **e** `SmartAlertsWatcher` (`AppProviders.tsx:123`); `usePriorityEscalation` ainda UPDATE por job no cliente | pg_cron/RPC; tirar a duplicata | #500 parcial |
| AT.63 | Negócio: ranking/erp-api com dia UTC | PENDENTE | `calculate-rankings/index.ts` sem `operationalDay`; só `metrics-collector` usa | Usar dia operacional BRT |  |
| AT.64 | Manut: fonte única de `JobStatus` | PENDENTE | 4 definições: `src/types/scheduling.ts:3`, `src/types/job.ts:3`, `src/constants/index.ts:19`, `job.schema.ts:4` | Re-exportar de um lugar |  |
| AT.65 | Manut: fábrica de query keys (jobs/machines) | PENDENTE | `['machines-list']` duplicado em `ExecutiveDashboard.tsx:67` e `ShiftHandoverPage.tsx:71` | Fábrica |  |
| AT.66 | Manut: manter só o sonner | PENDENTE | 11 arquivos ainda usam `use-toast`/`useToast` | Migrar |  |
| AT.69 | Manut: cabeçalho "gerado" de `client.ts` | PENDENTE | `src/integrations/supabase/client.ts:1` continua "automatically generated" com fetch à mão | Corrigir comentário |  |
| AT.70 | Manut: plano React 19 → Tailwind 4 | PENDENTE | sem doc/plano; deps só bumpadas (#455, #456, #494) | Plano |  |
| AT.72 | Operac: `RESEND_API_KEY` + SMTP | PENDENTE | ver AT.11/AT.20 | Dono |  |
| AT.73 | Operac: procedimento de incidente P0–P3 e cenários no RUNBOOK | PENDENTE | `docs/operacoes/RUNBOOK.md` sem severidade/"Supabase fora"/"migration ruim"; `docs/agentes/banco.md` sem expand/contract | Escrever |  |
| AT.74 | Operac: front só depois do backend | PENDENTE | ver AT.9; `vercel.json` sem `ignoreCommand` | Ordem de deploy | #500 resolve |
| AT.76 | Perf: RLS initPlan | PENDENTE | ver AT.31 | idem | #500 parcial |
| AT.77 | Perf: paginar `jobsService.getAll` | PENDENTE | `src/features/jobs/services/jobsService.ts:137-149` sem `fetchAllRows`/`range` (a listagem de OS pendentes foi paginada em 1072393c, o `getAll` não) | `fetchAllRows` (ADR 0003) | #500 parcial |
| AT.79 | Perf: consolidar triggers de auditoria de `jobs` | PENDENTE | `triggers.md:25-28` `audit_jobs`, `tr_audit_job_changes`, `tr_audit_job_status`, `trigger_log_job_status_change` (etapas 108, 205–207) | DDL (dono) | #500 resolve |
| AT.80 | Qual: regra para `{ error }` ignorado / helper `unwrap()` | PENDENTE | sem helper em `src/lib`; sem regra em `eslint.config.js` | Regra + helper |  |
| AT.81 | Qual: `no-unused-vars` warn com ratchet | PENDENTE | `eslint.config.js:55` `"off"` | Ligar |  |
| AT.82 | Qual: trocar `eslint-disable` de arquivo por `-next-line` | PENDENTE | 77 arquivos com `/* eslint-disable` | Migrar |  |
| AT.83 | Qual: lint-staged `--max-warnings 0` | PENDENTE | `package.json:185` `--max-warnings 9999` | Trocar |  |
| AT.84 | Qual/Doc: PR template com `tsc -p` | PENDENTE | `.github/PULL_REQUEST_TEMPLATE.md:9` `npx tsc --noEmit` sem `-p` | Corrigir |  |
| AT.86 | Seg: `get_public_tracking` só por UUID/token | PENDENTE | `functions/public/get_public_tracking*.sql` ainda aceita `p_order_number` (etapas 025/147) | DDL (dono) | #500 resolve |
| AT.88 | Seg: remover `unsafe-eval` da CSP | PENDENTE | `vercel.json:49` `script-src 'self' 'unsafe-eval'`; `index.html:20` justifica por Mermaid | Isolar Mermaid |  |
| AT.89 | Seg: fluxo LGPD de exclusão + purgas | PENDENTE | `docs/operacoes/LGPD.md` ainda manual; `policies.md` sem DELETE em `profiles`; `purge_old_logs` não cobre `user_devices`/`new_device_alerts`/`password_reset_requests` | Fluxo + migrations |  |
| AT.90 | Seg: webhooks anti-replay | PENDENTE | `webhook-handler/index.ts` sem checagem de timestamp/nonce | Janela de tolerância |  |
| AT.92 | Seg: `technical-assistant` aceita `role:system` do cliente | PENDENTE | `technical-assistant/index.ts:545-548` espalha `...messages` do cliente sem filtrar papel | Aceitar só `user`/`assistant` |  |
| AT.93 | Testes: `coverage.include: ['src/**']` + ratchet | PENDENTE | `vitest.config.ts` coverage sem `include`; limiares 34/27/26/32 | Medir de verdade |  |
| AT.95 | Testes: ABC (falha do insert), `useSmartDelayAlerts`, ranking BRT | PENDENTE | nenhum `*.test.*` para `useABCMutations`, `useSmartDelayAlerts`, `calculate-rankings` | Escrever |  |
| AT.96 | Testes: skip silencioso do E2E vira falha | PENDENTE | `tests/e2e/jobs.spec.ts:64` `return test.skip()` | Trocar |  |
| AT.97 | Testes: pgTAP / replay de migrations no CI | PENDENTE | sem `supabase/tests/`; sem job de replay | Banco efêmero |  |
| AT.98 | Tipos: `realtimeChannel` com `keyof Database['public']['Tables']` | PENDENTE | `src/lib/realtimeChannel.ts` `PgBindSpec.table?: string` | Tipar |  |
| AT.99 | Tipos: `Database` tipado nas edges; sem `as unknown as`; `noUncheckedIndexedAccess` | PENDENTE | `jobsService.ts:157` ainda `as unknown as`; `tsconfig*.json` sem `noUncheckedIndexedAccess` | Ratchet |  |
| AT.100 | Validação: CHECK `quantity>0` | PENDENTE | ver AT.5 | idem |  |
| AT.101 | Validação: senha forte no Auth | PENDENTE | ver AT.18 | idem | #500 parcial |
| AT.102 | Validação: Zod `.max()` nas telas de settings/logistics/inventory | PENDENTE | 7 `maxLength=` e 8 arquivos com `zodResolver` em `src` | Schemas |  |
| AT.103 | Validação: unificar `_shared/validate*` | PENDENTE | `supabase/functions/_shared/validate.ts` e `validation.ts` coexistem | Unificar |  |
| AT.104 | Validação: sanitizar `file.name` no path | PENDENTE | `src/features/packaging/services/packagingService.ts:211` `…-${file.name}` | Sanitizar |  |
| AT.106 | Operações: CODEOWNERS + 1 review nos caminhos críticos | PENDENTE | não existe `.github/CODEOWNERS` nem `CODEOWNERS` | Criar |  |
| AT.109 | Doc: README (setup npm, envs, deploy) | PENDENTE | `README.md:20` ainda "Bun ou Node.js" | Reescrever |  |
| AT.111 | Doc: mover históricos da raiz p/ `docs/historico/` | PENDENTE | `docs/historico/` não existe; raiz com `ANALISE_TECNICA_SISTEMA.md`, `ESTADO_ATUAL.md`, `RELATORIO_CI.md`… | Mover |  |
| AT.112 | Doc: ER mermaid + CHANGELOG do produto | PENDENTE | inexistentes | Gerar |  |
| AT.1 | R1 backup restaurável | PARCIAL | `.github/workflows/db-backup.yml` (PR #416) com job `restore-test`; runs agendados 12-01/02/03 `success`, **12-04 14:01Z `failure` no passo "Dump schema + data"** (gh run 47349569098); PITR `não` (`project-config.md:11`); `supabase/functions/backup-scheduler` segue no repo (`config.toml:31`, lê `BACKUP_API_KEY` ausente) | Descobrir por que o dump de 12-04 falhou e repetir; decisão de custo do PITR; remover/arquivar `backup-scheduler` (etapas 116/238) | #500 parcial |
| AT.15 | Arq: merge #347 + teste de contrato realtime | PARCIAL | #347 mergeado (44d5d2c9); nenhum teste compara `table:` assinadas × `pg_publication_tables` (só `scripts/supabase_snapshot/*.py` e mocks) — etapa 298 | Teste/CI de contrato | #500 resolve |
| AT.26 | Autz: `requireRole` em technical-assistant, bitrix24-sync push, daily-maintenance-summary; aal2 em approve-password-reset/external-db-bridge | PARCIAL | `approve-password-reset/index.ts:40` e `external-db-bridge/index.ts:67` têm `requireRole`; `technical-assistant/index.ts:442` só `authenticate` (+ teto 30/h, 07f8e962); `daily-maintenance-summary` usa `requireUserOrCronSecret`; `bitrix24-sync/index.ts:952` push = qualquer usuário; sem `requireElevatedAal2` | Papel mínimo no assistente e no resumo diário; aal2 nas duas funções |  |
| AT.33 | Banco: `error_logs` retenção 7–14 d + repack + purge `cron.job_run_details` | PARCIAL | `purge_old_logs` apaga `error_logs` >30 d (RETENCAO-DE-LOGS.md); `stats.md:18` ainda ~2,9M linhas/1,3 GB; sem VACUUM FULL/repack; `cron.md` sem purga de `job_run_details` | Encurtar retenção, recuperar espaço, purgar histórico do cron (etapa 029, dono) | #500 parcial |
| AT.38 | CI: Deno e `test:scripts` no CI | PARCIAL | `ci.yml:220,235-237` roda `_shared/*.test.ts` **e** `*/index.test.ts` (corrigido); `npm run test:scripts` (`package.json:24`) não está em nenhum workflow (etapa 141) | Rodar `test:scripts` no CI | #500 resolve |
| AT.40 | CI: build de produção = build testado (Node/engines/buildCommand) | PARCIAL | `vercel.json:3` `installCommand: npm ci --legacy-peer-deps` (feito); sem `buildCommand`, sem `engines`, sem `.nvmrc` | Fixar Node e build |  |
| AT.45 | Integridade: trigger `BEFORE UPDATE OF status` espelhando `TRANSITIONS` | PARCIAL | front: `jobsService.update` chama `assertTransition` (PR #348); banco: `triggers.md:25-36` sem trigger de transição | Trigger no banco (DDL: dono) |  |
| AT.49 | Integridade: `ChecklistManager` ignora erro / apaga antes | PARCIAL | `ChecklistManager.tsx:114-125` agora INSERT antes de DELETE | — — rebaixado na verificação: Checar o error do select em :118 (throw se houver erro) e logar o erro no catch em :190. |  |
| AT.51 | Logging: logger grava `user_id`/request_id, policy staff, dedup real | PARCIAL | dedup 60 s com `occurrences` (#356, `src/lib/logger.ts`); `policies.md:71` SELECT só do próprio `user_id`; logger sem `user_id` (etapa 103) | `user_id` + policy de SELECT para staff | #500 resolve |
| AT.59 | Negócio: trigger de transição de status | PARCIAL | ver AT.45 | idem |  |
| AT.61 | Negócio: OEE sem dado mostra "—" em vez de 100% | PARCIAL | `src/features/production/services/oeeCalculations.ts:54-68` ainda devolve 100; corrigido o detalhe de máquina (411e4e44) e o estado vazio do mapa (#487) | Corrigir o cálculo central; dono decide fórmula única de qualidade |  |
| AT.62 | Negócio: guardas de divisão e números fixos/simulados | PARCIAL | removidos 95% do BI (f1e3b7fe, d7f06961) e números de 3 telas (#442); resta `AIFinancialAdvisor.tsx:22` `/totalAllocatedCost` sem guarda e `calculate-inventory-intelligence/index.ts:98` `accuracy: 98.5 // Simulated` | Guardar divisão; tirar o 98,5 |  |
| AT.75 | Perf: tirar `lib-pdf`/`lib-qrcode` do preload; budget "/" ≤450 KB | PARCIAL | `ed4eeb4b`, `3be64047` (html2canvas/jspdf só na exportação), `eb37b099`; `bundle-budget.json:30` `"/": 800` | Baixar budget; confirmar `lib-qrcode` |  |
| AT.78 | Perf: `loading="lazy"` nas imagens | PARCIAL | 7 `<img>`, 2 `loading="lazy"` | Completar |  |
| AT.87 | Seg: merge #345 (limites dos baldes) e #377 (versões nas edges) | PARCIAL | #387 (migration `20261129260000_etapa023_limites_dos_buckets.sql`), #377 (63cb5aa3); foto de defeito ≤10 MB (a6c18d4e) | — — rebaixado na verificação: Trocar os 9 imports para npm:@supabase/supabase-js@2.119.0 e fixar a versão de npm:resend. |  |
| AT.105 | Operações: `enforce_admins:true` + só squash | PARCIAL | `gh api repos/...` → `allow_merge_commit/squash/rebase = true/true/true`; `enforce_admins` NÃO VERIFICÁVEL (API 403) | Settings (dono) |  |
| AT.110 | Doc: 5 divergências (RUNBOOK, "único check", contexto 10 min, CSP atomicabr, PR template) | PARCIAL | RUNBOOK ganhou backup real (#416), mas `:33` "34 functions" (há 36), `:45` `supabase db push` manual, `:114` "cron só existe no painel"; `AGENTS.md` ainda "único check"/"10 min"; `grep atomicabr` só em docs; PR template ver AT.84 | Corrigir os que restam |  |
| AT.85 | Seg: excluir `migrate-helper` legada + trocar senha do banco | NÃO VERIFICÁVEL | projeto legado `xxroejpvloldkmqdydar` e senha fora do repo/snapshot | Dono confirmar rotação |  |
| AT.107 | Operações: backlog F-001..F-016 em issues; limite de WIP | NÃO VERIFICÁVEL | issues do GitHub fora do alcance do proxy | Dono |  |
| AT.108 | Operações: post-mortem `migrate-helper` com ações abertas | NÃO VERIFICÁVEL | rotação de credenciais não registrada no repo | Dono |  |

### EA — ESTADO_ATUAL.md (alterado após 29/11) — 5 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| EA.1 | `ESTADO_ATUAL.md` (2026-08-16): 17 tabelas sem consumidor | PENDENTE | sem inventário novo | Decidir |  |
| EA.2 | `ESTADO_ATUAL.md`: gatear `deploy.yml` pelo `ci.yml` | PARCIAL | `deploy.yml:74` `needs:[security-scan,test]` mas não o Quality Gate | Usar `workflow_run` |  |
| EA.3 | `ESTADO_ATUAL.md`: RLS exigir aal2 | PARCIAL | `policies.md:317-319` só `user_roles` RESTRICTIVE aal2 | Estender (decisão de produto) |  |
| EA.4 | `ESTADO_ATUAL.md`: Twilio/WhatsApp promessa na UI | PARCIAL | `provider_not_configured` (#338/#339) mostra "Sem provedor" | — — rebaixado na verificação: Em TPMNotificationSettings.tsx (e na aba WhatsApp de TPMNotificationTemplates.tsx), desabilitar ou rotular o toggle de WhatsApp como 'sem provedor configurado'. |  |
| EA.6 | `ESTADO_ATUAL.md`: 18 edge functions órfãs | PARCIAL | ver QA.115 | Decisões | #500 parcial |

### F — Dossiês de pendência F-* alterados após 29/11 — 4 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| F004 | `docs/pendencias/F-004` bloqueio de IP: gancho `hook_password_verification_attempt` | PENDENTE | status `parcial`; `auth.md:138` hook desligado | Etapa 231 (dono) | #500 parcial |
| F005 | F-005 allowlist de IP: mesmo gancho | PENDENTE | idem | idem | #500 parcial |
| F006 | F-006 geo-blocking: mesmo gancho | PENDENTE | idem | idem | #500 parcial |
| F009 | F-009 promoção automática: provar em produção | PARCIAL | gatilhos corrigidos (migration 20261121110000); filtro por técnica no código; falta registrar uma promoção real (linha em `job_status_history`) | Exercitar `auto-promote-jobs` e colar a evidência |  |

### LGPD — docs/operacoes/LGPD.md — 3 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| LGPD.1 | Encarregado "[PREENCHER]" | PENDENTE | `docs/operacoes/LGPD.md` fim | Dono |  |
| LGPD.2 | Export escopado por titular na UI | PENDENTE | doc manda usar SQL | Funcionalidade |  |
| LGPD.3 | Eliminação de usuário manual (4 passos) | PENDENTE | ver AT.89 | Automatizar |  |

### PEND — PENDENCIAS.md (raiz) — 17 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| PEND.4c | Monitor externo | PENDENTE | ver AT.53 | Dono |  |
| PEND.4d | Reviewers de Environments | PENDENTE | ver AT.35/41 | Dono |  |
| PEND.4e | Alertas Sentry | PENDENTE | ver AT.55 | Dono |  |
| PEND.4p | Autociclos de barrels e ciclo logger↔client | PENDENTE | sem `import/no-cycle` | AT.14 |  |
| PEND.4q | ~21 providers | PENDENTE | sem redução | Refatorar |  |
| PEND.4t | `webhook-handler` genérico sem handler real | PENDENTE | `webhook-handler/index.ts:201-202` "Stripe checkout handler not yet implemented" | Decidir manter/remover |  |
| PEND.4v | E2E advisory | PENDENTE | `ci.yml:620-628` E2E fora do `needs` | Decisão |  |
| PEND.4w | Cobertura ~35% | PENDENTE | ver AT.93 | idem |  |
| PEND.3 | §3 rate-limit do ghcr.io | PARCIAL | `deploy.yml:228-233` retry 5×; `migration-repair` segue suscetível (NÃO VERIFICÁVEL sem rodar) | Monitorar |  |
| PEND.4b | PITR/restore testado | PARCIAL | restore-test diário (`db-backup.yml`); PITR off | ver AT.1 |  |
| PEND.4l | Botões inertes (Novo Item, Aplicar Sequenciamento, Mover OS, envio QR) | PARCIAL | Novo Item #458; sequenciamento `apply_job_sequence` (`useSmartSequencingWithActions.ts:81`); Mover OS #382; "envio QR" não verificado | Conferir envio QR | #500 parcial |
| PEND.4n | ~30 painéis com dado fabricado | PARCIAL | dezenas de correções (#442, a9594c30, f1e3b7fe, 4c822eba…); falta verificação em produção (etapa 257) | idem 257 | #500 parcial |
| PEND.4o | ~50 itens de código morto | PARCIAL | 24 arquivos inalcançáveis restantes (`05-PROGRESSO.md` inventário) | QA.199 | #500 parcial |
| PEND.4r | State machine de jobs só no client | PARCIAL | ver AT.45 | idem |  |
| PEND.4u | Stubs `pdf-generator` / `image-optimizer` | PARCIAL | `pdf-generator/` vazio no repo (removido); `image-optimizer/index.ts:16` ainda `not_implemented` (QA.241) | Decidir |  |
| PEND.4a | Rotação de credenciais antigas (service-role, DB, Bitrix/Resend/Twilio) | NÃO VERIFICÁVEL | fora do repo | Dono |  |
| PEND.4f | Branch protection com required checks | NÃO VERIFICÁVEL | API 403 (`Resource not accessible`) | Dono |  |

### PL — .lovable/plan.md — 4 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| PL.3 | E2E bypass de admin | PENDENTE | `tests/e2e/admin.spec.ts` | — — reaberto na verificação: Criar um teste que renderize o ProtectedRoute real com role 'admin' numa rota cujo allowedRoles não inclua admin, ou um E2E com uma conta admin, verificando que o conteúdo aparece. |  |
| PL.4 | AdminTelemetriaPage captura erros/degradações | PARCIAL | #463 (tempos reais); `error_logs` ainda ilegível a admin (AT.51) | Policy staff | #500 resolve |
| PL.1 | E2E auth sem flicker (desktop+mobile) | NÃO VERIFICÁVEL | `tests/e2e/auth.spec.ts` existe; E2E não rodou aqui | Rodar |  |
| PL.5 | Sentry & Web Vitals chegam ao dashboard | NÃO VERIFICÁVEL | `main.tsx:4,42-45` envia; DSN ausente em prod (AT.55) | Dono | #500 parcial |

### PR — docs/prod-readiness.md — 6 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| PR.1 | `image-optimizer` stub 501 — decidir implementar/remover | PENDENTE | `supabase/functions/image-optimizer/index.ts:16`; `REGISTRY.md:46` | Decisão (QA.241) |  |
| PR.7 | Monitorar `allowed_actions` fora do Actions (lição do incidente 11-17) | PENDENTE | `github-settings-guard.mjs` roda dentro do Actions | Monitor externo |  |
| PR.4 | Documentar/versionar conferência das envs `VITE_*` da Vercel | PARCIAL | `docs/agentes/vercel-deploy.md:55` lista; sem verificação automática (`envGuard` só em runtime) | Conferência versionada |  |
| PR.6 | `branch-hygiene-audit` / `graphify` sem run agendado em main | PARCIAL | branch-hygiene runs `schedule` 11-23 e 11-30 `success`; graphify roda em PR (success) | — — rebaixado na verificação: Adicionar `schedule` (ou `push: branches: [main]`) ao graphify.yml, ou registrar a decisão de que rodar só em PR basta e fechar o item como decisão. Mexer em workflow é item 8 do Fluxo Git: fica para o dono. |  |
| PR.2 | Security advisors + migrations × banco (precisa token) | NÃO VERIFICÁVEL | sem `SUPABASE_ACCESS_TOKEN` aqui; `lints.md` do snapshot cobre parte | Rodar advisors |  |
| PR.3 | Logs de produção pós-deploy | NÃO VERIFICÁVEL | sem acesso a telemetria | — |  |

### QA — Plano de QA — etapas abertas em 05-PROGRESSO — 88 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| QA.007 | Segredo `APP_URL` | PENDENTE | `edge-functions.md:42-53` sem `APP_URL` | Dono | #500 resolve |
| QA.008 | SMTP próprio + limite | PENDENTE | `auth.md:285` `smtp_host:null` | Dono |  |
| QA.009 | Traduzir e-mails de auth | PENDENTE | `auth.md:161` assunto em inglês | Dono |  |
| QA.010 | Desligar cadastro público | PENDENTE | `auth.md:29` | Dono | #500 resolve |
| QA.012 | `search_path` nas 5 funções | PENDENTE | `lints.md:7-11` | DDL (dono) | #500 resolve |
| QA.013 | `RESEND_API_KEY` | PENDENTE | segredo ausente | Dono |  |
| QA.018 | Destino do assistente técnico | PENDENTE | função ativa sem `LOVABLE_API_KEY`; só teto 30/h (07f8e962) | Decidir manter/remover |  |
| QA.020 | `SENTRY_DSN` do servidor | PENDENTE | segredo ausente | Dono |  |
| QA.024 | Limitar pedidos de redefinição de senha | PENDENTE | sem migration/limite novo | DDL/edge | #500 resolve |
| QA.025 | Varredura de pedidos pelo rastreamento público | PENDENTE | ver AT.86 | idem | #500 resolve |
| QA.026 | PITR | PENDENTE | `project-config.md:11` | Dono (custo) |  |
| QA.031 | Banco reconhecer `admin` nas tabelas | PENDENTE | `policies.md:96-97` UPDATE de `jobs` só coordinator/manager/operator | DDL | #500 resolve |
| QA.033 | Leitura de defeitos de embalagem restrita | PENDENTE | `policies.md:156` SELECT `true` | DDL | #500 resolve |
| QA.034 | Operador não altera campos comerciais da OS | PENDENTE | sem trigger/policy | DDL | #500 resolve |
| QA.035 | Portão de qualidade falha fechado | PENDENTE | sem migration | DDL | #500 resolve |
| QA.057 | Decidir se o túnel continua | PENDENTE | função ativa em `edge-functions.md` | Decisão do dono |  |
| QA.058 | Bloquear conta alheia | PENDENTE | ver AT.22 | idem | #500 resolve |
| QA.086 | `is_staff()` respeitar papel desativado | PENDENTE | `functions/public/is_staff*.sql` sem `is_active` | DDL | #500 resolve |
| QA.087 | Separar por operação policies amplas (apagar) | PENDENTE | sem migration | DDL | #500 resolve |
| QA.088 | Papel ativo p/ escrever nas 3 tabelas abertas | PENDENTE | `policies.md:224` | DDL | #500 resolve |
| QA.089 | Índice anti-repetição de pedido de senha | PENDENTE | `indexes.md:223-226` sem índice único | DDL | #500 resolve |
| QA.090 | Default privileges liberam tudo | PENDENTE | migration `20260905120000` já revoga, mas `lints.md:123-134` mostra RPCs ainda abertas | DDL | #500 resolve |
| QA.147 | Foto de produção a anônimo | PENDENTE | `get_public_tracking` devolve URL assinada | DDL | #500 resolve |
| QA.154–165 (12 etapas) | Separar por operação policy ampla de `energy_alerts`, `lot_quality_inspections`, `machine_downtime`, `maintenance_item_responses`, `shift_handover_checklist`, `shift_occurrences`, `shift_pending_tasks`, `tpm_execution_alerts/parts/supplies`, `tpm_notification_queue`, `tpm_severity_configs` | PENDENTE | nenhuma migration pós-11-30 toca essas policies | DDL em lote (dono) |  |
| QA.218–223 (6 etapas) | Fechar escrita direta de `security_events`, `login_audit`, `geo_blocking_logs`, `query_telemetry`, `rate_limit_logs`, `tpm_notification_logs` | PENDENTE | `policies.md` ainda com INSERT de `authenticated` (ex. `error_logs:70`); só `20261129200000` | DDL |  |
| QA.231 | Bloqueio de login no servidor | PENDENTE | ver AT.19 | idem | #500 parcial |
| QA.234 | Banco autoridade das permissões | PENDENTE | sem migration | DDL | #500 resolve |
| QA.235 | Mínimo de senha e captcha | PENDENTE | ver AT.18 | idem | #500 parcial |
| QA.236, 287, 288 (3 etapas) | Revogar execução anônima das funções (papel / rotina / embalagem e alerta) | PENDENTE | `lints.md:123-134` | DDL |  |
| QA.063 | Agendar de verdade as rotinas sem disparo | PENDENTE | `cron.md` mantém 10 jobs; nenhum para `cleanup-security-logs`, `calculate-rankings` etc. | DDL | #500 resolve |
| QA.127 | E-mail com remetente do domínio | PENDENTE | sem `RESEND_API_KEY` | Dono |  |
| QA.138 | Site espera o banco antes de ir ao ar | PENDENTE | ver AT.9 | idem | #500 resolve |
| QA.140 | Verificar estado do sistema após deploy | PENDENTE | ver AT.37 | idem | #500 resolve |
| QA.200–204 (5 etapas) | Agendar `cleanup-security-logs`, `calculate-rankings`, `calculate-inventory-intelligence`, `metrics-collector`, `daily-maintenance-summary` | PENDENTE | `cron.md:7-16` não contém nenhuma delas (RETENCAO-DE-LOGS.md confirma) | DDL |  |
| QA.092 | Permissões de arquivo dos baldes fotos/documentos | PENDENTE | `storage.md` sem policies novas; só limites (`20261129260000`) | DDL | #500 resolve |
| QA.093 | Policies de bloqueio restritivas | PENDENTE | sem migration | DDL | #500 resolve |
| QA.101 | Resgate além do saldo | PENDENTE | sem migration/RPC | DDL |  |
| QA.105 | Domínio do tipo de movimento de estoque | PENDENTE | ver AT.34 | DDL | #500 resolve |
| QA.106 | Duas expedições para a mesma OS | PENDENTE | ver AT.47 | DDL | #500 resolve |
| QA.108 | Consolidar 4 trilhas de auditoria da OS | PENDENTE | ver AT.79 | DDL | #500 resolve |
| QA.134 | Relatório por e-mail calculado no banco | PENDENTE | `send-email-report/index.ts:135` ainda lê linhas de `jobs` | RPC | #500 resolve |
| QA.205–207 (3 etapas) | Descontinuar `tr_audit_job_changes`, `trigger_log_job_status_change`, `audit_jobs` | PENDENTE | `triggers.md:25,27,35` ativos | DDL |  |
| QA.224–225 (2) | Permissões de arquivo dos baldes `production-photos`/`technical-documents` | PENDENTE | idem 092 | DDL |  |
| QA.226–230 (5) | Policy de bloqueio restritiva em `audit_log`, `job_status_audit`, `bitrix24_oauth_tokens`, `bitrix24_oauth_states`, `login_lockouts` | PENDENTE | sem migration (as duas do Bitrix: OBSOLETO se a tabela for removida) | DDL |  |
| QA.198 | Um único mecanismo de preferências | PENDENTE | `PushNotificationManager.tsx` ainda existe; `SettingsNotificationsTab` não usa `useNotificationPreferences` | Escolher e remover o outro | #500 resolve |
| QA.103 | Registro de erro guarda quem teve o erro | PENDENTE | ver AT.51 | DDL + logger | #500 resolve |
| QA.104 | Reescrever `snapshot_cron_health` (query mais cara) | PENDENTE | #481 só espaçou a chamada; função inalterada | DDL | #500 resolve |
| QA.150 | 71 policies com identidade por linha | PENDENTE | 113 policies sem `SELECT` | DDL | #500 resolve |
| QA.151 | 3 índices de FK | PENDENTE | nenhuma migration de índice | DDL | #500 resolve |
| QA.152 | Identidade de réplica das tabelas realtime | PENDENTE | `realtime.md`: só `push_notifications` `full` | DDL | #500 resolve |
| QA.184–190 (7) | Otimizar policies (user_roles, embalagem, turno, manutenção, storage.objects, registro/telemetria, restantes) | PENDENTE | ver AT.31 | DDL |  |
| QA.094 | Policies do balde inexistente | PENDENTE | sem migration | DDL | #500 resolve |
| QA.107 | Índices/restrições duplicados | PENDENTE | ver AT.32 | DDL | #500 resolve |
| QA.115, 238–247 (11) | Destino das 10 functions sem uso (`backup-scheduler`, `cleanup-security-logs`, `excel-export`, `image-optimizer`, `metrics-collector`, `security-alert`, `send-email-report`, `validate-login-ip`, `health-monitor`, `cron-cleanup`) | PENDENTE | todas ainda em `edge-functions.md` ACTIVE | Decisão por função (dono) |  |
| QA.141 | Gate roda testes dos scripts de CI | PENDENTE | ver AT.38 | idem | #500 resolve |
| QA.153 | Extensão de rede no esquema recomendado | PENDENTE | sem migration | DDL |  |
| QA.182 | Orçamento de pacote por rota | PENDENTE | `bundle-budget.json:30` | Dono | #500 resolve |
| QA.210 | Erros para monitoramento externo | PENDENTE | ver AT.55 | Dono (custo) | #500 parcial |
| QA.213 | Teste da cadeia de alerta das rotinas | PENDENTE | testes de cron-alert só em `emailDelivery.test.ts` | Escrever | #500 resolve |
| QA.214 | Trava de `any` nas funções de servidor | PENDENTE | `scripts/check-any-baseline.mjs` cobre `src/` | Estender | #500 resolve |
| QA.258 | Avisar quando o deploy falhar | PENDENTE | `deploy.yml` sem notificação | Workflow (dono) | #500 resolve |
| QA.297 | Teste do fluxo de recuperação de senha | PENDENTE | sem `*.test.*` de `ResetPasswordPage` | Escrever | #500 resolve |
| QA.298 | Verificação automática da publicação realtime | PENDENTE | ver AT.15 | idem | #500 resolve |
| QA.299 | Verificação automática rotas × menu | PENDENTE | `scripts/ci/` sem esse check | Escrever | #500 resolve |
| QA.300 | Regerar contexto e conferir alertas | PENDENTE | snapshot do banco 28h desatualizado (`00-INDEX.md`); tabela antes/depois não registrada | Registrar | #500 resolve |
| QA.005 | `[~]` Auth apontar para o host que serve o app | PARCIAL | `auth.md` `site_url`/allow_list com host novo; prova pelo link de e-mail depende de 008 | Entregar e-mail real e abrir o link | #500 parcial |
| QA.006 | `[~]` `redirectTo` explícito na recuperação | PARCIAL | `authService.ts:34` + teste; sem e-mail entregue não há prova ponta a ponta | idem 005 | #500 parcial |
| QA.019 | Conferir chaves de autorização das funções de máquina | PARCIAL | migrations `20261126120000`, `20261126130000`, `20261129190000` (URL/segredo derivados) | Conferência função a função | #500 resolve |
| QA.029 | Retenção de `error_logs` e espaço | PARCIAL | ver AT.33 | idem | #500 parcial |
| QA.091 | Cliente grava trilhas de segurança | PARCIAL | `20261129200000` limita severidade do cliente em `security_events`; escrita direta continua (`ElectronicSignatureDialog.tsx:91`) | Fechar INSERT | #500 resolve |
| QA.116 | Rotina de backup grava em tabela inexistente | PARCIAL | substituída por `db-backup.yml`; `backup-scheduler` ainda deployada e quebrada | Remover/arquivar | #500 resolve |
| QA.132 | Fila de notificações de manutenção sem quem a alimente | PARCIAL | reprocessa falha (e953178c); decisão do destino continua do dono | Decidir | #500 resolve |
| QA.193 | Exportação do painel de KPIs | PARCIAL | c60df1a1 | — — rebaixado na verificação: Exportar drillDownJobs no onExport do DrillDownDialog (ou casar o tipo sem diferenciar maiúsculas) e derivar o dateRange/rótulo do PDF do período selecionado. |  |
| QA.257 | `[~]` Painéis param de mostrar número inventado (verificação em produção) | PARCIAL | várias correções (#442, f1e3b7fe, 4c822eba); verificação em produção sem credencial | Verificar bundle/prod | #500 parcial |
| QA.281 | `[~]` Editar/desativar item de estoque | PARCIAL | editar entregue (64f08afd, #458); desativar exige coluna `is_active` (DDL) — `inventory_items` sem ela | DDL (dono) |  |
| QA.080 | Erro nas telas restantes em branco | PARCIAL | 08cc3a26, #474, 4e69732e, 2922b458, 0ac065ea | — — rebaixado na verificação: Ler o erro de useInventory/useInventoryMovements em InventoryPage e de useEnergy em EnergyDashboard, e mostrar EmptyState variant='error' com 'Tentar novamente', no mesmo padrão de LogisticsPage.tsx:103. |  |
| QA.237 | Duas pessoas sobrescrevem a mesma OS | PARCIAL | e5795939; `jobsService.update` com `expectedUpdatedAt` | Obs.: o comentário em `jobsService.ts` diz que `update_jobs_updated_at` não existe, mas `triggers.md:36` o lista — ver Achados novos — rebaixado na verificação: Passar job.updated_at como expectedUpdatedAt no handleSave de JobDetailsModal (via useUpdateJob) e tratar JobConflictError na tela. Corrigir o comentário de jobsService.ts:188-195, porque o gatilho existe. |  |
| QA.295 | Estado de erro manutenção/qualidade | PARCIAL | #480 cobre manutenção; "qualidade" não confirmada | Conferir telas de qualidade | #500 resolve |
| QA.180 | Paginar lista de OS | PARCIAL | 1072393c (lista pendente); `getAll` ver AT.77 | — — rebaixado na verificação: Migrar as telas de lista para usePaginatedJobs, ou paginar por período no Kanban e nos calendários, deixando getAll só onde o conjunto completo é necessário (ver AT.77). |  |
| QA.181 | PDF/imagem fora do carregamento inicial | PARCIAL | ver AT.75 | Budget e `lib-qrcode` |  |
| QA.112 | Títulos de página em português | PARCIAL | 7c68b0b5, a4ff190e | — — rebaixado na verificação: Remover os sufixos '10/10'/'12/10' e traduzir os títulos restantes (Security, MachineComparison, LiveMachineStatusPanel, Inventory, ABC), alinhando-os ao rótulo do menu. |  |
| QA.199 | `[~]` Destino de 13 hooks e 4 componentes não integrados | PARCIAL | 19 removidos (#472 cb2429be); de 20 símbolos "a integrar" conferidos 11 ainda com 1 só arquivo (ex. `useRegisterShortcut`, `LiveRegion`, `ResponsiveTable`, `CalendarSkeleton`, `EmptyStates`, `useToggleCountryRule`, `useRecordDuplication`, `lot.schema`) | Integrar ou remover o restante | #500 resolve |
| QA.211 | `[~]` E2E reprovam quando acesso é negado | PARCIAL | defeito removido; comportamento não executado (E2E advisory) | Rodar E2E | #500 parcial |
| QA.215 | `[~]` Dez componentes de UI sem uso | PARCIAL | `resizable.tsx` removido; restante no inventário da 199 | Concluir | #500 resolve |
| QA.216, 217, 290, 291, 293 (5) | Órfãos de operação, apoio, admin, rastreabilidade/análise, features | PARCIAL | ver QA.199 (ex. `useDataImport`, `useVersionHistory`, `CreateLotModal` integrados; outros não) | Concluir |  |
| QA.292 | `[~]` Hooks órfãos de notificação | PARCIAL | `PushNotificationToggle` removido; `useNotificationPreferences` só usado por hooks | Ver QA.198 | #500 resolve |
| QA.255 | Verificar em produção fluxo de acesso | NÃO VERIFICÁVEL | exige login/e-mail real | Dono/executor com credencial | #500 resolve |
| QA.256 | Verificar em produção ciclo da OS | NÃO VERIFICÁVEL | idem; F-009 também sem prova de promoção real | idem | #500 parcial |

### QAR — docs/qa/00-RESUMO.md — 2 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| QAR.1 | `docs/qa/00-RESUMO.md` top-10 riscos | PARCIAL | itens 1 (deploy), 2 (OS), 5 (túnel), 7 (exclusão), 8 (realtime) CORRIGIDOS; 3 (senha), 4 (e-mail), 6 (lockout), 10 (PITR) PENDENTES; 9 (painéis) PARCIAL | ver QA.* |  |
| QAR.2 | `02-CENARIOS.md`/`03-ACHADOS.md` (+1 linha cada desde a base) | NÃO VERIFICÁVEL | só ajuste de contagem; achados mapeados nas etapas acima | — |  |

### QN — Achados registrados durante a execução do QA — 7 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| QN.2 | Balanceamento sugere transferência sem ação | PENDENTE (verificação: confirmado) | `BalancingTab.tsx` só mostra sugestão; nenhuma rotina move OS | Regra de negócio + ação — ajuste: Nenhuma das 3 PRs mexe em src/features/analytics/components/efficiency/. Falta definir a regra de negócio e criar a ação (update de machine_id com confirmação). |  |
| QN.4 | RLS de `jobs` não deixa `admin` atualizar | PENDENTE (verificação: confirmado) | `policies.md:96-97` | DDL — ajuste: Só a pr500 resolve, com supabase/migrations/20261203160000_f031_admin_curinga_no_banco.sql: põe `has_role(...,'admin') OR` na frente de todas as policies de jobs, audit_log, role_permissions, blocked_ips, ip_allowlist e rate_limit_settings, menos 'Deny all changes...'. Vale só depois do merge e do deploy.yml; o snapshot de 04/12 00:55Z ainda não mostra admin, embora o texto da PR diga que já foi aplicada em produção. pr489 e pr498 não resolvem. A f034 da pr500 também restringe o UPDATE de jobs por coluna para o papel authenticated. | #500 resolve |
| QN.5 | OS `finished` sem `actual_end_time` esvazia ranking | PENDENTE (verificação: confirmado) | `calculate-rankings/index.ts:111-113` inalterado | Decisão de regra — ajuste: As 3 PRs mexem em calculate-rankings/index.ts só no bump do supabase-js para 2.120.0 e na retirada do CRON_API_KEY; o filtro fica igual. Falta decidir a regra: usar COALESCE com updated_at, ou um trigger que grave actual_end_time ao passar para finished. |  |
| QN.6 | `package.json` sem regerar `deno.lock` derruba CI Deno | PENDENTE (verificação: confirmado) | #490 regenerou o lock; regra documentada | Só disciplina — ajuste: Não há o que resolver. As PRs mudam package.json e deno.lock juntos, o que segue a regra. Se quiser, levar a regra para docs/agentes/github-ci.md. |  |
| QN.8 | Registros pedidos (020, 026, 115/238–247, 122, 296, 300) | PENDENTE | nenhum registrado; lista dos 28 arquivos >500 linhas (122) não existe | Dono/executor |  |
| QN.1 | Gêmeo Digital perdeu 2 botões (what-if) | PARCIAL (verificação: confirmado) | botões removidos; funcionalidade "simular a fábrica" não existe (`/simulation` cobre cenários) | Dono decidir se quer a funcionalidade — ajuste: pr500, pr489 e pr498 trazem os dois botões de volta com ação (DigitalTwin.tsx: estado whatIfBaseline e eventos 'fast:twin-whatif'/'fast:twin-reset' ligados ao CostSimulationCard, mais o teste novo DigitalTwin.whatif.test.tsx). Mas o What-If é um cenário fixo ('perdas -35%, receita +10%') sobre o card de custo, não uma simulação da fábrica. Simular a fábrica continua dependendo de decisão do dono. | #500 resolve |
| QN.3 | `types.ts` desatualizado vs banco | PARCIAL (verificação: ajustado) | etapa 046 + auditoria AT: 131/131 tabelas sincronizadas | — — ajuste: pr500 só acrescenta em types.ts as Functions escalate_job_priorities e request_password_reset e a assinatura de get_public_tracking; não inclui as 7 colunas. pr489 e pr498 não tocam em types.ts. Falta regerar types.ts a partir do banco. |  |

### RB — RUNBOOK / operação — 1 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| RB.1 | RUNBOOK: contagem, `db push` manual e "cron só no painel" desatualizados | COM FALHA (verificação: confirmado) | `RUNBOOK.md:33` "34", `:45` db push, `:114` | Atualizar — ajuste: pr500 mexe no RUNBOOK (seção de backup em :90 e 3 linhas novas na tabela de problemas), mas mantém :33, :45 e :114 como estão. pr489 e pr498 não tocam no RUNBOOK. Falta: trocar 34 por 33, dizer que deploy.yml aplica migrations e funções no merge, e corrigir a linha :114. |  |

### RET — docs/operacoes/RETENCAO-DE-LOGS.md — 2 abertos

| ID | Item | Status hoje | Evidência hoje | O que falta | PR aberta |
|---|---|---|---|---|---|
| RET.1 | Agendar `cleanup-security-logs` (desbloqueia `blocked_ips`) | PENDENTE | `cron.md` sem o job; doc `RETENCAO-DE-LOGS.md` | DDL | #500 resolve |
| RET.2 | Retenção de `audit_log`, `job_status_audit`, telemetria, `webhook_deliveries` | PENDENTE | `purge_old_logs` não cobre | Migration | #500 parcial |

## 11. Corrigidos desde 29/11 (conferidos)

| ID | Item | Evidência |
|---|---|---|
| A.1.4 | Religar realtime das tabelas assinadas | snapshot realtime.md: 26 tabelas publicadas (jobs, machines, maintenance_alerts, profiles, chat_messages, techniques, shift_handovers…); migration 20261130092000_realtime_republish_tabelas.sql |
| A.1.5 | Remover/trocar assinaturas sem publicação | `grep "table: '…'" src` = 25 tabelas, todas em realtime.md; error_logs/query_telemetry não são mais assinadas |
| A.1.6 | Nome do canal fora do efeito | `src/lib/realtimeChannel.ts:86-100` `resolvedName` calculado no render, deps `[resolvedName]` |
| A.1.18 | F-013 evidência como URL assinada que expira | Mesma evidência de A.1.2 para manutenção/alerta/embalagem: MaintenanceExecutionModal:274,296 e packagingService.ts:195-221 devolvem path; exibição via `StoredEvidenceImage/Link` (ExecutionRecordView:209,299; PackagingTaskDetail:166); migration 20261129250000 normaliza o histórico |
| A.1.21 | Realtime: só 2 de 15 tabelas publicadas | realtime.md inclui password_reset_requests; 25/25 tabelas do código publicadas |
| A.1.22 | Camada realtime morta (fora da publication) | Idem A.1.21 (diff código × publicação = vazio) |
| A.21.4 | update-operator valida alvo + rate limit | update-operator/index.ts:50-100 (`checkRateLimit` 10/h, `updateOperatorSchema`, confere `user_roles role='operator' is_active`); commit ab73646b |
| A.21.19 | EDG-07 update-operator (residual) | Idem A.21.4 |
| A.2.8 | Unificar 3 esquemas Zod de OS | `NewJobPage.tsx:15,33` `jobFormFieldsSchema.extend`; `JobDetailsModal.tsx:54,61` `jobEditFieldsSchema.pick` (72cded94 #391) |
| A.2.10 | Estados buffer/packaging inalcançáveis | `jobStateMachine.ts:8-22` sem buffer/packaging (4e08aeab); `useSchedulingData.ts` e `useOperatorDashboardData.ts` sem `case 'buffer'`. Resíduo: enums em `types/job.ts:3`, `job.schema.ts:3`, `jobsService.ts:277` |
| A.2.29 | RN-11 buffer/packaging inalcançáveis | Mesmo do A.2.10 (4e08aeab; testes `jobStateMachine.test.ts`) |
| A.2.55 | A0402 job nunca vira packaging | Transição `finished→packaging` removida (4e08aeab); embalagem fica em `packaging_tasks` por desenho |
| A.2.64 | A0409 jobFormSchema | `job.schema.ts:47-76` `jobFormSchema` é base de `jobFormFieldsSchema` usado por NewJobPage/JobDetailsModal (#391) |
| A.2.65 | A0410 Operators/MaintenanceService | Arquivos removidos (cb2429be #472; `ls features/production/services` só machinesService) |
| A.3.1 | Botões das abas sequenciamento/balanceamento | `SequencingTab.tsx:60` onClick; botão do BalancingTab removido (5041b293 #383) |
| A.3.2 | Upsert parcial do Kanban | `useKanbanDragDrop.ts:80-84` `rpc('apply_job_sort_order')`; functions.md:28 existe no banco; migration 20261129240000 (9e807e99 #382) |
| A.3.3 | Botão "Ver simulação de rebalanceamento" | `OptimizationAssistant.tsx:133-140` botão só aparece com sugestão e chama `applyAllSuggestions` (81f1ad1c). Textos fixos "15%", "25 min", "142 min" seguem (ver A.3.21/23) |
| A.3.7 | A1254 botões sem onClick | `PredictiveAnalyticsWidget.tsx:101` navega; OptimizationAssistant ligado; ShiftHandover `:380-386` |
| A.3.15 | A0403 jobs.status='buffer' | Contadores `case 'buffer'` removidos (4e08aeab); nada grava 'buffer'. Resíduo só em mapas de rótulo (`DroppableColumn.tsx:55`, `useKanbanDragDrop.ts:144`) |
| A.3.30 | A1184 useJobsData/useMachinesData | Removidos (`useSchedulingData.ts:322` comentário "Etapa 199") |
| A.7.1 | Validação do arquivo da foto de defeito | `packagingService.ts:202,207` `validateFileMagicBytes` + 10 MB (a6c18d4e); storage.md:8 production-photos 10 MB e MIME |
| A.7.2 | Exceção de SLA em todos os cálculos | `PackagingKioskPage.tsx:99-103`, `PackagingDashboard.tsx:45,57,189,204`, `usePackagingSlaHeatmap.ts:76` passam overrides (b8fe16a5 #418). Tabela `packaging_sla_overrides` 0 linhas (stats.md:80) |
| A.7.4 | Erro parece "Fila zerada" | `PackagingKioskPage.tsx:18,66-75` ramo de erro (328ca8fd) |
| A.7.7 | SLA por cliente/técnica nunca aplicado | Aplicado inline em `computeSla` (`usePackagingSettings.ts:61-86`); `resolveEffectiveSlaSettings` (`usePackagingSlaOverrides.ts:107`) virou código morto |
| A.7.10 | Quiosque "Fila zerada" sem isError | idem A.7.4 |
| A.7.14 | Etapa 278 SLA na tela do operador | `PackagingKioskPage.tsx:99-103` passa `jobs` e `slaOverrides` |
| A.7.15 | Etapa 279 SLA nos painéis | `PackagingDashboard.tsx:45,57,189,204` com `slaOverrides` |
| A.4.1 | Botão "Sincronizar Tudo" que finge enviar à máquina | TechnicalArtifacts.tsx:107-110 (botão removido, só "Copiar"); PR #351 f881a62e |
| A.4.2 | Botões "Agendar Manutenção"/"Ignorar" dos alertas preditivos | PredictiveAlerts.tsx:82,92 onClick reais; OEEDashboard.tsx:466,650 liga CreateScheduleModal e tpmResolveAlert; PR #380 1a5343af |
| A.4.5 | Editar e desativar agendamento de manutenção | useTPMLifecycleMutations.ts:279,329 updateSchedule/deactivateSchedule; TPMScheduleList.tsx:138-148; TPMDashboard.tsx:362-363 (aa1cb86d) |
| A.4.9 | Etapa 269 — estado de erro na comparação de máquinas | MachineComparisonPage.tsx:30-31,125-135 EmptyState variant=error (be686231, #397) |
| A.4.13 | Agendamento só permite criar (sem editar/excluir/desativar) | useTPMLifecycleMutations.ts:279-363; TPMScheduleList.tsx:138-148 (aa1cb86d) |
| A.4.14 | FUN-06 — sem editar/desativar agendamento | idem item 13; testes useTPMLifecycleMutations.test.ts:61-132 |
| A.4.19 | A1251 botões do OEE (Agendar Intervenção) | OEERecommendations.tsx:106 onClick navega /tpm; PredictiveAlerts.tsx:82,92 ligados |
| A.4.26 | A0490 botões Resetar Simulação/What-If sem onClick | DigitalTwin.tsx:80-90 botões removidos (comentário Etapa 171) |
| A.4.30 | A0485 SECURE HASH fixo | DigitalTwin.tsx:86-87 selo removido; oee null-safe |
| A.4.40 | Etapa 282 editar agendamento | useTPMLifecycleMutations.ts:279 updateSchedule + teste :61-107 (aa1cb86d) |
| A.4.41 | Etapa 283 desativar agendamento | useTPMLifecycleMutations.ts:329 deactivateSchedule + teste :108-140 (aa1cb86d) |
| A.4.42 | Etapa 54 VirtualSensorPanel sem rótulo | VirtualSensorPanel.tsx:70,74 "Telemetria (Simulação)" + "Demo — sem sensor real" |
| A.4.61 | A0493 MachineDetailsModal sem importador | MachinesPage.tsx:33 importa MachineDetailsModal (6e6803a5) |
| A.4.86 | A0472 agendamento só cria | updateSchedule/deactivateSchedule (aa1cb86d) |
| A.4.87 | A1259 sem updateSchedule/deleteSchedule | useTPMLifecycleMutations.ts:279,329 |
| A.5.15 | A1255 3 botões sem handler (Filter, OpenAPI, Maximize2) | LogisticsPage.tsx: botão Filter removido (0ac065ea); MasterAPIPage.tsx:156-159 `asChild` + href OPENAPI_SPEC_URL; BatchQRLabelModal.tsx:78 botão removido (a9594c30) |
| A.5.20 | A0818 barrel src/hooks/utils/index.ts sem uso | arquivo removido em cb2429be (#472); `ls src/hooks/utils` só focus.ts, inventoryExport.ts |
| A.5.26 | A0504 botão 'Novo Item' removido | InventoryPage.tsx:145-148 'Novo Item' sob canManageItems; InventoryItemFormModal.tsx (493a3d52) |
| A.5.29 | Etapa 280 criar item | useInventory.ts:86-120; InventoryItemFormModal.tsx; teste InventoryItemFormModal.test.tsx (493a3d52) |
| A.5.40 | A0534 aba Custos com números fictícios | LogisticsPage.tsx:360-382 agora lista custos de shipments; 8.4%/Expresso Veloz/CT-e 100% sumiram (a9594c30) |
| A.5.41 | A1157 /logistics inalcançável, sem erro, Filter morto | sidebarNavConfig.ts:68 item Logística; LogisticsPage.tsx:103-112 EmptyState de erro; Filter removido (0ac065ea). Exclusão lógica segue em A.5.5 |
| A.6.3 | Botão 'QR Lote' abre etiqueta | TraceabilityPage.tsx:77,324,449 `<LotLabelPrint lots={labelLots}…>` (c8be4877) |
| A.6.4 | Destino dos componentes órfãos | CreateLotModal/LotLabelPrint montados (TraceabilityPage.tsx:449-450); MachineDetailsModal usado (MachinesPage.tsx); OperatorCardDetailed/OperatorStatCard não existem mais |
| A.6.11 | 'QR Lote' não faz nada (getter descartado) | TraceabilityPage.tsx:77 `[labelLots, setLabelLots]` + montagem em :449 |
| A.6.13 | SEG-07 URL assinada de 30 dias persistida/devolvida | storage.ts:27-45 uploadOwnedFile devolve `path` e URL de 1h só p/ exibir; callers gravam `.path`; migrations 20261129250000 e 20261204120000 normalizam legado. Efeito colateral: A.6.8 |
| A.6.15 | A0513 Maximize2 sem handler | BatchQRLabelModal.tsx:76-78 botão removido (comentário Etapa 084) |
| A.6.19 | A1262 CreateLotModal órfão e KioskModeButton morto | CreateLotModal em TraceabilityPage.tsx:41,450; KioskMode.tsx:409 KioskModeButton removido (só comentário) |
| A.6.21 | A0526 CreateLotModal sem importador | TraceabilityPage.tsx:41 |
| A.6.22 | Etapa 291 hooks órfãos de rastreabilidade/análise | useProductionLot/useSearchLots removidos (useTraceability.ts exports); useSPCCapability usado em SPCDashboard.tsx:40; CreateLotModal usado |
| A.6.25 | A0525 LotLabelPrint sem importador | TraceabilityPage.tsx:40,449 |
| A.6.30 | A1067 'QR Lote' descarta resultado | TraceabilityPage.tsx:77,324 |
| A.6.31 | 'QR Lote' inerte | idem |
| A.6.33 | A1181 useProductionLot/useSearchLots sem uso | removidos de useTraceability.ts |
| A.6.36 | A1168 spc_capability_history nunca gravada | useSPC.ts:337-356 saveCapabilitySnapshot; SPCDashboard.tsx:117 chama (000ad7f1/#459) |
| A.12.7 | A0747 signed URL de 30 dias gravada em file_url | useDocuments.ts:100,177 grava `upload.path`; DocumentViewer.tsx:21,61 useStoredFileUrl/StoredEvidenceImage; DocumentsList.tsx:251 StoredEvidenceLink (09aee7f5 #419, 20261204120000) |
| A.14.1 | Eficiência fixa 95% no BI/CSV | BIDashboard.tsx:129 rendimento calculado, :178 jobEfficiencyLabel(j) (f1e3b7fe) |
| A.14.3 | daily_summaries idempotente | send-email-report/index.ts:376 upsert; :393 erro registrado (cf455bcf) |
| A.14.4 | Export do KPI com dados reais | KPIDashboard.tsx:58 `useBIExport({ periodJobsList: periodJobs })` (c60df1a1) |
| A.14.11 | /code-quality com métricas hardcoded | useCodeQualityMetrics.ts não existe mais (aecfd078 'remover painel com números inventados') |
| A.8.5 | Etapa 270 — Estado de erro em o histórico do operador (OperatorHistoryPage) | OperatorHistoryPage.tsx:46,153-165 EmptyState variant=error + "Tentar novamente" (be686231, #397) |
| A.8.6 | EDG-07 — update-operator sem validar alvo nem rate limit | update-operator/index.ts:53 checkRateLimit, :73 updateOperatorSchema, :86-90 alvo = operator ativo em user_roles (ab73646b); snapshot ainda mostra v354 anterior ao merge |
| A.8.8 | EST-06 — Falha ao ler favoritos convertida em fallback que sobrescreve dados reais | useQuickFavorites.ts:75,85 throw createAppError; :183 isSuccess ? … : []; :231 bloqueadoSemLeitura (d8497fad) |
| A.8.10 | A1303 | AIWorkforceAdvisor.tsx não existe mais; teste src/components/operators/sem-diagnostico-inventado.test.ts trava volta (d0a90124 / etapa 073) |
| A.8.20 | A0687 | src/components/alerts/AlertCard.tsx não existe (removido; PR #472 / cb2429be) |
| A.8.21 | A0688 | src/components/alerts/AlertSummaryStats.tsx não existe (removido) |
| A.8.37 | A1281 | AIWorkforceAdvisor.tsx removido (A.8.10) |
| A.8.38 | A0549 | Idem: componente removido; OperatorProductivityPage sem o painel |
| A.8.46 | A0667 | NotificationCard.tsx removido (cb2429be, #472) |
| A.8.50 | A0565 | OperatorCardDetailed.tsx removido |
| A.8.53 | A0566 | OperatorStatCard.tsx removido |
| A.8.54 | A0564 | operatorsService.ts removido e fora do barrel production/index.ts (#472) |
| A.8.67 | A1237 | operatorsService.ts e maintenanceService.ts removidos (#472) |
| A.9.1 | Gêmeo Digital mostra OEE 92,4% sem dado | DigitalTwin.tsx:33-36 oee=null sem dado; :126-132 "Sem leitura de ocupacao"; "Frota Ativa" trocado (f881a62e #351, a9594c30) |
| A.9.2 | Alertas fixos do Gêmeo Digital | Bloco de alertas fixos removido (156df574 #359; comentário etapa 069 em DigitalTwin.tsx) |
| A.9.3 | Projeção de prazo do BI com constantes inventadas | BIAIInsights.tsx:73-95 soma quantity das OS pendentes, cadência real de biMetrics, jornada de business_config, "sem base" sem histórico |
| A.9.4 | Filtro por Studio do BI com técnicas inexistentes | biConstants.ts:35-60 opções = técnicas reais; BIDashboard.tsx:94-99 filtra por technique_id (d0a90124 #405); FuturisticBI.tsx:146 agrupa por técnica |
| A.9.5 | Estado vazio nas seis tabelas que mostram só o cabeçalho | Estado vazio em EnergyDashboard.tsx:168, BIComparisonView.tsx:161, BINormalView.tsx:371, KPIMachinesTab.tsx:128 (06447961) |
| A.9.6 | Botões 'Configurar indicador' em KPIOverviewTab | KPIOverviewTab.tsx:53 botões removidos (comentário) |
| A.9.7 | Botões 'Ver todas as previsões' (PredictiveAnalyticsWidget) e 'Agendar Intervenção' (OEERecommendations) | PredictiveAnalyticsWidget.tsx:101 navigate(/ml-predictions); OEERecommendations: navigate(/tpm) (246faf49) |
| A.9.8 | Persistir a meta do painel executivo em business_config | ExecutiveDashboard.tsx:55-62 useBusinessConfig/updateConfig (kpi_thresholds.oee_target), reserva 85; só manager grava (478a06db) |
| A.9.14 | Etapa 266 — Estado de erro em o painel de indicadores (KPIDashboard) | KPIDashboard.tsx:53,105-110 EmptyState error (be686231) |
| A.9.15 | Etapa 267 — Estado de erro em o painel de eficiência de máquina (OEEDashboard) | OEEDashboard.tsx:188,236-245 if (oeeError) EmptyState error |
| A.9.16 | Etapa 268 — Estado de erro em o painel executivo (ExecutiveDashboard) | ExecutiveDashboard.tsx:154-166 EmptyState error + refetch (resta bloco duplicado inalcançável :168-179) |
| A.9.17 | Exportacao CSV/PDF do painel de KPIs sempre vazia (periodJobsList: []) | KPIDashboard.tsx:58 useBIExport({ periodJobsList: periodJobs }) (c60df1a1) |
| A.9.18 | Meta do Dashboard Executivo nao e persistida (volta a 85% a cada recarga) | Ver A.9.8 (ExecutiveDashboard.tsx:55-62) |
| A.9.19 | FUN-07 — meta do painel executivo não persiste; volta a 85% ao recarregar | Idem A.9.8 |
| A.9.21 | Gêmeo Digital: badge 'SECURE HASH: 100% OK' fixo, sem verificação | DigitalTwin.tsx:86 só comentário; selo removido (grep SECURE HASH fora de comentário = 0) |
| A.9.22 | BIAIInsights projeta prazo de entrega a partir de 3 constantes de capacidade inventadas (52 peças/h, 85 peças/ | Idem A.9.3 |
| A.9.23 | UI-13 — BI grava eficiência fixa de 95% exportada em CSV | BIDashboard.tsx:176 rendimento calculado da OS (f1e3b7fe); Etapa 257 viu 0 ocorrências de avgEfficiency fixo |
| A.9.24 | Filtro de Studio no BI usa technique_id que não existe no banco | Idem A.9.4 |
| A.9.25 | UI-14 — filtro "Studio Beta" do BI aponta para técnicas que não existem no banco real | Idem A.9.4 (biConstants.ts reescrito) |
| A.9.26 | UI-16 — Painel de Qualidade de Código com métricas congeladas (11 testes, 18 edge functions, type safety 99,8% | useCodeQualityMetrics.ts removido; rota /code-quality ausente (aecfd078) |
| A.9.27 | UI-17 — Telemetria do admin com Web Vitals fixos ditos "amostras reais" | AdminTelemetriaPage.tsx:93,545 só dados de telemetry_traces; texto diz que Web Vitals não são gravados (a9594c30 #442) |
| A.9.31 | A0442 | bi/AIInsights.tsx removido; grep "Insights Gerados por IA" = 0 |
| A.9.32 | A0986 | alerts/AlertCard.tsx removido |
| A.9.42 | A1252 | KPIOverviewTab botões removidos; BIAIInsights.tsx:260 botão com actionHref (Link) |
| A.9.43 | A1159 | EfficiencyDashboard.tsx:86 comentário etapa 084; botões removidos; aba Histórico :122 |
| A.9.45 | A0972 | Painel /code-quality removido (aecfd078) |
| A.9.51 | A0458 | DigitalTwin.tsx:80-84 botões sem ação removidos (etapa 171) |
| A.9.54 | A0461 | Botões removidos (EfficiencyDashboard.tsx:86) |
| A.9.58 | Etapa 271 — Dar estado vazio às três listas do módulo de inteligência de negócio | Ver A.9.5 (BINormalView:371, BIComparisonView:161, KPIMachinesTab:128) |
| A.9.59 | Etapa 272 — Dar estado vazio às três listas restantes (energia e indicadores) | Ver A.9.5 (EnergyDashboard.tsx:168; 06447961 #etapas 271/272) |
| A.9.68 | A0438 | Ver A.9.8 |
| A.9.77 | A0961 | BIAIInsights.tsx:73-95 sem 52/85 fixos |
| A.9.99 | A0444 | useSPC.ts:338-350 saveCapabilitySnapshot grava spc_capability_history; SPCDashboard.tsx:117,330 botão (000ad7f1); snapshot ainda 0 linhas |
| A.9.101 | A1292 | biConstants.ts sem Alfa/Beta/Gamma; FuturisticBI.tsx:140-149 agrupa pela técnica real (d0a90124) |
| A.10.4 | Push conta sucesso sem VAPID | send-push-notification/index.ts:282-310 devolve 503 + status provider_not_configured (b51dada6) |
| A.10.5 | Fuso America/Sao_Paulo em e-mails/PDF | pdf-generator:11, send-tpm-email:16, send-loss-risk-alert:27 com timeZone (d96e7334, #373) |
| A.10.23 | EDG-13 send-email-report insert sobre índice único | send-email-report/index.ts:374-394 upsert + log do erro (cf455bcf) |
| A.10.27 | INT-08 push 'enviado' sem VAPID | send-push-notification/index.ts:290-310 (503) e :402 status failed se successCount=0 (b51dada6) |
| A.10.45 | Etapa 284 preferência de avisos visuais | VisualToasters.tsx + lib/visualNotifications.ts + teste (0e35fe5c) |
| A.10.50 | A0340 LGPD diz 30 dias, real 90/180 | docs/operacoes/LGPD.md:14 agora 90/180 dias via purge-old-logs-daily (#439) |
| A.10.64 | A0697 toasts dependem de permissão do navegador | tabelas já publicadas; resto é limite da API Notification |
| A.10.79 | A1353 fallback VAPID fabricado | fallback removido; 503 em :290-310 |
| A.11.2 | Painel de IA com diagnóstico inventado | AIWorkforceAdvisor removido (só teste sem-diagnostico-inventado.test.ts); LogisticsPage sem 8.4%/Expresso Veloz (a9594c30) |
| A.11.3 | Rate limit no technical-assistant | technical-assistant/index.ts:461-471 checkRateLimit 30/h (07f8e962) |
| A.11.10 | A1247 5 botões sem ação | ChatArea/ChatMessage: mic, PDF, Gerar JSON, Aplicar removidos; Copiar Tudo funciona (a9594c30) |
| A.11.16 | A0725 Copiar Tudo / PDF | ChatArea.tsx:336-346 copia de verdade; PDF removido |
| A.11.20 | A0726 Compartilhar/JSON/Aplicar sem ação | botões removidos (ChatMessage.tsx:105-135) |
| A.11.21 | A0724 microfone sem ação | removido (ChatArea.tsx:297-298) |
| A.13.4 | Verificação única de assinatura no webhook do Bitrix | commit e3863452; _shared/bitrixWebhookAuth.ts (única guarda, tempo constante, fail-closed); index.ts:1035-1039 sem 2ª checagem |
| A.13.5 | Sync registra sucesso mesmo quando a gravação falha | commit 4ef7a5a7; index.ts:647-657 lança erro e só faz synced.push depois; :755-795 devolve { error } |
| A.13.7 | Master API exibe chave VITE_* e documenta rotas inexistentes | MasterAPIPage.tsx não lê mais VITE_MASTER_API_DISPLAY_KEY (grep src vazio); ENDPOINTS reais :38-52 (PR #431) |
| A.13.14 | action=webhook exige dois segredos no mesmo parâmetro token | index.ts:1035-1039 só a guarda única (commits e3863452, 45a4195f); BITRIX24_WEBHOOK_TOKEN só em comentário |
| A.13.15 | Erros de insert/update descartados — histórico 'success' indevido | index.ts:647-657, :755-795 propagam erro para logSyncHistory; teste src/test/bitrix24SyncWriteErrors.test.ts |
| A.13.16 | bitrix24-sync pública (verify_jwt=false) sem rate limit | index.ts:5,10-11,908-935 guardPublicRequest 120/min por IP + global, 429/503 fail-closed (PR #462) |
| A.13.18 | INT-09 Master API expõe chave VITE_* e endpoints inexistentes | Igual A.13.7 |
| A.13.45 | A0076 sem UI para gerar/revogar chaves | src/features/admin/components/integrations/ErpApiKeysPanel.tsx e hooks/useErpApiKeys.ts (SHA-256, chave em texto só na criação), montado em MasterAPIPage.tsx:15,91 (PR #431) |
| A.13.46 | A1365 erp_api_keys sem gestão | Idem A.13.45 |
| A.13.53 | A0626 IntegrationsService sem consumidor | Arquivo removido (commit cb2429be); src/features/admin/services só tem reportsService.ts |
| A.13.54 | A1363 IntegrationsService/triggerBitrix24Sync sem action | Idem (arquivo removido) |
| A.13.55 | A1302 Master API Hub com números fixos | MasterAPIPage.tsx sem '12,482'/'42ms'/ONLINE/DemoDataBadge (só em comentário :89); ENDPOINTS reais; painel de chaves reais |
| A.13.56 | A0629 Master API documenta endpoints inexistentes | Idem (MasterAPIPage.tsx:38-52 bate com erp-api) |
| A.13.57 | A1151 Master API página inalterada | Idem |
| A.13.58 | A0973 Master API sem Supabase | Usa useErpApiKeys (supabase) e erp_api_keys |
| A.13.59 | A1278 Master API métricas fixas | Idem A.13.55 |
| A.13.81 | A1008 Master API com dados fixos | Idem A.13.55 |
| A.17.4 | Remover ROUTE_PERMISSIONS, canAccessRoute, PermissionsContext | commit 538af1a0; src/contexts sem PermissionsContext; AppProviders sem PermissionsProvider |
| A.17.12 | UI-22 chaves salvas e nunca lidas | Idem A.17.2 |
| A.17.15 | A0956 AuditTrailDrawer sem uso | AuditTrailPage.tsx:13,203 monta o drawer; rota /audit (AppRoutes.tsx:262) |
| A.17.25 | A0971 AuditTrailDrawer sem entrada | Idem A.17.15 |
| A.17.27 | A0805 PermissionsContext sem consumidor | Idem A.17.4 |
| A.17.28 | A1011 usePermissionsContext sem consumidor | Idem A.17.4 |
| A.17.31 | A0623 useDataImport sem consumidor | AuditDataImportTab.tsx usa o hook (PR #459) |
| A.17.44 | /master-api chave hardcoded | Idem A.13.55 |
| A.17.45 | A0580 PermissionsProvider sem consumidor | Idem A.17.4 |
| A.17.47 | update-operator: Zod com UUID | _shared/validation.ts:104-110 updateOperatorSchema operator_id uuid (commit ab73646b) |
| A.17.49 | A0844 PermissionsProvider sem leitor | Idem A.17.4 |
| A.17.52 | A0579 role_permissions / PermissionsContext sem efeito | useRBAC.tsx:60-90 aplica role_permissions; PermissionsContext removido (538af1a0); lacuna de cobertura segue em A.17.7 |
| A.17.55 | A0578 ROUTE_PERMISSIONS/canAccessRoute sem uso | Removidos (538af1a0); grep useRBAC.tsx = 0 |
| A.15.3 | Não expulsar usuário quando a leitura do papel demora | PR #379 (60a7e691): AuthProvider.tsx:85 roleLoadFailed; ProtectedRoute.tsx:176-178 RoleLoadFailure com 'tentar novamente'; teste AuthProvider.test.tsx:686-775 |
| A.15.24 | NAV-04 — ROUTE_PERMISSIONS/canAccessRoute mortos | commit 538af1a0: removidos PermissionsContext.tsx, ROUTE_PERMISSIONS/canAccessRoute de useRBAC.tsx e PermissionsProvider de AppProviders.tsx; grep dos três em src vazio; src/test/routePathMaps.test.ts criado |
| A.16.43 | A0595 — rate-limit-check órfã | supabase/functions/rate-limit-check não existe; snapshot edge-functions.md sem a função (removida em 6d6591cc) |
| A.18.1 | Tratamento global de erro de leitura (QueryCache onError) | src/lib/queryConfig.ts:235-249 reportQueryError + new QueryCache({onError}) com dedup 15s |
| A.18.2 | Estado de erro com 'tentar de novo' nas 6 telas de operação | error:schedulingError + EmptyState variant="error" + Tentar novamente: KanbanBoard.tsx:324-332, OperatorView.tsx:98-101, DailyCalendar.tsx:187, WeeklyCalendar.tsx:306, MonthlyCalendar.tsx:106 |
| A.18.3 | Estado de erro nos 6 painéis de gestão | AlertsDashboard.tsx:80, MachineComparisonPage.tsx:125, OperatorHistoryPage.tsx:154, KPIDashboard.tsx:105, OEEDashboard.tsx:233, ExecutiveDashboard.tsx:155 (variant="error", com retry) |
| A.18.6 | Links /jobs/new e /seguranca levam a 404 | KanbanFiltersBar.tsx:151 navigate("/new-job"); useWebPushNotifications.ts:197 url "/security" |
| A.18.7 | Três links para /job/:id (rota inexistente) no BI | grep "/job/" em src sem ocorrência; DelaysAnalysis.tsx:72 navega para /alerts?focus=; commit 3e802ea1 (#363, etapa 097) |
| A.18.8 | Busca rápida (Ctrl+K) filtrada por papel | CommandPaletteCommands.tsx:27-50 allowedRoles + filterCommandsByRole; usado em CommandPaletteAdvanced.tsx:89-96 |
| A.18.9 | Entrada na UI (ou remoção) de /logistics, /simulation, /status, /admin/monitoring | sidebarNavConfig.ts:68 /logistics, :96 /simulation, :112 /status, :118 /admin/monitoring (todos com allowedRoles) |
| A.18.10 | Erro de leitura de favoritos vira 'favoritos padrão' | useQuickFavorites.ts:60-85 lança createAppError; DEFAULT só quando linha ausente; teste useQuickFavorites.test.tsx |
| A.18.11 | Botão dentro de link na navegação | NavButton.tsx:38-56 Button asChild>Link; MainLayout.tsx:174-176 e :204 asChild; AppSidebar.tsx:198-218 asChild; QuickActions.tsx:33-35 asChild |
| A.18.13 | URLs de compartilhamento no index.html | index.html:53-68 canonical/og/twitter apontam para fast-gravacoes-v2.vercel.app e /logo.png |
| A.18.14 | Estado de erro em ABCCostingDashboard, BIDashboard, DocumentsPage | ABCCostingDashboard.tsx:61, BIDashboard.tsx:61,223 (loadError), DocumentsList.tsx:93,189 Tentar novamente; BIDashboard.error.test.tsx, DocumentsList.error.test.tsx |
| A.18.15 | Estado de erro em EfficiencyDashboard, MLPredictionsDashboard, PackagingDashboard | EfficiencyDashboard.tsx:46, MLPredictionsDashboard.tsx:49-57, PackagingDashboard.tsx:90 |
| A.18.16 | Estado de erro em LogisticsPage, OperatorsPage, OperatorProductivityPage | LogisticsPage.tsx:108-111, OperatorsPage.tsx:121-125, OperatorProductivityPage.tsx:80-83 (+ .error.test.tsx) |
| A.18.17 | Estado de erro em QRScannerPage, SystemMonitoringPage, DigitalTwin | SystemMonitoringPage.tsx:118, DigitalTwin.tsx:45-53, ScanHistory.tsx:168, ScanStatsChart.tsx:148 |
| A.18.18 | Botões 'Histórico' e 'Otimizar' do painel de eficiência | EfficiencyDashboard.tsx:86 (comentário etapa 084): botões sem ação removidos; histórico virou aba :122 |
| A.18.19 | Botões 'Resetar Simulação', 'Iniciar What-If' e o de detalhes do Gêmeo Digital | DigitalTwin.tsx:80-86 botões e selo "SECURE HASH" removidos; grep "[1, 2].map" vazio |
| A.18.20 | Botão de filtro de LogisticsPage e 'Abrir no OpenAPI' de MasterAPIPage | MasterAPIPage.tsx:156-158 Button asChild com <a href={OPENAPI_SPEC_URL}>; LogisticsPage.tsx:234 sem botão de filtro vazio |
| A.18.31 | Item Voltar do menu mobile sem href '#' | MobileNavigation.tsx:379 item Voltar agora href "/" (sem "#"); motion.button :119 |
| A.18.53 | onError global no QueryClient | Mesmo que item 1: queryConfig.ts:249 queryCache onError |
| A.18.94 | GlobalSearch órfão | GlobalSearch.tsx removido (cb2429be #472) |
| A.18.117 | AccessibilityProvider sem consumidor | AccessibilityProvider agora tem consumidor: usePageTitle.ts:3,73 (MainLayout chama usePageTitle) |
| A.18.156 | Etapa 259 — Estado de erro em o quadro de produção (KanbanBoard) | KanbanBoard.tsx:96,324-332 error:schedulingError + EmptyState com Tentar novamente |
| A.18.157 | Etapa 261 — Estado de erro em a tela do operador (OperatorView) | OperatorView.tsx:98-101 variant="error" + refetchAll |
| A.18.158 | Etapa 262 — Estado de erro em o calendário diário (DailyCalendar) | DailyCalendar.tsx:66,187-192 |
| A.18.159 | Etapa 263 — Estado de erro em o calendário semanal (WeeklyCalendar) | WeeklyCalendar.tsx:149,306 |
| A.18.160 | Etapa 264 — Estado de erro em o calendário mensal (MonthlyCalendar) | MonthlyCalendar.tsx:46,106-111 |
| A.18.161 | Etapa 265 — Estado de erro em o painel de alertas (AlertsDashboard) | AlertsDashboard.tsx:39,80-85 |
| A.18.162 | NAV-03 — Quatro rotas sem entrada na UI (parcialmente corrigido) | sidebarNavConfig.ts:68,96,112,118 (as 4 rotas no menu) |
| A.18.163 | Quatro telas sem ponto de entrada na interface (/logistics, /admin/monitoring, /status, /sim... | idem item 162: /logistics, /simulation, /status e /admin/monitoring em sidebarNavConfig.ts |
| A.18.164 | UI-23 — Tabelas sem estado vazio (parcialmente corrigido) | EnergyDashboard.tsx:168-171, BIComparisonView.tsx:161-164, KPIMachinesTab.tsx:131-133, TechnicalArtifacts.tsx:140 (estado vazio) |
| A.18.165 | UI-24 — <Button> aninhado em <Link> sem asChild (HTML inválido, label duplicado) | NavButton.tsx:38-56 e MainLayout.tsx:174-176,204 com asChild (ver item 11) |
| A.18.166 | UI-25 — Títulos de página em inglês divergindo do menu em PT-BR | Títulos alinhados ao menu: EnergyDashboard.tsx:62, TraceabilityPage.tsx:307, OperatorProductivityPage.tsx:110, MasterAPIPage.tsx:68 |
| A.18.169 | A0852 | usePageTitle.ts:73 chama useLiveAnnounce → regiões aria-live recebem mensagem |
| A.18b.6 (A0814) | useClickOutside sem consumidor | src/hooks/useClickOutside.ts removido (cb2429be, #472) |
| A.18b.10 (A0819) | GlobalSearch órfão | src/components/navigation/GlobalSearch.tsx removido (cb2429be, #472) |
| A.18b.13 (A0823) | accessibility/hooks.ts duplicado | src/components/accessibility/hooks.ts removido (cb2429be, #472) |
| A.18b.26 (A0786) | AccessibilityProvider sem anúncios | src/hooks/usePageTitle.ts:73,80 chama `useLiveAnnounce()` e `announce(nome)` a cada troca de rota; teste src/test/anuncioLeitorDeTela.test.tsx |
| A.18b.35 (Etapa 111) | onError global no QueryClient | src/lib/queryConfig.ts:249 `queryCache: new QueryCache({ onError: reportQueryError })`; dedup por código (:238-243) |
| A.18b.71 (Etapa 273) | Botão dentro de link no item de menu | NavButton.tsx:~40 usa `<Button asChild>` (0b3c754d, etapas 111/273/274) |
| A.18b.72 (Etapa 274) | 4 pontos restantes de botão dentro de link | MainLayout.tsx:174-175,203; AppSidebar.tsx:203-215; QuickActions.tsx usam asChild (0b3c754d; dba5d125 sexto ponto) |
| A.18b.77 (A0836) | useLiveAnnounce sem chamador | usePageTitle.ts:73,80; anuncioLeitorDeTela.test.tsx |
| A.18b.78 (A0776) | GlobalSearch/CompactSearch órfãos | GlobalSearch.tsx removido (cb2429be, #472); CompactSearch 0 hits |
| A.18b.79 (A0790) | usePrefersReducedMotion duplicado (accessibility/hooks.ts) | accessibility/hooks.ts removido (#472) |
| A.18b.80 (A0791) | useKeyboardNavigation/useAnnounce sem consumidor | accessibility/hooks.ts removido (#472); 0 hits |
| A.18b.105 (A1158) | /status e /admin/monitoring sem menu | sidebarNavConfig.ts:112 (/status), :118 (/admin/monitoring), :96 (/simulation) |
| A.18b.106 (A1164) | 12 páginas sem estado de erro | ABCCostingDashboard.tsx:61, OperatorsPage.tsx:121 etc. com EmptyState variant="error"; commits 17f8c477 (#474), 0ac065ea, 2922b458, 328ca8fd, 4e69732e |
| A.18b.123 (A0774) | /status e /simulation sem menu | sidebarNavConfig.ts:96 (/simulation), :112 (/status), :118 (/admin/monitoring) |
| A.18b.129 (A0920) | ui/resizable.tsx órfão | resizable.tsx e .test.tsx removidos (cb2429be, #472) |
| A.22.4 | Medição de dívida (any/console.log) do gerador de contexto | 89281ffe (etapa 121); snapshot baseline.json qualidade.any=2, console_log=2, escopo src sem teste, resto em fora_de_src |
| A.22.7 | Rodar no CI os testes Deno das funções (não só _shared) | ci.yml:213-238 novo passo 'Run Edge Function contract tests' roda supabase/functions/*/index.test.ts (webhook-handler, auto-promote-jobs, technical-assistant, tpm-notifications) |
| A.22.8 | Teste do external-db-bridge testar o código real | #443/#478: src/test/externalDbBridgePolicy.test.ts importa ALLOWED_TABLES de policy.ts (:20) e falha se user_roles/audit_log voltarem (:27,:57); telemetria em externalDbBridgeTelemetry.test.ts; index.test.ts antigo apagado |
| A.22.10 | Testes do serviço e do esquema de embalagem | src/features/packaging/services/packagingService.test.ts (upload, recordDefect, registerPackaging) e types/packaging.schema.test.ts (2cb1e1e4) |
| A.22.52 | Et.254 Travar lista de tabelas do túnel de banco | src/test/externalDbBridgePolicy.test.ts:20,27,57 (a88f67f2, 8dca44a9) |
| A.22.62 | Teste do external-db-bridge reimplementa o validador | index.test.ts removido (#443); externalDbBridgePolicy.test.ts importa policy.ts real |
| A.22.63 | Specs E2E verdes no cenário de falha (heading.or(denied)) | grep 'or(denied)/or(negado)' tests/e2e = 0; dashboard/maintenance/system-status/production/simulation usam toBeHidden/expect(hasForm).toBe(true) |
| A.22.66 | Dashboard de Qualidade de Código hardcoded | aecfd078: rota /code-quality, página, hook e menu removidos (grep em AppRoutes/sidebarNavConfig = 0) |
| A.22.98 | A1007 painel Qualidade de Código com dados fabricados | aecfd078 removeu rota/página/hook/menu |
| A.22.99 | A0627 useCodeQualityMetrics fabricado | arquivo não existe mais (aecfd078) |
| A.22.100 | A1152 TEST_FILES/buildMetrics fixos | idem; src/features/admin/hooks/useCodeQualityMetrics.ts e src/pages/CodeQualityDashboard.tsx removidos |
| A.22.126 | A1319 specs production/simulation aceitam negação | production.spec.ts:33-38 e simulation.spec.ts:25-28 agora expect(hasForm/hasSimulator).toBe(true) e isDenied false |
| A.22b.12 | A0904 asserts aceitam acesso negado | tests/e2e/system-status.spec.ts:20-22,38-40 (negação = falha); PR #442; src/test/e2eSemTolerancia.test.ts |
| A.22b.33 | Etapa 290 hooks órfãos do admin | useDataImport agora usado em AuditDataImportTab.tsx:17-18 (montado em AuditTrailPage); useSavedFilters e useDashboardSettings removidos (sem arquivo, sem re-export em features/admin/index.ts) |
| A.22b.34 | Etapa 293 componentes de feature órfãos | AuditTrailDrawer usado em AuditTrailPage; DelaysAnalysis em FuturisticBI.tsx; AIInsights.tsx removido (resta BIAIInsights); baseline `componentes_orfaos` caiu para 5 outros |
| A.22b.37 | Etapa 42 teste do webhook-handler contradiz código | supabase/functions/webhook-handler/index.test.ts:1-60 assina HMAC; :132 "sem assinatura é rejeitado", :153 "assinatura errada" |
| A.22b.62 | A1110 lockfile com host Lovable | `grep -c lovable-core-prod package-lock.json` = 0 |
| A.22b.64 | A1286 métricas de qualidade fabricadas | useCodeQualityMetrics.ts removido (commit aecfd078); src/test/codeQualityPanel.test.ts |
| A.19.1 | Não repetir consulta negada (AppError literal) | src/lib/queryConfig.ts:85-99 (isAppErrorLike + shouldRetry); commit 6fb0320d (#357) |
| A.19.2 | SW com cache versionado + stale-while-revalidate | public/sw.js:1-7 (BUILD_ID), :73-90 (SWR); scripts/ci/inject-sw-version.mjs; 9898f065 (#372) |
| A.19.3 | Tirar html2canvas/jspdf da rota inicial | DashboardExport.tsx:21,56-58 (import() nos handlers); Index.tsx:43 lazyWithRetry; TPMReports.tsx:41-43; 3be64047 |
| A.19.13 | Remover GlobalSearch órfão | arquivo não existe; removido em cb2429be (#472) |
| A.19.18 | useCronHealthHistory .limit(2000) vs max_rows 1000 | useCronHealthHistory.ts:66-98 fetchAllRowsByCursor pageSize 1000 |
| A.19.20 | DashboardExport import estático | Index.tsx:43 lazyWithRetry; DashboardExport.tsx:21,56-58 |
| A.19.35 | Etapa 146 jspdf/html2canvas fora da home | DashboardExport.tsx dinâmico; TPMReports.tsx:41-43 dinâmico |
| A.19.43 | Etapa 285 preferência de atualização automática | queryConfig.ts:187-215 isAutoRefreshEnabled, refetchOnWindowFocus; b8eb670c |
| A.23.5 | Web Vitals fixos com frase falsa (Telemetria) | AdminTelemetriaPage.tsx:545 texto honesto; sem 1.2s/12ms; a9594c30 (#442) |
| A.23.10 | Lockfile único (npm) | git ls-files sem bun.lock/bun.lockb; package.json:5 packageManager npm@11.17.0; vercel.json:3 installCommand; cc1e652f (#370) |
| A.23.12 | Renomear .env.production/.staging | git ls-files: .env.production.example, .env.staging.example |
| A.23.14 | get_cron_health 60s→5min | useCronHealth.ts:35 300_000; 6b9b9110 (#481) |
| A.23.15 | Gráfico de tendência truncado em 1000 | useCronHealthHistory.ts:66-98 paginação por cursor |
| A.23.26 | Etapa 250 docs retenção/LGPD x rotinas reais | RETENCAO-DE-LOGS.md:30-48 marca ativo (purge-old-logs-daily) vs pendente (200-204); #439 |
| A.23.27 | Etapa 251 RUNBOOK com proteção real | RUNBOOK.md:3-22 caixa no topo (backup diário, sem PITR, perda ≤24h) |
| A.23.36 | A0300 drill de restore | db-backup.yml:171,259-260 restore-test em toda execução; runs 12-01..03 success; RUNBOOK.md:78-96. Ressalva: run agendada de 2026-12-04 falhou no dump (ver Achados) |
| A.23.52 | A0225 drill trimestral registrado | idem A.23.36 (RUNBOOK dispensa arquivo manual) |
| A.23.53 | A0337 drill (dup) | idem A.23.36 |
| A.23.70 | A1285 Web Vitals fixos (dup A.23.5) | idem A.23.5 |
| A.23.79 | A0335 RUNBOOK de crons | RUNBOOK.md:34 lista os 10 crons e a nova realidade |
| A.24.1 | Registro dos arquivos >500 linhas e regra | 05-PROGRESSO.md:289 `[x] 122` com lista (18 em src + 3 funções) e regra; a71d25b3 (#369) |
| A.24.8 | Etapa 248 dossiês F-004/5/6 | docs/pendencias/F-004/F-005/F-006 `status: parcial`; 29120e0b (#439) |
| A.24.9 | Etapa 249 dossiê F-009 | F-009 `status: parcial` (#439) |
| AT.6 | R6 promoção põe urgente por último | `supabase/functions/auto-promote-jobs/index.ts:8,164-172` busca FIFO (`created_at`, limit 500) e `pickJobsToPromote` ordena por `PRIORITY_RANK`; teste `index.test.ts`; PR #416 (c1dd2b60) |
| AT.7 | R7 realtime morto | migration `20261130092000_realtime_republish_tabelas.sql` (#347); `realtime.md`: 26 tabelas publicadas incl. `jobs`, `machines`; comparei as 25 tabelas assinadas em `src` (`table:'…'`) com a publicação: 0 fora |
| AT.58 | Negócio: ordem de prioridade no auto-promote | ver AT.6 |
| AT.68 | Manut: `CodeQualityDashboard` com dados falsos | painel removido (aecfd078, `ESTADO` 7147e065) |
| AT.71 | Manut: lockfiles (#370) e registry Lovable | só `package-lock.json`; `grep -c lovable-core-prod package-lock.json` = 0 (#429) |
| AT.94 | Testes: auto-promote (ordem de prioridade) | `supabase/functions/auto-promote-jobs/index.test.ts` |
| AT.113 | PRs "em andamento" (#347, #345, #348, #377, #370, #344) | #347, #387 (baldes), #348 (`assertTransition`), #377 e remoção de `bun.lock*` presentes na main; #344 coberto por etapas 021/022 (migration `20261129250000`) |
| QA.056 | Tirar `user_roles`/auditoria do túnel | `external-db-bridge/policy.ts:14-24` fora da allowlist; teste a88f67f2, 3cd00cbd |
| QA.053 | `[A]` OS concluída não ocupa máquina | `check_job_overlap` em produção exclui `cancelled/finished` (`functions/public/check_job_overlap*.sql:18,28,40`); `MACHINE_BLOCKING_STATUSES` sem `finished` |
| QA.062 | Autenticação da API do ERP | tabela `erp_api_keys` existe no snapshot; migrations `20261125170000`, `20261130000100`; tela de chaves (#431) |
| QA.123 | Uma verificação de assinatura no webhook do CRM | e3863452 / `_shared/bitrixWebhookAuth.ts` (Bitrix sai: sem prioridade) |
| QA.124 | Não contar sincronização com gravação falha | 4ef7a5a7 |
| QA.125 | Limitar chamadas ao webhook do CRM | 40126fea (#462) |
| QA.065 | Validar alvo/uso na alteração de operador | ab73646b (`update-operator/index.ts`, `_shared/validation.ts`) |
| QA.071 | Eficiência 95% fixa no BI/exportação | f1e3b7fe, d7f06961 |
| QA.130 | Página Master API (chave no cliente, endereços inexistentes) | #431 (`MasterAPIPage.tsx`, `ErpApiKeysPanel.tsx`) |
| QA.179 | Gráfico de tendência com dados cortados | c60df1a1 |
| QA.074 | Painel de Qualidade de Código fixo | removido (aecfd078) |
| QA.085 | Duas configurações sem efeito | b8eb670c (atualização automática) + 0e35fe5c (avisos visuais) |
| QA.170 | Dois botões do painel de eficiência | `EfficiencyDashboard.tsx` sem `<Button` (a9594c30) |
| QA.172 | Dois botões da visão executiva | ee2ca5c7, #476 |
| QA.173 | "Ver detalhes" da passagem de turno | 3f3ba499 |
| QA.174 | Botão do assistente do calendário | 81f1ad1c |
| QA.175 | Botões do widget preditivo | 246f (246faf49) |
| QA.176 | Botões de logística/Master API | 0ac065ea, #431 |
| QA.196, 282, 283 (3) | Editar/desativar agendamento de manutenção | aa1cb86d |
| QA.197 | Meta do painel executivo | 478a06db |
| QA.284, 285 (2) | Ligar avisos visuais / atualização automática | 0e35fe5c, b8eb670c |
| QA.102 | Erro de leitura de favoritos | d8497fad |
| QA.128 | Limitar uso do assistente técnico | 07f8e962 (`technical-assistant/index.ts:454-471`) |
| QA.129 | Notificação não "enviada" sem VAPID | b51dada6 |
| QA.133 | Fila reprocessa o que falhou | e953178c |
| QA.136 | Registro idempotente do relatório diário | cf455bcf |
| QA.166–169 (4) | Estado de erro em 12 telas | 08cc3a26, #474 |
| QA.294 | Estado de erro embalagem/logística | 328ca8fd, 0ac065ea |
| QA.178 | Espaçar consultas do monitoramento | #481 |
| QA.183 | Comprimir fotos antes de enviar | 00b65919 |
| QA.110, 271, 272 (3) | Estado vazio nas tabelas/listas | 06447961, #487 |
| QA.111, 273, 274 (3) | Botão dentro de link | 0b3c754d, 3621334f, dba5d125 |
| QA.109 | Dois estados de OS que nunca acontecem | 4e08aeab (removeu `buffer`/`packaging` da máquina de estados; ainda em `src/types/job.ts:3`) |
| QA.114 | Mapa de permissões por rota morto | 538af1a0 |
| QA.121 | Medição de dívida enganosa | 89281ffe |
| QA.208 | Rodar testes de função de servidor | `ci.yml:235-237` |
| QA.212 | Teste do serviço de embalagem | `packagingService.test.ts` (2cb1e1e4) |
| QA.248–251 (4) | Corrigir F-004/5/6, F-009, docs de operação, RUNBOOK proteção de dados | 29120e0b (#439) e `docs/pendencias/F-00{4,5,6,9}*.md` `revisado_em: 2026-12-02`; `RUNBOOK.md`/`RETENCAO-DE-LOGS.md`/`LGPD.md` com estado real |
| QA.252, 253, 254 (3) | Travar com teste auditoria de OS / exclusão com produção / lista do túnel | `src/test/auditTriggersMigrations.test.ts`, `src/test/jobDeleteTriggerSql.test.ts` (#469), `external-db-bridge` testes (a88f67f2, 3cd00cbd) |
| QN.7 | Backlog B-01 | `[x]` (#279) |
| PEND.1 | §0 conta E2E / §1 secrets E2E | runs de E2E existem; E2E fora do `needs` do gate (#473) |
| PEND.4g | Web Push sem criptografia | `_shared/webpushEncrypt.ts` + `send-push-notification/index.ts:155-159` `aes128gcm` |
| PEND.4h | JobQRCode↔QRScanner incompatíveis | `QRScanner.tsx:92-110` aceita URL `?j=` e JSON legado |
| PEND.4i | NotificationsList não marca `m-`/`p-` | `useNotifications.ts:147-170`; `s-` continua exigindo decisão de produto |
| PEND.4j | Aprovação TPM sem guarda atômica | RPC `approve_maintenance_record` (`useTPMApprovalMutations.ts:61,163`; existe em `functions/public`) |
| PEND.4k | `useMFA.unenroll` sem challenge | `useMFA.ts:131-134` |
| PEND.4m | KanbanBoard bypass do `jobsService` | `src/pages/KanbanBoard.tsx` sem `supabase`; #382 |
| PEND.4s | Tabelas ausentes (shifts, suppliers, archived_jobs) | `archived_jobs` existe (`tables.md:12`); `shifts`/`suppliers` sem referência em `src` |
| PL.2 | E2E sincronização offline | `tests/e2e/offline.spec.ts:5-39` usa `context.setOffline` |
| PL.6 | `GlobalErrorBoundary` trata falhas de infra | `src/components/error/GlobalErrorBoundary.tsx:54-78` |
| PL.7 | `SectionErrorBoundary` em `InventoryPage` | `src/pages/InventoryPage.tsx:156` |
| PL.8 | `ProtectedRoute`: bypass de admin antes de checagem assíncrona | `src/components/auth/ProtectedRoute.tsx:150-168` |
| PR.5 | PR #184 dependabot | `.github/dependabot.yml` existe |
| EA.5 | `ESTADO_ATUAL.md`: pre-commit/any/8 testes/lock | AT: lint 0, tsc 0, 1.222 testes, `npm ci` ok |

## 12. Obsoletos (alvo removido de propósito)

| ID | Item | Motivo |
|---|---|---|
| A.20.143 | A0495 tpm_execution_checklist fantasma | migration 20261001150000_drop_dead_tables_and_functions.sql:26 `DROP TABLE IF EXISTS public.tpm_execution_checklist`; ausente de tables.md Nada (a tabela foi removida de propósito) |
| A.8.34 | A0562 | gamification_settings dropada de propósito (migration 20261001150000_drop_dead_tables_and_functions.sql); sem tabela no snapshot nem uso em src - |
| A.13.65 | Tirar o segredo do Bitrix da query string (?token=) | Decisão registrada em bitrixWebhookAuth.ts:1-24 e commit 45a4195f: ?token= é o único canal que o webhook de saída do Bitrix permite; mitigação = teto por IP (A.13.16) + segredo rotacionável Nada |
| A.17.1 | Painel de Qualidade de Código com valores fixos | Painel removido de propósito (commit aecfd078; rota/menu fora de AppRoutes/sidebar; teste src/test/codeQualityPanel.test.ts) Nada |
| A.17.16 | A1022 anyUsageCount fixo | useCodeQualityMetrics.ts removido (aecfd078) Nada |
| A.17.17 | A1023 totalPages fixo | Idem Nada |
| A.17.18 | A1024 edgeFunctions fixo | Idem Nada |
| A.17.19 | A1025 lighthouseScore fixo | Idem Nada |
| A.17.20 | A1026 typeSafetyScore fixo | Idem Nada |
| A.17.21 | A1027 buildStatus fixo | Idem Nada |
| A.17.22 | A1028 TEST_FILES fixo | Idem Nada |
| A.17.23 | A1029 COMPONENT_METRICS fixo | Idem Nada |
| A.16.5 | Ligar searchLimiter/apiLimiter no front | cb2429be (#472) apagou GlobalSearch.tsx (único consumidor de apiLimiter); busca pública usa trackingLimiter (PublicTrackingPage.tsx:5,64); rateLimiter.ts:67-76 segue com 3 exports sem uso Opcional: apagar apiLimiter/searchLimiter/authLimiter mortos |
| A.18.55 | Stepper único: adotar src/components/ui/stepper.tsx | src/components/ui/stepper.tsx removido como código morto (4c66dcfb #367); NewJobPage.tsx:239 mantém nav "Etapas do cadastro" manual Nada a fazer; alvo (adotar stepper.tsx) deixou de existir |
| A.19.28 | A0928 badges de Web Vitals fixos | CodeQualityPerformanceTab.tsx removido (aecfd078, painel de Qualidade de Código removido) — |
| AT.67 | Manut: quebrar `bitrix24-sync` | arquivo com 1.337 linhas; Bitrix24 sai do ecossistema (decisão do dono 2026-11-28, memória do dono) — não refatorar Desativar, não dividir |
| AT.91 | Seg: bitrix24-sync segredo por query/`!==` | hoje `_shared/bitrixWebhookAuth.ts:36-62` usa `timingSafeEqual` (45a4195f/e3863452); Bitrix sai do ecossistema — |
| QA.017 | Destino do Bitrix24 | decisão do dono (2026-11-28, memória): Bitrix24 sai do ecossistema; ainda não registrada no repo Registrar e desativar integração |
| QA.064 | CRM atualiza campos do pedido, não só status | Bitrix sai do ecossistema (memória do dono) — |
| QA.126 | Importar todas as páginas de negócios do CRM | Bitrix sai — |
| PEND.2 | §2 Bitrix OAuth callback vs `verify_jwt` | Bitrix24 sai do ecossistema (decisão do dono, memória) Remover o item |
