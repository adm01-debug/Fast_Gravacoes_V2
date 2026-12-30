# Código órfão em `src/` — registro de 26/12/2026

Arquivos que nenhum caminho de import a partir de `src/main.tsx` alcança. Atualiza
[`2026-12-17-orfaos-em-src.md`](2026-12-17-orfaos-em-src.md). Commit-base: `a966fa24a`.

**Antes de resgatar arquivo de PR antiga ou de tag, confira se ele está nesta lista.** 19 dos 20
abaixo voltaram à `main` sem consumidor pelo resgate em lote `426628b0f` (#927, 17/12).

## Números

| Medida | Valor |
|---|---|
| Arquivos em `src/` | 1.772 |
| Produção (sem teste e sem `.d.ts`) | 1.131 |
| Alcançáveis a partir de `src/main.tsx` | 1.108 |
| Órfãos | 20 |
| A — feito para uso e nunca ligado | 1 |
| B — duplicata ou substituído | 11 |
| C — morto | 8 |
| D — intencional | 0 |

Método: grafo de imports com o alias `@/`, `import()` incluído. Reexport em `index.ts` só conta como uso
quando repassa um nome que alguém importa; import feito só por teste não conta. Cada item foi reconferido
por busca na `main` acima. Nada foi apagado.

## A — feito para uso e nunca ligado

| Arquivo (`src/`) | Evidência | Versão viva | Antes de remover |
|---|---|---|---|
| `hooks/useSaudeAssistente.ts` | useSaudeAssistente.ts:16 sem importador na main; a tela deriva o status só da rede (TechnicalAssistantPage.tsx:180,194,201) e ChatArea.tsx:284,287 fixa 'ELITE'/'System Online' | — | Não remover: a PR aberta #1199 importa o hook, altera este arquivo e traz useSaudeAssistente.test.ts; apagar gera conflito modify/delete e desfaz a ligação. Nenhum teste ou config da main exige o arquivo. |

Destino: **em PR aberta [#1199](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/1199)**, que está em
conflito com a `main` desde 25/12. O hook entrou sozinho pela #1224, sem a tela que o usa. Enquanto isso a
tela do assistente mostra o status a partir da rede do aparelho e selos fixos, não a saúde da IA.

## B — duplicata ou substituído

| Arquivo (`src/`) | Evidência | Versão viva | Antes de remover |
|---|---|---|---|
| `components/accessibility/AccessibleIconButton.tsx` | grep em a966fa24a: AccessibleIconButton/VisuallyHidden só no próprio arquivo (:9, :19); barrel accessibility/index.tsx não o exporta; IconButton vivo em ui/button.tsx:263. | src/components/ui/button.tsx:263 (export :364; uso em src/components/navigation/MobileQuickActions.tsx:6 e :144) | — |
| `components/accessibility/hooks.ts` | Sem import de './hooks' nem 'accessibility/hooks'; hooks.ts:6/:10/:36 sem uso (só comentário em AccessibilityProvider.tsx:47). Vivos: AccessibilityProvider.tsx:9 e :50/:70. | src/components/accessibility/AccessibilityProvider.tsx:9 (useLiveAnnounce) e :70 (useUsuarioDeTeclado, chamado em :50); useReducedMotion do framer-motion em src/components/ui/micro-interactions.tsx:7 e :18 | — |
| `components/alerts/AlertSummaryStats.tsx` | AlertSummaryStats só aparece no próprio arquivo (:4, :17). AlertStatsGrid tem as mesmas 10 props: import em AlertsDashboard.tsx:20, render em :173. | src/components/alerts/AlertStatsGrid.tsx (import src/pages/AlertsDashboard.tsx:20, render :173) | — |
| `components/operators/OperatorCardDetailed.tsx` | OperatorCardDetailed só no próprio arquivo (:12, :18). Vivo: OperatorProductivityCard.tsx:20 (mesmas props + teamAverage), usado em OperatorProductivityPage.tsx:223. | src/components/operators/OperatorProductivityCard.tsx:20 (import src/pages/OperatorProductivityPage.tsx:23, render :223) | — |
| `components/operators/OperatorStatCard.tsx` | OperatorStatCard só em :12 do próprio arquivo; diff -w com OperatorProductivityStatCard.tsx difere só no nome e na formatação; vivo usado em OperatorProductivityPage.tsx:142-145. | src/components/operators/OperatorProductivityStatCard.tsx (import src/pages/OperatorProductivityPage.tsx:22, render :142-145) | — |
| `components/settings/SettingsNotificationPreferences.tsx` | Sem consumidor (:27 é a única ocorrência em src). NotificationPreferencesPanel.tsx:19-27 usa o mesmo hook, cobre tudo e tem DND; montado em SettingsNotificationsTab.tsx:61. | src/components/settings/NotificationPreferencesPanel.tsx:19 (import SettingsNotificationsTab.tsx:11, render :61; aba em src/pages/SettingsPage.tsx:166) | Nenhum teste/config/script exige. Só o inventário gerado inventario/ia/*.json (componentes, hooks, grafo-arestas) ainda o lista. |
| `features/admin/types/audit.ts` | audit.ts:1: interface AuditEntry só é reexportada por types/index.ts:1, que ninguém importa (grep 'admin/types' e './types' em features/admin: 0). | src/lib/schemas/auditLog.ts:10 e :29 (AuditLogEntry), usado em src/features/admin/components/audit/AuditEntryCard.tsx:16 | Remover junto com types/index.ts: apagar só audit.ts quebra o tsc por causa de index.ts:1. |
| `features/admin/types/security.ts` | security.ts:1,10: SecurityEvent e BlockedIP só chegam ao barrel morto types/index.ts:2; nenhum import de admin/types no código. | src/features/admin/hooks/useRateLimitLogs.ts:25 (BlockedIP) e :51 (SecurityEvent), repassados por src/features/admin/index.ts:4 | Remover junto com types/index.ts: apagar só security.ts quebra o tsc por causa de index.ts:2. |
| `features/notifications/components/NotificationCard.tsx` | NotificationCard.tsx:37: único hit de 'NotificationCard' em código é a própria definição; o NotificationItem de NotificationsPage.tsx:45 é tipo local homônimo. | src/features/notifications/components/NotificationsList.tsx:70 (tipo :15, ícone :29), importada em src/pages/NotificationsPage.tsx:24 e renderizada em :245 | — |
| `features/production/services/maintenanceService.ts` | maintenanceService.ts:3 sem consumidor; useTPMData.ts:50,95,178 lê as mesmas 3 tabelas e chega à tela via useTPM.ts:24 | src/features/maintenance/hooks/useTPMData.ts:50 | — |
| `features/production/services/operatorsService.ts` | operatorsService.ts:3 sem consumidor; vivos: useOperators.ts:21,85, useOperatorGoals.ts:71, useOperatorRankings.ts:53. order('name') (:5) e order('rank') (:29) não existem no schema | src/features/production/hooks/useOperators.ts:21 | — |

## C — morto

| Arquivo (`src/`) | Evidência | Versão viva | Antes de remover |
|---|---|---|---|
| `components/auth/AuthSignupForm.tsx` | AuthSignupForm só no próprio arquivo (:9, :23); nenhum signUp em src; AuthPage.tsx:23 e :324 renderiza apenas AuthLoginForm (cadastro público removido em a2e8e88f3, #738). | — | — |
| `components/technical-assistant/BiometricSecurity.tsx` | BiometricSecurity.tsx:5,17-22: botão 'Escanear Impressão Digital' só chama onVerify, sem WebAuthn/backend. git grep do nome em código, testes e configs: 0 consumidores. | — | — |
| `contexts/PermissionsContext.tsx` | PermissionsContext.tsx:8,19: PermissionsProvider/usePermissionsContext sem consumidor (grep 0) e fora do AppProviders; só envolve useRolePermissions (:10). | src/features/auth/hooks/useRBAC.tsx:67; src/features/auth/hooks/useRolePermissions.ts:14 (usado em src/features/admin/components/security/PermissionManager.tsx:91) | Nada quebra (eslint.config.js:122 é glob). docs/agentes/arquitetura.md:55 ainda cita PermissionsProvider na árvore de providers; já está desatualizado e deve ser corrigido na mesma PR. |
| `features/admin/types/index.ts` | index.ts:1-2: só 'export * from ./audit' e './security'; nenhum import em src/scripts/configs, e src/features/admin/index.ts:1-13 não repassa ./types. | — | Nada quebra. Remover em bloco com types/audit.ts e types/security.ts. |
| `features/maintenance/hooks/index.ts` | index.ts:1-13: barrel sem importador (grep 'maintenance/hooks' só acha caminhos diretos; nenhum './hooks' ou '../hooks' aponta para ele). Não exporta useTPM. | src/features/maintenance/hooks/useTPM.ts:11 (hook usado pelos componentes, importado por caminho direto) | — |
| `hooks/useClickOutside.ts` | useClickOutside.ts:6: só o teste (useClickOutside.test.tsx:3) e o barrel morto hooks/utils/index.ts:4 referenciam | — | Remover junto src/hooks/useClickOutside.test.tsx (importa o hook, :3) e a linha 4 de src/hooks/utils/index.ts, senão teste e typecheck quebram. |
| `hooks/utils/index.ts` | index.ts:1-6 só reexporta; zero imports de '@/hooks/utils' ou '.../utils/index' em src, scripts, tests e configs | — | — |
| `lib/index.ts` | lib/index.ts:7-24 barrel; a única ocorrência de '@/lib' é o próprio comentário (:3). Os 8 módulos reexportados têm consumidor direto em produção | — | — |

Os arquivos de B e C ficam no lugar até alguém decidir removê-los em
PR própria. `docs/agentes/arquitetura.md:55` ainda cita `PermissionsProvider`, que não está montado:
corrigir na mesma PR que remover o contexto.

## Ligado desde a rodada anterior

`features/jobs/hooks/usePaginatedJobs.ts` — fila `/pending` paginada no servidor
([#751](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/751), `PendingQueue.tsx`).
Saíram também da lista `components/ui/toaster.tsx` (#1227), `features/admin/services/integrationsService.ts`
(#1177) e `features/jobs/types/lot.schema.ts`, hoje usado em `TraceabilityPage.tsx:37,191`.

## Pendência ligada à fila

Os cartões de resumo de `/pending` contam sobre a lista carregada, limitada a 1.000 pedidos não finalizados
ou criados nos últimos 30 dias (`jobsService.ts:228,237`). A tabela conta no banco. Os dois números podem
divergir com busca ativa (Fuse nos cartões, `ilike` na tabela) e acima do teto, e a tela de pendências não
mostra o aviso de corte que o Kanban mostra (`KanbanBoard.tsx:532`). Calcular os cartões no banco corrige
os números, mas não reduz o download: a mesma lista é carregada em toda tela logada (menu e alertas).
Espera a [#1257](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/1257), que altera o mesmo arquivo.
