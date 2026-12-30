# Contexto do projeto para agentes de IA

GERADO AUTOMATICAMENTE por scripts/ai-context/gerar.mjs — não editar à mão; será sobrescrito.
Publicado em `docs/contexto/codigo/` na branch `contexto` (gerada, nunca abra PR dela) a cada push em `main` e a cada 10 minutos pelo workflow `contexto.yml`; índice único das três fontes em `docs/contexto/00-INDEX.md`. Gere local com `node scripts/ai-context/gerar.mjs`. Commit-base: `9ea426f484c0bf903b9e478ce419ff81d28dbcd9` (2026-12-12T13:47:57Z).

## Como usar (leia antes de planejar ou executar qualquer tarefa)
1. **Tela/rota/menu** → `rotas.json` (url/vista/menu → arquivo → hooks → tabelas → edges, transitivo por import estático; `diretos` = só a tela e seus imports de 1º nível; `rotas_http_backend` para APIs) e `modulos.json` (módulo inteiro + dependências entre módulos).
2. **Hook/serviço/lógica** → `hooks.json`, `logica.json` (quem usa, o que toca, se tem teste).
3. **Edge function / serverless** → `edge-functions.json` (verify_jwt, tabelas, env, quem chama, órfãs).
4. **Banco** → `banco.json` (colunas, RLS, policies, índices, FKs, triggers, cron jobs, buckets, drift migration×types, uso no código) — visão do código; para o banco vivo use o MCP.
5. **Antes de criar arquivo** → `convencoes.json` (onde ficam as coisas, nomenclatura, alias), `componentes.json` (nomes duplicados, órfãos), `grafo.json` (hubs, ciclos de import) e `grafo-graphify.json` (grafo por AST: comunidades, símbolos mais chamados, comunidade de cada arquivo).
6. **CI/scripts/deploy/env/integrações/permissões/flags** → `ferramentas.json` e `scripts.json`.
7. **Antes de abrir PR** → `testes.json` (o que tem e não tem teste, onde os testes ficam), `baseline.json` (alertas, TODOs, hotspots, últimos commits).
Os JSONs são grandes: filtre com `grep`/`jq` pelo caminho/arquivo/tabela da sua tarefa; não carregue tudo.

## Stack
- linguagens: TypeScript (1723), SQL (441), Markdown (127), JavaScript (77), JSON (50), YAML (16), Python (13), HTML (7)
- linguagem_principal: TypeScript
- framework: React
- backend_http: n/d
- bundler: Vite
- roteador: react-router
- banco: Supabase
- testes: vitest, playwright
- ui: tailwind, radix/shadcn
- estado: react-query, zustand
- gerenciador_pacotes: npm
- node: n/d
- python: n/d
- deploy: vercel
- monorepo: n/d
- pastas_fonte: src

## Números
| item | qtd |
|---|---|
| arquivos_total | 2497 |
| arquivos_codigo | 1809 |
| linhas_codigo | 282265 |
| rotas | 58 |
| rotas_http_backend | 0 |
| vistas_por_id | 0 |
| itens_menu | 79 |
| modulos | 78 |
| componentes | 693 |
| hooks | 253 |
| edge_functions | 37 |
| tabelas | 143 |
| migrations | 434 |
| cron_jobs | 14 |
| testes | 582 |
| workflows | 13 |
| scripts | 53 |
| docs_md | 127 |

## Onde ficam as coisas
- telas: src/pages (56)
- componentes: src/components (443), src/features (174), src/pages (57)
- hooks: src/features (140), src/hooks (83), src/components (14)
- servicos_logica: src/lib (71), scripts/graphify (5), src/integrations (3)
- testes: co-localizado (*.test) (539), outro (23), tests/ (20)
- edge_functions: supabase/functions
- migrations: supabase/migrations
- scripts: scripts/ci (13), scripts/graphify (5), scripts/inventario (5)
- docs: docs (12), (raiz) (10), .github (1)
- nomenclatura: {"componentes":"PascalCase (92%)","hooks":"use + PascalCase","servicos":"camelCase (98%)","edge_functions":"kebab-case (100%)","tabelas":"snake_case (95%)"}
- instruções para agentes no repo: AGENTS.md, CLAUDE.md

## Módulos (menu → domínio)
| módulo | itens de menu | telas/rotas | arquivos | hooks locais | edges | tabelas |
|---|---|---|---|---|---|---|
| components/abc | 0 | 0 | 8 | 13 | 0 | 8 |
| components/accessibility | 0 | 0 | 5 | 5 | 0 | 0 |
| components/alerts | 0 | 0 | 5 | 12 | 1 | 6 |
| components/auth | 0 | 0 | 6 | 8 | 0 | 3 |
| components/calendar | 0 | 0 | 18 | 23 | 1 | 10 |
| components/dashboard | 0 | 0 | 33 | 95 | 6 | 69 |
| components/design-system | 0 | 0 | 71 | 38 | 2 | 17 |
| components/documents | 0 | 0 | 6 | 12 | 0 | 12 |
| components/error | 0 | 0 | 5 | 1 | 0 | 1 |
| components/integrations | 0 | 0 | 6 | 6 | 2 | 6 |
| components/jobs | 0 | 0 | 12 | 54 | 2 | 37 |
| components/kanban | 0 | 0 | 6 | 24 | 2 | 16 |
| components/knowledge | 0 | 0 | 23 | 23 | 1 | 20 |
| components/layout | 0 | 0 | 12 | 65 | 3 | 27 |
| components/machines | 0 | 0 | 14 | 29 | 4 | 26 |
| components/ml | 0 | 0 | 5 | 9 | 1 | 5 |
| components/navigation | 0 | 0 | 21 | 46 | 3 | 21 |
| components/offline | 0 | 0 | 5 | 3 | 0 | 5 |
| components/operator | 0 | 0 | 8 | 6 | 1 | 9 |
| components/operators | 0 | 0 | 29 | 24 | 3 | 20 |
| components/planning | 0 | 0 | 7 | 23 | 1 | 14 |
| components/qrcode | 0 | 0 | 11 | 13 | 0 | 9 |
| components/settings | 0 | 0 | 22 | 54 | 7 | 25 |
| components/shift | 0 | 0 | 10 | 24 | 1 | 18 |
| components/technical-assistant | 0 | 0 | 12 | 18 | 1 | 10 |
| components/traceability | 0 | 0 | 13 | 22 | 2 | 12 |
| components/ui | 0 | 0 | 55 | 10 | 0 | 1 |
| contexts | 0 | 0 | 14 | 36 | 1 | 11 |
| features/admin | 0 | 0 | 75 | 76 | 4 | 50 |
| features/analytics | 0 | 0 | 79 | 63 | 3 | 42 |
| features/auth | 0 | 0 | 14 | 23 | 3 | 9 |
| features/inventory | 0 | 0 | 13 | 15 | 1 | 10 |
| features/jobs | 0 | 0 | 36 | 39 | 3 | 20 |
| features/maintenance | 0 | 0 | 56 | 32 | 4 | 37 |
| features/notifications | 0 | 0 | 31 | 47 | 7 | 25 |
| features/packaging | 0 | 0 | 41 | 27 | 1 | 20 |
| features/production | 0 | 0 | 30 | 33 | 1 | 26 |
| hooks | 0 | 0 | 65 | 87 | 3 | 44 |
| hooks/abc | 0 | 0 | 7 | 8 | 0 | 7 |
| hooks/shift-handover | 0 | 0 | 5 | 10 | 0 | 7 |
| hooks/technical-sheets | 0 | 0 | 10 | 3 | 0 | 12 |
| lib | 0 | 0 | 67 | 14 | 3 | 22 |
| pages | 74 | 56 | 57 | 294 | 21 | 130 |

## Rotas (url → arquivo)
- `/` [tela] → src/pages/Index.tsx (protegida)
- `/*` [tela] → src/pages/NotFound.tsx
- `/abc` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/abc-costing` [tela] → src/pages/ABCCostingDashboard.tsx (protegida)
- `/admin/monitoring` [tela] → src/pages/SystemMonitoringPage.tsx (protegida)
- `/admin/telemetria` [tela] → src/pages/AdminTelemetriaPage.tsx (protegida)
- `/alerts` [tela] → src/pages/AlertsDashboard.tsx (protegida)
- `/archived-jobs` [tela] → src/pages/ArchivedJobsPage.tsx (protegida)
- `/assistant` [tela] → src/pages/TechnicalAssistantPage.tsx (protegida)
- `/audit` [tela] → src/pages/AuditTrailPage.tsx (protegida)
- `/auth` [tela] → src/pages/AuthPage.tsx
- `/bi` [tela] → src/pages/BIDashboard.tsx (protegida)
- `/calendar/daily` [tela] → src/pages/DailyCalendar.tsx (protegida)
- `/calendar/monthly` [tela] → src/pages/MonthlyCalendar.tsx (protegida)
- `/calendar/weekly` [tela] → src/pages/WeeklyCalendar.tsx (protegida)
- `/design-system` [tela] → src/pages/DesignSystemPage.tsx (protegida)
- `/digital-twin` [tela] → src/pages/DigitalTwin.tsx (protegida)
- `/documents` [tela] → src/pages/DocumentsPage.tsx (protegida)
- `/efficiency` [tela] → src/pages/EfficiencyDashboard.tsx (protegida)
- `/energy` [tela] → src/pages/EnergyDashboard.tsx (protegida)
- `/executive` [tela] → src/pages/ExecutiveDashboard.tsx (protegida)
- `/gamification` [tela] → src/pages/GamificationPage.tsx (protegida)
- `/install` [tela] → src/pages/InstallAppPage.tsx
- `/integrations/bitrix24` [tela] → src/pages/Bitrix24ConfigPage.tsx (protegida)
- `/inventory` [tela] → src/pages/InventoryPage.tsx (protegida)
- `/kanban` [tela] → src/pages/KanbanBoard.tsx (protegida)
- `/kiosk` [tela] → src/pages/KioskPage.tsx (protegida)
- `/knowledge` [tela] → src/pages/TechnicalKnowledgeBase.tsx (protegida)
- `/kpis` [tela] → src/pages/KPIDashboard.tsx (protegida)
- `/logistics` [tela] → src/pages/LogisticsPage.tsx (protegida)
- `/machines` [tela] → src/pages/MachinesPage.tsx (protegida)
- `/machines/compare` [tela] → src/pages/MachineComparisonPage.tsx (protegida)
- `/manutencao-autonoma` [tela] → src/pages/ManutencaoAutonomaPage.tsx (protegida)
- `/master-api` [tela] → src/pages/MasterAPIPage.tsx (protegida)
- `/mfa-enrollment` [tela] → src/pages/MfaEnrollmentPage.tsx (protegida)
- `/ml-predictions` [tela] → src/pages/MLPredictionsDashboard.tsx (protegida)
- `/notifications` [tela] → src/pages/NotificationsPage.tsx (protegida)
- `/oee` [tela] → src/pages/OEEDashboard.tsx (protegida)
- `/operator` [tela] → src/pages/OperatorView.tsx (protegida)
- `/operator-history` [tela] → src/pages/OperatorHistoryPage.tsx (protegida)
- `/operator-productivity` [tela] → src/pages/OperatorProductivityPage.tsx (protegida)
- `/operators` [tela] → src/pages/OperatorsPage.tsx (protegida)
- `/operators/productivity` [redirect] → **ARQUIVO NÃO RESOLVIDO**
- `/packaging` [tela] → src/pages/PackagingDashboard.tsx (protegida)
- `/packaging/kiosk` [tela] → src/pages/PackagingKioskPage.tsx (protegida)
- `/pending` [tela] → src/pages/PendingQueue.tsx (protegida)
- `/report-builder` [tela] → src/pages/ReportBuilderPage.tsx (protegida)
- `/reset-password` [tela] → src/pages/ResetPasswordPage.tsx
- `/scanner` [tela] → src/pages/QRScannerPage.tsx (protegida)
- `/security` [tela] → src/pages/SecurityDashboard.tsx (protegida)
- `/settings` [tela] → src/pages/SettingsPage.tsx (protegida)
- `/shift-handover` [tela] → src/pages/ShiftHandoverPage.tsx (protegida)
- `/simulation` [tela] → src/pages/SimulationDashboard.tsx (protegida)
- `/spc` [tela] → src/pages/SPCDashboard.tsx (protegida)
- `/status` [tela] → src/pages/SystemStatusPage.tsx (protegida)
- `/tpm` [tela] → src/pages/TPMDashboard.tsx (protegida)
- `/traceability` [tela] → src/pages/TraceabilityPage.tsx (protegida)
- `/track` [tela] → src/pages/PublicTrackingPage.tsx

## Rotas HTTP de backend
- (nenhum)

## Vistas por id (menu/ViewRouter → arquivo)
- (nenhum)

## Edge functions
- `approve-password-reset` — tabelas: password_reset_requests, profiles; chamada por 1 arquivo(s) do front
- `auth-hooks-password-verification` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front
- `auto-promote-jobs` — tabelas: business_config, jobs, push_notifications, techniques, user_roles; chamada por 1 arquivo(s) do front, por SQL/cron
- `backup-scheduler` — tabelas: backup_logs, backups; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `bitrix24-sync` (verify_jwt=false) — tabelas: bitrix24_field_mappings, bitrix24_oauth_states, bitrix24_oauth_tokens, bitrix24_sync_history, jobs, user_roles; chamada por 5 arquivo(s) do front
- `calculate-inventory-intelligence` — tabelas: inventory_items, inventory_movements, user_roles; chamada por 1 arquivo(s) do front
- `calculate-rankings` — tabelas: jobs, operator_achievements, operator_machines, operator_rankings; chamada por 1 arquivo(s) do front
- `check-login-lockout` — tabelas: blocked_ips, geo_blocking_rules, geo_blocking_settings, ip_allowlist, login_audit, login_lockouts, security_events; chamada por 1 arquivo(s) do front
- `cleanup-security-logs` — tabelas: blocked_ips, login_audit, rate_limit_logs, security_events; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `create-operator` — tabelas: profiles; chamada por 2 arquivo(s) do front
- `cron-alert-email` — tabelas: cron_health_history, push_notifications, user_notification_settings, user_roles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `cron-cleanup` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `csp-report` (verify_jwt=false) — tabelas: -; chamada por 0 arquivo(s) do front
- `daily-maintenance-summary` — tabelas: daily_summaries, machine_predictions, maintenance_schedules; chamada por 1 arquivo(s) do front
- `erp-api` — tabelas: archived_jobs, cadastros_espelho, erp_api_keys, jobs, machines, production_lots, profiles, spc_alerts, user_roles; chamada por 1 arquivo(s) do front
- `excel-export` — tabelas: -; chamada por 1 arquivo(s) do front
- `external-db-bridge` — tabelas: query_telemetry; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `health-check` — tabelas: profiles, tpm_notification_queue; chamada por 1 arquivo(s) do front
- `health-monitor` — tabelas: edge_health_history, security_events; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `image-optimizer` — tabelas: -; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `metrics-collector` — tabelas: jobs, machines, system_metrics, user_roles; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `ml-predictions` — tabelas: jobs, machine_predictions, machines, maintenance_records, maintenance_schedules, prediction_history; chamada por 2 arquivo(s) do front
- `new-device-alert` — tabelas: new_device_alerts, user_devices; chamada por 1 arquivo(s) do front
- `pdf-generator` — tabelas: -; chamada por 1 arquivo(s) do front
- `query-telemetry` — tabelas: query_telemetry; chamada por 1 arquivo(s) do front
- `security-alert` — tabelas: security_events; chamada por 3 arquivo(s) do front
- `send-email-report` — tabelas: daily_summaries, jobs, user_roles; chamada por 1 arquivo(s) do front
- `send-loss-risk-alert` — tabelas: maintenance_records, user_notification_settings; chamada por 0 arquivo(s) do front, por SQL/cron
- `send-push-notification` — tabelas: push_notifications, push_subscriptions, user_roles; chamada por 2 arquivo(s) do front
- `send-tpm-email` — tabelas: machines, tpm_notification_templates_published, user_notification_settings; chamada por 0 arquivo(s) do front, por SQL/cron
- `technical-assistant` — tabelas: -; chamada por 2 arquivo(s) do front
- `tpm-notification-test` — tabelas: user_notification_settings; chamada por 2 arquivo(s) do front
- `tpm-notifications` — tabelas: business_config, maintenance_records, maintenance_schedules, tpm_notification_logs, tpm_notification_queue, tpm_notification_templates_published, user_notification_settings; chamada por 0 arquivo(s) do front
- `update-operator` — tabelas: profiles, user_roles; chamada por 1 arquivo(s) do front
- `validate-login-ip` — tabelas: ip_allowlist, login_audit; chamada por 0 arquivo(s) do front — **ÓRFÃ**
- `webhook-dispatch` — tabelas: webhook_deliveries, webhook_endpoints; chamada por 1 arquivo(s) do front
- `webhook-handler` — tabelas: bitrix24_sync_history, webhook_logs; chamada por 1 arquivo(s) do front

## Cron jobs (pg_cron / vercel)
- `archive-finished-jobs-daily` 7 4 * * * (20261128130000_f038_arquivar_os_concluida.sql)
- `auto-promote-jobs-fallback` */5 * * * * → edge auto-promote-jobs (20260512110942_cb61b4fe-9a86-40b9-9d12-24764f730f0e.sql)
- `auto-reassign-packaging-30min` */5 * * * * (20261108000001_business_rules_ddl.sql)
- `backup-retention-weekly` 45 6 * * 0 (20261207160000_g17_backup_de_verdade.sql)
- `backup-scheduler-daily` 30 6 * * * (20261203270000_f116_agendar_backup.sql)
- `cron-cleanup-daily` 50 6 * * * (20261205125000_f063_agendar_cron_cleanup.sql)
- `dispatch-pending-push-every-minute` * * * * * (20261209164000_g18_despacha_push_pendente.sql)
- `manutencao-poda-leituras-simuladas` 15 4 * * * (20261207290000_g21_leituras_de_telemetria.sql)
- `operator-achievements-daily` 45 2 * * * (20261207250000_a815_cron_das_conquistas.sql)
- `purge-old-logs-daily` 15 3 * * * (20261002130000_csp_reports_retention.sql)
- `refresh-machine-health-metrics` 10 4 * * * (20261129110000_refresh_machine_health_metrics.sql)
- `rollup-cron-p95-daily` 20 * * * * (20260726161334_0dc2a73a-2f32-4855-acb2-6ce7fc124ee7.sql)
- `tpm-maintenance-notifications-daily` 5 8 * * * (20261204090000_f132_alimenta_fila_tpm.sql)
- `tpm-notifications-every-hour` 5 * * * * (20261207120000_g13_agenda_a_notificacao_tpm.sql)

## Integrações externas
- SDKs: Resend, Sentry, Supabase, i18next, react-query, zod
- hosts mais citados: api.resend.com, ai.gateway.lovable.dev, exemplo.com, api.ipify.org, api.pwnedpasswords.com, api.supabase.com, fast-gravacoes-v2.vercel.app, ipapi.co, ipwho.is, local.invalid, production-photos.invalid, storage.invalid
- webhooks recebidos: auth-hooks-password-verification, bitrix24-sync, csp-report
- env de integração (só nomes): AUTH_HOOK_SECRET, BITRIX24_ACCESS_TOKEN, BITRIX24_CLIENT_ID, BITRIX24_CLIENT_SECRET, BITRIX24_REFRESH_TOKEN, BITRIX24_WEBHOOK_SECRET, BITRIX24_WEBHOOK_TOKEN, BITRIX24_WEBHOOK_URL, CRON_API_KEY, CRON_SECRET, LOVABLE_API_KEY, RESEND_API_KEY, SECRET, SENTRY_DSN, SUPABASE_ACCESS_TOKEN, VITE_ALERT_WEBHOOK_URL, VITE_SENTRY_DSN, WEBHOOK_API_KEY

## Permissões / papéis
- papéis no código: coordinator (27), manager (11), admin (10), operator (8), user (7), assistant (5), system (2), owner (1), spectator (1), string (1)
- enums de papel: app_role: coordinator|operator|manager|admin
- guards: src/components/auth/ProtectedRoute.tsx, src/contexts/DirtyFormContext.tsx · rotas protegidas: 51 · públicas: /*, /auth, /install, /reset-password, /track
- feature flags: nenhuma

## Alertas (baseline.json → alertas)
- rotas_sem_arquivo: 0
- rotas_nao_interpretadas: 1 — ex.: src/routes/AppRoutes.tsx: 1 de 59 rota(s) não interpretada(s) — ex.: path={ROUTE_PATHS.newJob}
- componentes_ambiguos: 0
- menu_sem_destino: 4 — ex.: Estoque indisponível -> aviso-estoque, Novo Job -> new-job, Ordens e máquinas indisponíveis -> aviso-producao
- edges_orfas: 9 — ex.: backup-scheduler, cleanup-security-logs, cron-alert-email
- edges_chamadas_sem_pasta: 0
- tabelas_sem_rls: 0
- tabelas_usadas_sem_definicao: 1 — ex.: backups
- tabelas_so_no_types: 0
- tabelas_com_drift_migration_vs_types: 14 — ex.: archived_jobs, backup_logs, business_config
- rpcs_sem_definicao: 1 — ex.: verify_audit_chain
- componentes_orfaos: 12 — ex.: src/components/alerts/AlertSummaryStats.tsx, src/components/auth/AuthSignupForm.tsx, src/components/operators/OperatorCardDetailed.tsx
- componentes_com_nome_duplicado: 6 — ex.: AccessibleIconButton, AdjustmentParameters, DashboardSkeleton
- scripts_orfaos: 0
- env_usadas_nao_declaradas: 9 — ex.: CRON_SECRET, DEV, NODE_ENV
- ciclos_de_import: 7
- possiveis_segredos_no_codigo: 0

## Grafo de código (graphify)
- 12273 nós · 44153 arestas · 610 comunidades · grafo do commit `9ea426f4`
- comunidades maiores: Card (384), vitest (378), button.tsx (360), @tanstack/react-query (256), Skeleton (233), Button (209), errorHandling.ts (198), CardContent (191), public (160), react (145), 20260619153319_86ec4a52-99e8-4ebd-827e-e0b4f6403846.sql (139), jobsService.ts (120)
- símbolos mais chamados: Card (src/components/ui/card.tsx), Button (src/components/ui/button.tsx), CardContent (src/components/ui/card.tsx), cn() (src/lib/utils.ts), Badge (src/components/ui/badge.tsx), CardHeader (src/components/ui/card.tsx), CardTitle (src/components/ui/card.tsx), CardDescription (src/components/ui/card.tsx), Input (src/components/ui/input.tsx), Label (src/components/ui/label.tsx), SelectContent (src/components/ui/select.tsx), SelectItem (src/components/ui/select.tsx)
- consulta local: `graphify query "<pergunta>"`, `graphify path "<A>" "<B>"`, `graphify explain "<X>"`

## Hotspots (arquivos mais alterados, 90 dias)
- docs/qa/05-PROGRESSO.md (63)
- package.json (19)
- package-lock.json (17)
- deno.lock (14)
- supabase/functions/erp-api/index.ts (12)
- src/components/operator/ProductionRegistrationModal.tsx (11)
- src/components/jobs/JobDetailsModal.tsx (10)
- src/integrations/supabase/types.ts (10)
- src/pages/DigitalTwin.tsx (10)
- .github/workflows/ci.yml (9)
- src/features/jobs/hooks/useJobs.ts (9)
- src/features/jobs/services/jobsService.ts (9)
- supabase/config.toml (9)
- supabase/functions/auto-promote-jobs/index.ts (9)
- supabase/functions/bitrix24-sync/index.ts (9)

## Workflows
- `automation-local.yml` — Automação local (pull_request, workflow_dispatch)
- `branch-hygiene-audit.yml` — Branch Hygiene Audit (schedule, workflow_dispatch; cron 56 7 * * 1)
- `ci.yml` — CI — Quality Gates (pull_request, push, workflow_dispatch)
- `contexto.yml` — Contexto para agentes de IA (30 min) (push, schedule, workflow_dispatch; cron 3,33 * * * *)
- `db-admin.yml` — DB Admin (workflow_dispatch)
- `db-backup.yml` — DB Backup (schedule, workflow_dispatch; cron 17 5 * * *)
- `dependency-review.yml` — Dependency Review (pull_request)
- `deploy.yml` — Deploy (push, workflow_dispatch)
- `graphify.yml` — Architecture graph (pull_request, workflow_dispatch)
- `inventario-estado-semanal.yml` — Inventário do estado real (semanal) (schedule, workflow_dispatch; cron 27 10 * * 1)
- `migration-repair.yml` — Migration repair (workflow_dispatch)
- `settings-guard.yml` — Settings Guard (schedule, workflow_dispatch; cron 15 7 * * *)
- `visual-baselines.yml` — Visual Baselines Generator (workflow_dispatch)

## Scripts npm
- `maintenance:doctor`: `sh scripts/maintenance/run.sh doctor --root .`
- `maintenance:check`: `sh scripts/maintenance/run.sh check --root . --ref origin/main`
- `maintenance:heal`: `sh scripts/maintenance/run.sh heal --root . --ref origin/main`
- `test:maintenance`: `node --test scripts/maintenance/maintenance.unit.mjs`
- `prepare`: `husky`
- `dev`: `vite`
- `build`: `vite build && node scripts/ci/inject-sw-version.mjs`
- `build:dev`: `vite build --mode development`
- `lint`: `eslint .`
- `preview`: `vite preview`
- `test`: `vitest run`
- `test:watch`: `vitest`
- `test:coverage`: `vitest run --coverage`
- `quality:any`: `node scripts/check-any-baseline.mjs`
- `quality:navigation`: `node scripts/check-navigation.mjs`
- `quality:any:update`: `node scripts/check-any-baseline.mjs --update`
- `quality:auth-reset`: `node scripts/ci/check-auth-reset-config.mjs`
- `quality:realtime`: `node scripts/ci/check-realtime-publication.mjs`
- `quality:npm-pins`: `node scripts/ci/check-npm-pins.mjs`
- `ci:tracker`: `node scripts/ci/check-tracker.mjs`
- `typecheck`: `tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.node.json`
- `quality:unused`: `node scripts/check-unused-baseline.mjs`
- `quality:unused:update`: `node scripts/check-unused-baseline.mjs --update`
- `quality:gate`: `npm run lint && npm run typecheck && npm run quality:any && npm run quality:unused && npm run test && npm run test:scripts`
- `test:scripts`: `node --test scripts/*.test.mjs scripts/ci/*.test.mjs`
- `audit:pdf`: `echo 'AUDITORIA_ENTERPRISE_2026.md not found' && exit 0`
- `test:e2e`: `playwright test`
- `bundle:report`: `node scripts/bundle-report.mjs`
- `bundle:diff`: `node scripts/bundle-diff.mjs`
- `graph:install`: `node scripts/graphify.mjs install`
- `graph:doctor`: `node scripts/graphify.mjs doctor`
- `graph:detect`: `node scripts/graphify.mjs detect`
- `graph:build`: `node scripts/graphify.mjs build`
- `graph:check`: `node scripts/graphify.mjs check`
- `graph:query`: `node scripts/graphify.mjs query`
- `graph:path`: `node scripts/graphify.mjs path`
- `graph:explain`: `node scripts/graphify.mjs explain`
- `graph:affected`: `node scripts/graphify.mjs affected`
- `graph:html`: `node scripts/graphify.mjs html`
- `graph:audit`: `node scripts/graphify.mjs audit`
- `graph:ratchet`: `node scripts/graphify.mjs ratchet`
- `graph:diff`: `node scripts/graphify.mjs diff`
- `graph:benchmark`: `node scripts/graphify.mjs benchmark`
- `graph:test`: `node scripts/graphify.mjs test`
- `ci`: `npm run quality:any && npm run build && npm run test:e2e`
- `inventario:rotas`: `node scripts/inventario/gerar-rotas.mjs`
- `inventario:edges`: `node scripts/inventario/gerar-repo.mjs`
- `inventario:banco`: `node scripts/inventario/gerar-banco.mjs`
- `inventario:test`: `node --test 'scripts/inventario/*.unit.mjs'`
- `settings:guard`: `node scripts/ci/github-settings-guard.mjs`
- `ci:docs`: `node scripts/ci/render-workflow-docs.mjs`
- `ci:docs:check`: `node scripts/ci/render-workflow-docs.mjs --check`
- `ci:test`: `node --test 'scripts/ci/*.unit.mjs'`
- `autofix`: `node scripts/autofix/run.mjs`
- `autofix:apply`: `node scripts/autofix/run.mjs --apply`
- `autofix:test`: `node --test scripts/autofix.test.mjs`
- `audit`: `node scripts/audit/run.mjs`
- `automation:doctor`: `node scripts/automation.mjs doctor`
- `automation:test`: `node scripts/automation.mjs test`
- `automation:check`: `node scripts/automation.mjs check --ref HEAD`
- `automation:heal`: `node scripts/automation.mjs heal --ref origin/main`
- `automation:nightly`: `node scripts/automation.mjs nightly --ref origin/main`
- `automation:graph`: `node scripts/automation.mjs graph`
- `automation:status`: `node scripts/automation.mjs graph status`
- `automation:install-hooks`: `node scripts/automation.mjs install-hooks`
- `automation:uninstall-hooks`: `node scripts/automation.mjs uninstall-hooks`

## Documentos (raiz e docs/)
- `.github/PULL_REQUEST_TEMPLATE.md` (18 linhas)
- `AGENTS.md` — AGENTS.md — Fast Gravações V2 (156 linhas)
- `ANALISE_TECNICA_SISTEMA.md` — Relatório de Análise Técnica — FAST GRAVAÇÕES ES v2 (837 linhas)
- `AUDITORIA_CORRECOES_2026-05-29.md` — Auditoria Técnica — Correções Aplicadas (159 linhas)
- `AUDITORIA_EXAUSTIVA_2026-07-18.md` — Auditoria Exaustiva & Remediação — FAST GRAVAÇÕES ES v2 (178 linhas)
- `CLAUDE.md` (2 linhas)
- `CODE_REVIEW_FINDINGS.md` — Code Review — fast-grava-es-v2 (53 linhas)
- `ESTADO_ATUAL.md` — ESTADO ATUAL — FAST GRAVAÇÕES ES v2 (456 linhas)
- `PENDENCIAS.md` — PENDENCIAS — itens que dependem de ação manual do Joaquim (69 linhas)
- `README.md` — FAST Gravações - Sistema de Gestão Industrial (53 linhas)
- `RELATORIO_CI.md` — RELATORIO_CI — Inventário e correção dos workflows (2026-10-28) (87 linhas)
- `docs/ARCHITECTURE.md` — Guia de Arquitetura e Documentação Técnica (269 linhas)
- `docs/AUTOMACAO_LOCAL.md` — Automação local — Fast_Gravacoes_V2 (107 linhas)
- `docs/ECOSSISTEMA-PROMO.md` — Ecossistema Promo Brindes — papel de cada sistema e os handoffs entre eles (186 linhas)
- `docs/QA_AUDIT_2026-06-14.md` — QA Audit — FAST GRAVAÇÕES ES v2 (142 linhas)
- `docs/QA_SIMULACAO_CENARIOS_2026-06-14.md` — Simulação de Cenários & Hardening — FAST GRAVAÇÕES ES v2 (134 linhas)
- `docs/plano-190-etapas-261122.md` — Plano de melhorias e correções em 190 etapas — Fast Gravações V2 (1314 linhas)
- `docs/plano-50-etapas-260924.md` — Plano de correções e melhorias em 50 etapas — FAST GRAVAÇÕES ES v2 (763 linhas)
- `docs/plano-50-etapas-consolidacao.md` — Plano de consolidação em 50 etapas — FAST GRAVAÇÕES ES v2 (819 linhas)
- `docs/plano-graphify-50-etapas.md` — Plano de implementação Graphify — 50 etapas (647 linhas)
- `docs/plano-mestre-10-10.md` — Plano mestre de auditoria e evolução — FAST GRAVAÇÕES V2 rumo ao 10/10 (831 linhas)
- `docs/plano-ux-navegacao-200-etapas-261122.md` — Plano de UX de Navegação e Transição entre Telas — 200 Etapas (1760 linhas)
- `docs/prod-readiness.md` (189 linhas)
- subpastas de docs/: docs/estado (30), docs/pendencias (18), docs/agentes (9), docs/adr (6), docs/qa (6), docs/contexto (3), docs/operacoes (3), docs/graphify (2), docs/auditorias (1), docs/ci (1), docs/post-mortems (1)


## Últimos commits
- 2026-12-12 `9ea426f` infra: deploy roda lint, tipos e baselines antes de publicar na main (#721)
- 2026-12-12 `6d13352` fix(migrations): cadeia aplicavel em banco limpo e colunas que faltavam (#693)
- 2026-12-12 `e98b24d` refactor: leitores dos turnos passam pelo hook unico useShiftSchedule (#723)
- 2026-12-12 `c18ec6d` docs: marca como feito o item dos segredos do Supabase e aponta o reagendamento seguro do cron (#722)
- 2026-12-12 `ef6b34a` feat: simulador de OEE calcula cenario real (fim do multiplicador 1,12) (#720)
- 2026-12-12 `1ae97a5` docs: marca as auditorias de 2026-12-05 como historico e reverifica os 25 achados graves (#719)
- 2026-12-12 `d3fa819` docs: corrige duas afirmacoes obsoletas (image-optimizer implementado e npm ci com a flag do CI) (#718)
- 2026-12-12 `a711169` docs(estado): triagem dos 31 modulos sem importador e as decisoes pendentes (#717)
- 2026-12-12 `e57be10` feat(auditoria): aba de importacao tambem importa maquinas e itens de inventario (#716)
- 2026-12-12 `77b5fd2` feat(tpm): tela para ligar e desligar os avisos de manutencao (#715)
- 2026-12-12 `446edc1` feat(abc): custo do job respeita a tecnica da atividade e zera o gate de codigo morto (#714)
- 2026-12-12 `69d173d` fix(testes): fake do auto-promote-jobs nao deixa parametro morto (#713)
- 2026-12-12 `3d81feb` docs(estado): terceira passada de reverificacao sobre os 14 lotes da varredura (#697)
- 2026-12-12 `8182e0f` fix(testes): o fake do auto-promote-jobs volta a compilar (#712)
- 2026-12-12 `7b2e93f` chore(qualidade): zera o codigo morto do gate e liga exportacao/indicadores que faltavam (#711)

## Arquivos deste diretório
- `docs/contexto/codigo/rotas.json`
- `docs/contexto/codigo/modulos.json`
- `docs/contexto/codigo/componentes.json`
- `docs/contexto/codigo/hooks.json`
- `docs/contexto/codigo/edge-functions.json`
- `docs/contexto/codigo/banco.json`
- `docs/contexto/codigo/ferramentas.json`
- `docs/contexto/codigo/scripts.json`
- `docs/contexto/codigo/testes.json`
- `docs/contexto/codigo/logica.json`
- `docs/contexto/codigo/grafo.json`
- `docs/contexto/codigo/grafo-arestas.json`
- `docs/contexto/codigo/convencoes.json`
- `docs/contexto/codigo/grafo-graphify.json`
- `docs/contexto/codigo/baseline.json`
- `docs/contexto/codigo/manifest.json` (commit, data, hashes, erros — único arquivo com data/hora)
