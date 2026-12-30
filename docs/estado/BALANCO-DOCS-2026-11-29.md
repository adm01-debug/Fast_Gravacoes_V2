# Balanço de documentos vs. implementação — 2026-11-29

Auditoria de planejado × implementado sobre toda a documentação do repositório (`docs/`, raiz, `analise-prs/`, `.lovable/plan.md`, READMEs operacionais) contra o código e o banco real de produção.

**Commit auditado:** `0292a5e` (branch `main`, PR mais recente #346) · **Snapshot do banco:** `origin/contexto` gerado em 2026-11-29.
**Método:** leitura direta do código (`src/`, `supabase/`, `.github/workflows/`, `scripts/`), do snapshot do banco real (`docs/contexto/supabase/`, nunca as migrations do repo, que são histórico) e verificação adversarial (refutador independente por achado, com desempate quando dois verificadores divergiram). Marcadores de status dos próprios documentos (`[x]`, `✅`, "EXECUTADO", "corrigido") **não** foram aceitos como prova — cada um foi reconferido no código/banco.

**Limite desta sessão:** o volume de verificação (33 trechos de documentos + 1.384 achados de uma auditoria anterior, cada um com 2 verificadores adversariais e contraprova) excedeu o limite semanal de uso de IA da conta a meio da execução. Deste ponto em diante, este documento é dividido em duas partes com proveniência diferente, e a seção "O que não foi possível concluir" lista exatamente o que ficou de fora.

## Resumo executivo

- **478 pendências** confirmadas na auditoria de hoje contra a `main` atual (0292a5e), espalhadas por 24 domínios, a partir dos quatro documentos mais recentes do repositório: `docs/qa/04-PLANO.md` (300 etapas), `docs/plano-190-etapas-261122.md`, `docs/plano-ux-navegacao-200-etapas-261122.md` e `docs/pendencias/F-001` a `F-016`. Nenhuma foi aceita sem reverificação; cada uma tem evidência arquivo:linha ou de snapshot.
- **Quatro achados sistêmicos da auditoria anterior (commit `a3d0c08`, 107 commits atrás) já não procedem hoje** — foram corrigidos entre as duas rodadas e a verificação foi refeita nesta sessão diretamente no snapshot de produção:

  | Achado sistêmico (auditoria anterior) | `a3d0c08` | `0292a5e` (hoje) |
  |---|---|---|
  | Buckets de Storage em produção | 0 (nenhum) | 4 (`production-photos`, `execution-evidence`, `technical-documents`, `tpm-evidences`), todos privados, **sem limite de tamanho nem de tipo de arquivo** |
  | Chave pública/privada de Web Push (VAPID) | ausente | presente nos secrets |
  | Tabelas com atualização em tempo real | 2 (`packaging_tasks`, `packaging_defects`) | 5 (+ `push_notifications`, `security_events`, `blocked_ips`) — `jobs`, alertas e chat continuam fora |
  | Rotinas agendadas (cron) | 7 | 10 (entraram `archive-finished-jobs-daily`, `refresh-machine-health-metrics`, `metrics-collector-every-5min`) |

  Seguem **sem solução**: chaves de Resend (e-mail), Bitrix24, Lovable AI/assistente técnico e Sentry — nenhuma existe nos secrets de produção.
- Os 8 relatórios completos da rodada anterior (commit `a3d0c08`) ficam na Parte B como registro histórico verificado: cobrem 100% dos documentos que já existiam até aquele commit (planos de 50/100 etapas, Graphify, 14 lotes de inventário, documentos da raiz, arquitetura/operações/regras) e tiveram cada achado passado por verificação adversarial.


## Sumário da Parte A (auditoria de hoje, 478 pendências em 24 domínios)

1. [Plataforma: segredos, Storage, tempo real e rotinas agendadas](#a1-plataforma-storage-realtime-secrets-cron) — 19 pendências
2. [Produção e ordens de serviço (OS)](#a2-producao-jobs) — 19 pendências
3. [Planejamento, agendamento e Kanban](#a3-planejamento-agendamento-kanban) — 6 pendências
4. [Manutenção (TPM) e máquinas](#a4-manutencao-tpm-maquinas) — 8 pendências
5. [Estoque e logística](#a5-estoque-logistica) — 7 pendências
6. [Rastreabilidade, QR e rastreio público](#a6-rastreabilidade-qr-track) — 10 pendências
7. [Embalagem](#a7-embalagem) — 5 pendências
8. [Operadores, turnos e gamificação](#a8-operadores-turnos-gamificacao) — 4 pendências
9. [Indicadores: BI, OEE, KPIs e painéis](#a9-analytics-bi-oee-kpi) — 12 pendências
10. [Notificações, alertas, e-mail e push](#a10-notificacoes-alertas-email-push) — 21 pendências
11. [IA: assistente técnico e previsões](#a11-ia-assistente-ml) — 5 pendências
12. [Base de conhecimento e documentos](#a12-conhecimento-documentos) — 1 pendências
13. [Integrações: Bitrix24, ERP e webhooks](#a13-integracoes-bitrix-erp-webhooks) — 11 pendências
14. [Relatórios e exportação](#a14-relatorios-exportacao) — 8 pendências
15. [Login, 2FA e sessão](#a15-auth-mfa-sessao) — 12 pendências
16. [Segurança: IP, geobloqueio, limite de tentativas e trilha de auditoria](#a16-seguranca-ip-geo-ratelimit-auditoria) — 15 pendências
17. [Administração: usuários, permissões e configurações](#a17-admin-usuarios-permissoes-config) — 10 pendências
18. [Navegação, acessibilidade e idioma](#a18-ux-navegacao-a11y-i18n) — 155 pendências
19. [Offline, app instalável e desempenho](#a19-offline-pwa-performance) — 14 pendências
20. [Banco: regras de acesso, funções e migrations](#a20-banco-rls-funcoes-migrations) — 44 pendências
21. [Funções de servidor (Edge Functions)](#a21-edge-functions-plataforma) — 11 pendências
22. [Testes e portão de qualidade (CI)](#a22-ci-testes-qualidade) — 49 pendências
23. [Deploy, monitoramento, operação e LGPD](#a23-deploy-observabilidade-operacao-lgpd) — 25 pendências
24. [Documentação e processo](#a24-documentacao-processo) — 7 pendências

---

# Parte A — Pendências levantadas pela auditoria de hoje (main @ 0292a5e)

Fontes: `docs/qa/04-PLANO.md` (300 etapas, com progresso em `docs/qa/05-PROGRESSO.md`), `docs/qa/03-ACHADOS.md`, `docs/plano-190-etapas-261122.md`, `docs/plano-ux-navegacao-200-etapas-261122.md`, `docs/pendencias/F-001` a `F-016`. Cobertura: 18 dos 33 trechos planejados (lista completa dos 15 não cobertos na seção "O que não foi possível concluir", ao final). Cada item abaixo passou por verificador adversarial; quando o verificador não pôde rodar (limite de uso), isso está marcado na própria entrada como achado extraído mas não requalificado — a classificação original do auditor permanece.

<a id="a1-plataforma-storage-realtime-secrets-cron"></a>
## A.1. Plataforma: segredos, Storage, tempo real e rotinas agendadas (19 pendências)

- **Segredo RESEND_API_KEY** — ausente
  - Falta: Criar o segredo RESEND_API_KEY (a chave vem do dono) e confirmar o domínio remetente no Resend. Sem ele, cron-alert-email, send-email-report, send-tpm-email, send-loss-risk-alert, new-device-alert e tpm-notifications nunca enviam e-mail, e o caminho email_enviado:true das etapas 014–016 não pode ser verificado.
  - Evidência: edge-functions.md (snapshot) linhas 42-57, Secrets: CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_*, VAPID_* — sem RESEND_API_KEY; supabase/functions/cron-alert-email/index.ts:169 'Deno.env.get("RESEND_API_KEY")'
  - Fontes: docs/qa/04-PLANO.md:274-291 (Etapa 013, INT-01); 05-PROGRESSO.md:24
- **Persistir o caminho do arquivo em vez da URL assinada de 30 dias** — ausente
  - Falta: uploadOwnedFile precisa devolver { path, signedUrl }. Os seis chamadores precisam gravar o caminho, e a exibição gerar a URL assinada curta na hora. Falta também listar os campos que precisam de coluna nova (etapa 022). Nada disso foi feito.
  - Evidência: src/lib/storage.ts:9-30 'expiresInSeconds = 60 * 60 * 24 * 30 ... ): Promise<string> ... return data?.signedUrl ?? '';'; chamadores ainda gravam signedUrl: src/components/operator/ProductionRegistrationModal.tsx:153, src/components/traceability/LotInspectionsTab.tsx:65, src/hooks/useDocuments.ts:90,
  - Fontes: docs/qa/04-PLANO.md:426-443 (Etapa 021, STO-01); 05-PROGRESSO.md:32
- **Limite de tamanho e MIME nos 4 buckets** — ausente
  - Falta: Definir file_size_limit e allowed_mime_types em execution-evidence, production-photos e tpm-evidences (imagens) e em technical-documents (imagens + PDF). Precisa de aprovação do dono e de teste de recusa com um .exe renomeado e com um arquivo grande.
  - Evidência: git show origin/contexto:docs/contexto/supabase/storage.md → as 4 linhas de bucket com colunas 'limite por arquivo' e 'mime permitidos' vazias; validação só no cliente em src/lib/file-validation.ts:1 'import { fileTypeFromBuffer } from 'file-type''
  - Fontes: docs/qa/04-PLANO.md:464-481 (Etapa 023, STO-02); 05-PROGRESSO.md:34
- **Religar a publicação realtime das tabelas assinadas** — parcial
  - Falta: Faltam na publicação supabase_realtime as tabelas efetivamente usadas (jobs, machines, maintenance_alerts, machine_predictions, efficiency_alert_history, maintenance_records, profiles, chat_messages, techniques, shift_handovers e outras), além de conferir a replica identity. Ao contrário da recomendação do plano, blocked_ips e security_events (tabelas de log) foram publicadas. Exige aprovação do dono (DDL, custo e tráfego).
  - Evidência: snapshot realtime.md: publicadas só blocked_ips, packaging_defects, packaging_tasks, push_notifications e security_events. `grep -rhoE "table: '[a-z_]+'" src` lista 27 tabelas, entre elas jobs (9 usos), maintenance_alerts (5) e machines (2). supabase/migrations/20261129190000_realtime_seguranca_e_cr
  - Fontes: docs/qa/04-PLANO.md:806 Etapa 041 (EST-01)
- **Remover ou trocar por refetchInterval as assinaturas sem publicação** — ausente
  - Falta: Continuam no código assinaturas de tabelas que não estão publicadas, inclusive as de log (error_logs, query_telemetry). Falta removê-las ou trocá-las por refetchInterval com um comentário, e colar as duas listas no 05-PROGRESSO. Depende da etapa 041.
  - Evidência: `grep -rhoE "table: '[a-z_]+'" src` retorna error_logs, query_telemetry, jobs, machines etc., que não estão em realtime.md. 05-PROGRESSO.md:96 [ ].
  - Fontes: docs/qa/04-PLANO.md:821 Etapa 042 (EST-01)
- **Resolver o nome do canal fora do efeito em useRealtimeChannel** — ausente
  - Falta: Em src/lib/realtimeChannel.ts falta mover `const resolvedName = typeof name === 'function' ? name() : name` para fora do useEffect e usar [resolvedName] como dependência. Hoje, chamadores que passam uma função inline recriam o canal a cada render.
  - Evidência: src/lib/realtimeChannel.ts:86-95: resolvedName é calculado dentro do useEffect e a dependência é `[name]`. Chamadores com função inline: src/features/notifications/hooks/useNotifications.ts:273-274 e src/components/qrcode/ScanHistory.tsx:94-95. 05-PROGRESSO.md:97 [ ].
  - Fontes: docs/qa/04-PLANO.md:836 Etapa 043 (EST-05)
- **Agendar as rotinas órfãs (cron)** — parcial
  - Falta: Só metrics-collector foi agendado (job 41, com execuções succeeded). Continuam sem cron: backup-scheduler, cleanup-security-logs, calculate-rankings, calculate-inventory-intelligence, daily-maintenance-summary e tpm-notifications. Falta o dono decidir quais o negócio quer; depois, uma migration com cron.schedule para as escolhidas e a correção de RETENCAO-DE-LOGS.md:30-35, que ainda descreve cleanup-security-logs como se rodasse. O LGPD.md:14 só diz 'quando agendado'. Falta ainda a evidência do efeito (por exemplo, linha em backup_logs).
  - Evidência: origin/contexto cron.md: 10 jobs (ids 3,7,9,12,13,22,35,39,40,41), nenhum para as 6 funções; cron-runs.md:86-92 '41 · metrics-collector-every-5min ... succeeded'; docs/operacoes/RETENCAO-DE-LOGS.md:30-35 'A Edge Function cleanup-security-logs faz purge próprio...'
  - Fontes: docs/qa/04-PLANO.md:1242 Etapa 063 (EDG-05)
- **Policies UPDATE/DELETE dos baldes production-photos e technical-documents** — ausente
  - Falta: Falta a migration com policies de UPDATE e DELETE em storage.objects para production-photos e technical-documents, no formato de 'Owners and staff can update/delete execution-evidence'. Em technical-documents, cabe ao dono decidir se o DELETE fica só para papel elevado (retenção). Falta também o teste dono/outro operador.
  - Evidência: policies.md:330-331 só têm INSERT nesses baldes, e :334/:344 só SELECT; UPDATE/DELETE existem apenas para execution-evidence, tpm-evidences e tpm_signatures (:338-343).
  - Fontes: docs/qa/04-PLANO.md:1797 (Etapa 092, STO-04); 05-PROGRESSO.md:144
- **Remover policies do balde inexistente tpm_signatures** — ausente
  - Falta: Falta a migration com DROP POLICY das 4 policies de tpm_signatures, no formato de 20260719150000_drop_orphaned_storage_policies.sql.
  - Evidência: policies.md:333, 337, 340 e 343 ainda referenciam bucket_id='tpm_signatures'; storage.md lista só 4 baldes (execution-evidence, production-photos, technical-documents, tpm-evidences); `grep -rn tpm_signatures src/ supabase/functions` não retorna nada.
  - Fontes: docs/qa/04-PLANO.md:1843 (Etapa 094, STO-03); 05-PROGRESSO.md:279
- **Reescrever snapshot_cron_health/get_cron_health em passada única** — ausente
  - Falta: Falta a migration que reescreve as duas funções com DISTINCT ON (jobid) e janela de 7 dias, em vez do laço por job. Falta também a poda de cron.job_run_details em purge_old_logs.
  - Evidência: functions/public/snapshot_cron_health__12ae32cb1ec02d01.sql e get_cron_health__12ae32cb1ec02d01.sql têm `FOR j IN SELECT ... FROM cron.job c LOOP` com `ORDER BY d.start_time DESC LIMIT 1` e uma janela de 50 linhas por job; purge_old_logs__*.sql não contém 'job_run_details'; stats.md:183 snapshot_cro
  - Fontes: docs/qa/04-PLANO.md:2068 (Etapa 104, BD-15); 05-PROGRESSO.md:247
- **Comprimir fotos antes do upload e enviar em paralelo** — ausente
  - Falta: Criar um utilitário de compressão (canvas + toBlob, com teto de lado e de qualidade combinado com o dono) e usá-lo em ProductionRegistrationModal e no upload de evidência de regulagem. Enviar em paralelo, com limite de concorrência. A dependência 023 (limite no bucket) também não foi aplicada.
  - Evidência: grep 'toBlob|compressImage' em src/ não retorna nada. src/components/operator/ProductionRegistrationModal.tsx:141-157 faz um laço `for (const file of ...)` sequencial, chamando uploadOwnedFile('production-photos', fileName, file) com o arquivo original. MaintenanceExecutionModal.tsx:274,292 envia o 
  - Fontes: docs/qa/04-PLANO.md:3579 (Etapa 183, PERF-07)
- **Agendar cleanup-security-logs** — ausente
  - Falta: O dono precisa aprovar e definir a frequência. Depois: invocar a função manualmente, criar a migration com cron.schedule + net.http_post e provar em cron-runs e no dado.
  - Evidência: No cron.md do snapshot há 10 jobs, nenhum para cleanup-security-logs. No edge-functions.md:14 a função está ACTIVE. Não há invoke('cleanup-security-logs') em src/.
  - Fontes: docs/qa/04-PLANO.md:3894 (Etapa 200, EDG-05)
- **Agendar calculate-inventory-intelligence** — ausente
  - Falta: O dono precisa aprovar e definir a frequência. Depois, criar a migration de cron e provar a execução. Hoje a função só roda quando alguém aperta o botão na tela.
  - Evidência: src/features/inventory/hooks/useInventory.ts:65 tem invoke('calculate-inventory-intelligence') só pela UI. No cron.md não há job para essa função. edge-functions.md:11 mostra ACTIVE.
  - Fontes: docs/qa/04-PLANO.md:3922 (Etapa 202, EDG-05)
- **Agendar daily-maintenance-summary** — ausente
  - Falta: O dono precisa aprovar o horário. Depois, criar a migration de cron e provar a execução. Hoje o resumo só é gerado por chamada manual da tela.
  - Evidência: src/features/notifications/hooks/useDailySummaryNotifications.ts:51 tem invoke('daily-maintenance-summary'), usado em manualRefresh da Central. No cron.md não há job para essa função. stats.md: daily_summaries com 8 linhas.
  - Fontes: docs/qa/04-PLANO.md:3950 (Etapa 204, EDG-05)
- **Policies de UPDATE e DELETE para o balde production-photos** — ausente
  - Falta: Migration criando UPDATE e DELETE (dono ou papel elevado) para production-photos em storage.objects, no mesmo formato das de execution-evidence. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:330 e 334 mostram que production-photos só tem INSERT e SELECT. As policies de update e delete (338-343) existem só para execution-evidence, tpm-evidences e tpm_signatures.
  - Fontes: docs/qa/04-PLANO.md:4393 (Etapa 224, STO-04); 05-PROGRESSO.md:161 [ ] aprovação do dono
- **Policies de UPDATE e DELETE para o balde technical-documents** — ausente
  - Falta: Dono: decidir sobre retenção (o autor pode apagar ou só papel elevado?). Depois, criar a migration de UPDATE e DELETE. É DDL em produção.
  - Evidência: policies.md:331 e 344 mostram que technical-documents só tem INSERT e SELECT. Não há nenhuma migration nova sobre esse balde.
  - Fontes: docs/qa/04-PLANO.md:4412 (Etapa 225, STO-04); 05-PROGRESSO.md:162 [ ] aprovação do dono
- **F-013 upload verificado em produção** — nao_verificavel
  - Falta: Nenhum arquivo foi gravado em bucket algum em produção. Falta fazer um upload real de evidência (TPM, alerta, foto de produção ou documento) e conferir o objeto em storage.objects.
  - Evidência: stats.md:161-163 mostra a seção 'Storage' como '_nenhum_'. Os buckets foram criados em 2026-11-21 (storage.md:6-9).
  - Fontes: docs/pendencias/F-013...md:22-23 (Critério de aceite)
- **F-013 evidência salva como URL assinada que expira** — parcial
  - Falta: uploadOwnedFile devolve uma signed URL de 30 dias, e é ela que fica gravada como evidência (photo_url, evidence_urls). Depois de 30 dias a evidência fica inacessível, e nada no código gera a URL de novo. Falta gravar o path do objeto e gerar a signed URL na leitura.
  - Evidência: storage.ts:13 (expiresInSeconds = 30 dias) e storage.ts:24-29. Gravação em MaintenanceExecutionModal.tsx:274-276 e 292-295, e em packagingService.ts:195. createSignedUrl só aparece nesses dois lugares (grep).
  - Fontes: docs/pendencias/F-013...md:15 (Impacto: evidência de manutenção/alertas)
- **F-013 policies do bucket tpm_signatures sem bucket** — morto
  - Falta: Existem 4 policies em storage.objects para o bucket 'tpm_signatures', mas esse bucket não existe e nenhum código o usa. Falta remover as policies, o que é DDL em produção, ou criar o bucket se houver uso planejado.
  - Evidência: As policies estão em policies.md:333, 337, 340 e 343. storage.md:6-9 lista só execution-evidence, production-photos, technical-documents e tpm-evidences. grep 'tpm_signatures' em src e supabase/functions volta vazio.
  - Fontes: docs/pendencias/F-013...md:29 (policies 'tpm signatures')

<a id="a2-producao-jobs"></a>
## A.2. Produção e ordens de serviço (OS) (19 pendências)

- **Diálogo de exclusão em massa informando o que será apagado** — parcial
  - Falta: Faltam duas correções: (1) o texto do AlertDialog da PendingQueue diz que 'perdas de produção, expedições' são apagadas junto, mas desde a etapa 039 essas FKs são RESTRICT e a exclusão falharia em vez de apagar; o texto precisa refletir isso, e deleteJobsByIds deve tratar o erro de FK (hoje faz throw do lote inteiro); (2) o caminho de lote do Kanban ainda usa window.confirm genérico, sem contagem nem OS impedidas.
  - Evidência: src/pages/PendingQueue.tsx:361-417 (AlertDialog, implementado); texto em :374-376 'Junto com a OS são apagados ... perdas de produção, expedições...'. snapshot tables/public/jobs.md:88 `production_losses_job_id_fkey | RESTRICT` e :93 `shipments_job_id_fkey | RESTRICT`. src/features/jobs/services/job
  - Fontes: docs/qa/04-PLANO.md:737 Etapa 037 (RN-04)
- **Arquivamento de OS concluída em archived_jobs** — parcial
  - Falta: O código e o banco existem: RPC archive_jobs, botão Arquivar no detalhe da OS e cron archive-finished-jobs-daily. Falta provar que funciona em produção: archived_jobs tem 0 linhas e cron-runs.md não registra nenhuma execução do job 22. Também falta registrar a decisão do dono sobre o que 'arquivar' significa (em que relatório a OS arquivada continua aparecendo). O plano pedia o botão na fila; ele está no detalhe da OS.
  - Evidência: snapshot cron.md: `22 | archive-finished-jobs-daily | 7 4 * * * | sim | ... public.archive_finished_jobs`. cron-runs.md não tem seção para o job 22. stats.md:28 `public.archived_jobs | 0`. migrations.md:272 20261128130000 aplicada. src/features/jobs/services/jobsService.ts:225-226 rpc('archive_jobs'
  - Fontes: docs/qa/04-PLANO.md:758 Etapa 038 (RN-04)
- **Separar a chave de cache de máquinas ativas e de todas as máquinas** — ausente
  - Falta: Faltam: MACHINES_ALL ['machines','all'] em queryConfig; useSchedulingData passar a usar essa chave; e TechnicalSheetEditor trocar a query própria pelo hook useMachines. Hoje três queries diferentes compartilham ['machines'].
  - Evidência: src/lib/queryConfig.ts:24 só tem `MACHINES: ['machines']`. src/features/jobs/hooks/useSchedulingData.ts:67-70 QUERY_KEYS.MACHINES com machinesService.getAll(); src/features/production/hooks/useMachines.ts:13-16 a mesma chave com getActive(); src/components/knowledge/TechnicalSheetEditor.tsx:53 query
  - Fontes: docs/qa/04-PLANO.md:851 Etapa 044 (EST-02)
- **Toda mudança de status de OS passar pela validação de transição** — parcial
  - Falta: jobsService.update ainda não valida transição quando updates.status vem preenchido (falta buscar o status atual e chamar assertTransition). Escritas de status que continuam sem passar pelo serviço validado: PendingQueue (supabase direto, só canTransition no cliente sobre estado possivelmente velho); AlertScheduleModal:149 (status 'scheduled' direto, sem validação); o 'Desfazer' do Kanban (volta o status antigo sem validar); ProductionRegistrationModal (supabase direto); a ação em massa do Kanban usa jobsService.update, que não valida.
  - Evidência: src/features/jobs/services/jobsService.ts:151-155 `async update(id, updates) { ... .update(updates) ...}` sem assertTransition. src/pages/PendingQueue.tsx:302-303 `supabase.from('jobs').update(updateData)`. src/components/dashboard/AlertScheduleModal.tsx:149 `.update({ ..., status: 'scheduled', ...}
  - Fontes: docs/qa/04-PLANO.md:932 Etapa 048 (RN-01)
- **auto-promote-jobs ler business_config.buffer_size** — parcial
  - Falta: O código está feito. Falta a verificação pedida pelo plano: com buffer_size=5 num ambiente de teste, invocar a função e mostrar nos logs neededCount calculado sobre 5. Falta também registrar a etapa no 05-PROGRESSO. Não verifiquei se o deploy desta versão de fato ocorreu: o snapshot mostra a versão 268, mas não o conteúdo do bundle.
  - Evidência: supabase/functions/auto-promote-jobs/index.ts:89-104 lê business_config key='buffer_size' com fallback 3; :139 `Math.max(0, bufferTarget - (readyCount || 0))`. Commit 0292a5e6 (#346), 2026-11-28T17:18Z. Snapshot edge-functions/auto-promote-jobs/README.md: versão 268. Cron 13 auto-promote-jobs-fallba
  - Fontes: docs/qa/04-PLANO.md:954 Etapa 049 (RN-06)
- **BufferStatusWidget usar o alvo de buffer da configuração** — parcial
  - Falta: O código consome bufferTarget do hook. Falta a verificação visual com buffer_size=5 e o registro no 05-PROGRESSO. Também não está garantido o que o plano pedia: mostrar estado de carregamento enquanto a configuração carrega. O widget só espera useBufferStatus; o hook useAutoBufferPromotion cai no valor 3 enquanto getConfig carrega.
  - Evidência: src/components/dashboard/BufferStatusWidget.tsx:18 import useAutoBufferPromotion; :123 `const { ..., bufferTarget } = useAutoBufferPromotion(`; :33 progresso sobre bufferTarget; não há mais constante BUFFER_TARGET. :135 `if (isLoading)` vem de useBufferStatus (:118). src/features/jobs/hooks/useAutoB
  - Fontes: docs/qa/04-PLANO.md:975 Etapa 050 (RN-06)
- **Um único lugar carimbando início e fim de produção** — ausente
  - Falta: Faltam apagar as cópias do carimbo em KanbanBoard, PendingQueue e ProductionRegistrationModal e fazer esses caminhos chamarem jobsService.updateStatus, que preserva o início na retomada, atribui o operador no primeiro início e sincroniza com o Bitrix.
  - Evidência: src/pages/KanbanBoard.tsx:177-182 (carimbo próprio, sem atribuir operador), :225-226 (lote carimba actual_start_time/actual_end_time sem condição); src/pages/PendingQueue.tsx:298-299 `if (action === 'production') updateData.actual_start_time = new Date()` sem condição; src/components/operator/Produc
  - Fontes: docs/qa/04-PLANO.md:996 Etapa 051 (RN-07)
- **Unificar os três esquemas Zod de OS** — ausente
  - Falta: NewJobPage e JobDetailsModal precisam derivar seus esquemas do canônico (job.schema.ts) via pick/extend, depois de comparar campo a campo. Hoje cada um declara seu próprio z.object.
  - Evidência: src/pages/NewJobPage.tsx:30 `const jobSchema = z.object({`; src/components/jobs/JobDetailsModal.tsx:57 `const jobEditSchema = z.object({`; nenhum dos dois importa job.schema (`grep -rn job.schema src --include=*.tsx` vazio). 05-PROGRESSO.md:109 [ ].
  - Fontes: docs/qa/04-PLANO.md:1058 Etapa 055 (RN-09)
- **Consolidar as quatro trilhas de auditoria da OS** — ausente
  - Falta: O dono precisa escolher a trilha oficial (a recomendação técnica é audit_log). Depois, uma migration por gatilho removido, conferindo a cada remoção que as telas, inclusive useJobStatusHistory, continuam preenchidas.
  - Evidência: tables/public/jobs.md, seção Triggers: audit_jobs → audit_trigger_func, tr_audit_job_changes → audit_job_changes, tr_audit_job_status → audit_job_status_change e trigger_log_job_status_change → log_job_status_change, os quatro 'enabled'.
  - Fontes: docs/qa/04-PLANO.md:2104 (Etapa 108, BD-06); 05-PROGRESSO.md:151
- **Estados buffer/packaging que nunca acontecem** — ausente
  - Falta: O dono precisa decidir se a embalagem vira estado da OS. Se não: remover buffer e packaging da máquina de estados (incluindo `finished: ['packaging']`) e dos contadores. Se sim: o packagingService deve mover a OS via updateStatus e o Kanban deve ganhar as colunas.
  - Evidência: src/features/jobs/services/jobStateMachine.ts:16-18 `buffer: [...]`, `packaging: [...]`, `finished: ['packaging']`; src/features/jobs/hooks/useSchedulingData.ts:196 e src/features/production/hooks/useOperatorDashboardData.ts:109 `case 'buffer'`; KanbanBoard.tsx:39-51 não tem colunas para esses estad
  - Fontes: docs/qa/04-PLANO.md:2127 (Etapa 109, RN-11); 05-PROGRESSO.md:281
- **Paginar listagem de OS e reduzir invalidações do realtime de jobs** — ausente
  - Falta: (1) O evento realtime ainda invalida três chaves. Falta deixar uma só ou agrupar os eventos. (2) Falta passar as telas de lista para usePaginatedJobs, que hoje não é usado por nenhum componente. (3) Falta enxugar o select de getAll onde o conjunto completo é necessário (sem techniques(*)). Depois, verificar na aba de rede e em stats.md.
  - Evidência: src/features/jobs/hooks/useJobs.ts:43-47: o callback de useRealtimeChannel chama invalidateQueries em JOBS, JOBS_RECENT e PAGINATED_JOBS. src/features/jobs/services/jobsService.ts:113 'select('*, machines(name, code), techniques:technique_id(*)')', sem limit/range (linha 123). grep -rn usePaginatedJ
  - Fontes: docs/qa/04-PLANO.md:3516 Etapa 180
- **Controle de concorrência otimista na gravação de OS** — parcial
  - Falta: No caminho online, jobsService.update precisa mandar `.eq('updated_at', valorLido)`, tratar 0 linhas afetadas com o aviso 'esta OS foi alterada por outra pessoa — recarregue' e mostrar isso nos pontos de conclusão (Kanban e quiosque). Só o replay offline tem essa trava hoje.
  - Evidência: src/features/jobs/services/jobsService.ts:153 faz `supabase.from('jobs').update(updates).eq('id', id).select().single()` sem comparar updated_at. A trava existe só em src/lib/offline/replayPendingAction.ts:16/47 (`query.eq('updated_at', baseUpdatedAt)`).
  - Fontes: docs/qa/04-PLANO.md:4654 (Etapa 237, RN-03); 05-PROGRESSO.md:229 [ ]
- **Checklist pré-produção: parcial não pode contar como concluído** — parcial
  - Falta: O defeito está confirmado. 'Salvar Parcial' grava completed_at=null e mesmo assim chama onComplete. Isso dispara updateStatus para 'production', o que viola a regra R1.5 (checklist obrigatório). Na reabertura, qualquer linha existente, até a parcial, aparece como 'Checklist pré-produção concluído'. Faltam: separar pendente/parcial/concluído na UI e no fluxo, chamar onComplete só com allChecked, deixar o botão principal desabilitado com motivo e uma ação secundária explícita, checar completed_at IS NOT NULL no existingChecklist e fazer teste unitário + e2e. O 'Pular' só some porque o Modal não passa onSkip; o componente ainda aceita a prop.
  - Evidência: src/components/operator/PreProductionChecklist.tsx:72 grava 'completed_at: allChecked ? ... : null', e o onComplete?.() da :76 roda sempre. O modal (src/components/operator/PreProductionChecklistModal.tsx:23-25) chama onComplete(jobId), que em src/pages/OperatorView.tsx:72-76 faz updateStatus.mutate
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1067 etapa 118
- **Bloquear envio duplicado do job** — parcial
  - Falta: O botão é desabilitado por isSubmitting, que é estado React e não um ref síncrono. Não há chave de idempotência no insert do NewJobPage: external_ref existe mas só o erp-api usa. O UNIQUE(order_number) do banco evita o duplicado, mas o retry cai em 'Erro ao criar job' em vez de reconhecer o job já criado. Faltam a guarda síncrona, a chave de idempotência (ou tratar 23505 como sucesso) e o teste de dois submits em paralelo.
  - Evidência: src/pages/NewJobPage.tsx:107 (useState isSubmitting) e :500 (disabled={isSubmitting}). :209-224 faz insert sem external_ref, e :229-230 tem catch → toast.error('Erro ao criar job'). No snapshot, tables/public/jobs.md:61 tem 'jobs_order_number_key UNIQUE (order_number)' e :51 tem external_ref 'Chave 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1195 etapa 134
- **Salvar parcial com rótulo honesto** — ausente
  - Falta: O rótulo é 'Salvar Parcial' e o toast diz 'Checklist salvo com sucesso!', e depois o fluxo segue para produção (ver 118). Faltam o rótulo 'Salvar e continuar depois', o toast 'Salvo como pendente — retome em Continuar onde parou' (que depende da 130) e o e2e.
  - Evidência: src/components/operator/PreProductionChecklist.tsx:155 tem "{allChecked ? 'Confirmar Checklist' : 'Salvar Parcial'}". :75 tem toast.success('Checklist salvo com sucesso!').
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1203 etapa 135
- **Conflito de edição simultânea com escolha explícita** — ausente
  - Falta: A edição online de job não compara updated_at. Faltam a escrita condicionada .eq('updated_at', base), o diálogo 'Manter o meu' / 'Usar o do servidor' / 'Cancelar' e o teste com dois contextos. A proteção existe só no replay offline, que descarta para failedActions sem UI.
  - Evidência: grep ".eq('updated_at'|Manter o meu|Usar o do servidor" em src fora de testes acha só src/lib/offline/replayPendingAction.ts:16,47 e um comentário em useOfflineSync.ts:362.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1259 etapa 142
- **'Criar outro igual' após criar job** — ausente
  - Falta: Falta a ação no sucesso do NewJobPage que abre /new-job pré-preenchido, sem identificadores, e o e2e. O 'Duplicar' do JobDetailsModal é outra coisa: insere direto um job com '-COPIA', não pré-preenche o formulário.
  - Evidência: src/pages/NewJobPage.tsx:226-228 faz toast.success('Job criado com sucesso!') e navigate('/'), sem ação. src/features/jobs/hooks/useDuplicateJob.ts:16-27 faz insert direto com order_number `${...}-COPIA`, usado em JobDetailsModal.tsx:248.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1275 etapa 144
- **Evitar duas abas no mesmo kiosk** — ausente
  - Falta: Implementar kiosk:claim/release por machineId, com aviso e botão 'Assumir aqui', numa PR isolada (exigência da seção Riscos). Falta o teste com duas abas.
  - Evidência: Grep por 'claim|outra aba|already open' em src/pages/KioskPage.tsx e src/pages/PackagingKioskPage.tsx: nenhum resultado. Não há BroadcastChannel em src.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1619 (etapa 186)
- **F-009 aceite em produção da promoção de buffer** — nao_verificavel
  - Falta: O bloqueio citado no doc caiu: a migration 20261121110000 foi aplicada (migrations.md:256). Falta provar em produção que um job passa de queue para ready, seja pelo cron, seja por técnica. Para isso é preciso uma linha nova em job_status_history ou job_status_audit, ou log da edge function com promoted>0. Também falta confirmar que a versão 270 de auto-promote-jobs inclui o commit 0292a5e6 (alvo lido de business_config).
  - Evidência: stats.md:54 mostra job_status_history com ~0 linhas e stats.md:39 job_status_audit com 3. cron-runs.md:42-48 mostra o job 13 'succeeded / 1 row', o que só prova que o net.http_post entrou na fila, não o resultado da função. edge-functions.md:8 mostra auto-promote-jobs na versão 270, sem commit assoc
  - Fontes: docs/pendencias/F-009...md:31-35 (Situação em PRODUÇÃO / Critério de aceite)

<a id="a3-planejamento-agendamento-kanban"></a>
## A.3. Planejamento, agendamento e Kanban (6 pendências)

- **Botões das abas de sequenciamento e balanceamento** — parcial
  - Falta: O sequenciamento foi ligado (PR #271), usando a RPC apply_job_sequence, que existe no banco. O botão 'Aplicar' do BalancingTab continua sem onClick: falta removê-lo e registrar em 'Achados novos' que o balanceamento não existe.
  - Evidência: src/features/analytics/components/efficiency/BalancingTab.tsx:71 `<Button variant="outline" size="sm" className="w-full text-xs">Aplicar</Button>` sem onClick; OK do lado do sequenciamento: SequencingTab.tsx:59-60 `disabled={isApplying} onClick={() => onApply?.(suggestion)}`, src/pages/EfficiencyDas
  - Fontes: docs/qa/04-PLANO.md:1705 Etapa 083 (UI-21)
- **Trocar upsert parcial de jobs por update por id** — parcial
  - Falta: O sequenciamento já usa a RPC transacional apply_job_sequence, que existe em produção. Falta o arrastar do Kanban, que segue com `.upsert(... onConflict: 'id')` e um cast que esconde o tipo. Falta confirmar o sintoma (23502) e trocar por update por id ou por RPC de lote. Falta registrar o antes/depois da resposta HTTP.
  - Evidência: src/features/jobs/hooks/useKanbanDragDrop.ts:84-92 monta `{id, sort_order, updated_at}` e chama `.upsert(updates as Database[...]['Insert'][], { onConflict: 'id' })`; src/features/jobs/hooks/useSmartSequencingWithActions.ts:76-85 chama `supabase.rpc('apply_job_sequence', ...)`; functions.md:26 do sn
  - Fontes: docs/qa/04-PLANO.md:1977 (Etapa 100, RN-10); 05-PROGRESSO.md:147
- **Botão 'Ver simulação de rebalanceamento' do OptimizationAssistant** — ausente
  - Falta: O botão segue sem onClick. Falta ligar a uma ação real ou removê-lo e registrar em Achados novos. A sugestão de IA exibida é texto fixo ('15% da carga', '25 minutos estimados').
  - Evidência: src/components/calendar/OptimizationAssistant.tsx:120 '<Button size="sm" variant="ghost" ...>Ver simulação de rebalanceamento →', sem onClick. As linhas 116-118 têm o texto fixo.
  - Fontes: docs/qa/04-PLANO.md:3395 Etapa 174
- **Alternativa ao arraste no Kanban ('Mover para…')** — parcial
  - Falta: Já existem o KeyboardSensor e ações rápidas no card (start/pause/finish/resume). Falta o menu 'Mover para…' com a lista de todas as colunas, usando a mesma mutation do drag, e o e2e sem arraste.
  - Evidência: src/pages/KanbanBoard.tsx:106-108 KeyboardSensor + sortableKeyboardCoordinates; src/components/kanban/DraggableJobCard.tsx:286-323 só onQuickAction 'start'|'pause'|'finish'|'resume'; grep 'Mover para' em src sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:887 etapa 96
- **Desfazer no Kanban e na fila com checagem de conflito** — parcial
  - Falta: Só o arrastar de status no Kanban tem 'Desfazer'. O undo não compara updated_at (sobrescreve a alteração de outra pessoa), não valida a transição inversa, não trata erro e não reverte actual_start_time/actual_end_time. Mudar prioridade, atribuir máquina e as ações da PendingQueue não têm undo. Falta o e2e com dois contextos.
  - Evidência: Em src/pages/KanbanBoard.tsx:190-202, o toast.success tem action 'Desfazer' com jobsService.update(jobId,{status: job.status, updated_at: now}), sem .eq('updated_at') e sem try/catch. Antes disso, :177-182 grava actual_start/end_time, que o undo não desfaz. O ToastWithUndo/toast.undo (src/features/n
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1131 etapa 126
- **F-015 ações rápidas e em lote do Kanban fora do updateStatus** — parcial
  - Falta: O KanbanBoard não escreve mais em jobs direto, mas as ações rápidas, o lote e o 'Desfazer' usam jobsService.update, que é só um wrapper de .from('jobs').update. O caminho certo é jobsService.updateStatus. Por isso as ações rápidas e o lote não disparam syncToBitrix24 e não atribuem operator_id no primeiro início. O lote para 'production' sobrescreve actual_start_time na retomada. O 'Desfazer' volta o status sem assertTransition e sem tratar erro. Só o arrastar usa updateStatus.
  - Evidência: jobsService.ts:152-156 (update cru) contra jobsService.ts:158-203 (updateStatus com operator_id e Bitrix). Chamadas a update em KanbanBoard.tsx:185, 195-198, 223 (actual_start_time sempre), 228 e 245. O arrastar usa updateStatus em useKanbanDragDrop.ts:118-121.
  - Fontes: docs/pendencias/F-015...md:15-16 e :27

<a id="a4-manutencao-tpm-maquinas"></a>
## A.4. Manutenção (TPM) e máquinas (8 pendências)

- **Botão 'Sincronizar Tudo' que finge enviar parâmetros à máquina** — fabricado
  - Falta: Remover o botão e manter o 'Copiar'.
  - Evidência: src/components/technical-assistant/TechnicalArtifacts.tsx:104 `toast.success("Todos os parâmetros enviados para a máquina");` e :108 'Sincronizar Tudo'
  - Fontes: docs/qa/04-PLANO.md:1659 Etapa 081 (UI-20)
- **Botões 'Agendar Manutenção' e 'Ignorar' dos alertas preditivos** — morto
  - Falta: Ligar 'Agendar Manutenção' ao modal de agendamento com a máquina pré-selecionada e 'Ignorar' à mutação de dispensa (useTPMAlertMutations), ou remover os botões.
  - Evidência: src/features/analytics/components/oee/PredictiveAlerts.tsx:65-70 `<Button variant="outline" ...>Agendar Manutenção</Button>` e `<Button variant="ghost" ...>Ignorar</Button>` sem onClick; usado em src/pages/OEEDashboard.tsx:89
  - Fontes: docs/qa/04-PLANO.md:1682 Etapa 082 (UI-21)
- **Destino da fila tpm_notification_queue (produtor ausente)** — ausente
  - Falta: Falta a decisão do dono: a fila morre ou vive. Se viver, implementar o enfileiramento no laço dos agendamentos e agendar a função (hoje não há cron de tpm-notifications). Se morrer, remover a função consumidora e a tela do fluxo e registrar a decisão.
  - Evidência: supabase/functions/tpm-notifications/index.ts:51-52 tem '// Lógica de severidade e throttling aqui...' e só um console.log, sem inserir nada na fila. stats.md:47 mostra tpm_notification_queue com 0 linhas. cron.md não tem job de tpm-notifications. Progresso:187 está [ ] com aprovação do dono.
  - Fontes: docs/qa/04-PLANO.md:2553 (Etapa 132, EDG-09)
- **Reprocessamento de itens 'failed' da fila TPM** — ausente
  - Falta: Buscar status in ('pending','failed') e comparar retry_count com a coluna de limite em vez do 3 fixo, respeitando next_retry_at. Depende da etapa 132.
  - Evidência: tpm-notifications/index.ts:56-62 faz .eq('status','pending') e .lt('retry_count', 3), enquanto o caminho de falha em :143-145 grava status 'failed'.
  - Fontes: docs/qa/04-PLANO.md:2572 (Etapa 133, EDG-10)
- **Editar e desativar agendamento de manutenção** — ausente
  - Falta: Criar updateSchedule e deactivateSchedule no hook e as ações na linha de TPMScheduleList, reaproveitando o modal em modo de edição. Falta o dono definir o que acontece com os alertas pendentes ao reagendar.
  - Evidência: src/features/maintenance/hooks/useTPMLifecycleMutations.ts:270-274 retorna só createSchedule, startMaintenance e completeMaintenance. `grep -rn maintenance_schedules src/ | grep update|delete` não retorna nada.
  - Fontes: docs/qa/04-PLANO.md:3832 (Etapa 196, FUN-06)
- **CRUD de máquinas na interface** — ausente
  - Falta: Falta formulário validado para criar máquina e para editar nome e código. Falta método de create/update/delete no machinesService. Hoje a interface só ativa ou desativa em massa. A policy 'Coordinators can manage machines' (ALL) já existe no banco.
  - Evidência: src/features/production/services/machinesService.ts:8-42 só tem getAll, getActive, getById e getHealthMetrics. src/pages/MachinesPage.tsx:104-107 só faz .update({ is_active: active }).in('id', ...). grep de insert/update em src/components/machines/*.tsx não acha nada. Snapshot tables/public/machines
  - Fontes: docs/plano-190-etapas-261122.md:1104 (etapa 163)
- **TPM: editar e cancelar agendamento** — ausente
  - Falta: Falta mutation e tela para editar data, frequência e responsável de maintenance_schedules. Falta cancelar com motivo; is_active existe, mas não há coluna de motivo.
  - Evidência: src/features/maintenance/hooks/useTPMLifecycleMutations.ts:32 faz insert em maintenance_schedules; :52 o único update é no startMaintenance; :62 e :131 escrevem em maintenance_records. Os outros usos (useTPMData.ts:49, useTPMAlertMutations.ts:42, maintenanceService.ts:5) são só leitura.
  - Fontes: docs/plano-190-etapas-261122.md:1128 (etapa 167)
- **Stepper na execução de manutenção (TPM)** — ausente
  - Falta: Falta mapear a sequência do MaintenanceExecutionModal (checklist, regulagem, informações gerais) para o Stepper com etapas. Também faltam o salvamento parcial por etapa, que hoje é só estado React e se perde ao fechar, o ?modal= via useModalParam e o e2e que fecha, reabre e confere que a etapa e os dados ficaram.
  - Evidência: Um grep -i 'step|useModalParam|draft' em src/features/maintenance/components/MaintenanceExecutionModal.tsx não acha código; o único hit é um comentário na linha 3. O estado é useState local (linhas 86-123: responses, parts, signature, notes). src/components/ui/stepper.tsx não tem nenhum import: grep
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1059 etapa 117

<a id="a5-estoque-logistica"></a>
## A.5. Estoque e logística (7 pendências)

- **CHECK do tipo de movimento de estoque e item_id NOT NULL** — ausente
  - Falta: Falta a migration com `CHECK (type IN (...))`, levantando antes os valores em uso, e com `ALTER COLUMN item_id SET NOT NULL` em inventory_movements. Falta o teste do INSERT 'XPTO' recusado.
  - Evidência: tables/public/inventory_movements.md:20 `item_id` nullable 'sim', :22 `type` text sem CHECK; a seção Constraints (:31-38) só tem 3 FKs e a pkey.
  - Fontes: docs/qa/04-PLANO.md:2091 (Etapa 105, BD-16); 05-PROGRESSO.md:149
- **Impedir duas expedições para a mesma OS** — ausente
  - Falta: O dono precisa decidir se o negócio admite reenvio: com reenvio, a unicidade fica parcial (`WHERE status <> 'cancelled'`); sem reenvio, UNIQUE(job_id). Depois, a migration com essa unicidade e um CHECK de domínio de status copiado de packaging_tasks. Falta registrar a segunda criação recusada.
  - Evidência: tables/public/shipments.md:38-42: as constraints são só shipments_job_id_fkey, shipments_pkey e shipments_provider_id_fkey; :57 idx_shipments_job_id não é único; :23 status text sem CHECK.
  - Fontes: docs/qa/04-PLANO.md:2059 (Etapa 106, BD-17); 05-PROGRESSO.md:150
- **CRUD de itens de estoque (criar/editar/desativar)** — ausente
  - Falta: Criar o formulário com validação e as mutations de inserir, editar e desativar em inventory_items. O botão 'Novo Item' na InventoryPage segue removido. Falta o dono decidir entre excluir e desativar.
  - Evidência: src/pages/InventoryPage.tsx:130 ainda tem o comentário 'Botão "Novo Item" removido: não havia ação/modal de criação'. src/features/inventory/hooks/useInventory.ts só lê inventory_items (:56, :94). O único update é o de location em transferência (:151). As outras mutations são calculateAIIntelligence
  - Fontes: docs/qa/04-PLANO.md:3810 (Etapa 194, FUN-04)
- **Paginação nos históricos de estoque, manutenção, auditoria de operador e conversa técnica** — ausente
  - Falta: Falta paginação por cursor, com filtro de período obrigatório, nas 4 consultas citadas.
  - Evidência: src/features/inventory/hooks/useInventory.ts:200-209 lê inventory_movements com dois joins, sem limit nem range; src/features/production/services/maintenanceService.ts:12-17 getRecords sem limit; useOperatorAudit.ts:19-25 select('*') em operator_status_audit sem limit quando não há operatorId; useTe
  - Fontes: docs/plano-190-etapas-261122.md:1158 (etapa 172)
- **Exclusão lógica em remessa e itens de turno, e paginação de remessas** — parcial
  - Falta: A remessa já tem 'Cancelar Envio', que muda o status para cancelled, mas sem motivo. Falta exclusão com motivo, paginação ou limite na lista de shipments e exclusão lógica com motivo em shift_pending_tasks e shift_occurrences.
  - Evidência: src/pages/LogisticsPage.tsx:322-323 chama handleStatusUpdate(id, 'cancelled'), que em :89-97 só grava status. useLogistics.ts:55-58 faz select de shipments sem limit. useShiftHandoverMutations.ts:83 e :105 fazem insert; :96 e :115 só fazem update (resolver); não há delete.
  - Fontes: docs/plano-190-etapas-261122.md:1176 (etapa 175)
- **F-003 — 'Desfazer movimentação' dá falso sucesso e não reverte ADJUST/TRANSFER** — parcial
  - Falta: O botão Desfazer aparece em toda linha do histórico. A policy DELETE só aceita a movimentação do próprio usuário (user_id = auth.uid()); na de outro usuário o delete remove 0 linhas sem erro e a tela mostra 'Movimentação desfeita'. O trigger rollback_inventory_stock só trata IN e OUT: desfazer um ADJUST não restaura o saldo anterior, e desfazer um TRANSFER apaga o registro sem voltar a localização. Falta mostrar o botão só nas linhas próprias do tipo IN/OUT, conferir as linhas afetadas (`.select()` após o delete) e decidir a regra de rollback de ADJUST/TRANSFER.
  - Evidência: src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx:138-145 (botão sem condição); src/features/inventory/hooks/useInventory.ts:126-133 (delete sem checar linhas); policies.md:85 DELETE USING user_id = auth.uid(); functions/public/rollback_inventory_stock.sql (só IN/OUT)
  - Fontes: docs/pendencias/F-003-inventory-movements-sem-escrita.md:17-31 (DELETE e rollback)
- **F-003 — transferência registra movimento sem mover itens para operador** — parcial
  - Falta: transferItems faz UPDATE em inventory_items (só admin, manager ou coordinator pela RLS) e depois INSERT TRANSFER (qualquer papel ativo). Para operador, o UPDATE afeta 0 linhas sem erro, o INSERT grava e a tela mostra 'Transferência concluída', mas a localização não muda. Também não é atômico. Falta uma RPC transacional ou a checagem das linhas atualizadas, com esconder o WarehouseMap de transferência para quem não tem permissão.
  - Evidência: src/features/inventory/hooks/useInventory.ts:146-169; policies.md:84 inventory_items ALL só admin/manager/coordinator; src/components/inventory/WarehouseMap.tsx:62-78 e :234 (botão sem gate de papel)
  - Fontes: docs/pendencias/F-003-inventory-movements-sem-escrita.md:33 (front já setava user_id em transferItems)

<a id="a6-rastreabilidade-qr-track"></a>
## A.6. Rastreabilidade, QR e rastreio público (10 pendências)

- **Rastreamento público exigir segundo fator além do número do pedido** — ausente
  - Falta: Falta a decisão do dono sobre qual segundo dado o cliente sempre tem. Depois: redefinir get_public_tracking exigindo order_number junto desse dado, pôr o campo extra em PublicTrackingPage.tsx, registrar as consultas e limitar chamadas por IP. Hoje a busca só por número de pedido sequencial continua aberta.
  - Evidência: functions/public/get_public_tracking__3190b676b3e11018.sql:1 'get_public_tracking(p_job_id uuid DEFAULT NULL::uuid, p_order_number text DEFAULT NULL::text)' sem segundo parâmetro; devolve product, scheduled_date, production_photos, tracking_code (linhas 18-28); src/pages/PublicTrackingPage.tsx:81,87
  - Fontes: docs/qa/04-PLANO.md:502-519 (Etapa 025, SEG-03); 05-PROGRESSO.md:36
- **get_public_tracking devolve production_photos a anônimo** — ausente
  - Falta: Migration redefinindo get_public_tracking sem production_photos, ou gerando link curto depois da etapa 021, e ajuste da PublicTrackingPage. É DDL e muda o que o cliente vê, então depende da decisão do dono.
  - Evidência: origin/contexto functions/public/get_public_tracking__3190b676b3e11018.sql:9, :13 e :24 retornam 'production_photos'. functions.md:59 mostra grant para anon. src/pages/PublicTrackingPage.tsx:285-288 renderiza job.production_photos. src/lib/storage.ts:13 e :24-27 gravam URL assinada de 30 dias.
  - Fontes: docs/qa/04-PLANO.md:2842 (Etapa 147, SEG-07)
- **Botão 'QR Lote' abrir a etiqueta de lote** — morto
  - Falta: Ler o estado labelLots, montar LotLabelPrint com os lotes selecionados e conferir o formato do QR com o leitor da fábrica.
  - Evidência: src/pages/TraceabilityPage.tsx:79 tem `const [, setLabelLots] = useState<ProductionLot[]>([])`, e :332 só chama setLabelLots. Fora do próprio arquivo, 'LotLabelPrint' só aparece num comentário em src/components/qrcode/JobQRCode.tsx:104, então o componente nunca é montado.
  - Fontes: docs/qa/04-PLANO.md:3818 (Etapa 195, FUN-05)
- **Destino dos componentes órfãos de operação e cadastro** — ausente
  - Falta: Perguntar ao dono, um a um, se os fluxos de MachineDetailsModal, CreateLotModal, LotLabelPrint (destino previsto na etapa 195), OperatorCardDetailed e OperatorStatCard devem existir. Depois, integrar ou remover cada um conforme a resposta e registrar em 05-PROGRESSO.md. Nenhuma decisão foi registrada até agora.
  - Evidência: Os 5 arquivos existem em src/components/{machines,traceability,operators}/ com 0 importadores (grep pelo caminho e por `<Nome`). Todos estão em alertas.componentes_orfaos do baseline.json no contexto.
  - Fontes: docs/qa/04-PLANO.md:4235 (Etapa 216, CI-05); 05-PROGRESSO.md:304 [ ]
- **Rastreabilidade: editar/excluir lançamentos e exclusão lógica de lote** — ausente
  - Falta: Falta editar e excluir componente, movimentação e inspeção de lote, com janela de tempo e trilha. Falta exclusão lógica de production_lots. Não há coluna deleted_at nem equivalente no snapshot, então isso exige DDL.
  - Evidência: src/features/inventory/hooks/useTraceability.ts:210 insert de lote; :222-228 updateLot, que só é usado para status em src/components/traceability/LotDetailsModal.tsx:52; :255, :281 e :306 só fazem insert. Nenhum .delete() nem deleted_at nesse hook ou em TraceabilityPage.tsx. Snapshot production_lots
  - Fontes: docs/plano-190-etapas-261122.md:1116 (etapa 165)
- **QR do scanner abrindo deep link de modal** — parcial
  - Falta: O QR já é uma URL com id do job (/track?q=&j=) e o scanner a resolve. Mas o scanner mostra o job dentro da própria página em vez de navegar (PUSH) para ?modal=job&id=. Pela câmera do sistema, o QR abre a página pública /track, não o registro interno. Falta o e2e.
  - Evidência: src/components/qrcode/JobQRCode.tsx:26 gera qrValue = `${origin}/track?q=...&j=...`. src/components/qrcode/QRScanner.tsx:90-125 faz parse de j=/q=/JSON e consulta jobs via supabase, sem navigate (grep por 'navigate' no arquivo: nenhum resultado).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1659 (etapa 191)
- **Voltar pós-QR retorna ao scanner** — ausente
  - Falta: Depende da 191. Quando a leitura passar a navegar, é preciso passar state {from:'/scanner'}. Hoje não há navegação pós-leitura nem useBackNavigation. Falta o e2e QR → registro → Voltar → /scanner.
  - Evidência: QRScanner.tsx não tem navigate (grep sem resultado). Grep por 'useBackNavigation' em src: nenhum resultado. src/hooks/use-smart-back.ts:16 recebe só fallbackTo.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1667 (etapa 192)
- **F-001 — fotos no rastreio público expiram em 30 dias** — parcial
  - Falta: A RPC devolve jobs.production_photos, que guarda URLs assinadas de 30 dias do bucket privado production-photos. O ProductionPhotos renderiza a string direto em <img src>. Depois de 30 dias as fotos quebram no link público, e também nas OS arquivadas. Falta guardar o path e assinar sob demanda, ou expor as fotos por uma RPC ou edge function de rastreio.
  - Evidência: src/lib/storage.ts:7-26 (createSignedUrl de 30 dias); src/components/operator/ProductionRegistrationModal.tsx:153; src/features/packaging/services/packagingService.ts:193-196; src/components/production/ProductionPhotos.tsx:80,93 (src={photo}); storage.md production-photos 'público: não'; functions/p
  - Fontes: docs/pendencias/F-001-tracking-p-blico-track-sem-acesso.md:14-17 (payload com production_photos)
- **F-012 assinatura eletrônica só no cliente** — parcial
  - Falta: A senha é conferida no front, mas o banco não exige assinatura. Coordenador ou manager pode dar UPDATE em production_lots direto pela API sem passar pelo dialog. Falta impor isso no servidor, por exemplo com uma RPC security definer que receba e registre a assinatura, mais uma policy ou trigger, o que é DDL em produção. Falta também checar o erro do insert em security_events. Hoje a operação é aplicada e, se o log de assinatura falhar, o sucesso aparece do mesmo jeito.
  - Evidência: A policy 'Coordinators can manage production lots' é ALL para coordinator/manager, sem condição de assinatura (policies.md, linha de public.production_lots). O update direto está em TraceabilityPage.tsx:189-196. Em ElectronicSignatureDialog.tsx:91-98, o resultado de 'await supabase.from('security_ev
  - Fontes: docs/pendencias/F-012...md:15-16 (Impacto: gate bypassável) e :32-33
- **F-014 par JobQRCode e QRScanner verificado** — nao_verificavel
  - Falta: O código é compatível, mas não há teste do parsing do QRScanner (JSON, j= e q= ambíguo) nem leitura real verificada. Falta um teste unitário do handler de decodificação e uma leitura real de etiqueta.
  - Evidência: Não existe *.test.* em src/components/qrcode. A única referência em teste é JobDetailsModal.cancel.test.tsx, que não cobre o parsing.
  - Fontes: docs/pendencias/F-014...md:23-24 (Critério de aceite)

<a id="a7-embalagem"></a>
## A.7. Embalagem (5 pendências)

- **Validação do arquivo na foto de defeito de embalagem** — ausente
  - Falta: Chamar validateFileMagicBytes(file) e um limite de tamanho em packagingService.uploadDefectPhoto e no DefectTriageForm. Configurar limite e MIME no bucket production-photos (etapa 023).
  - Evidência: src/features/packaging/services/packagingService.ts:187-191 faz upload direto para 'production-photos' sem validar. Em DefectTriageForm.tsx só há accept="image/*" (:141). validateFileMagicBytes aparece só em ProductionRegistrationModal.tsx:143 e LotInspectionsTab.tsx:55. O snapshot storage.md mostra
  - Fontes: docs/qa/04-PLANO.md:2823 (Etapa 146, SEG-06)
- **Aplicar exceção de prazo por cliente/técnica em todos os cálculos de SLA** — parcial
  - Falta: A tela do quiosque de embalagem (PackagingKioskPage, a que o operador vê) chama computeSla sem overrides e sem o contexto jobs. PackagingDashboard (4 chamadas) e usePackagingSlaHeatmap também ignoram as exceções. resolveEffectiveSlaSettings segue sem uso e virou uma cópia inline dentro de computeSla. Falta ainda o dono confirmar quais clientes têm exceção: a tabela tem 0 linhas.
  - Evidência: src/features/packaging/hooks/usePackagingSettings.ts:61-86 aceita overrides e resolve inline. Já passam overrides: PackagingTaskCard.tsx:25, PackagingTaskDetail.tsx:34, PackagingSlaAlerts.tsx:18, PackagingStatsCards.tsx:20 e usePackagingOverdueCount.ts:45. Não passam: src/pages/PackagingKioskPage.ts
  - Fontes: docs/qa/04-PLANO.md:3766 (Etapa 192, FUN-02)
- **Teto na fila de embalagem e no recentOnly** — ausente
  - Falta: O listTasks precisa de status obrigatório ou de paginação e limite. O recentOnly precisa de um teto explícito e documentado (limit).
  - Evidência: src/features/packaging/services/packagingService.ts:60-74 só filtra por status se ele for passado e não tem limit. jobsService.getAll (src/features/*/services/jobsService.ts:118-123) usa recentOnly = or(status.neq.finished, created_at > 30 dias), sem limit. Esse getAll é chamado por useSchedulingDat
  - Fontes: docs/plano-190-etapas-261122.md:1164 (etapa 173)
- **Erro de carregamento na embalagem parece 'Fila zerada'** — ausente
  - Falta: Tratar isError de usePackagingQueue no PackagingKioskPage, com estado de erro e retry, antes de cair no vazio. Fazer o mesmo padrão em queryConfig/AppRoutes.
  - Evidência: src/pages/PackagingKioskPage.tsx:18 desestrutura só { data: tasks = [], isLoading, refetch }, sem isError. Na linha 66 fica isLoading ? ... : sorted.length === 0 ? <h2>Fila zerada</h2> (linha 73).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1758 (Próximos passos 2)
- **F-010 comportamento verificado em produção** — nao_verificavel
  - Falta: Os objetos existem em produção. Falta evidência de uso real, como um defeito registrado ou um despacho bloqueado. As sondas ROLLBACK e o 'tsuite.sql' citados no doc não estão no repo e não podem ser reproduzidos. Há ainda um detalhe no doc: a mensagem real do trigger é 'Envio retido pela embalagem em espera; use update_shipment_status', diferente da que o doc cita.
  - Evidência: stats.md:44 mostra packaging_defects com 0 linhas e stats.md:61 shipments com 0. A mensagem está em functions/public/preventdefault_hold_shipment_update__12ae32cb1ec02d01.sql:26.
  - Fontes: docs/pendencias/F-010...md:43-44 (Critério de aceite)

<a id="a8-operadores-turnos-gamificacao"></a>
## A.8. Operadores, turnos e gamificação (4 pendências)

- **Impedir resgate de recompensa além do saldo** — ausente
  - Falta: Falta uma função SECURITY DEFINER que calcule o saldo e insira o resgate na mesma transação, com GRANT e migration. useGamification precisa passar a chamá-la por rpc no lugar do SELECT+INSERT. Falta também o teste com duas abas simultâneas.
  - Evidência: src/hooks/useGamification.ts:224-239: lê reward_redemptions, calcula `currentBalance` (:230) e faz `supabase.from('reward_redemptions').insert(` (:239) sem transação; `git show origin/contexto:.../functions.md | grep -ic redeem` → 0.
  - Fontes: docs/qa/04-PLANO.md:2000 (Etapa 101, EST-04); 05-PROGRESSO.md:148
- **Agendar calculate-rankings** — parcial
  - Falta: A função foi corrigida e ganhou o botão 'Recalcular' (PRs #330 e #332), mas não há agendamento. O dono precisa aprovar a frequência, e falta criar o cron.schedule e provar em cron-runs.
  - Evidência: src/hooks/useGamification.ts:133 tem invoke('calculate-rankings'). No cron.md do snapshot não há job para calculate-rankings. stats.md: operator_rankings com 0 linhas.
  - Fontes: docs/qa/04-PLANO.md:3908 (Etapa 201, EDG-05)
- **Perfil de operador com navegação reduzida** — ausente
  - Falta: O MainLayout não condiciona nada ao papel: AssistantButton, QuickFavoritesBar, SystemOnboarding e MobileQuickActions aparecem para todos. Falta o modo 'operação' via useAuth/role no MainLayout e o e2e logado como operador.
  - Evidência: src/components/layout/MainLayout.tsx:155-158 QuickFavoritesBar, :274 MobileQuickActions, :281 AssistantButton, :289 SystemOnboarding, todos sem condição de papel (grep 'role ===|isOperator' no arquivo sem resultado); grep 'role|operator' em AssistantButton.tsx/QuickFavoritesBar.tsx sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1039 etapa 115
- **Passagem de turno com links de contexto** — ausente
  - Falta: Permitir anexar links de visão e de job à passagem e renderizá-los clicáveis. A tabela public.shift_handovers não tem coluna de links, então seria preciso DDL (item 8 do Fluxo Git, decisão do dono) ou parsear general_notes. Falta o e2e.
  - Evidência: Grep por 'link|url|href|modal=job' em src/components/shift/CreateHandoverModal.tsx e HandoverDetailsModal.tsx: nenhum resultado. No snapshot, tables/public/shift_handovers.md tem só id, shift_date, shift_type, outgoing/incoming_operator_id, machine_id, status, general_notes e timestamps.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1651 (etapa 190)

<a id="a9-analytics-bi-oee-kpi"></a>
## A.9. Indicadores: BI, OEE, KPIs e painéis (12 pendências)

- **Gêmeo Digital mostra OEE 92,4% sem dado** — ausente
  - Falta: Trocar `|| 92.4` por `?? null` e mostrar estado vazio sem veredito quando não houver dado; corrigir o rótulo 'Frota Ativa'.
  - Evidência: src/pages/DigitalTwin.tsx:35 `const oee = kpiData?.productivityByTechnique?.[0]?.occupancyRate || 92.4;`; :110 `{oee > 90 ? 'Excelente' : 'Abaixo da Meta'}`; :119 'Frota Ativa'; rota /digital-twin em src/routes/AppRoutes.tsx:228
  - Fontes: docs/qa/04-PLANO.md:1356 Etapa 068 (UI-11)
- **Alertas fixos do Gêmeo Digital** — fabricado
  - Falta: Remover o bloco 'Alertas de Espelhamento', que gera cartões fixos ('MÁQUINA {i+2} / Variação térmica detectada / SINCRO OK') a partir de [1,2], ou ligá-lo a maintenance_alerts se o dono quiser manter a área.
  - Evidência: src/pages/DigitalTwin.tsx:157-169 `{[1, 2].map(i => ( ... MÁQUINA {i + 2} ... Variação térmica detectada ... SINCRO OK`
  - Fontes: docs/qa/04-PLANO.md:1379 Etapa 069 (UI-11)
- **Projeção de prazo do BI com constantes inventadas** — fabricado
  - Falta: Somar a quantity das OS pendentes de biMetrics.periodJobsList, derivar a cadência da produção concluída no período, tirar a jornada de business_config se existir e mostrar 'sem base para projeção' quando faltar histórico.
  - Evidência: src/features/analytics/components/bi/BIAIInsights.tsx:57-60 `const avgPiecesPerHour = 52; const totalRemainingPieces = biMetrics.toDoJobs * 85; ... (hoursToClear / 7.5)`
  - Fontes: docs/qa/04-PLANO.md:1402 Etapa 070 (UI-12)
- **Filtro por Studio do BI com técnicas inexistentes** — ausente
  - Falta: Falta o dono confirmar se a segmentação por Studio existe. Se existir: corrigir o de-para para os slugs reais (fiber-laser, silk-textile, laser-co2...) e deixar uma única fonte em biConstants.ts, usada pelas 3 telas. Se não existir: remover o filtro. Hoje o de-para está triplicado: BIDashboard com mapa local, biConstants.STUDIO_MAP e FuturisticBI por includes('Laser'/'UV').
  - Evidência: src/pages/BIDashboard.tsx:91-95 studioMap local com 'uv-print','sublimation','pad-printing','silkscreen','embroidery','laser-fiber'; src/constants/biConstants.ts:44-48 STUDIO_MAP igual; src/features/analytics/components/bi/FuturisticBI.tsx:86-89,114-116 por includes('Laser'/'UV'); nas migrations só 
  - Fontes: docs/qa/04-PLANO.md:1448 Etapa 072 (UI-14)
- **Estado vazio nas seis tabelas que mostram só o cabeçalho** — ausente
  - Falta: Falta uma linha de estado vazio (colSpan com mensagem específica) ou EmptyState em EnergyDashboard 'Últimas Leituras', na tabela de utilização do BINormalView, no BIComparisonView, no KPIMachinesTab (inclusive com o filtro de busca sem resultado) e nas outras duas do módulo BI. O plano não as nomeia e não as localizei.
  - Evidência: src/pages/EnergyDashboard.tsx:153-166: `consumption.slice(0, 15).map(...)` sem ramo vazio; BIComparisonView.tsx:137 `biMetrics.machineUtilization.map(` sem ramo vazio; KPIMachinesTab.tsx:86-88 `.filter(...).map(` sem ramo vazio; BINormalView.tsx:99-102 só tem BIEmptyState para a tela inteira, e a ta
  - Fontes: docs/qa/04-PLANO.md:2150 (Etapa 110, UI-23); 05-PROGRESSO.md:267
- **Botões 'Configurar indicador' em KPIOverviewTab** — ausente
  - Falta: Os dois botões de ícone seguem sem onClick. Falta ligar à ação de configurar/detalhar o indicador, se existir, ou removê-los e registrar em Achados novos.
  - Evidência: src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:43 e :83 '<Button variant="ghost" size="icon" className="h-6 w-6" aria-label="Configurar indicador"><Settings2 .../></Button>', sem onClick.
  - Fontes: docs/qa/04-PLANO.md:3355 Etapa 172
- **Botões 'Ver todas as previsões' (PredictiveAnalyticsWidget) e 'Agendar Intervenção' (OEERecommendations)** — ausente
  - Falta: Os dois botões seguem sem onClick. Falta navegar para a lista de previsões e ligar 'Agendar Intervenção' à criação de manutenção, se houver mutation para isso. Se não houver, falta remover os botões e registrar em Achados novos.
  - Evidência: src/components/dashboard/PredictiveAnalyticsWidget.tsx:95 '<Button variant="ghost" size="sm" ...>Ver todas as {predictions.length} previsões', sem onClick. src/features/analytics/components/oee/OEERecommendations.tsx:100 '<Button variant="ghost" ...>Agendar Intervenção', sem onClick.
  - Fontes: docs/qa/04-PLANO.md:3415 Etapa 175
- **Persistir a meta do painel executivo em business_config** — ausente
  - Falta: Gravar e ler a meta via useBusinessConfig, com 85 como reserva, e mostrar erro se a gravação falhar. Falta o dono decidir se a meta é única ou por técnica.
  - Evidência: src/pages/ExecutiveDashboard.tsx:43 tem `useState<number>(85)`. handleSaveGoal (:95-104) só faz setGlobalGoal e toast 'Meta global atualizada'. Não há referência a business_config nem a useBusinessConfig no arquivo.
  - Fontes: docs/qa/04-PLANO.md:3846 (Etapa 197, FUN-07)
- **SPC: editar/inativar parâmetro e corrigir/anular medição com trilha** — ausente
  - Falta: Falta mutation e tela para editar limites e inativar parâmetro; a coluna is_active já existe. Para corrigir ou anular medição com trilha (quem e por quê) falta policy de UPDATE em spc_measurements, que hoje não existe, e provavelmente colunas de anulação e motivo. Isso é DDL em produção.
  - Evidência: src/features/analytics/hooks/useSPC.ts:153-169 tem createParameter (insert); :179-224 addMeasurement (insert); :261-265 acknowledgeAlert (update de alerta); :281-320 calculateControlLimits só regrava os limites calculados. Não há mutation de edição, inativação ou correção. src/pages/SPCDashboard.tsx
  - Fontes: docs/plano-190-etapas-261122.md:1110 (etapa 164)
- **Energia: editar/excluir leitura e gestão de metas** — morto
  - Falta: Falta mutation e tela para editar e excluir leitura com trilha; as policies de UPDATE e DELETE já existem. Falta também uma tela de metas que use createTarget, ou então remover o createTarget.
  - Evidência: src/features/analytics/hooks/useEnergy.ts:247-260 addConsumption (insert); :272-276 resolveAlert (update em alertas); :289-293 createTarget, exportado em :321. No grep em src/**/*.tsx, createTarget não tem nenhum chamador; src/pages/EnergyDashboard.tsx:30 só usa addConsumption. Snapshot energy_consu
  - Fontes: docs/plano-190-etapas-261122.md:1122 (etapa 166)
- **Registro de perda e de parada de máquina na interface** — parcial
  - Falta: A perda já é registrada pela aba Perdas do JobDetailsModal (PR #325). Falta: (a) tela para registrar e encerrar parada de máquina, porque o useMachineDowntime continua sem nenhum consumidor; (b) filtro e limite na consulta de perdas, porque OEELossesChart chama useProductionLosses() sem filtro e baixa todas as perdas; (c) entrada de perda na tela do operador.
  - Evidência: src/components/jobs/JobLossesTab.tsx:33 e :50 chamam recordLossAsync; JobDetailsModal.tsx:330 tem a aba 'losses'. O snapshot production_losses.md tem a policy INSERT 'Active roles can insert losses'. useMachineDowntime só aparece em src/features/production/index.ts:6 e na própria definição. src/feat
  - Fontes: docs/plano-190-etapas-261122.md:1134 (etapa 168)
- **Alternativa textual para gráficos de BI** — ausente
  - Falta: Os gráficos de BI/OEE/executivo não têm <details> 'Ver dados' com tabela acessível nem aria-label de resumo no container. Também não há e2e/axe dedicado.
  - Evidência: grep 'Ver dados|<details|ChartDataTable|accessibilityLayer' em src/**/*.tsx sem resultado; não há role="img" com aria-label em containers de gráfico
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:863 etapa 93

<a id="a10-notificacoes-alertas-email-push"></a>
## A.10. Notificações, alertas, e-mail e push (21 pendências)

- **SMTP próprio (Resend) no Supabase Auth e limite de envio** — ausente
  - Falta: Configurar o SMTP (smtp.resend.com, porta 465, usuário resend, senha = chave fornecida pelo dono) com um remetente de domínio verificado, e subir rate_limit_email_sent para algo como 30/h. Sem isso, nenhum e-mail de autenticação chega, e as etapas 005, 006 e 009 não podem ser verificadas.
  - Evidência: git show origin/contexto:docs/contexto/supabase/auth.md → linhas 284-290: smtp_admin_email null, smtp_host null, smtp_pass null, smtp_port null, smtp_user null; linha 239 '"rate_limit_email_sent": 2'
  - Fontes: docs/qa/04-PLANO.md:179-196 (Etapa 008, AUT-02); 05-PROGRESSO.md:19
- **Templates de e-mail de autenticação em PT-BR** — ausente
  - Falta: Trocar assunto e corpo dos templates Recovery, Confirmation e Invite por texto em português com o nome FAST GRAVAÇÕES, mantendo {{ .ConfirmationURL }}. Deve ser feito depois da etapa 008.
  - Evidência: auth.md (snapshot) linha 188 '"mailer_subjects_recovery": "Reset your password"', linha 161 '"mailer_subjects_confirmation": "Confirm your email address"', linha 181 'mailer_subjects_invite: "You've been invited"', linha 216 corpo '<h2>Reset your password</h2>...'
  - Fontes: docs/qa/04-PLANO.md:198-215 (Etapa 009, AUT-02); 05-PROGRESSO.md:20
- **Remetente de e-mail no domínio da empresa (RESEND_FROM)** — ausente
  - Falta: Criar um helper em _shared que leia RESEND_FROM e trocar as 6 ocorrências. Depende do dono: domínio verificado no Resend (etapa 008), RESEND_API_KEY e RESEND_FROM provisionados e o endereço de remetente escolhido.
  - Evidência: grep 'resend.dev' acha tpm-notifications/index.ts:88, send-loss-risk-alert/index.ts:177, send-email-report/index.ts:347, send-tpm-email/index.ts:135, new-device-alert/index.ts:172 e cron-alert-email/index.ts:50. grep RESEND_FROM em supabase/functions não acha nada. O snapshot de secrets não tem RESE
  - Fontes: docs/qa/04-PLANO.md:2458 (Etapa 127, INT-06)
- **Push conta sucesso sem chaves VAPID** — ausente
  - Falta: Sem as chaves VAPID, devolver erro de configuração antes de buscar as inscrições, ou ao menos não incrementar successCount e gravar a notificação como falha.
  - Evidência: supabase/functions/send-push-notification/index.ts:348-350 tem o comentário 'Fallback: log that push would be sent (VAPID not configured)', registra no console e faz successCount++. Em :376, status 'sent' quando successCount > 0. Os segredos VAPID existem (edge-functions.md:55-57), então hoje o defe
  - Fontes: docs/qa/04-PLANO.md:2496 (Etapa 129, INT-08)
- **Fuso America/Sao_Paulo em e-mails e PDF** — parcial
  - Falta: metrics-collector já calcula o início do dia no fuso operacional. Falta passar { timeZone: 'America/Sao_Paulo' } nos três toLocaleString.
  - Evidência: Sem timeZone: pdf-generator/index.ts:121, send-tpm-email/index.ts:119 e send-loss-risk-alert/index.ts:151 ainda usam toLocaleString('pt-BR'). Já corrigido: metrics-collector/index.ts:16-20 usa startOfOperationalDayUtc(new Date()). Referência: new-device-alert/index.ts:165-166.
  - Fontes: docs/qa/04-PLANO.md:2610 (Etapa 135, EDG-12)
- **Mecanismo único de preferências de notificação** — morto
  - Falta: Montar useNotificationPreferences em SettingsNotificationsTab, ligar shouldNotify no ponto de exibição e remover PushNotificationManager, que usa a mesma chave de localStorage.
  - Evidência: Os dois só aparecem nos próprios arquivos e no barril src/features/notifications/index.ts:5,18. Os dois usam a chave 'notification-preferences': useNotificationPreferences.ts:79 e PushNotificationManager.tsx:32,37. SettingsNotificationsTab.tsx só importa usePushSubscription (:8).
  - Fontes: docs/qa/04-PLANO.md:3860 (Etapa 198, FUN-08)
- **Fechar a escrita direta do cliente em tpm_notification_logs** — ausente
  - Falta: Mover a gravação feita pelo botão de teste (useTPMNotifications.ts:209/234) para a função tpm-notifications ou send-tpm-email e depois remover a policy de INSERT do cliente. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:293 mostra a policy de INSERT com `(user_id IS NULL)`. src/features/notifications/hooks/useTPMNotifications.ts:209 faz `.from('tpm_notification_logs').insert` no navegador.
  - Fontes: docs/qa/04-PLANO.md:4374 (Etapa 223, BD-12); 05-PROGRESSO.md:83 [ ] aprovação do dono
- **Chat mostrando as mensagens mais recentes** — ausente
  - Falta: Buscar as mensagens mais recentes (ascending:false com limit), inverter na exibição e paginar para trás ao rolar.
  - Evidência: src/components/chat/QuickChat.tsx:44-45 faz .order('created_at', { ascending: true }).limit(100). O componente está montado em src/pages/Index.tsx.
  - Fontes: docs/plano-190-etapas-261122.md:1146 (etapa 170)
- **Notificação navega ao contexto exato** — ausente
  - Falta: Usar o action_url (que já é mapeado de push_notifications.data.route) para navegar ao clicar no item de NotificationsList, com state {from:'/notifications'} e deep link do job (?modal=job&id=). O NotificationsContext guarda href, mas ninguém lê nem renderiza essa lista.
  - Evidência: useNotifications.ts:101 monta action_url a partir de metadata.route, e NotificationsPage.tsx:148 o repassa em metadata. NotificationsList.tsx:62,104,113 só tem markAsRead, delete e dismiss, sem navigate. Grep por 'navigate(' em src/features/notifications e em src/contexts/NotificationsContext.tsx: n
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1563 (etapa 179)
- **Push abre o deep link correto** — parcial
  - Falta: O handler notificationclick existe e usa matchAll+navigate, mas o destino quebra: o fallback do SW e os payloads mandam '/seguranca', rota que não existe (a rota real é /security) e cai em NotFound. É preciso corrigir a URL e enviar deep link por job/alerta. Também falta o teste manual documentado.
  - Evidência: public/sw.js:155-181 trata notificationclick com urlToOpen = data?.url || '/seguranca'. supabase/functions/new-device-alert/index.ts:285 manda url: '/seguranca'. src/features/notifications/hooks/useWebPushNotifications.ts:197 também manda data:{url:'/seguranca'}. src/routes/AppRoutes.tsx:262 registr
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1571 (etapa 180)
- **Toast de alerta crítico com ação 'Ver job'** — ausente
  - Falta: Os alertas de useSmartDelayAlerts, useTechniqueCapacityAlerts e usePriorityEscalation viram toast com action para navegar e sem auto-dismiss quando críticos. Hoje eles vão para o NotificationsContext em memória, cuja lista nenhum componente lê: o alerta crítico 'Job Excedeu Tempo' não aparece na tela.
  - Evidência: Em src/hooks/useSmartDelayAlerts.ts:41-46 e 56-61, add({... href:'/alerts'}) é chamado via useNotificationsContext (linha 18). src/contexts/NotificationsContext.tsx:25-38 só guarda em useState. Grep por 'useNotificationsContext': todos os consumidores (useSmartDelayAlerts, useTechniqueCapacityAlerts
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1579 (etapa 181)
- **Marcar como lida sem perder lugar + desfazer** — parcial
  - Falta: O item não some, porque a lista não filtra por lida. Faltam o optimistic update (hoje há invalidate e refetch completo) e o 'desfazer'. Falta o e2e.
  - Evidência: src/features/notifications/hooks/useNotifications.ts:147-185: o mutation de markAsRead invalida 4 queries no onSuccess, sem onMutate e sem undo. NotificationsPage.tsx:156-161 filtra só por tab, severidade e busca.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1595 (etapa 183)
- **Sincronizar contadores de notificação entre abas** — ausente
  - Falta: Publicar 'notifications:changed' entre abas e invalidar a query nas demais. Falta o teste com duas abas.
  - Evidência: Não há BroadcastChannel nem tabSync em src (grep sem resultado). O contador vem de useNotifications por aba (MainLayout.tsx:57, 177, 205).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1611 (etapa 185)
- **F-002 — gestor não recebe aviso em tempo real de nova solicitação** — parcial
  - Falta: useRealtimeResetRequests assina postgres_changes em password_reset_requests, mas a tabela não está na publication supabase_realtime, então o aviso nunca dispara. Falta uma migration adicionando a tabela à publication. É DDL em produção (item 8), fica com o dono.
  - Evidência: src/hooks/useRealtimeResetRequests.tsx:13 `useRealtimeChannel('password-reset-notifications', [{ table: 'password_reset_requests' }]`; realtime.md 'Tabelas publicadas' lista só blocked_ips, packaging_defects, packaging_tasks, push_notifications, security_events; tables/public/password_reset_requests
  - Fontes: docs/pendencias/F-002-reset-de-senha-inacess-vel.md:26 (fluxo de aprovação do gestor)
- **F-008 — Web Push nunca verificado em produção** — nao_verificavel
  - Falta: Não há nenhuma assinatura em push_subscriptions, então o envio cifrado nunca rodou em produção. A chave pública VAPID está fixa no front e não dá para comparar com o segredo VAPID_PUBLIC_KEY, cujo valor fica oculto. Falta: um navegador real assinar, disparar send-push-notification e confirmar a entrega (resposta 201 do push service). VITE_VAPID_PUBLIC_KEY também não está em env nenhum.
  - Evidência: stats.md:60 public.push_subscriptions 0 linhas; src/features/notifications/hooks/useWebPushNotifications.ts:15 e usePushSubscription.ts:21 (chave fixa); edge-functions.md Secrets: VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT (valores ocultos); docs/agentes/vercel-deploy.md:65-66
  - Fontes: docs/pendencias/F-008-web-push-sem-criptografia.md:21-31 (ressalva de produção e critério de aceite)
- **F-008 — notificações do sistema não viram Web Push automaticamente** — parcial
  - Falta: Os ~1,7 mil registros de push_notifications são gravados, mas nenhum trigger, cron ou função do banco chama send-push-notification. Só new-device-alert e os botões de teste em Configurações disparam push. Falta um dispatcher (trigger com pg_net ou cron) para entregar push_notifications como Web Push, se for esse o comportamento esperado.
  - Evidência: stats.md:24 push_notifications ~1.7k; functions.md: `grep -c send-push` → 0; triggers.md sem trigger de envio; cron.md sem job de push; único chamador servidor: supabase/functions/new-device-alert/index.ts:293
  - Fontes: docs/pendencias/F-008-web-push-sem-criptografia.md:12-13 (impacto: push nunca funcionou)
- **F-008 — regras de papel conflitantes para broadcast** — parcial
  - Falta: O primeiro guard exige coordinator ou admin; o segundo exige admin ou manager. Na prática só admin (ou quem tem coordinator e manager ao mesmo tempo) consegue broadcast, contrariando os dois comentários. Falta unificar a regra.
  - Evidência: supabase/functions/send-push-notification/index.ts:225-244 (['coordinator','admin']) e :246-261 (.in('role',['admin','manager']))
  - Fontes: docs/pendencias/F-008-web-push-sem-criptografia.md:15-19
- **F-011 push com inscrição real e envio em massa** — parcial
  - Falta: Ninguém se inscreveu em push em produção. Falta inscrever ao menos um dispositivo real, o que exige alguém permitir notificações no navegador ou celular. Depois, falta disparar send-push-notification e conferir sent>0.
  - Evidência: stats.md:60 mostra public.push_subscriptions com 0 linhas. Os secrets VAPID_* existem (edge-functions.md:55-57).
  - Fontes: docs/pendencias/F-011...md:41-42 (Critério push)
- **F-011 envio real de e-mail TPM e risco de perda** — ausente
  - Falta: Criar a conta Resend e configurar o secret RESEND_API_KEY no Supabase. Hoje send-tpm-email e send-loss-risk-alert devolvem success:false com reason email_provider_not_configured.
  - Evidência: A lista de secrets em edge-functions.md:42-57 não tem RESEND_API_KEY. O retorno está em send-tpm-email/index.ts:148-151 e send-loss-risk-alert/index.ts:201-204.
  - Fontes: docs/pendencias/F-011...md:37 (Pendente: envio real por email)
- **F-011 botão de teste de e-mail no painel TPM** — parcial
  - Falta: Hoje o teste de email/whatsapp só grava log 'provider_not_configured' e não chama provedor nenhum. Falta fazer sendTestNotification invocar a edge function send-tpm-email no canal email, tratando a resposta success:false. Mesmo com a chave Resend, o botão continuaria sem entregar.
  - Evidência: Em useTPMNotifications.ts:207-224, email e whatsapp fazem só um insert em tpm_notification_logs, um toast.error e retornam success:false. Nenhuma chamada a functions.invoke('send-tpm-email') existe em src (grep vazio).
  - Fontes: docs/pendencias/F-011...md:38 (Pendente: teste manual no painel)
- **F-011 canal WhatsApp** — ausente
  - Falta: Falta uma decisão de negócio: contratar e prover um provedor WhatsApp Business API (credencial e edge function de envio). Sem isso o canal só falha de forma explícita.
  - Evidência: Não há secret de WhatsApp (edge-functions.md:42-57). useTPMNotifications.ts:207 trata whatsapp junto com email, sem provedor.
  - Fontes: docs/pendencias/F-011...md:39 e :42 (WhatsApp)

<a id="a11-ia-assistente-ml"></a>
## A.11. IA: assistente técnico e previsões (5 pendências)

- **Destino do assistente técnico (LOVABLE_API_KEY ausente)** — ausente
  - Falta: Falta a decisão do dono. Se o assistente for ativado: escolher o provedor e criar o segredo. Se for desativado: tirar a rota /assistant e o item 'Assistente IA' do menu. Hoje cada pergunta falha.
  - Evidência: supabase/functions/technical-assistant/index.ts:469-472 'const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY"); if (!LOVABLE_API_KEY) { throw new Error("LOVABLE_API_KEY is not configured");'; Secrets do snapshot sem LOVABLE_API_KEY; src/routes/AppRoutes.tsx:248 rota '/assistant'; sidebarNavConfig.
  - Fontes: docs/qa/04-PLANO.md:369-386 (Etapa 018, INT-01); 05-PROGRESSO.md:29
- **Painel de IA com diagnóstico inventado e nome de operador** — fabricado
  - Falta: Falta o dono escolher entre (a) remover os blocos de OperatorProductivityPage e LogisticsPage e apagar AIWorkforceAdvisor ou (b) aplicar DemoDataBadge. Hoje nenhum dos dois foi feito, e a LogisticsPage ainda mostra 'Margem Logística 8.4%' e uma recomendação fixa de transportadora.
  - Evidência: src/components/operators/AIWorkforceAdvisor.tsx:23 'O operador Ricardo Silva demonstra alta aptidão em Laser...'; :29 'alocação de 3 operadores extras na Sexta-feira...'; src/pages/OperatorProductivityPage.tsx:137 `<AIWorkforceAdvisor />` sem DemoDataBadge; src/pages/LogisticsPage.tsx:388-393 '8.4%'
  - Fontes: docs/qa/04-PLANO.md:1471 Etapa 073 (UI-15)
- **Rate limit por usuário no technical-assistant** — ausente
  - Falta: Aplicar checkRateLimit com a identidade do usuário logo após authenticate(). O teto por hora precisa ser combinado com o dono. Fazer antes de ligar a chave de IA (etapa 018).
  - Evidência: supabase/functions/technical-assistant/index.ts:426-435 só autentica. A única ocorrência de 429 (:518-520) repassa o 429 do provedor externo. grep checkRateLimit no arquivo não acha nada.
  - Fontes: docs/qa/04-PLANO.md:2477 (Etapa 128, INT-07)
- **ml-predictions desativa antes de inserir, sem transação** — ausente
  - Falta: Fazer uma função transacional no banco (exige aprovação do dono, DDL) ou inverter a ordem para inserir antes de desativar. Checar o erro da desativação.
  - Evidência: supabase/functions/ml-predictions/index.ts:229-234 faz update is_active=false sem checar o erro e só depois insere (:236-250). Com insertError, faz 'continue' (:252-255) e a máquina fica sem previsão ativa.
  - Fontes: docs/qa/04-PLANO.md:2648 (Etapa 137, EDG-14)
- **Assistente técnico: menções viram deep links** — ausente
  - Falta: Renderizar menções de job/máquina como Link com state {from:'/assistant'}. O ReactMarkdown só customiza code/mermaid. Achado colateral (fora do escopo da etapa): há um bloco hardcoded que mostra SafetyAlert 'Bypass autorizado' quando o texto contém '800 mm/s'.
  - Evidência: src/components/technical-assistant/ChatMessage.tsx:70-84 tem components={{ code(...) }} sem 'a' nem Link. As linhas 85-94 têm content.includes('800 mm/s') && <SafetyAlert ... onConfirm={() => toast.success("Bypass autorizado")}>.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1683 (etapa 194)

<a id="a12-conhecimento-documentos"></a>
## A.12. Base de conhecimento e documentos (1 pendências)

- **Edição de materiais e dicas da ficha técnica** — ausente
  - Falta: Falta mutation de update para technical_sheet_materials e technical_sheet_tips, e a edição inline na ficha.
  - Evidência: src/hooks/technical-sheets/useTechnicalSheetMutations.ts tem materiais com insert em :157 e delete em :182, e dicas com insert em :199 e delete em :222. O único update é de passos (:123).
  - Fontes: docs/plano-190-etapas-261122.md:1170 (etapa 174)

<a id="a13-integracoes-bitrix-erp-webhooks"></a>
## A.13. Integrações: Bitrix24, ERP e webhooks (11 pendências)

- **Destino da integração Bitrix24 (sem segredos)** — ausente
  - Falta: Falta a decisão do dono. Se a integração for mantida: criar as 8 credenciais BITRIX24_* e provar com uma sincronização manual que grava em bitrix24_sync_history. Se for desativada: tirar a chamada do front, o item de menu e a rota. Hoje a tela continua no menu e mostra histórico antigo sem credencial alguma.
  - Evidência: Secrets do snapshot sem nenhum BITRIX24_*; src/routes/AppRoutes.tsx:260 rota '/integrations/bitrix24'; src/components/layout/sidebar/sidebarNavConfig.ts:112 item 'Bitrix24'; front ainda chama bitrix24-sync em src/features/admin/hooks/useBitrix24Sync.ts, src/features/admin/services/integrationsServic
  - Fontes: docs/qa/04-PLANO.md:350-367 (Etapa 017, INT-01); 05-PROGRESSO.md:28
- **Autenticação x-api-key do erp-api** — parcial
  - Falta: A tabela foi recriada (PR #277) e a função grava last_used_at (PR #333). Faltam: (1) a decisão do dono sobre se existe um ERP consumindo a API; (2) as colunas expires_at e scopes previstas no plano; (3) uma RLS que negue tudo para authenticated: hoje existe a policy 'Managers can manage API keys' (ALL, role public, has_role manager), contrariando a armadilha do plano; (4) algum jeito de emitir chave: não há tela nem rota, e a tabela tem 0 linhas, então toda chamada com x-api-key ainda é recusada; (5) a verificação 200/401 com chave válida e inválida, que não foi registrada. O 05-PROGRESSO:113 segue [ ].
  - Evidência: origin/contexto tables/public/erp_api_keys.md: colunas id,name,key_hash,is_active,created_by,created_at,last_used_at (sem expires_at/scopes); policies.md:69 'Managers can manage API keys | ALL | PERMISSIVE | public | app_private.has_role(...,'manager')'; stats.md:73 erp_api_keys 0 linhas; `grep -rln
  - Fontes: docs/qa/04-PLANO.md:1219 Etapa 062 (EDG-04)
- **bitrix24-sync atualiza só status na OS existente** — ausente
  - Falta: O ramo de atualização ainda grava apenas status e updated_at e não verifica o { error }; o insert também não verifica. Faltam: reaproveitar o jobData com os campos que o dono aceitar sobrescrever, desestruturar o error nas duas chamadas e devolver o erro para logSyncHistory. Depende antes da decisão da etapa 017 sobre a integração.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:746-754 `await supabase.from('jobs').update({ status, updated_at: ... }).eq('id', existingJob.id); return { updated: orderNumber };` e :778 `await supabase.from('jobs').insert(jobData);` sem checar o erro
  - Fontes: docs/qa/04-PLANO.md:1265 Etapa 064 (EDG-06)
- **Verificação única de assinatura no webhook do Bitrix** — ausente
  - Falta: Remover o segundo bloco, que usa BITRIX24_WEBHOOK_TOKEN, e deixar só verifyBitrixWebhookSecret. Exigir o segredo no cabeçalho. Antes disso o dono precisa decidir sobre a integração (etapa 017) e provisionar BITRIX24_WEBHOOK_SECRET; nenhum dos dois segredos existe hoje.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:870-878 tem verifyBitrixWebhookSecret, chamada em :901. Em :993-1006, no case 'webhook', há uma segunda checagem com Deno.env.get('BITRIX24_WEBHOOK_TOKEN') e aceita url.searchParams.get('token'). A seção Secrets de origin/contexto edge-functions.md (linhas 4
  - Fontes: docs/qa/04-PLANO.md:2382 (Etapa 123, INT-02)
- **Sync do Bitrix registra sucesso mesmo quando a gravação falha** — ausente
  - Falta: Desestruturar { error } nos insert/update de jobs da sync em lote e do webhook. No erro, mandar o item para errors (ou devolver { error } no webhook), para que logSyncHistory grave 'error'.
  - Evidência: bitrix24-sync/index.ts:641-649 faz 'await supabase.from("jobs").update(...)' e 'insert(jobData)' sem checar o retorno, e em seguida synced.push(orderNumber) em :651. Em :747-754 e :779 o webhook faz update/insert sem checar e retorna { updated } ou { created }. Em :1011-1019, logSyncHistory grava 's
  - Fontes: docs/qa/04-PLANO.md:2401 (Etapa 124, INT-03)
- **Paginação de crm.deal.list no Bitrix** — ausente
  - Falta: Fazer um laço com 'start' e 'next' e um teto de páginas, acumulando os negócios e registrando o total da API contra o total importado.
  - Evidência: bitrix24-sync/index.ts:596-598 chama callBitrix('crm.deal.list', { filter, select }) sem start. Em :600, 'const deals = result.result || []' ignora result.next.
  - Fontes: docs/qa/04-PLANO.md:2439 (Etapa 126, INT-05)
- **Master API exibe chave VITE_* e documenta rotas inexistentes** — ausente
  - Falta: Remover o campo 'API Secret Key' que lê VITE_MASTER_API_DISPLAY_KEY e alinhar a lista de rotas ao que erp-api serve. Depende do dono: conferir se a variável existe na Vercel e, se existir, rotacionar a chave (exige aprovação).
  - Evidência: src/pages/MasterAPIPage.tsx:27 tem 'useState(import.meta.env.VITE_MASTER_API_DISPLAY_KEY ?? '')'; :74 tem o rótulo 'API Secret Key'; :36-39 anuncia /api/v1/jobs, /api/v1/inventory e /api/v1/machines/:id. A rota fica ativa em src/routes/AppRoutes.tsx:264 (/master-api).
  - Fontes: docs/qa/04-PLANO.md:2515 (Etapa 130, INT-09)
- **Tornar RESTRICTIVE o bloqueio em bitrix24_oauth_tokens** — ausente
  - Falta: Recriar a policy como AS RESTRICTIVE. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:23 mostra `public.bitrix24_oauth_tokens | Service role only access | ALL | PERMISSIVE | public | false | false`.
  - Fontes: docs/qa/04-PLANO.md:4475 (Etapa 228, BD-13); 05-PROGRESSO.md:165 [ ] aprovação do dono
- **Tornar RESTRICTIVE o bloqueio em bitrix24_oauth_states** — ausente
  - Falta: Recriar a policy como AS RESTRICTIVE. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:22 mostra `public.bitrix24_oauth_states | Service role only access | ALL | PERMISSIVE | public | false | false`.
  - Fontes: docs/qa/04-PLANO.md:4494 (Etapa 229, BD-13); 05-PROGRESSO.md:166 [ ] aprovação do dono
- **Bitrix24/Integrações: Voltar padrão e links externos sinalizados** — ausente
  - Falta: Trocar o botão manual '← Voltar para Integrações' pelo BackButton/Link padrão e marcar links externos com ícone, target=_blank, rel=noopener e aria-label 'abre em nova aba'. Faltam axe e e2e.
  - Evidência: src/components/integrations/IntegrationHub.tsx:60-62 tem <Button variant="ghost" onClick={() => setShowBitrix24(false)}>← Voltar para Integrações. Grep por 'target="_blank"' em Bitrix24ConfigPage.tsx e src/components/integrations: nenhum resultado.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1675 (etapa 193)
- **Linha de base — integração Bitrix24 inoperante (webhook-handler logged_only, bitrix24-sync sem segredos)** — parcial
  - Falta: webhook-handler só registra a chamada (logged_only) e é chamado apenas pelo SimulationDashboard. bitrix24-sync tem verify_jwt=false por design e valida BITRIX24_WEBHOOK_SECRET de forma fail-closed, mas nenhum segredo BITRIX24_* está configurado: o webhook rejeita tudo e o push/OAuth não tem credenciais. O dono precisa fornecer os segredos Bitrix24 e o webhook-handler precisa ser removido ou redirecionado.
  - Evidência: supabase/functions/webhook-handler/index.ts:175,187,199 'logged_only'; src/lib/simulation.ts:117 (único chamador); supabase/config.toml:34-36 verify_jwt=false; supabase/functions/bitrix24-sync/index.ts:7-17 e :871-876 (sem segredo → rejeita); edge-functions.md Secrets sem nenhum BITRIX24_*
  - Fontes: docs/pendencias/_linha-de-base.md:34,38 (webhook-handler logged_only; PENDENCIAS.md item 2 Bitrix verify_jwt)

<a id="a14-relatorios-exportacao"></a>
## A.14. Relatórios e exportação (8 pendências)

- **Eficiência fixa de 95% no BI e no CSV exportado** — fabricado
  - Falta: Remover `efficiency: '95%'` de periodJobsList, além de avgEfficiency '95%' e lossImpact (×15) fixos. O CSV exporta todas as chaves escalares de periodJobsList, então a coluna efficiency=95% vai para a planilha. Se o dono quiser o custo por perda, o valor deve vir de business_config.
  - Evidência: src/pages/BIDashboard.tsx:168 `avgEfficiency: '95%',`; :169 `lossImpact: periodLostPieces * 15,`; :175 `periodJobsList: filteredJobs.map(j => ({ ...j, efficiency: '95%' } as BIJob))`; src/features/admin/hooks/useBIExport.ts:45 `const listAll = (biMetrics.periodJobsList || [])` e :65-75 exporta todas
  - Fontes: docs/qa/04-PLANO.md:1425 Etapa 071 (UI-13)
- **Relatório por e-mail agregado no banco** — ausente
  - Falta: Criar uma migration com uma função SECURITY DEFINER que agregue os totais por período e filtros e chamá-la em send-email-report. Avaliar metrics-collector e excel-export. É DDL em produção, então exige aprovação do dono.
  - Evidência: supabase/functions/send-email-report/index.ts:134-151 faz select de jobs sem limit/range e soma em memória. Não há .rpc() no arquivo (grep). project-config max_rows 1000; stats.md:25 mostra jobs com ~550 linhas.
  - Fontes: docs/qa/04-PLANO.md:2591 (Etapa 134, EDG-11)
- **Gravação idempotente em daily_summaries no send-email-report** — ausente
  - Falta: Trocar o insert por upsert com onConflict (date, summary_type), como em daily-maintenance-summary, e registrar o erro.
  - Evidência: send-email-report/index.ts:368-379 faz 'await supabase.from('daily_summaries').insert({...})' sem onConflict e sem checar o erro.
  - Fontes: docs/qa/04-PLANO.md:2629 (Etapa 136, EDG-13)
- **Exportação do painel de KPIs com dados reais** — ausente
  - Falta: Expor a lista de OS do período em useKPIs e passá-la para useBIExport no lugar de [].
  - Evidência: src/pages/KPIDashboard.tsx:57 ainda tem `useBIExport({ periodJobsList: [] })`. src/features/admin/hooks/useBIExport.ts:45 e :96 usam `biMetrics.periodJobsList || []`.
  - Fontes: docs/qa/04-PLANO.md:3788 (Etapa 193, FUN-03)
- **Templates de relatório e presets com gestão** — ausente
  - Falta: Falta excluir e renomear report_templates (o Trash2 continua importado e sem uso). Falta atualizar preset existente, seja com update ou com upsert por nome, no useDashboardPresets.
  - Evidência: src/pages/ReportBuilderPage.tsx:25 importa Trash2 e é a única ocorrência no arquivo; :100 faz select e :115-116 insert em report_templates; não há update nem delete em src. src/features/admin/hooks/useDashboardPresets.ts:40 faz insert e :63-67 deletePreset; não tem update nem upsert.
  - Fontes: docs/plano-190-etapas-261122.md:1140 (etapa 169)
- **Painel de navegação no docs/ atualizado por rotina** — ausente
  - Falta: Falta criar docs/relatorios/navegacao-<AAMM>.md, manual ou por workflow_dispatch, com voltas por sessão, top 5 de fallback, de retrocesso e de 404, e abandono por etapa. Depende dos KPIs 146-153, que não existem.
  - Evidência: ls docs/relatorios → No such file or directory; nenhum workflow em .github/workflows gera relatório de navegação (lista: automation-local, branch-hygiene-audit, ci, contexto, db-admin, dependency-review, deploy, graphify, inventario-estado-semanal, migration-repair, settings-guard, visual-baselines)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1359 (etapa 154)
- **Relatório com link de volta ao recorte** — ausente
  - Falta: Guardar o search de origem no relatório e oferecer 'Ver dados na tela'. Falta o e2e.
  - Evidência: Grep por 'search|location|origin|Ver dados|navigate' em src/pages/ReportBuilderPage.tsx: nenhum resultado. Rota em AppRoutes.tsx:219.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1691 (etapa 195)
- **Impressão sem chrome de navegação** — ausente
  - Falta: Criar um @media print global que esconda sidebar, barras fixas, FAB e toasts e imprima o título da página. Hoje 'no-export' só é usado por DashboardExport via JS. Falta page.pdf() no Playwright.
  - Evidência: Grep por '@media print' em src/*.css: só src/components/calendar/calendar-print.css:2. 'print:hidden' aparece só em calendar/MobileFAB.tsx:26 e DailyCalendar.tsx:241. A classe 'no-export' é consumida só por src/components/dashboard/DashboardExport.tsx:24 e 56 (querySelectorAll).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1699 (etapa 196)

<a id="a15-auth-mfa-sessao"></a>
## A.15. Login, 2FA e sessão (12 pendências)

- **site_url do Supabase Auth apontando para o host que serve o app** — parcial
  - Falta: Falta trocar o site_url para o endereço oficial: o snapshot ainda mostra o host antigo, protegido pela Vercel, apesar de o progresso dizer que foi trocado. A uri_allow_list já foi atualizada (host novo, /** e previews, com o host antigo mantido). Faltam também: a decisão do dono sobre o endereço oficial, registrada; a prova com o link de reset recebido por e-mail, que depende da etapa 008; e o registro em docs/agentes/banco.md.
  - Evidência: git show origin/contexto:docs/contexto/supabase/auth.md → linha 10 '| site_url | https://fast-gravacoes-v2-juca1.vercel.app/ |' e linha 261 '"site_url": "https://fast-gravacoes-v2-juca1.vercel.app/"'; linha 291 uri_allow_list já contém 'https://fast-gravacoes-v2.vercel.app,https://fast-gravacoes-v2.
  - Fontes: docs/qa/04-PLANO.md:122-139 (Etapa 005, AUT-01); docs/qa/05-PROGRESSO.md:16
- **Impedir bloqueio de conta alheia via record_failure** — ausente
  - Falta: Falta exigir prova de tentativa real no record_failure. O caminho recomendado é o Password Verification Attempt Hook do Supabase Auth; a alternativa é um id de tentativa emitido pelo 'check' e guardado no servidor com validade curta. Depois, adaptar o ponto que chama a função em src/features/auth/. Hoje basta enviar o e-mail, e o único freio é o 429 após 20 falhas por IP. Exige ação do dono (configurar o hook no projeto e aprovar a mudança de segurança).
  - Evidência: supabase/functions/check-login-lockout/index.ts:436 limite por IP > 20; :442-460 record_failure incrementa failed_attempts e grava locked_until sem validar JWT nem posse do e-mail (o record_success valida, em :322-339). Snapshot auth.md:138 `"hook_password_verification_attempt_enabled": false`. Últi
  - Fontes: docs/qa/04-PLANO.md:1122 Etapa 058 (SEG-05)
- **Não expulsar o usuário quando a leitura do papel demora** — ausente
  - Falta: Falta um sinal de falha de carregamento (roleLoadFailed) no catch do AuthProvider. Falta também o ProtectedRoute mostrar erro com 'tentar novamente' em vez de `<Navigate to="/">` quando role é null por falha. O timeout segue em 6 s.
  - Evidência: src/features/auth/components/AuthProvider.tsx:19 `const USER_DATA_TIMEOUT_MS = 6000;`, :156-158 `catch (error) {... setRole(null)`; src/components/auth/ProtectedRoute.tsx:143-150 `if ((allowedRoles || requiredPermission) && role === null) {... return <Navigate to="/" replace />`; `grep roleLoadFaile
  - Fontes: docs/qa/04-PLANO.md:1866 (Etapa 095, AUT-06); 05-PROGRESSO.md:119
- **Bloqueio de login aplicado no servidor (gancho de verificação de senha)** — ausente
  - Falta: Habilitar hook_password_verification_attempt apontando para uma função baseada em check-login-lockout, testar antes num projeto descartável e atualizar os dossiês F-004, F-005 e F-006. Precisa de aprovação do dono, porque mexe na infraestrutura de autenticação.
  - Evidência: auth.md:138-140 mostra `"hook_password_verification_attempt_enabled": false`, `_uri: null`. src/features/auth/components/AuthProvider.tsx:362 chama `AuthService.checkLockout(email)` no navegador e depois authService.ts:21 faz `signInWithPassword`. check-login-lockout/index.ts não tem nenhuma menção 
  - Fontes: docs/qa/04-PLANO.md:4536 (Etapa 231, AUT-08); 05-PROGRESSO.md:84 [ ] aprovação do dono
- **Exigir senha de novo nas ações sensíveis** — parcial
  - Falta: Está ligado para remover o 2FA (MFASettings) e para editar, excluir e convidar usuário (UserManagement). Faltam: (1) remover e desativar operador, que apaga ou desativa user_roles (useOperators.ts:82 e :131) sem requireReauth; (2) a verificação no navegador, que o próprio progresso declara não executada. Não existe tela de troca de senha ou de e-mail com sessão aberta, então esses dois itens do plano não têm onde ser ligados.
  - Evidência: `grep requireReauth src` acha só src/components/settings/UserManagement.tsx:268/284/294 e src/features/admin/components/security/MFASettings.tsx:42. src/features/production/hooks/useOperators.ts:82 tem `supabase.from('user_roles').delete()...` e :131 tem `.update({ is_active })`, os dois sem reauth.
  - Fontes: docs/qa/04-PLANO.md:4574 (Etapa 233, AUT-10); 05-PROGRESSO.md:86 [x], notas 457-460
- **Mínimo de senha maior e captcha** — ausente
  - Falta: Dono: aprovar o novo mínimo de senha (10 a 12 caracteres) e fornecer a chave do hCaptcha. Depois, aplicar no painel ou na Management API e ajustar o cliente para o captcha.
  - Evidência: auth.md:236 tem `"password_min_length": 6`, auth.md:249 tem `"security_captcha_enabled": false` e auth.md:251 tem `"security_captcha_secret": null`.
  - Fontes: docs/qa/04-PLANO.md:4612 (Etapa 235, AUT-11); 05-PROGRESSO.md:88 [ ] aprovação do dono
- **Stepper e h1 no MfaEnrollmentPage** — ausente
  - Falta: A página continua sem Stepper, sem PageHeader e sem h1 (CardTitle renderiza h3). Ela ainda aninha um <main> dentro do <main> do MainLayout. O TwoFactorSetup não tem fases nem Voltar por etapa. Falta adotar o src/components/ui/stepper.tsx e o e2e de voltar uma etapa mantendo o mesmo QR.
  - Evidência: src/pages/MfaEnrollmentPage.tsx:13-14 `<MainLayout><main ...>`, :17-20 CardTitle; src/components/ui/card.tsx:107 CardTitle = <h3>; src/components/layout/MainLayout.tsx:140 `<main`; grep 'step|Step' em MfaEnrollmentPage.tsx e TwoFactorSetup.tsx sem resultado; src/components/ui/stepper.tsx existe mas 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1051 etapa 116
- **Rascunho por usuário e limpeza no logout** — parcial
  - Falta: A chave por usuário e a limpeza no SIGNED_OUT existem, mas só para 'fg-new-job-draft:'. Faltam o prefixo comum 'fg-draft:' para os rascunhos da etapa 120, que não existe, e a decisão/limpeza de command_recent/command_favorites. Essas chaves são globais (sem userId) e vazam entre operadores no tablet compartilhado. Falta também o teste A→logout→B com formulário vazio.
  - Evidência: src/features/auth/components/AuthProvider.tsx:54-65 (clearFormDrafts só com 'fg-new-job-draft:') é chamado na :244 em SIGNED_OUT. O teste existe em AuthProvider.test.tsx:710-719. src/components/navigation/CommandPaletteAdvanced.tsx:49-50,78,83 usa localStorage 'command_recent'/'command_favorites' se
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1099 etapa 122
- **Sincronizar logout entre abas (tabSync)** — parcial
  - Falta: Falta src/lib/tabSync.ts e o aviso 'Sessão encerrada em outra aba'. Falta também o teste Playwright com dois contextos, que é exigência explícita da seção Riscos. Hoje a outra aba depende só do evento SIGNED_OUT que o supabase-js propaga entre abas. Isso é comportamento da biblioteca, NÃO VERIFICADO porque não há node_modules. Quando o evento chega, o AuthProvider limpa cache, rascunhos e storage offline.
  - Evidência: Grep por 'BroadcastChannel' em src: nenhum resultado. src/lib/tabSync.ts não existe. src/features/auth/components/AuthProvider.tsx:234-251 trata SIGNED_OUT com clearFormDrafts, queryClient.clear() e offlineStorage.clearAll(). Grep por 'newContext|newPage' em tests: nenhum resultado.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1603 (etapa 184)
- **F-002 — link do e-mail de redefinição cai fora de /reset-password** — parcial
  - Falta: O e-mail enviado após a aprovação precisa levar o usuário a /reset-password. O redirectUrl que o front manda (window.location.origin) é descartado porque a origem difere de APP_URL. Como o segredo APP_URL não existe, o fallback é https://fastgravacoes.com.br/reset-password, endereço que não consta do uri_allow_list do Auth; o Supabase então usa site_url (raiz). Na raiz não há tratamento do evento PASSWORD_RECOVERY: o usuário entra logado e nunca vê o formulário de nova senha. Correção possível: validar o redirect contra a lista de origens permitidas (domínios vercel do uri_allow_list) ou tratar PASSWORD_RECOVERY no AuthProvider, redirecionando para /reset-password. Ou o dono define o segredo APP_URL. Depois, teste real em produção (o critério de aceite exige e não houve).
  - Evidência: supabase/functions/approve-password-reset/index.ts:9 `APP_URL = Deno.env.get('APP_URL') || 'https://fastgravacoes.com.br'` e :132-145 (origem diferente → defaultUrl); src/components/settings/PasswordResetRequests.tsx:76 `redirectUrl: ${window.location.origin}/reset-password`; edge-functions.md seção
  - Fontes: docs/pendencias/F-002-reset-de-senha-inacess-vel.md:23-28 (Estado atual / critério de aceite)
- **F-002 — envio do e-mail de reset depende do SMTP padrão do Supabase** — parcial
  - Falta: O Auth não tem SMTP próprio. O SMTP padrão do Supabase só entrega para membros da equipe do projeto e com limite de 2 e-mails por hora, então operadores comuns não recebem o link de redefinição. O dono precisa configurar um SMTP (ou Send Email Hook) no Auth e depois validar o envio real.
  - Evidência: git show origin/contexto:docs/contexto/supabase/auth.md → :285 "smtp_host": null, :284 "smtp_admin_email": null, :239 "rate_limit_email_sent": 2, :141 hook_send_email_enabled false
  - Fontes: docs/pendencias/F-002-reset-de-senha-inacess-vel.md:27-28
- **F-002 — AuthService.resetPassword sem chamador** — morto
  - Falta: O método que chama resetPasswordForEmail direto, com o redirectTo correto (commit 1c4e616a, etapa 006), não é usado em lugar nenhum: o fluxo real passa pela aprovação e pela edge function. Falta remover o método ou religá-lo; hoje a correção da etapa 006 não tem efeito.
  - Evidência: src/features/auth/services/authService.ts:30-35; `grep -rn "AuthService.resetPassword\|resetPassword(" src` (excluindo testes e o próprio arquivo) → nenhum resultado
  - Fontes: docs/pendencias/F-002-reset-de-senha-inacess-vel.md:25

<a id="a16-seguranca-ip-geo-ratelimit-auditoria"></a>
## A.16. Segurança: IP, geobloqueio, limite de tentativas e trilha de auditoria (15 pendências)

- **Desligar o cadastro público no backend** — ausente
  - Falta: Ativar Disable signup no projeto. O cadastro oficial não depende do signup público: create-operator usa auth.admin.createUser. Falta a confirmação do dono e o curl de prova (resposta 422 signup_disabled).
  - Evidência: auth.md (snapshot) linha 29 '"disable_signup": false'; supabase/functions/create-operator/index.ts:104 'supabaseAdmin.auth.admin.createUser({'
  - Fontes: docs/qa/04-PLANO.md:217-234 (Etapa 010, AUT-03); 05-PROGRESSO.md:21
- **Pedido de redefinição de senha via RPC controlada, sem INSERT anon** — ausente
  - Falta: Criar uma RPC SECURITY DEFINER que valide o e-mail e recuse quando já houver pedido pending nas últimas 24h. Depois, apontar src/pages/AuthPage.tsx para a RPC e remover a policy de INSERT de anon. Exige DDL com aprovação do dono.
  - Evidência: tables/public/password_reset_requests.md (snapshot) linhas 52-60 policy 'Anyone can request password reset' INSERT roles 'anon, authenticated' WITH CHECK '(status = 'pending'::text)'; linha 102 grant anon 'DELETE, INSERT, ... UPDATE'; src/pages/AuthPage.tsx:167 "supabase.from('password_reset_request
  - Fontes: docs/qa/04-PLANO.md:483-500 (Etapa 024, SEG-02); 05-PROGRESSO.md:35
- **Tirar do cliente a gravação das trilhas de segurança** — ausente
  - Falta: Falta a migration que remove a policy de INSERT do cliente nas 6 tabelas (security_events, login_audit, geo_blocking_logs, query_telemetry, rate_limit_logs, tpm_notification_logs) e passa a gravação para funções de servidor. No mínimo, falta tirar o ramo `user_id IS NULL` das 4 policies que o têm, conferir que o fluxo de login continua gravando login_audit e registrar o teste de INSERT recusado para operador.
  - Evidência: policies.md do snapshot: :76 geo_blocking_logs, :203 query_telemetry, :205 rate_limit_logs e :293 tpm_notification_logs têm 'Users can insert own log entries' INSERT PERMISSIVE com `(user_id IS NULL)`; :100 login_audit e :218 security_events aceitam INSERT do próprio usuário autenticado.
  - Fontes: docs/qa/04-PLANO.md:1774 (Etapa 091, BD-12); 05-PROGRESSO.md:61
- **Rate limit no webhook público do Bitrix** — ausente
  - Falta: Aplicar checkRateLimit de _shared/rateLimit.ts por IP antes do roteamento por ação, como em webhook-handler/index.ts, e registrar a recusa.
  - Evidência: grep 'checkRateLimit|rateLimit' em supabase/functions/bitrix24-sync/index.ts não acha nada. O snapshot edge-functions.md:10 mostra bitrix24-sync ACTIVE com verify_jwt 'não'.
  - Fontes: docs/qa/04-PLANO.md:2420 (Etapa 125, INT-04)
- **Ligar searchLimiter/apiLimiter no front** — ausente
  - Falta: Chamar searchLimiter.tryAcquire() no handler de busca da PublicTrackingPage e apiLimiter na busca global, com aviso de 'aguarde'.
  - Evidência: grep 'searchLimiter|apiLimiter|tryAcquire' em src (fora dos testes) só acha a definição (src/lib/rateLimiter.ts:34, :67, :70) e o re-export (src/lib/index.ts:15). Nenhum consumidor.
  - Fontes: docs/qa/04-PLANO.md:2861 (Etapa 148, SEG-08)
- **Fechar a escrita direta do cliente em security_events** — ausente
  - Falta: Mover as gravações do navegador para o servidor (ElectronicSignatureDialog.tsx:91 e ReauthContext.tsx:142/165, que inserem direto) e depois remover a policy de INSERT do cliente. Como passo mínimo, exigir papel ativo. É DDL em produção e precisa de aprovação do dono. A migration 20261129200000 só limita a severidade gravada pelo cliente, por gatilho; a porta continua aberta.
  - Evidência: policies.md:218 mostra `public.security_events | Users can insert own log entries | INSERT | PERMISSIVE | authenticated` com `user_id = auth.uid() OR ...`. triggers.md:73 mostra só `security_events_limita_severidade_do_cliente`. src/components/traceability/ElectronicSignatureDialog.tsx:91 faz `supab
  - Fontes: docs/qa/04-PLANO.md:4279 (Etapa 218, BD-12); 05-PROGRESSO.md:78 [ ] aprovação do dono
- **Fechar a escrita direta do cliente em login_audit** — ausente
  - Falta: Garantir que a gravação acontece no servidor (validate-login-ip já grava) e depois remover ou restringir a policy de INSERT do cliente, por migration. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:100 mostra `public.login_audit | Users can insert own log entries | INSERT | PERMISSIVE | authenticated`. Os gravadores estão em supabase/functions/validate-login-ip/index.ts:155 (servidor). Não há nenhuma migration nova.
  - Fontes: docs/qa/04-PLANO.md:4298 (Etapa 219, BD-12); 05-PROGRESSO.md:79 [ ] aprovação do dono
- **Fechar a escrita direta do cliente em geo_blocking_logs** — ausente
  - Falta: Remover o ramo `user_id IS NULL` e a policy de INSERT do cliente, deixando a gravação com check-login-lockout. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:76 mostra o WITH CHECK `((user_id = auth.uid()) OR (user_id IS NULL) OR ...)`, que ainda aceita registro sem dono. O gravador de servidor está em supabase/functions/check-login-lockout/index.ts:292.
  - Fontes: docs/qa/04-PLANO.md:4317 (Etapa 220, BD-12); 05-PROGRESSO.md:80 [ ] aprovação do dono
- **Fechar a escrita direta do cliente em rate_limit_logs** — ausente
  - Falta: Remover a policy de INSERT do cliente, já que o gravador legítimo é o servidor (_shared/rateLimit.ts). É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:205 mostra `rate_limit_logs | Users can insert own log entries` com `(user_id IS NULL)`. Os gravadores de servidor estão em supabase/functions/_shared/rateLimit.ts:115/159/186.
  - Fontes: docs/qa/04-PLANO.md:4355 (Etapa 222, BD-12); 05-PROGRESSO.md:82 [ ] aprovação do dono
- **Tornar RESTRICTIVE o bloqueio em login_lockouts** — ausente
  - Falta: Recriar como AS RESTRICTIVE para escrita. O nome real da policy é 'Service role only', e não o citado no plano. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:102 mostra `public.login_lockouts | Service role only | ALL | PERMISSIVE | public | false |`. A migration 20261129233000_login_lockouts_admin.sql só cria a RPC list_login_lockouts e não mexe na policy.
  - Fontes: docs/qa/04-PLANO.md:4513 (Etapa 230, BD-13); 05-PROGRESSO.md:167 [ ] aprovação do dono
- **Paginação da trilha de auditoria e dos eventos de segurança** — parcial
  - Falta: Os filtros de período, ação e entidade existem. Falta paginação por cursor ou 'carregar mais' na AuditTrailPage, que está travada em 100 eventos. Falta o mesmo no SecurityEventsLog, travado em 200, e no SecurityDashboard, em 100.
  - Evidência: src/pages/AuditTrailPage.tsx:18 usa useState({ limit: 100 }); src/features/admin/hooks/useAuditTrail.ts:25 aplica .limit e não há range nem cursor; src/features/admin/components/audit/AuditFilters.tsx:36-71 tem filtros de ação, fromDate e toDate; src/features/admin/components/security/SecurityEvents
  - Fontes: docs/plano-190-etapas-261122.md:1152 (etapa 171)
- **F-004 — bloqueio de IP só vale no fluxo do SPA** — parcial
  - Falta: O gate check-login-lockout é chamado pelo navegador antes de signInWithPassword. Não há Auth Hook (password_verification_attempt ou custom_access_token), então quem chama /auth/v1/token direto com e-mail e senha ignora blocked_ips. Erro ou exceção da edge function vira fail-open ({locked:false}). Falta enforcement no servidor via Auth Hook (decisão de arquitetura e configuração do Auth). Detalhe a mais: o /security libera manager, mas a RLS de blocked_ips só deixa coordinator gerenciar, então o manager vê erro ao bloquear.
  - Evidência: auth.md:138 hook_password_verification_attempt_enabled false, :132 hook_custom_access_token_enabled false; src/features/auth/services/authService.ts:80-86 (erro → { locked: false }); src/features/auth/components/AuthProvider.tsx:363-378 (bloqueio só no signIn do cliente); policies.md:27-28; src/rout
  - Fontes: docs/pendencias/F-004-bloqueio-de-ip-in-cuo.md:18-30
- **F-005 — allowlist de IP só vale no fluxo do SPA** — parcial
  - Falta: Mesmo problema do F-004: sem Auth Hook, login direto pela API do Auth ignora a ip_allowlist, e erro na edge vira fail-open no cliente. O match CIDR só funciona em IPv4; um cliente IPv6 só bate com entrada exata. A gestão (RLS ALL) é só de coordinator, embora /security e /settings liberem manager. Falta enforcement no servidor e suporte a IPv6/CIDR.
  - Evidência: supabase/functions/check-login-lockout/index.ts:37-56 (ipv4ToInt/ipMatchesCidr só IPv4) e :174-239; auth.md:138; policies.md:88-89; src/features/auth/services/authService.ts:80-86
  - Fontes: docs/pendencias/F-005-allowlist-de-ip-in-cua.md:19-31
- **F-006 — gate geo ignora o campo mode (blocklist/allowlist)** — parcial
  - Falta: O documento diz que o gate lê mode blocklist|allowlist. O código seleciona mode mas não usa: país sem regra é sempre bloqueado, como allowlist. Com mode='blocklist' (default da tabela), ativar o geo bloquearia todos os países não cadastrados. Falta usar mode para decidir o tratamento de país sem regra. O mesmo problema de enforcement só no cliente (sem Auth Hook, fail-open) vale aqui.
  - Evidência: supabase/functions/check-login-lockout/index.ts:248 (select inclui mode), :271-277 (`!rule → geoBlocked = true` sem olhar mode); grep 'mode' no arquivo → só a linha 248; tables/public/geo_blocking_settings.md coluna mode default 'blocklist'; src/features/admin/hooks/useGeoBlocking.ts:85 cria com 'al
  - Fontes: docs/pendencias/F-006-geo-blocking-sem-enforcement.md:17-18
- **F-006 — geo-blocking só vale no fluxo do SPA** — parcial
  - Falta: Sem Auth Hook, o login direto na API do Auth não passa pelo geo. Se ipwho.is e ipapi.co falharem, o resultado depende de block_unknown_countries, e erro da edge vira fail-open no cliente. Falta enforcement no servidor.
  - Evidência: auth.md:138 hook_password_verification_attempt_enabled false; src/features/auth/services/authService.ts:80-86; supabase/functions/check-login-lockout/index.ts:245-310
  - Fontes: docs/pendencias/F-006-geo-blocking-sem-enforcement.md:21-28

<a id="a17-admin-usuarios-permissoes-config"></a>
## A.17. Administração: usuários, permissões e configurações (10 pendências)

- **Painel de Qualidade de Código com valores fixos** — fabricado
  - Falta: Falta a decisão do dono: (a) remover a rota /code-quality, a página, o hook e a entrada de menu, ou (b) publicar um JSON gerado no CI e fazer o painel lê-lo. O hook continua devolvendo listas fixas e o comentário desatualizado.
  - Evidência: src/features/admin/hooks/useCodeQualityMetrics.ts:68 '// No test files currently exist in the project'; :114 `const HOOKS_WITH_TESTS: string[] = [];`; src/routes/AppRoutes.tsx:265 rota /code-quality ativa
  - Fontes: docs/qa/04-PLANO.md:1494 Etapa 074 (UI-16)
- **Configurações 'Atualização Automática' e 'Notificações Visuais' sem efeito** — morto
  - Falta: Ler autoRefresh (em createQueryClient: refetchOnWindowFocus/refetchInterval) e notifications (no invólucro de toasts) a partir de app-settings-<uid>, ou remover os dois itens da tela. Hoje só a chave 'sounds' é lida.
  - Evidência: src/components/settings/SettingsGeneralTab.tsx:53 Switch autoRefresh; src/components/settings/SettingsNotificationsTab.tsx:53 Switch notifications; `grep -rn 'app-settings' src/ -A4 | grep 'notifications|autoRefresh'` → só src/pages/SettingsPage.tsx:26 (o default); src/lib/soundFeedback.ts:63 lê ape
  - Fontes: docs/qa/04-PLANO.md:1751 Etapa 085 (UI-22)
- **Tela de permissões refletir o que o sistema verifica (PR #256)** — parcial
  - Falta: A PR #256 está mergeada e o código cobre (a) e (b): banco autoritativo e vocabulário único em permissions.ts. Faltam: (1) o teste registrado de revogar na tela e o usuário perder o acesso; (2) a aprovação do dono para fechar a etapa, que segue '[ ]' no progresso; (3) a leitura de role_permissions em useRBAC.tsx filtrar `is_granted = true` (hoje uma linha com is_granted=false ainda concede); (4) a policy de escrita só para coordinator, que deixa manager/admin sem gerir permissões. Os pontos 3 e 4 são verificação minha, não do plano.
  - Evidência: useRBAC.tsx:115 `const base = enabled && dbPermissions !== null ? dbPermissions : (ROLE_PERMISSIONS[role] || [])` (sem união); useRBAC.tsx:91-93 `.from('role_permissions').select('permission').eq('role', role)`, sem filtro de is_granted; useRolePermissions.ts:53-68 o toggle faz delete/insert em role
  - Fontes: docs/qa/04-PLANO.md:2219 (Etapa 113, AUT-07); 05-PROGRESSO.md:121
- **Remover ROUTE_PERMISSIONS, canAccessRoute e PermissionsContext** — ausente
  - Falta: Remover ROUTE_PERMISSIONS e canAccessRoute de useRBAC.tsx e apagar src/contexts/PermissionsContext.tsx, junto com o PermissionsProvider de AppProviders.tsx. Hoje o provider fica montado para todos e dispara useRolePermissions sem nenhum consumidor.
  - Evidência: src/features/auth/hooks/useRBAC.tsx:8 `const ROUTE_PERMISSIONS`, :35/:152/:169 `canAccessRoute`; src/providers/AppProviders.tsx:34 e :87 importam e montam PermissionsProvider; src/contexts/PermissionsContext.tsx:8-15 existe; não há uso de canAccessRoute nem de useContext(PermissionsContext) fora des
  - Fontes: docs/qa/04-PLANO.md:2242 (Etapa 114, NAV-04); 05-PROGRESSO.md:282
- **Decidir o destino dos hooks/componentes nunca integrados** — ausente
  - Falta: O dono precisa decidir item a item. Depois, integrar useDataImport e a gravação de spc_capability_history, remover o resto e registrar no progresso.
  - Evidência: useDataImport, useSavedFilters e useDashboardSettings só aparecem no próprio arquivo e em src/features/admin/index.ts. useProductionLot e useSearchLots só aparecem em src/features/inventory/hooks/useTraceability.ts. spc_capability_history só é lida, com select em src/features/analytics/hooks/useSPC.
  - Fontes: docs/qa/04-PLANO.md:3874 (Etapa 199, FUN-09)
- **Deep link sem permissão explica a negativa** — parcial
  - Falta: Hoje sai um toast explicativo de 8s e há redirect com replace para / ou /operator. Falta a tela 'Sem acesso a <tela>' com 'Voltar' e 'Pedir acesso'. Com role===null, o redirect é silencioso. Falta o e2e com operador. Mudar quais papéis podem o quê é decisão do dono.
  - Evidência: src/components/auth/ProtectedRoute.tsx:15-41: AccessDeniedRedirect com toast.error('Acesso restrito', {duration:8000}) e <Navigate to={to} replace />. Linhas 143-149: role===null leva a <Navigate to="/" replace /> sem mensagem. Linhas 152-160: to = operator ? '/operator' : '/'.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1715 (etapa 198)
- **F-007 — tela de permissões quase não afeta a autorização real** — parcial
  - Falta: useRBAC lê role_permissions, mas só 4 pontos consomem permissão: a rota /energy (requiredPermission energy:read), InventoryPage canAdjustStock, DigitalTwin energy:read e 3 policies energy_* via has_permission. As outras rotas usam allowedRoles fixo e a RLS usa has_role, então revogar jobs:delete, users:*, machines:* e afins na tela não muda nada. useRBAC também não filtra is_granted, enquanto has_permission no banco filtra rp.is_granted = true. A escrita em role_permissions é só de coordinator pela RLS. Falta ligar requiredPermission/has_permission às rotas, ações e policies que a matriz promete, ou reduzir a matriz ao que é aplicado.
  - Evidência: src/routes/AppRoutes.tsx:240 (único requiredPermission); `grep hasPermission(` → InventoryPage.tsx:45, DigitalTwin.tsx:28; policies.md:58,63,68 (únicas com has_permission); src/features/auth/hooks/useRBAC.tsx:90-93 (select permission sem is_granted); functions/public/has_permission.sql (rp.is_grante
  - Fontes: docs/pendencias/F-007-permissionmanager-in-cuo.md:12-25
- **F-007 — critério 'verificado em produção' não cumprido** — nao_verificavel
  - Falta: A evidência registrada é só teste unitário, CI e deploy. Falta um teste real: revogar uma permissão aplicada (ex.: energy:read) para um papel e confirmar o bloqueio na rota e na RLS em produção.
  - Evidência: docs/pendencias/F-007-permissionmanager-in-cuo.md:19-28 (só useRBAC.test.tsx, CI e deploy, sem request ou query em produção)
  - Fontes: docs/pendencias/F-007-permissionmanager-in-cuo.md:33-34 (critério de aceite)
- **F-016 editar perfil de outro usuário na gestão de usuários** — parcial
  - Falta: A policy de UPDATE de profiles só deixa o usuário editar o próprio perfil. Quando um admin altera nome ou telefone de outro usuário, recebe erro, e como o perfil é gravado antes, a troca de papel nem é tentada. O fluxo 'Editar usuário' funciona só para o papel. Falta uma policy ou RPC de staff para editar perfil alheio (DDL) ou separar as duas operações. A troca também não é atômica.
  - Evidência: policies.md:190-191 (profiles UPDATE com auth.uid() = id). UserManagement.tsx:107-117 dá throw antes da troca de papel, na linha 157.
  - Fontes: docs/pendencias/F-016...md:14 (profile salvo antes do papel)
- **Excluir usuário mostra sucesso falso** — fabricado
  - Falta: deleteUserMutation faz DELETE em profiles, mas não existe policy de DELETE em profiles. A operação afeta 0 linhas sem erro e mostra 'Usuário removido com sucesso!'. Falta checar as linhas afetadas com .select() e implementar a remoção real, por edge function admin ou desativação de user_roles.
  - Evidência: UserManagement.tsx:183-194 (delete sem .select() e toast de sucesso). Em policies.md, 0 policies de DELETE para public.profiles: grep -c retornou 0.
  - Fontes: docs/pendencias/F-016 (mesmo fluxo de src/components/settings/UserManagement.tsx)

<a id="a18-ux-navegacao-a11y-i18n"></a>
## A.18. Navegação, acessibilidade e idioma (155 pendências)

- **Tratamento global de erro de leitura (QueryCache onError)** — ausente
  - Falta: Adicionar `queryCache: new QueryCache({ onError })` em createQueryClient, reaproveitando createMutationErrorHandler com deduplicação. O commit 69c58cde (#343) mexeu só em client.ts/logger, para registrar a falha no log, e não mostra nada ao usuário.
  - Evidência: src/lib/queryConfig.ts:147-160 `new QueryClient({ defaultOptions: { queries: {...}, mutations: {...} } })` sem queryCache; `grep -rn 'new QueryCache|queryCache' src/` (fora de testes) → nada; src/providers/AppProviders.tsx:46 usa createQueryClient()
  - Fontes: docs/qa/04-PLANO.md:1567 Etapa 077 (UI-19)
- **Estado de erro com 'tentar de novo' nas 6 telas de operação** — parcial
  - Falta: Só PendingQueue tem bloco de erro (etapa 260, PR #301). Faltam KanbanBoard, OperatorView, DailyCalendar, WeeklyCalendar e MonthlyCalendar: nenhuma lê error/isError do useSchedulingData, e só há toast de mutação e SectionErrorBoundary, que pega exceção de render, não falha de consulta.
  - Evidência: src/pages/PendingQueue.tsx:110 `error: schedulingError,` e :330 `if (schedulingError) {`; src/pages/DailyCalendar.tsx:65 e WeeklyCalendar.tsx:148 desestruturam useSchedulingData sem error; MonthlyCalendar/OperatorView/KanbanBoard: grep 'isError|schedulingError' → nada
  - Fontes: docs/qa/04-PLANO.md:1590 Etapa 078 (UI-19)
- **Estado de erro nos 6 painéis de gestão** — ausente
  - Falta: AlertsDashboard, MachineComparisonPage, OperatorHistoryPage e KPIDashboard não têm nenhuma ocorrência de 'error'. OEEDashboard só tem SectionErrorBoundary. ExecutiveDashboard tem bloco de erro, mas sem botão de tentar novamente ('Tente novamente mais tarde').
  - Evidência: `grep -cE 'isError|error'`: AlertsDashboard 0, MachineComparisonPage 0, OperatorHistoryPage 0, KPIDashboard 0, OEEDashboard 1 (import do SectionErrorBoundary); src/pages/ExecutiveDashboard.tsx:127-135 `if (error || !kpis)` com 'Tente novamente mais tarde' sem refetch
  - Fontes: docs/qa/04-PLANO.md:1613 Etapa 079 (UI-19)
- **Estado de erro nas páginas restantes** — ausente
  - Falta: Nenhuma rodada foi registrada. Aplicar o bloco de erro em lotes nas páginas restantes (inventário, logística, rastreabilidade, documentos, TPM, gamificação, SPC, energia, ABC, simulação, status, monitoramento) e registrar a contagem antes e depois no progresso.
  - Evidência: `ls src/pages/*.tsx | wc -l` → 63; `grep -L 'isError' src/pages/*.tsx | wc -l` → 63 (nenhuma página usa isError)
  - Fontes: docs/qa/04-PLANO.md:1636 Etapa 080 (UI-19)
- **Varredura dos demais botões sem ação** — ausente
  - Falta: Não houve rodada registrada. Listar os botões habilitados sem ação real (inclusive os que só disparam um toast fictício) e ligar ou remover em lotes, anotando no progresso o que o dono perde com cada remoção.
  - Evidência: src/pages/InventoryPage.tsx:242 `onClick={() => toast.success("AI analisando padrões de consumo...")}` ao lado de uma sugestão fixa ('Tinta Azul ... mover de B4 para A1', :239); src/features/analytics/components/executive/ExecutiveNorthStar.tsx:15 `onClick={() => toast.info('Drill-down: OEE Global')
  - Fontes: docs/qa/04-PLANO.md:1728 Etapa 084 (UI-21)
- **Links /jobs/new e /seguranca levam a 404** — ausente
  - Falta: Trocar '/jobs/new' por '/new-job' em KanbanFiltersBar.tsx e '/seguranca' por '/security' em useWebPushNotifications.ts.
  - Evidência: src/components/kanban/KanbanFiltersBar.tsx:151 `navigate('/jobs/new')`; src/features/notifications/hooks/useWebPushNotifications.ts:197 `url: '/seguranca'`; as rotas reais estão em src/routes/AppRoutes.tsx:208 (/new-job) e :262 (/security).
  - Fontes: docs/qa/04-PLANO.md:1889 (Etapa 096, NAV-01); 05-PROGRESSO.md:120
- **Três links para /job/:id (rota inexistente) no BI** — ausente
  - Falta: Fazer DrillDownDialog, DelaysAnalysis e o fallback do LossesTable abrirem o diálogo de detalhe da OS, sem navegar para `/job/${id}`.
  - Evidência: src/features/analytics/components/bi/drilldown/DrillDownDialog.tsx:130, src/features/analytics/components/bi/delays/DelaysAnalysis.tsx:67 e src/features/analytics/components/bi/losses/LossesTable.tsx:100 fazem `navigate(`/job/${job.id}`)`. Em AppRoutes.tsx não existe rota /job. FuturisticBI.tsx:347 
  - Fontes: docs/qa/04-PLANO.md:1911 (Etapa 097, NAV-01); 05-PROGRESSO.md:185
- **Busca rápida (Ctrl+K) filtrada por papel** — ausente
  - Falta: Acrescentar `allowedRoles` em CommandItemType/BuildCommandsArgs, reaproveitando os conjuntos de sidebarNavConfig.ts, e filtrar por papel em CommandPaletteAdvanced antes de montar os grupos.
  - Evidência: src/components/navigation/CommandPaletteCommands.tsx:10-32: a interface CommandItemType e BuildCommandsArgs não têm role/allowedRoles; :57 oferece 'nav-security' (/security) sem restrição; `grep role|allowedRoles` em CommandPaletteAdvanced.tsx não retorna nada.
  - Fontes: docs/qa/04-PLANO.md:1933 (Etapa 098, NAV-02); 05-PROGRESSO.md:146
- **Entrada na UI (ou remoção) de /logistics, /simulation, /status, /admin/monitoring** — parcial
  - Falta: Só /admin/monitoring ganhou entrada no menu. Para /logistics, /simulation e /status falta a decisão do dono (publicar com allowedRoles ou remover a rota e a página) e a implementação. A decisão por tela não foi registrada no progresso.
  - Evidência: src/components/layout/sidebar/sidebarNavConfig.ts:109 `{ icon: Gauge, label: 'Monitoramento', href: '/admin/monitoring', allowedRoles: STAFF_ONLY }` (blame f4d13d807, PR #321). As rotas seguem em AppRoutes.tsx:245 (/logistics), :268 (/status) e :269 (/simulation), sem nenhuma referência em src/ fora
  - Fontes: docs/qa/04-PLANO.md:1955 (Etapa 099, NAV-03); 05-PROGRESSO.md:186
- **Erro de leitura de favoritos vira 'favoritos padrão'** — ausente
  - Falta: Em useQuickFavorites, o erro precisa ser lançado (`throw createAppError(...)`), e não descartado com retorno de DEFAULT_FAVORITES. A lista exibida deve sair de `dbFavorites ?? DEFAULT_FAVORITES` só quando a consulta tiver sucesso.
  - Evidência: src/hooks/useQuickFavorites.ts:69-72 `if (error) { const appError = createAppError(...); return DEFAULT_FAVORITES; }` e :80-82 `catch (error) { const appError = ...; return DEFAULT_FAVORITES; }`.
  - Fontes: docs/qa/04-PLANO.md:2023 (Etapa 102, EST-06); 05-PROGRESSO.md:217
- **Botão dentro de link na navegação** — ausente
  - Falta: Trocar `<Link><Button>` por `<Button asChild><Link>`, com um único aria-label, em NavButton.tsx e depois em MainLayout.tsx, AppSidebar.tsx e QuickActions.tsx.
  - Evidência: src/components/layout/sidebar/NavButton.tsx:39-42 `<Link to={item.href} ...><Button variant="ghost" aria-label={item.label}`; src/components/layout/MainLayout.tsx:174-175 e :202-203 `<Link to="/notifications" aria-label=...><Button ... aria-label="Abrir notificações">`; src/components/dashboard/Quic
  - Fontes: docs/qa/04-PLANO.md:2173 (Etapa 111, UI-24); 05-PROGRESSO.md:268
- **Títulos de página em português iguais ao menu, sem '10/10'/'12/10'** — ausente
  - Falta: Usar o label do menu como título em EnergyDashboard, OperatorProductivityPage, MasterAPIPage e TraceabilityPage, e tirar os sufixos '10/10' e '12/10' (DigitalTwin).
  - Evidência: src/pages/EnergyDashboard.tsx:62 'Sustainable Intelligence 10/10'; src/pages/OperatorProductivityPage.tsx:92 'Workforce Performance 10/10'; src/pages/MasterAPIPage.tsx:50 'Master API Master Hub'; src/pages/DigitalTwin.tsx:53 'Gêmeo Digital 12/10 (IA Quântica)'.
  - Fontes: docs/qa/04-PLANO.md:2196 (Etapa 112, UI-25); 05-PROGRESSO.md:269
- **URLs de compartilhamento no index.html** — ausente
  - Falta: Trocar canonical, og:url, og:image, twitter:url e twitter:image para o endereço de produção (etapa 005) e para /logo.png.
  - Evidência: index.html:53, :57 e :65 apontam para https://id-preview--2818fcf7-...lovable.app/ e :60 e :68 para uma imagem r2.dev de preview do lovable.
  - Fontes: docs/qa/04-PLANO.md:2804 (Etapa 145, INF-08)
- **Estado de erro em ABCCostingDashboard, BIDashboard, DocumentsPage** — ausente
  - Falta: Falta ler isError/error dos hooks de consulta e mostrar EmptyState de erro com ação 'tentar novamente' nas três telas: useABCCosts; useKPIs/useOEE/useSchedulingData; DocumentsList, que é o componente que de fato consulta.
  - Evidência: grep -n -E 'isError|error\b|EmptyState|refetch' em src/pages/ABCCostingDashboard.tsx, src/pages/BIDashboard.tsx e src/pages/DocumentsPage.tsx: nenhuma ocorrência. src/components/documents/DocumentsList.tsx também não tem isError/error. Os hooks são desestruturados sem o erro: BIDashboard.tsx:51-53 e
  - Fontes: docs/qa/04-PLANO.md:3231 Etapa 166
- **Estado de erro em EfficiencyDashboard, MLPredictionsDashboard, PackagingDashboard** — ausente
  - Falta: Falta ler o erro dos hooks e mostrar o bloco de erro com retry nas três telas: useEfficiencyAlertHistory/useOEE, useMLPredictions e usePackagingQueue.
  - Evidência: grep de isError/error/EmptyState nos três arquivos: nenhuma ocorrência. EfficiencyDashboard.tsx:29-33, MLPredictionsDashboard.tsx:20-26 e PackagingDashboard.tsx:37 desestruturam só data/isLoading.
  - Fontes: docs/qa/04-PLANO.md:3250 Etapa 167
- **Estado de erro em LogisticsPage, OperatorsPage, OperatorProductivityPage** — ausente
  - Falta: Falta ler o erro de useLogistics, useOperators e useOperatorProductivity/useOperatorEvolution e mostrar o bloco de erro com retry nas três telas.
  - Evidência: grep de isError/error/EmptyState nos três arquivos: nenhuma ocorrência. LogisticsPage.tsx:58 só pega '{ shipments, updateShipment }'. OperatorsPage.tsx:40 e OperatorProductivityPage.tsx:31,43 não pegam o erro.
  - Fontes: docs/qa/04-PLANO.md:3269 Etapa 168
- **Estado de erro em QRScannerPage, SystemMonitoringPage, DigitalTwin** — ausente
  - Falta: Falta o bloco de erro com retry nas três telas. SystemMonitoringPage precisa ler o erro de useMonitoringData. DigitalTwin precisa tratar a falha de useKPIs; hoje só a energia degrada. QRScannerPage precisa expor na UI o erro de ScanHistory/ScanStatsChart.
  - Evidência: src/pages/SystemMonitoringPage.tsx:85 '{ data, isLoading, refetch, isFetching } = useMonitoringData(windowKey)', sem error. src/pages/DigitalTwin.tsx:26 '{ data: kpiData } = useKPIs('day')', sem erro; só energyError existe (linhas 33 e 38). src/components/qrcode/ScanHistory.tsx:59 e ScanStatsChart.t
  - Fontes: docs/qa/04-PLANO.md:3288 Etapa 169
- **Botões 'Histórico' e 'Otimizar' do painel de eficiência** — ausente
  - Falta: Os dois botões seguem sem onClick. Falta ligar cada um a uma ação existente (applySequencing já está disponível em EfficiencyDashboard.tsx:29) ou removê-lo e registrar em 05-PROGRESSO 'Achados novos'.
  - Evidência: src/pages/EfficiencyDashboard.tsx:65 '<Button variant="outline" size="sm" ...><History .../>Histórico</Button>' e :67 '<Button size="sm" className="gap-1.5 ... gradient-primary ..."><TrendingUp .../>Otimizar</Button>', ambos sem onClick.
  - Fontes: docs/qa/04-PLANO.md:3315 Etapa 170
- **Botões 'Resetar Simulação', 'Iniciar What-If' e o de detalhes do Gêmeo Digital** — ausente
  - Falta: Os três botões seguem sem onClick. Falta ligar ou remover cada um e registrar em Achados novos. A página também mostra conteúdo fabricado: o badge 'SECURE HASH: 100% OK', a sugestão de layout com texto fixo e alertas gerados por [1,2].map.
  - Evidência: src/pages/DigitalTwin.tsx:61 '<Button variant="outline" ...>Resetar Simulação' e :65 '<Button className="gap-2 shadow-glow-primary">Iniciar "What-If"', sem onClick. :148 '<Button ...>Ver Detalhes do Estudo', sem onClick. :161 '{[1, 2].map(i => ...' gera alertas fixos.
  - Fontes: docs/qa/04-PLANO.md:3335 Etapa 171
- **Botão de filtro de LogisticsPage e 'Abrir no OpenAPI' de MasterAPIPage** — ausente
  - Falta: Os dois botões seguem sem onClick. Falta ligar o filtro (Filter) a um painel de filtros real ou removê-lo, e fazer o link OpenAPI abrir um documento existente ou removê-lo. Nos dois casos, registrar em Achados novos. A linha do plano (222) desatualizou: o botão agora está na 229.
  - Evidência: src/pages/LogisticsPage.tsx:229 '<Button variant="outline" size="icon"><Filter .../></Button>', sem onClick. src/pages/MasterAPIPage.tsx:157 '<Button variant="link" ...>Abrir no OpenAPI <ExternalLink/>', sem onClick nem href.
  - Fontes: docs/qa/04-PLANO.md:3435 Etapa 176
- **Remover componentes de biblioteca de UI sem uso** — ausente
  - Falta: Remover accordion, carousel, drawer, input-otp, resizable (e resizable.test.tsx), responsive-table, sidebar, stepper e toggle-group de src/components/ui/. Anotar cada remoção em 05-PROGRESSO.md.
  - Evidência: Os 9 arquivos existem e um grep por `components/ui/<nome>` em src acha 0 importadores para cada um. O baseline.json da branch contexto (commit 0292a5e6) continua listando os 9 em alertas.componentes_orfaos, num total de 30 órfãos.
  - Fontes: docs/qa/04-PLANO.md:4216 (Etapa 215, CI-05); 05-PROGRESSO.md:303 [ ]
- **Destino dos componentes órfãos de apoio e acessibilidade** — ausente
  - Falta: O plano divide em três grupos. (a) Aproveitar AccessibleIconButton e FocusTrap (etapa 111). (b) Remover BiometricSecurity, que depende de tabelas de biometria inexistentes. (c) Perguntar ao dono sobre os outros 13: AlertCard, AlertSummaryStats, CalendarSkeleton, CelebrationMoment, ResponsiveContainer, PullToRefresh, QuickActions, GlobalSearch, AuditTrailDrawer, AIInsights, DelaysAnalysis, NotificationCard (e AuthSignupForm, que também está na lista de órfãos). Nada foi feito.
  - Evidência: Os 15 arquivos existem com 0 importadores. A ocorrência de AlertCard em src/components/dashboard/BottleneckWidget.tsx:45 é um componente local de mesmo nome. As ocorrências de ResponsiveContainer são do recharts. O baseline.json no contexto ainda lista todos.
  - Fontes: docs/qa/04-PLANO.md:4254 (Etapa 217, CI-05); 05-PROGRESSO.md:305 [ ]
- **Ícone do Voltar unificado em ArrowLeft** — ausente
  - Falta: Trocar ChevronLeft por ArrowLeft no BackButton (import e uso). O mesmo vale para a saída do PackagingKioskPage, que também usa ChevronLeft. Atualizar o baseline visual.
  - Evidência: src/components/navigation/BackButton.tsx:7 `import { ChevronLeft } from "lucide-react"` e :92 `<ChevronLeft ...>`; src/pages/PackagingKioskPage.tsx:57 `<ChevronLeft className="h-5 w-5 mr-2" />`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:73-79 (etapa 1)
- **Mapa de hierarquia de rotas src/lib/routeHierarchy.ts (parentOf/ROUTE_PARENT)** — ausente
  - Falta: Criar src/lib/routeHierarchy.ts com ROUTE_PARENT e parentOf derivados do sidebarNavConfig, mais o teste routeHierarchy.test.ts que confere se toda rota tem pai.
  - Evidência: `ls src/lib/routeHierarchy.ts` → No such file or directory; `grep -rn "parentOf\|ROUTE_PARENT" src` → nenhum resultado; src/hooks/use-smart-back.ts:16 `useSmartBack(fallbackTo = '/')`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:81-102 (etapa 2)
- **Hook único useBackNavigation** — ausente
  - Falta: Criar src/hooks/use-back-navigation.ts, que junta telemetria, sentinela de dialog, dirty-guard e goBack, com fallback em parentOf. Incluir o teste use-back-navigation.test.tsx.
  - Evidência: `ls src/hooks/use-back-navigation.ts` → No such file or directory; `grep -rn useBackNavigation src` → nenhum resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:104-125 (etapa 3)
- **Migrar os 5 pontos de saída para useBackNavigation** — ausente
  - Falta: Depende da etapa 3. A sequência trackNavBack → sentinela → confirmIfDirty(goBack) continua duplicada no swipe, nos atalhos, no header mobile, no breadcrumb e no BackButton.
  - Evidência: src/components/layout/MainLayout.tsx:116-119 (swipe); src/hooks/use-navigation-hotkeys.ts:34-35 e :76-77; src/components/navigation/MobileNavigation.tsx:380-382; Breadcrumbs.tsx:7-11 importa useSmartBack/useDirtyGuard/hasActiveDialogSentinel/trackNavBack
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:127-133 (etapa 4)
- **BackButton com destino de rota-pai** — ausente
  - Falta: Tirar o default fallbackTo='/' e resolver o destino por parentOf(pathname). Sem isso, um deep-link em /machines/compare ainda volta para o Dashboard. Falta também o e2e correspondente.
  - Evidência: src/components/navigation/BackButton.tsx:33 `export function BackButton({ className, fallbackTo = '/' }`; :37 `useSmartBack(fallbackTo)`; tests/e2e/navigation.spec.ts:24 espera fallback para a home
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:135-141 (etapa 5)
- **Mostrar o Voltar em /operator** — parcial
  - Falta: O cabeçalho global já aparece em /operator, porque /operator saiu da lista de exclusão do MainLayout. Mas o BackButton ainda exclui /operator, então o cabeçalho aparece sem o Voltar. Falta remover /operator da lista do BackButton.tsx:43, esconder o botão só na raiz real (!canGoBack && parentOf(pathname)===pathname) e criar o e2e /operator → /kiosk → Voltar.
  - Evidência: src/components/layout/MainLayout.tsx:224 `!['/', '/auth', '/reset-password', '/install', '/track'].includes(...)` (sem /operator); src/components/navigation/BackButton.tsx:43 `["/", "/operator", "/auth", ...].includes(location.pathname)`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:143-149 (etapa 6)
- **Voltar padronizado no KioskPage** — ausente
  - Falta: Trocar o botão ghost/sm com opacity-50 e navigate direto por um BackButton fallbackTo="/operator" com variante kiosk de 56px. Assim a saída passa pelo dirty-guard e pela telemetria. Criar o e2e de boundingBox ≥ 44px.
  - Evidência: src/pages/KioskPage.tsx:133 `<Button variant="ghost" size="sm" onClick={() => navigate("/operator")} className="opacity-50 hover:opacity-100 ...">`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:151-157 (etapa 7)
- **Voltar nas rotas públicas /track e /install** — ausente
  - Falta: Em /track, um Voltar que limpa os searchParams (q/j) e volta ao formulário. Em /install, um link "Ir para o sistema" para /. Criar o e2e sem login.
  - Evidência: src/pages/PublicTrackingPage.tsx:45 `const [searchParams] = useSearchParams();` (sem setSearchParams) e nenhum Voltar/ArrowLeft/navigate na página (grep vazio); src/pages/InstallAppPage.tsx: `grep -n "Link\|navigate\|href"` → nenhum resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:167-173 (etapa 9)
- **Item Voltar do menu mobile sem href '#'** — parcial
  - Falta: O MobileNavButton já renderiza motion.button, então na prática não é um link. O item 'back' ainda é declarado com href '#' e href é obrigatório no tipo. Por isso o alerta menu_sem_destino continua no índice de contexto. Falta tornar href opcional e remover o '#'.
  - Evidência: src/components/navigation/MobileNavigation.tsx:43 `href: string;` e :377 `item={{ id: 'back', icon: ArrowLeft, label: 'Voltar', href: '#' }}`; :119 `<motion.button`; git show origin/contexto:docs/contexto/codigo/INDEX.md:235 `- menu_sem_destino: 1 — ex.: Voltar -> #`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:175-181 (etapa 10)
- **usePageTitle com as 14 rotas sem título** — ausente
  - Falta: Adicionar ao ROUTE_TITLES as 14 rotas: /calendar/monthly, /packaging, /packaging/kiosk, /report-builder, /digital-twin, /inventory, /logistics, /mfa-enrollment, /master-api, /admin/monitoring, /status, /simulation, /audit e /track. Tirar o document.title manual do NotFound. Criar o e2e de título.
  - Evidência: loop `grep -c "'<rota>'" src/hooks/usePageTitle.ts` → 0 para as 14 rotas; src/pages/NotFound.tsx:58 `document.title = 'Página não encontrada | FAST GRAVAÇÕES ...'`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:183-189 (etapa 11)
- **Módulo único src/lib/routeLabels.ts** — ausente
  - Falta: Criar src/lib/routeLabels.ts com SEGMENT_LABELS e PATH_TITLES, importar nos dois consumidores e criar o teste que falha quando uma rota do AppRoutes.tsx fica sem rótulo.
  - Evidência: `ls src/lib/routeLabels.ts` → No such file; dicionários ainda separados: src/components/navigation/Breadcrumbs.tsx:37 `const routeLabels: Record<string, string> = {` e src/hooks/usePageTitle.ts:10 `const ROUTE_TITLES: Record<string, string> = {`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:191-197 (etapa 12)
- **Alimentar o BreadcrumbContext nas páginas de detalhe** — morto
  - Falta: O hook useBreadcrumbLabel existe e o Breadcrumbs lê o contexto, mas nenhuma página ou modal chama o hook. O breadcrumb de registro (job, máquina, operador) nunca aparece. Falta chamá-lo em KanbanBoard/JobDetailsModal, MachinesPage e OperatorHistoryPage, e criar o e2e com o código do job na trilha.
  - Evidência: src/contexts/BreadcrumbContext.tsx:53-59 `export function useBreadcrumbLabel(label)` → setItems; `grep -rn useBreadcrumbLabel src` → só a definição e o comentário em src/components/navigation/Breadcrumbs.tsx:146
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:199-212 (etapa 13)
- **PageHeader nas páginas de analytics (onda 1)** — ausente
  - Falta: Adotar o PageHeader em BIDashboard, OEEDashboard, KPIsPage, EfficiencyPage, SPCPage, ABCCostingPage, ReportBuilderPage e MLPredictionsPage, removendo os títulos montados à mão. Criar o e2e de h1 único.
  - Evidência: `grep -rln PageHeader src/pages src/features` → apenas src/pages/NewJobPage.tsx
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:214-220 (etapa 14)
- **PageHeader nas páginas de operação (onda 2)** — ausente
  - Falta: Adotar o PageHeader em KanbanBoard (ações em massa em actions), PendingQueue, AlertsDashboard, PackagingDashboard, InventoryPage, LogisticsPage, TraceabilityPage e ShiftHandoverPage.
  - Evidência: `grep -rln PageHeader src/pages src/features` → apenas src/pages/NewJobPage.tsx
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:222-228 (etapa 15)
- **PageHeader nas páginas de time, inteligência e sistema (onda 3)** — ausente
  - Falta: Adotar o PageHeader nas 14 páginas listadas (OperatorsPage … SimulationPage) e criar o teste que proíbe <h1 fora do PageHeader, com lista de exceções. Obs.: a página citada como SecurityPage não existe; o arquivo real é src/pages/SecurityDashboard.tsx.
  - Evidência: `grep -rln PageHeader src/pages src/features` → apenas NewJobPage.tsx; `ls src/pages | grep -i secur` → SecurityDashboard.tsx
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:230-236 (etapa 16)
- **h1 nas páginas sem título visível** — parcial
  - Falta: A lista do plano está desatualizada ou errada. DailyCalendar, WeeklyCalendar e MonthlyCalendar têm h1 via CalendarHeader, BIDashboard via BIHeader e KioskPage via KioskMode. Continuam sem h1: MfaEnrollmentPage e ResetPasswordPage (só CardTitle, que é h3) e TechnicalAssistantPage (nenhum h1 na página nem em components/technical-assistant). AuthPage só tem o h1 de marca 'FAST GRAVAÇÕES' do BrandLogo, renderizado duas vezes (lg e md), e não um título da tela. Falta também ligar a regra page-has-heading-one no accessibility.spec.ts.
  - Evidência: src/components/calendar/CalendarHeader.tsx:51 `<h1`; src/features/analytics/components/bi/BIHeader.tsx:20 `<h1`; src/components/kiosk/KioskMode.tsx:136 `<h1 ...>{machineName}</h1>`; src/components/ui/card.tsx:107 CardTitle = `<h3`; src/components/ui/BrandLogo.tsx:45 `<h1 ...>FAST GRAVAÇÕES`; src/pag
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:238-244 (etapa 17)
- **aria-current="page" na sidebar** — ausente
  - Falta: Adicionar `aria-current={isActive ? 'page' : undefined}` no Link do NavButton e `aria-current="true"` no grupo ativo do NavGroupComponent. Criar o e2e em /alerts.
  - Evidência: `grep -n aria-current src/components/layout/sidebar/*.tsx` → vazio; src/components/layout/sidebar/NavButton.tsx:39 `<Link to={item.href} ...>` e :42 só `aria-label={item.label}`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:246-252 (etapa 18)
- **TopProgressBar ligado ao carregamento real** — ausente
  - Falta: Ligar a barra ao Suspense das rotas (NavigationProgressProvider) ou, no mínimo, aplicar o atraso de 150ms e segurar a barra até o h1 aparecer. Hoje é um timer fixo de 500ms.
  - Evidência: src/components/navigation/TopProgressBar.tsx:14-18 `useEffect(() => { ... setTimeout(() => setLoading(false), 500) ... }, [location.pathname])`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:254-260 (etapa 19)
- **Remover window.confirm (usar useConfirm)** — parcial
  - Falta: O PendingQueue já usa AlertDialog na exclusão em massa. Restam 3 confirmações nativas: KanbanBoard:461, TechniqueManagement:244 (confirm global) e PackagingSlaOverridesManager:120 (confirm global). Falta trocá-las por useConfirm com texto que nomeia o objeto e a quantidade, e criar o e2e de Escape.
  - Evidência: src/pages/KanbanBoard.tsx:461 `if (window.confirm('Excluir permanentemente estes jobs?'))`; src/components/settings/TechniqueManagement.tsx:244 `if (confirm(msg)) {`; src/features/packaging/components/PackagingSlaOverridesManager.tsx:120 `if (!confirm('Remover este override de SLA?')) return;`; src/
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:262-268 (etapa 20)
- **Texto padronizado do diálogo do dirty-guard** — parcial
  - Falta: As ações 'Continuar editando' e 'Sair sem salvar' já existem. O título ainda é 'Descartar alterações não salvas?' e não o padrão 'Sair sem salvar?'. O corpo é genérico ('nesta página') e não nomeia o formulário, porque useDirtyForm não recebe nome. O botão de descarte não usa estilo destrutivo. Não há teste de foco inicial no botão seguro.
  - Evidência: src/contexts/DirtyFormContext.tsx:131 `<AlertDialogTitle>Descartar alterações não salvas?</AlertDialogTitle>`; :133 'Você tem alterações não salvas nesta página...'; :137-138 Cancel 'Continuar editando' / Action 'Sair sem salvar'; :155 `export function useDirtyForm(isDirty: boolean, onDiscard?: () =
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:270-276 (etapa 21)
- **useDirtyForm em todos os formulários de criação/edição** — ausente
  - Falta: Só o NewJobPage registra o guard. Falta registrar nos formulários de máquina, operador, técnica, override de SLA de embalagem, checklist pré-produção e execução de TPM (nos modais, só enquanto abertos). Criar um e2e por formulário.
  - Evidência: `grep -rln "useDirtyForm(" src --include=*.tsx` → apenas src/contexts/DirtyFormContext.tsx e src/pages/NewJobPage.tsx
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:278-284 (etapa 22)
- **Hook useTabParam (?tab=)** — ausente
  - Falta: Criar src/hooks/use-tab-param.ts (REPLACE, default fora da URL) e o teste use-tab-param.test.tsx.
  - Evidência: `ls src/hooks/use-tab-param.ts` → No such file or directory; 50 arquivos com `<Tabs` (`grep -rln "<Tabs" src | wc -l` → 50)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:286-301 (etapa 23)
- **?tab= nas páginas de maior tráfego (onda 1)** — ausente
  - Falta: Ligar a aba à URL em SettingsPage, SecurityDashboard, BIDashboard, OEEDashboard e JobDetailsModal (compondo com ?modal=). Depende da etapa 23.
  - Evidência: `grep -c "useSearchParams\|searchParams"` → 0 em src/pages/SettingsPage.tsx, BIDashboard.tsx, OEEDashboard.tsx; `grep -c "useSearchParams\|useModalParam" src/components/jobs/JobDetailsModal.tsx` → 0
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:303-309 (etapa 24)
- **?tab= nas páginas restantes (onda 2)** — ausente
  - Falta: Migrar as demais telas com <Tabs> e documentar as exceções decorativas. Criar o teste/lint que barra <Tabs com useState em arquivo novo.
  - Evidência: useSearchParams só em 5 arquivos (`grep -rln useSearchParams src` → use-modal-param.ts, InventoryPage, TechnicalKnowledgeBase, PublicTrackingPage, DailyCalendar) contra 50 arquivos com <Tabs
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:311-317 (etapa 25)
- **Hook useFilterParams (filtros na URL)** — ausente
  - Falta: Criar src/hooks/use-filter-params.ts com serialização em searchParams, REPLACE, debounce de 300ms em campos de texto e validação Zod. Criar o teste de round-trip e de URL inválida.
  - Evidência: `ls src/hooks/use-filter-params.ts` → No such file or directory
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:319-325 (etapa 26)
- **Filtros na URL em KanbanBoard e PendingQueue** — ausente
  - Falta: Migrar técnica, máquina, prioridade, busca, status e ordenação para useFilterParams. No Kanban os filtros só persistem em localStorage, e a busca nem isso. No PendingQueue tudo é useState puro. Criar o e2e filtrar → abrir job → Voltar.
  - Evidência: src/pages/KanbanBoard.tsx:65 `useState('')` (busca), :69-71 `useState(() => safeGetItem('kanban-filter-...'))`; src/pages/PendingQueue.tsx:54-59 `useState` para searchTerm/selectedTechnique/selectedPriority/sortField/sortDirection/selectedStatus
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:327-333 (etapa 27)
- **Filtros na URL nas demais listas** — parcial
  - Falta: Só o InventoryPage tem filtro na URL (?categoria=, além de ?items= e ?modal=). Faltam AlertsDashboard, OperatorsPage, DocumentsPage, TraceabilityPage, LogisticsPage e AuditTrailPage, mais um e2e por lista.
  - Evidência: src/pages/InventoryPage.tsx:60 `next.set('categoria', value)` e :65 `searchParams.get('items')`; `grep -c useSearchParams` → 0 em OperatorsPage, DocumentsPage, TraceabilityPage, LogisticsPage, AuditTrailPage e AlertsDashboard
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:335-341 (etapa 28)
- **Paginação de tabela na URL (?page=/?per=)** — ausente
  - Falta: Passar currentPage/itemsPerPage do ScanHistory para searchParams com REPLACE e criar o e2e de voltar à página 3.
  - Evidência: src/components/qrcode/ScanHistory.tsx:49 `const [currentPage, setCurrentPage] = useState(1);` e :50 `const [itemsPerPage, setItemsPerPage] = useState(15);`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:343-349 (etapa 29)
- **ErrorBoundary por rota com Voltar e 'Tentar de novo'** — ausente
  - Falta: Envolver o Suspense de ProtectedPage/PublicPage com uma RouteErrorBoundary (ou SectionErrorBoundary) renderizada dentro do layout, com 'Tentar de novo' (remount por key) e 'Voltar'. Falta também o teste: componente que lança erro mantém a sidebar e o Voltar funciona.
  - Evidência: src/routes/AppRoutes.tsx:126-129: ProtectedPage = ProtectedRoute > PageTransition > Suspense. Em :148-150 PublicPage = PageTransition > Suspense, sem boundary. src/App.tsx:11 tem só GlobalErrorBoundary no topo. grep 'RouteErrorBoundary' em src não retorna nada. As SectionErrorBoundary de MainLayout.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:351 (etapa 30)
- **Estado de erro de query nas páginas (QueryState / isError)** — parcial
  - Falta: Criar o componente QueryState (pending/erro com refetch/vazio) e adotá-lo em PackagingKioskPage (que ainda mostra 'Fila zerada' quando a leitura falha), KanbanBoard e AlertsDashboard. Falta também o e2e com page.route() abortando a chamada. Só a PendingQueue foi coberta, pela etapa 260 do plano de QA.
  - Evidência: grep 'QueryState' em src: nada. Fora de teste, 'isError' só aparece em src/lib/errorHandling.ts:274 (isErrorCode). src/pages/PackagingKioskPage.tsx:18 desestrutura só {data, isLoading, refetch}, e em :70-73 'sorted.length === 0' mostra 'Fila zerada'. src/pages/KanbanBoard.tsx:93-97 não lê error de u
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:359 (etapa 31)
- **onError global no QueryClient** — ausente
  - Falta: Adicionar ao createQueryClient um QueryCache({ onError }) que dispare um toast sonner, deduplicado por queryKey, e registre em navTelemetry/Sentry. Falta também o teste de deduplicação.
  - Evidência: src/lib/queryConfig.ts:147-161: new QueryClient({ defaultOptions }) sem queryCache nem mutationCache. grep 'QueryCache|MutationCache' em src (fora de teste) só acha queryConfig.ts:148, sem cache configurado. O cliente é usado em src/providers/AppProviders.tsx:46.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:367 (etapa 32)
- **Unificar os dois toasters em um** — ausente
  - Falta: Migrar os 9 consumidores de use-toast para sonner, remover <Toaster /> de App.tsx e deixar use-toast só como re-export. Falta também o e2e de região única.
  - Evidência: src/App.tsx:13-14 monta <Toaster /> e <Sonner /> ao mesmo tempo. use-toast é importado em 10 arquivos fora de teste: ui/toaster.tsx, FavoritesManager.tsx, VoiceCommands.tsx, useTechnicalSheetMutations.ts, useQuickFavorites.ts, useDocuments.ts, useBitrix24Sync.ts, usePushNotifications.ts, BIDashboard
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:375 (etapa 33)
- **Stepper único: adotar src/components/ui/stepper.tsx** — ausente
  - Falta: Trocar o stepper escrito à mão em NewJobPage pelo componente Stepper (mantendo nav aria-label) e usá-lo nos fluxos MFA/TPM/checklist. Falta também o teste com aria-current na etapa certa.
  - Evidência: src/components/ui/stepper.tsx existe, mas grep 'ui/stepper' em src não retorna nenhum importador. src/pages/NewJobPage.tsx:245-256 continua com o stepper manual (nav aria-label='Etapas do cadastro', aria-current='step').
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:383 (etapa 34)
- **MotionConfig global com reducedMotion='user'** — ausente
  - Falta: Envolver a árvore em src/providers/AppProviders.tsx com <MotionConfig reducedMotion='user'>. Falta também o e2e com emulateMedia({reducedMotion:'reduce'}) medindo a transição em menos de 50ms.
  - Evidência: grep 'MotionConfig' em src: nenhuma ocorrência. useReducedMotion continua só em ui/micro-interactions.tsx, ui/celebration.tsx e calendar/AgendaView.tsx. grep 'reducedMotion|emulateMedia' em tests/: nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:391 (etapa 35)
- **Skeleton com a forma da tela em todas as rotas** — parcial
  - Falta: Criar skeletons com a forma certa para formulário (/new-job, /settings, /mfa-enrollment), chat (/assistant), scanner (/scanner), kiosk (/kiosk) e as demais rotas que hoje caem no DashboardPageSkeleton genérico. Falta também a visual regression / comparação de altura.
  - Evidência: Em src/routes/AppRoutes.tsx os fallbacks são: 14 DashboardPageSkeleton, 20 KPIPageSkeleton, 13 ListPageSkeleton, 3 Calendar, 3 Auth, 1 Kanban, 1 Efficiency, 1 Table. As 14 rotas com DashboardPageSkeleton são: /design-system /install /track / /alerts /new-job /assistant /scanner /shift-handover /noti
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:407 (etapa 37)
- **Transição com View Transitions API, atrás de flag** — ausente
  - Falta: Decisão de arquitetura visual do dono (etapa marcada [DONO]). Se aprovada: experimento com feature flag em AnimatedRoutes usando document.startViewTransition, view-transition-name no card do job e no h1, e medição de FPS.
  - Evidência: grep 'startViewTransition' em src: nenhuma ocorrência. PageTransition continua com framer-motion (src/components/layout/PageTransition.tsx:46-56).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:431 (etapa 40, [DONO])
- **Gesto de avançar (swipe à esquerda): avaliar e decidir** — ausente
  - Falta: A avaliação não foi feita. Ela depende da telemetria da etapa 146 (uso real do swipe-back acima de 15%) para decidir. Se implementar: gesto só a partir da borda (<24px) e desligado em /kanban e /pending.
  - Evidência: src/components/layout/MainLayout.tsx:112-123 passa só onSwipeRight para useSwipeGesture, sem onSwipeLeft. Não há registro de decisão no repo.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:447 (etapa 42)
- **Zona de borda para o swipe-back (conflito com drag do Kanban)** — ausente
  - Falta: Criar a opção edgeOnly (ex.: 24px) em useSwipeGesture e o registro useDragSurface() declarado pelo Kanban durante o arraste, para desligar o swipe. Falta também o e2e mobile: arrastar card no /kanban sem mudar a URL.
  - Evidência: src/components/layout/MainLayout.tsx:112-122 aplica useSwipeGesture no <main> inteiro com threshold: 80. grep 'edgeOnly|useDragSurface' em src: nada. src/hooks/use-swipe-gesture.ts:4-33 não tem opção de borda.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:455 (etapa 43)
- **Indicador de swipe coerente com a decisão de borda e com rótulo do destino** — ausente
  - Falta: Fazer o SwipeIndicator ler a mesma decisão do gesto (hook compartilhado) e mostrar o rótulo do destino ('Voltar para Máquinas') via parentOf. Falta também o e2e em /machines/compare.
  - Evidência: src/components/navigation/SwipeIndicator.tsx:13-28 usa uma instância própria de useSwipeGesture e decide só por isRoot ('/', '/operator', '/auth'). Mostra apenas o ícone ArrowLeft, sem rótulo de destino.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:463 (etapa 44)
- **Documentar o padrão de navegação no design system** — parcial
  - Falta: A NavigationSection existe, mas só mostra os componentes genéricos do shadcn (Breadcrumb, NavigationMenu, Tabs). Faltam exemplos de BackButton (desktop/kiosk), PageHeader, Breadcrumbs reais do app, Stepper, estados de erro de rota e a regra 'history primeiro, rota-pai depois' com links ao código. Falta também o axe na rota.
  - Evidência: src/components/design-system/sections/NavigationSection.tsx:1-8 importa BreadcrumbExamples e os outros exemplos genéricos. Só existem navigation/BreadcrumbExamples.tsx, NavigationMenuExamples.tsx e TabsExamples.tsx. grep 'BackButton|PageHeader|Stepper|useSmartBack' nessas seções: nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:483 (etapa 46)
- **Contraste de --muted-foreground** — ausente
  - Falta: Escurecer --muted-foreground no tema claro (~20 12% 40%), conferir o par no escuro e registrar o cálculo de contraste. Falta também o axe color-contrast no sweep.
  - Evidência: src/index.css:60 continua '--muted-foreground: 20 10% 50%' sobre :37 '--background: 30 20% 97%'. Só o bloco @media (prefers-contrast: high) (index.css:367-378) usa 0 0% 30%.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:491 (etapa 47)
- **Contraste de texto branco sobre --primary** — ausente
  - Falta: O plano pede levar duas amostras ao dono (escurecer --primary para ~24 95% 42% ou trocar --primary-foreground) e aplicar a escolhida. Sem decisão visual registrada. Falta também o axe color-contrast nas rotas com botão primário.
  - Evidência: src/index.css:50-51 continua '--primary: 24 95% 53%' / '--primary-foreground: 0 0% 100%'. O próprio tests/e2e/accessibility.spec.ts:5-9 reconhece a dívida ('botao Novo Lote, branco sobre --primary = 2.74:1') e por isso tira /traceability do sweep.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:499 (etapa 48)
- **Piso de fonte: eliminar text-[8px]/text-[9px]** — ausente
  - Falta: Criar as classes text-nav/text-meta/text-badge (mínimo de 11-12px) em src/index.css e substituir primeiro em NavButton, AppSidebar, MobileNavigation e Breadcrumbs. Falta também a visual regression da sidebar.
  - Evidência: grep -ro 'text-\[8px\]\|text-\[9px\]' src/components/navigation src/components/layout | wc -l = 4 (MobileNavigation.tsx, AppSidebar.tsx x2, sidebar/NavButton.tsx). Em src inteiro são 236 de 8/9px e 977 de 8/9/10px. grep 'text-nav|text-meta|text-badge' em src/index.css: nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:507 (etapa 49)
- **Alvo de toque de 44px no size='icon' do Button** — ausente
  - Falta: Mudar buttonVariants para size icon com min-h-11 min-w-11 e sm com min-h-9, revisando as telas densas. Falta também o teste de boundingBox >= 44 nas rotas do sweep.
  - Evidência: src/components/ui/button.tsx:121 'icon: "h-10 w-10"' (40px), :118 'sm: "h-9 ..."', :122-123 icon-xs h-6 e icon-sm h-8. Há 170 usos de size="icon" em src.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:515 (etapa 50)
- **Foco visível padronizado nos controles de navegação** — ausente
  - Falta: Criar a utilitária focus-nav (focus-visible:ring-2 ring-primary ring-offset-1), remover o focus:ring-0 da paleta e trocar focus: por focus-visible: no AppSidebar. Falta também o e2e de Tab pela sidebar.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:133 'className="border-0 focus:ring-0"'. src/components/layout/AppSidebar.tsx:190, :211 e :316 usam 'focus:ring-2', enquanto sidebar/NavButton.tsx:45 usa focus-visible. grep 'focus-nav' em src/index.css: nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:523 (etapa 51)
- **Rotular botões-ícone sem nome acessível (começando pelo kiosk)** — ausente
  - Falta: Adicionar aria-label aos botões-ícone do KioskMode ('Atualizar fila', 'Entrar em tela cheia', e no botão de foco, que tem só title) e varrer os outros por área. Falta também o axe button-name incluindo /kiosk e /packaging/kiosk.
  - Evidência: src/components/kiosk/KioskMode.tsx:164 '<Button variant="outline" size="icon" onClick={onRefresh}>' e :167 '...onClick={toggleFullscreen}>' sem aria-label. Em :156-160 o botão de foco tem só title. Há 148 linhas com size="icon" sem aria-label na mesma linha. tests/e2e/accessibility.spec.ts:9 ROUTES 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:531 (etapa 52)
- **Cartões clicáveis acessíveis por teclado** — ausente
  - Falta: Converter os Card/div com onClick em <Link>/<button> ou botão-overlay com aria-label. Falta também o e2e: Tab até o card da fila + Enter abre o job.
  - Evidência: Seguem sem tabIndex/onKeyDown/role: src/pages/OperatorView.tsx:149 (Card cursor-pointer onClick), src/components/operator/OperatorReadyJobCard.tsx:23, src/components/operator/OperatorProductionCard.tsx:27 e src/features/analytics/components/executive/ExecutiveNorthStar.tsx:15 (Card onClick que dispa
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:539 (etapa 53)
- **Hierarquia de títulos consistente (h1/h2/h3)** — ausente
  - Falta: Definir a regra no design system (h1 só no PageHeader, h2 por card de seção, h3 em subitem) e migrar área por área, começando pelo analytics. Falta também o axe heading-order no sweep. Depende das etapas 14-16 (PageHeader).
  - Evidência: PageHeader é usado em 1 arquivo de src/pages (grep -rln 'PageHeader' src/pages | wc -l = 1). Não há regra de títulos em src/components/design-system/sections. O sweep axe (tests/e2e/accessibility.spec.ts:22-25) usa tags WCAG genéricas, sem verificação dedicada de heading-order, e cobre só 4 rotas.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:547 (etapa 54)
- **Posição padronizada da ação primária (PageHeader actions)** — ausente
  - Falta: Adotar PageHeader.actions nas páginas, documentar a regra (ação de página em actions, ação de item no item, ação em massa em barra contextual) na seção do design system e adicionar o checklist no template de PR.
  - Evidência: PageHeader segue em 1 página (grep -rln 'PageHeader' src/pages | wc -l = 1). NavigationSection.tsx não documenta ações.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:555 (etapa 55)
- **Estados padronizados do botão (hover/active/disabled/loading)** — parcial
  - Falta: Unificar a escala de 'pressionado' (a base usa 0.97, BackButton 95 e NavButton 0.98) e remover as classes duplicadas nos chamadores. Falta pôr o estado loading no próprio buttonVariants/Button com aria-busy (o LoadingButton separado não tem aria-busy e é usado só em JobDetailsModal). Faltam também os testes de aria-busy/disabled.
  - Evidência: src/components/ui/button.tsx:10 base 'active:scale-[0.97]'. src/components/navigation/BackButton.tsx:85 'active:scale-95'. src/components/layout/sidebar/NavButton.tsx:45 'active:scale-[0.98]'. button.tsx:307-344 LoadingButton com disabled + spinner, sem aria-busy. grep 'aria-busy' em src (fora de te
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:563 (etapa 56)
- **Feedback em menos de 100ms em todo controle que navega (useNavFeedback)** — parcial
  - Falta: Criar useNavFeedback() com trigger('light') em onPointerDown e aplicá-lo a cards, breadcrumb e paleta. Hoje só NavButton e BackButton dão háptico/som, e no click, não no pointer-down. Falta também o e2e medindo pointerdown até a primeira mudança visual.
  - Evidência: src/components/layout/sidebar/NavButton.tsx:28-31 handleClick com trigger('light') e SoundFeedback.navForward() no onClick (:38). grep 'useNavFeedback|onPointerDown' em src (fora de teste): nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:571 (etapa 57)
- **Indicador de 'carregando' nos botões de submit (isPending + aria-busy)** — parcial
  - Falta: Padronizar todo submit no estado loading da etapa 56, ligado ao isPending da mutation, com rótulo 'Salvando…' e aria-busy='true'. Hoje cada tela faz à mão (48 'disabled={...isPending}' espalhados, NewJobPage com useState isSubmitting) e nenhum usa aria-busy. Falta também o e2e com mutation atrasada (contagem de requests = 1).
  - Evidência: src/pages/NewJobPage.tsx:107 'const [isSubmitting, setIsSubmitting] = useState(false)', e :500-502 disabled={isSubmitting} com 'Criando...'. grep 'disabled={[^}]*isPending' em src = 48 linhas. grep 'aria-busy' em src (fora de teste) = 0.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:579 (etapa 58)
- **Toast com Desfazer nas ações reversíveis** — parcial
  - Falta: Só o Kanban tem Desfazer. Esse Desfazer devolve apenas o status: não desfaz actual_start_time/actual_end_time gravados na transição, não trata erro e usa a duração padrão do sonner, não a janela de 8s. Faltam os outros 4 fluxos mais usados (arquivar alerta, marcar lido etc.). O ToastWithUndo (onUndo) está montado, mas nenhum código chama onUndo. Falta o e2e mover card -> Desfazer -> card volta.
  - Evidência: src/pages/KanbanBoard.tsx:177-182 grava actual_*_time; 190-200 action 'Desfazer' só faz jobsService.update({status}); grep 'onUndo' fora de ToastWithUndo.tsx -> vazio; ToastContainer montado em src/components/design-system/ProductDesignProvider.tsx:52; grep 'Desfazer|undo' tests/e2e -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:587 (etapa 59)
- **Posição e duração únicas para toasts** — ausente
  - Falta: Ainda há 3 a 4 sistemas de toast: Toaster do Radix, Sonner, NetworkStatusToaster e o ToastContainer do ToastWithUndo (bottom-right próprio). O Sonner não define position, duration nem closeButton, e não há variante para kiosk (top-center, 8s) via useDevice. Falta o teste visual.
  - Evidência: src/App.tsx:13-15 (<Toaster/>, <Sonner/>, <NetworkStatusToaster/>); src/components/ui/sonner.tsx:10-22 sem position/duration; src/features/notifications/components/ToastWithUndo.tsx:301 position='bottom-right'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:595 (etapa 60)
- **Diferenciar link interno de ação (remover seta-texto)** — ausente
  - Falta: Trocar os textos com seta manual por BackButton ou Link com ArrowLeft. Definir a regra visual: Link sublinhado no hover, ação = Button.
  - Evidência: grep -rn '← ' src --include=*.tsx -> src/components/integrations/IntegrationHub.tsx:61 '← Voltar para Integrações', src/pages/TechnicalKnowledgeBase.tsx:206 '← Voltar para lista', src/components/onboarding/SystemOnboarding.tsx:203 '← Voltar'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:603 (etapa 61)
- **Animação de entrada só no conteúdo, não na sidebar** — ausente
  - Falta: A sidebar ainda refaz o stagger dos grupos a cada montagem. Falta initial={false} ou desligar o stagger após a primeira montagem, e falta a medição de FPS.
  - Evidência: src/components/layout/AppSidebar.tsx:221 <StaggeredList staggerDelay={0.03}> sem initial={false}. As páginas envolvem o próprio <MainLayout> (ex.: src/pages/PendingQueue.tsx:358), então a sidebar remonta a cada rota
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:611 (etapa 62)
- **Animação de modal padronizada** — parcial
  - Falta: A animação já está centralizada nos primitivos ui/*, mas é animate-bounce-in de 0.5s com spring. O padrão pedido é fade + scale 0.98->1 em 180ms. No Sheet, a abertura dura 500ms. Não há MotionConfig global. Falta o visual regression de Dialog, Sheet e AlertDialog. Ponto a favor: o reduced-motion global zera as animações CSS.
  - Evidência: src/components/ui/dialog.tsx:39-40, alert-dialog.tsx:37, sheet.tsx:32 'data-[state=open]:animate-bounce-in'; src/index.css:855-856 'bounce-in 0.5s var(--easing-spring)'; src/index.css:464-472 reduced-motion; grep MotionConfig src -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:619 (etapa 63)
- **Skeleton no lugar de spinner (kiosk)** — ausente
  - Falta: Trocar os spinners de página inteira do /kiosk e do /packaging/kiosk por skeleton com a forma da fila, e varrer os demais spinners. Falta o teste visual do loading.
  - Evidência: src/pages/KioskPage.tsx:120-126 div animate-spin de página inteira; src/pages/PackagingKioskPage.tsx:66-69 Loader2 animate-spin 'Carregando fila…'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:627 (etapa 64)
- **Estado vazio com próxima ação** — parcial
  - Falta: O EmptyState existe (src/components/ui/empty-state.tsx, usado em 15 arquivos), e o PendingQueue já separa erro de vazio. O PackagingKioskPage segue com 'Fila zerada': sem isError, sem botão Atualizar e sem horário. Falta adotar o padrão em todas as listas e o e2e com fila vazia.
  - Evidência: src/pages/PackagingKioskPage.tsx:18 não lê isError; 70-75 'Fila zerada' sem action; src/pages/PendingQueue.tsx:330-340 EmptyState variant='error' com 'Tentar novamente'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:635 (etapa 65)
- **Carimbo 'Atualizado às HH:MM' nas telas de operação** — ausente
  - Falta: Exibir dataUpdatedAt das queries, com cor de atenção após 5 min, em /kiosk, /packaging/kiosk, /operator e /pending. Falta o e2e com clock do Playwright. Hoje o PackagingKiosk mostra a hora do render, que não se atualiza e não é a hora do dado.
  - Evidência: grep -rn 'dataUpdatedAt' src -> vazio; grep 'Atualizado às' src -> vazio; src/pages/PackagingKioskPage.tsx:48 format(new Date(), ...HH:mm)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:643 (etapa 66)
- **Badge de contagem com rótulo acessível no NavButton** — ausente
  - Falta: Compor o aria-label com a contagem ('X (N pendentes)') e marcar o badge visual com aria-hidden. Falta o e2e getByRole com o nome que inclui a contagem.
  - Evidência: src/components/layout/sidebar/NavButton.tsx:42 aria-label={item.label} sem badge; 57-62 spans do badge sem aria-hidden
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:651 (etapa 67)
- **Densidade via compactMode** — morto
  - Falta: compactMode existe no contexto e no schema, mas nenhum componente o lê. useUserPreferences também não tem nenhum consumidor. Falta o controle na UI, a classe no body, os tokens CSS e o teste nos dois modos.
  - Evidência: grep compactMode src -> só src/contexts/UserPreferencesContext.tsx:10,20 e src/schemas/settingsSchema.ts:9; grep useUserPreferences em .tsx -> só a definição (UserPreferencesContext.tsx:66)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:659 (etapa 68)
- **Unificar as 4 classes de ErrorBoundary** — ausente
  - Falta: As 4 classes continuam separadas, e 3 forçam window.location.reload() no retry. Falta RouteErrorBoundary (não existe), falta tornar ui/error-boundary.tsx um re-export, falta remount por key e faltam os testes por boundary.
  - Evidência: classes em src/components/ui/error-boundary.tsx:18, src/components/error/GlobalErrorBoundary.tsx:17, src/components/ui/section-error-boundary.tsx:26, src/components/auth/AuthErrorBoundary.tsx:16; reload em error-boundary.tsx:80, GlobalErrorBoundary.tsx:40, AuthErrorBoundary.tsx:54; grep RouteErrorBo
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:667 (etapa 69)
- **Texto de erro orientado a ação, via i18n, com código de suporte** — parcial
  - Falta: O texto está em PT-BR, mas é literal: os boundaries não usam useTranslation. Não mostra o id do evento do Sentry. Mostra o stack trace cru ao usuário, e as ações são 'Início' e 'Recarregar', não 'Voltar para <área>'. Falta o teste das 3 partes.
  - Evidência: src/components/error/GlobalErrorBoundary.tsx:69 'Ops! Algo deu errado' literal; 82-88 'Stack Trace / Debug Info' com error.stack; 91-106 'Início'/'Recarregar'; grep useTranslation|eventId|Sentry nos 4 boundaries -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:675 (etapa 70)
- **aria-live para mudanças assíncronas (useLiveAnnounce)** — parcial
  - Falta: O AccessibilityProvider está montado e tem as regiões polite e assertive, mas useLiveAnnounce não tem nenhum consumidor. Ligar o anúncio a filtro aplicado, item movido, sync offline e fila do kiosk atualizada. Falta o e2e lendo a região.
  - Evidência: src/main.tsx:80 <AccessibilityProvider>; src/components/accessibility/AccessibilityProvider.tsx:9 useLiveAnnounce e 49-52 regiões; grep 'useLiveAnnounce|useAnnounce' fora do módulo -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:683 (etapa 71)
- **Ordem de DOM/tab coerente no cabeçalho global** — ausente
  - Falta: As toolbars fixed de ações globais aparecem no DOM antes do header da página (Voltar, breadcrumb, título). Reordenar para: skip links, Voltar, breadcrumb, título, ações da página, ações globais. Falta o e2e com a sequência de 10 Tab.
  - Evidência: src/components/layout/MainLayout.tsx:155 e 193 role='toolbar' (fixed) antes de 225 <header>, 228 BackButton e 233 Breadcrumbs
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:691 (etapa 72)
- **lang dinâmico no <html>** — ausente
  - Falta: Atualizar document.documentElement.lang ao trocar o idioma (handler do LanguageSwitcher ou evento languageChanged do i18n). Falta o e2e.
  - Evidência: grep 'documentElement.lang|languageChanged' src -> vazio; index.html:2 <html lang='pt-BR'> fixo
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:699 (etapa 73)
- **Skip links fora do MainLayout** — ausente
  - Falta: Os SkipLinks só existem no MainLayout. Faltam em /auth, /reset-password, /kiosk, /packaging/kiosk, /track, /install e /design-system, cada rota com alvo #main-content. Falta o axe 'bypass' nessas rotas.
  - Evidência: grep '<SkipLinks' src -> só src/components/layout/MainLayout.tsx:132; o alvo padrão é '#main-content' (src/components/accessibility/index.tsx:11), mas o <main> do layout tem id='main-content-scroll' (MainLayout.tsx:146): NÃO VERIFICADO se MainContent fornece #main-content
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:707 (etapa 74)
- **Escape registrado sem ação** — ausente
  - Falta: Remover o atalho Escape inerte ou dar a ele a ação de fechar a sobreposição do topo. Falta o e2e com dois Escape em sequência.
  - Evidência: src/components/shortcuts/KeyboardShortcuts.tsx:72 { keys: ['Escape'], description: 'Fechar Modal/Dialog', action: () => {} }
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:715 (etapa 75)
- **Lista de atalhos verdadeira, de um único mapa; Alt+R sem reload** — parcial
  - Falta: A ajuda já lista Alt+←/B/H/N/S/R, mas como array manual separado do hook, então os dois podem divergir. Gerar ajuda e hook de um mapa único. Trocar o reload do Alt+R e do comando 'Atualizar Dados' da paleta por refetch das queries. Falta o vitest que compara o mapa com o hook.
  - Evidência: src/components/shortcuts/KeyboardShortcuts.tsx:31-38 GLOBAL_NAV_SHORTCUTS (manual), renderizado em 224; src/hooks/use-navigation-hotkeys.ts:64-68 confirmIfDirty(() => window.location.reload()); src/components/navigation/CommandPaletteCommands.tsx:60 reload
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:723 (etapa 76)
- **Rótulo único entre sidebar, breadcrumb e título (routeLabels.ts)** — ausente
  - Falta: routeLabels.ts não existe (etapa 12), e os três rótulos continuam divergindo. Falta o teste de divergência por rota.
  - Evidência: ls src/lib/routeLabels.ts -> não existe; src/components/layout/sidebar/sidebarNavConfig.ts:47 'KPIs e Ocupação' vs src/hooks/usePageTitle.ts:20 'KPIs' vs src/components/navigation/Breadcrumbs.tsx:54 'KPIs'; sidebarNavConfig.ts:45 'Produção 10/10' vs Breadcrumbs.tsx:71 'Fábrica Autônoma'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:731 (etapa 77)
- **GlobalSearch órfão** — morto
  - Falta: Remover src/components/navigation/GlobalSearch.tsx, que não tem importadores. O plano prevê fazer isso junto da etapa 171.
  - Evidência: grep -rn 'GlobalSearch\b' src fora do próprio arquivo -> vazio; o arquivo existe
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:739 (etapa 78)
- **Preferência de tamanho de fonte** — ausente
  - Falta: Adicionar fontSize ('normal'|'grande'|'extra') a UserPreferences, aplicar font-size no :root e criar o controle em /settings. Falta o e2e de getComputedStyle.
  - Evidência: grep fontSize src/contexts/UserPreferencesContext.tsx src/schemas/settingsSchema.ts -> vazio; grep 'fontScale|textSize|tamanho da fonte' src -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:767 (etapa 81)
- **Layout usável em zoom 200%** — ausente
  - Falta: Corrigir os pontos de corte: trocar px por rem (1053 linhas com text-[Npx] em .tsx), permitir quebra de linha em rótulos e rever o h-dvh overflow-hidden do layout. Falta o e2e em 640x512 sem overflow horizontal.
  - Evidência: grep -c 'text-\[[0-9]*px\]' em src/**/*.tsx somado = 1053; src/components/layout/MainLayout.tsx:130 'flex h-dvh w-full ... overflow-hidden'; nenhum e2e com 640x512 (grep setViewportSize -> só 390/375)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:775 (etapa 82)
- **Sidebar colapsada operável por teclado** — parcial
  - Falta: O botão de recolher tem aria-label, mas não tem aria-expanded, e a mudança de estado não é anunciada. Falta o e2e (colapsar por teclado, ir ao 3º item, Enter) com axe.
  - Evidência: src/components/layout/AppSidebar.tsx:190 Button onClick=setCollapsed aria-label={collapsed?'Expandir menu':'Recolher menu'} sem aria-expanded; aria-expanded só em src/components/layout/sidebar/NavGroupComponent.tsx:66
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:783 (etapa 83)
- **Foco correto em modais empilhados** — ausente
  - Falta: Testar e garantir que o foco volta ao modal de baixo (onCloseAutoFocus) sem interferência da sentinela. Falta o e2e: abrir job, confirmar exclusão, Escape, foco dentro do modal do job.
  - Evidência: grep onCloseAutoFocus src -> vazio; não há e2e de modal empilhado (o activeElement em tests/e2e/accessibility.spec.ts:182 é da paleta Cmd+K)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:791 (etapa 84)
- **Anunciar troca de rota em região aria-live** — ausente
  - Falta: Criar a região polite com 'Entrou em <título>' a cada troca de pathname, suprimida quando o foco já foi ao h1. Depende de PATH_TITLES/routeLabels (etapa 12). Falta o e2e via paleta.
  - Evidência: grep 'aria-live|Entrou em' em src/components/layout src/components/navigation src/routes -> vazio; useLiveAnnounce sem consumidor (AccessibilityProvider.tsx:9)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:799 (etapa 85)
- **Landmarks completos e únicos em cada rota** — parcial
  - Falta: Há <main> no MainLayout, no PackagingKioskPage e no MfaEnrollmentPage. Faltam em KioskPage, AuthPage, ResetPasswordPage, PublicTrackingPage e InstallAppPage. Na sidebar há dois landmarks de navegação aninhados: o aside com role='navigation' e o <nav> interno sem aria-label. O sweep axe desliga a regra 'region' e não roda landmark-one-main nas rotas fora do layout.
  - Evidência: grep -l '<main' src/pages/*.tsx src/components/kiosk/*.tsx -> só MfaEnrollmentPage.tsx e PackagingKioskPage.tsx; src/components/layout/AppSidebar.tsx:138 role='navigation' + 220 <nav> sem aria-label; tests/e2e/accessibility.spec.ts:9 ROUTES=['/','/operator','/kpis','/oee'] e 24 .disableRules(['regio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:807 (etapa 86)
- **Rótulos associados nos campos de busca/filtro** — ausente
  - Falta: A busca do NotFound usa só placeholder, com type='text', sem <Label>/aria-label e sem type='search'. O input da paleta também só tem placeholder (o nome acessível do cmdk NÃO VERIFICADO). Falta a auditoria dos filtros e o axe 'label' nas rotas com filtro.
  - Evidência: src/pages/NotFound.tsx:123-129 <Input type='text' placeholder='Buscar páginas...'> sem label; src/components/navigation/CommandPaletteAdvanced.tsx:131-134 <CommandInput placeholder=...> sem aria-label
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:815 (etapa 87)
- **Mensagem de erro de campo ligada ao campo (NewJobPage)** — parcial
  - Falta: O form.tsx (shadcn) já liga aria-invalid e aria-describedby, mas o NewJobPage não usa FormControl/FormMessage: usa Controller + Input + <p> solto, sem aria-invalid, sem aria-describedby e sem id na mensagem. Ao avançar etapa, chama trigger(fields) sem {shouldFocus:true} e sem mover o foco para o primeiro campo inválido. Também não há e2e que confira o foco e o aria-invalid.
  - Evidência: src/components/ui/form.tsx:93-94 (aria-describedby/aria-invalid); src/pages/NewJobPage.tsx:186-189 handleNextStep com `await trigger(fields)` sem foco; NewJobPage.tsx:290-293 `<Input ... className={errors.order_number ? 'border-destructive' : ''} />` + `<p className="text-xs text-destructive">` sem 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:823 etapa 88
- **Alvos de 56px no kiosk (size="kiosk")** — ausente
  - Falta: Criar size "kiosk" (56px) no buttonVariants e aplicá-lo nos controles de /kiosk (KioskPage, KioskMode), com espaçamento ≥12px. Falta também o e2e que mede boundingBox no viewport de tablet.
  - Evidência: src/components/ui/button.tsx:116-124: os tamanhos vão até xl h-12 e icon-lg h-12, sem 'kiosk'; src/pages/KioskPage.tsx:133 Voltar com size="sm" e opacity-50; src/components/kiosk/KioskMode.tsx:158,164,167 com size="icon" (h-10); nenhum spec e2e mede alvos do kiosk
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:831 etapa 89
- **Modo de alto contraste** — parcial
  - Falta: Hoje só existe o @media (prefers-contrast: high) automático. Falta o tema 'high-contrast' selecionável no ThemeContext/ThemeToggle (next-themes), com bordas de 2px e sem opacity em texto. Falta também a verificação axe color-contrast-enhanced.
  - Evidência: src/index.css:366-380 bloco `@media (prefers-contrast: high)` com --muted-foreground 0 0% 30%; src/contexts/ThemeContext.tsx:2 usa só next-themes (claro/escuro); grep 'high-contrast|highContrast' em src sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:847 etapa 91
- **Não depender só de cor para estado de job** — parcial
  - Falta: No card expandido a prioridade tem ícone + texto, mas o texto some no mobile (hidden sm:inline). Na vista compacta a prioridade é só ícone, sem aria-label, e o 'aging' é só um ponto colorido com title. É preciso texto ou rótulo acessível redundante em todos os modos, e o e2e/revisão de deuteranopia.
  - Evidência: src/components/kanban/DraggableJobCard.tsx:130-133 Badge compacto só com <PriorityIcon/>; :130 `<div className="w-1.5 h-1.5 rounded-full ... ${aging.dot}" title=...>`; :209 `<span className="hidden sm:inline">{priority.label}</span>`; prazo tem texto ('Nd atrasado') em :46
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:855 etapa 92
- **Tabelas com scope/caption/aria-sort** — ausente
  - Falta: Não há scope="col"/"row" em nenhum th, só 2 usos de TableCaption e nenhum aria-sort. Falta tornar caption e scope padrão no table.tsx e ligar o aria-sort ao estado de ordenação.
  - Evidência: grep -c 'scope="col"|scope="row"' em src = 0; grep '<TableCaption' = 2 usos; grep 'aria-sort' em src sem resultado; src/components/ui/table.tsx:78 caption só como componente opcional
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:871 etapa 94
- **Swipe-back com alternativa por botão no mobile** — parcial
  - Falta: O BackButton continua retornando null no mobile. O Voltar existe na barra inferior (MobileNavigation), mas a barra some ao rolar para baixo (y:100, opacity:0), então o botão não fica sempre visível. Falta garantir a visibilidade permanente do Voltar (ou exibir o BackButton no header mobile) e o e2e mobile em 5 rotas.
  - Evidência: src/components/navigation/BackButton.tsx:70-71 `if (isMobile) { return null; }`; src/components/navigation/MobileNavigation.tsx:344-347 `animate={{ y: isVisible || sheetOpen ... ? 0 : 100, opacity: ... ? 1 : 0 }}`; :377 item Voltar; grep "name: /Voltar/" em tests/ sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:879 etapa 95
- **Tempo suficiente em avisos e sessões** — parcial
  - Falta: O aviso de sessão com opção de estender já existe. Falta: toast de erro persistente (o sonner usa a duração padrão e só o NetworkStatusToaster usa Infinity); avisos críticos do kiosk sem auto-dismiss (o kiosk fica fora do MainLayout e, portanto, do SessionProvider); e2e com clock.
  - Evidência: src/features/auth/hooks/useSessionTimeout.tsx:55-56 (warningTimeout=25, logoutTimeout=5), :172 extendSession; src/components/layout/MainLayout.tsx:129 <SessionProvider>; src/components/ui/sonner.tsx:12-21 sem duration por tipo; grep 'duration: Infinity' = só src/components/offline/NetworkStatusToast
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:895 etapa 97
- **Atalhos de teclado desativáveis (shortcutsEnabled)** — ausente
  - Falta: Adicionar shortcutsEnabled em UserPreferences e respeitá-lo em useNavigationHotkeys (e nos demais hotkeys), com UI de preferência e teste vitest.
  - Evidência: grep 'shortcutsEnabled|keyboardShortcuts' em src sem resultado; src/hooks/use-navigation-hotkeys.ts:17-35 registra Alt+← sem checar preferência; src/contexts/UserPreferencesContext.tsx:3-19 só tem soundEnabled etc.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:903 etapa 98
- **Rótulo e foco no MobileQuickActions (FAB)** — parcial
  - Falta: O gatilho já tem aria-label/aria-expanded e as ações têm texto visível. Falta prender o foco enquanto o FAB está aberto, fechar com Escape, devolver o foco ao gatilho e o e2e/axe por teclado.
  - Evidência: src/components/navigation/MobileQuickActions.tsx:148-149 aria-label/aria-expanded; :116-118 label em <span>; :82-84 backdrop só com onClick; grep 'Escape|FocusTrap|focus' no arquivo sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:911 etapa 99
- **Som e háptico respeitando preferência** — parcial
  - Falta: O som já respeita soundEnabled. O háptico (useHapticFeedback) chama navigator.vibrate sem checar preferência nem prefers-reduced-motion. Falta o teste vitest do hook.
  - Evidência: src/lib/soundFeedback.ts:49-61 lê soundEnabled; src/hooks/use-haptic-feedback.tsx:33-41 `'vibrate' in navigator` → navigator.vibrate(...) sem condição de preferência
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:919 etapa 100
- **Sidebar sem depender de tooltip no tablet** — parcial
  - Falta: O aria-label já existe. Falta impedir o colapso da sidebar no tablet (isTablet), ou mostrar o rótulo abaixo do ícone, e o e2e no viewport de tablet.
  - Evidência: src/components/layout/sidebar/NavButton.tsx:42 aria-label, :56 rótulo só se !collapsed||isMobile, :67-69 Tooltip quando collapsed; src/components/layout/AppSidebar.tsx:41,47 collapsed livre, sem uso de isTablet
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:927 etapa 101
- **Foco não obscurecido pelo cabeçalho fixo** — ausente
  - Falta: Adicionar scroll-padding-top em #main-content-scroll (ou scroll-margin-top nos focáveis) com a altura das barras fixas z-40, e o e2e de boundingBox.
  - Evidência: grep 'scroll-padding|scroll-margin|scroll-pt-|scroll-mt-' em src (*.css, *.tsx) sem resultado; src/components/layout/MainLayout.tsx:155,193 barras `fixed ... z-40`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:935 etapa 102
- **Textos de navegação via i18next** — ausente
  - Falta: Migrar os literais do BackButton e do item Voltar do MobileNavigation para t() no namespace navigation (que já existe nos locales), incluindo o aria-label, e criar o teste de modo estrito.
  - Evidência: src/components/navigation/BackButton.tsx:88 aria-label="Voltar para a página anterior", :94 e :98 'Voltar' literal, sem useTranslation; src/components/navigation/MobileNavigation.tsx:377 label: 'Voltar' literal (embora :283 tenha t); src/i18n/locales/pt-BR.json:449 "navigation"
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:943 etapa 103
- **Leitura falada de números e horários** — ausente
  - Falta: Não há forma falada para códigos de job e horários nos cards de fila nem no breadcrumb. Os aria-labels repetem o texto visual. Falta também a revisão com leitor de tela documentada.
  - Evidência: src/components/kanban/DraggableJobCard.tsx:89,155 aria-label={`Abrir job ${job.order_number} - ${job.client}`} (sem forma falada); grep 'spokenTime|toSpoken' em src sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:951 etapa 104
- **Modo de uma mão no tablet (barra inferior)** — ausente
  - Falta: A barra inferior só renderiza com isMobile. No tablet não há barra inferior com Voltar/atualizar/buscar nas rotas de operação, nem o e2e correspondente.
  - Evidência: src/components/navigation/MobileNavigation.tsx:340 `if (!isMobile) return null;`; src/hooks/use-device.tsx:76-77 isMobile < MOBILE_BREAKPOINT, isTablet separado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:959 etapa 105
- **AccessibilityProvider sem consumidor** — morto
  - Falta: O provider está montado, mas useLiveAnnounce não tem nenhum consumidor, e o useAnnounce de hooks.ts também não é importado em lugar nenhum. É preciso ligar a anúncios reais (troca de rota, mudanças assíncronas) ou remover. Falta também o teste do anúncio.
  - Evidência: src/main.tsx:14,80-82 monta <AccessibilityProvider>; grep 'useLiveAnnounce|useAnnounce' fora de src/components/accessibility só acha a definição em AccessibilityProvider.tsx:9 e hooks.ts:50
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:967 etapa 106
- **Rótulo acessível no indicador de rede/offline** — parcial
  - Falta: O OfflineReadyIndicator já tem aria-label. Faltam: role="status"/aria-live no banner do NetworkStatusIndicator; aria-label ou texto no ícone Wifi/WifiOff do KioskMode; role="status" no badge offline do KioskPage; e2e com setOffline.
  - Evidência: src/components/offline/OfflineReadyIndicator.tsx:99-107 aria-label por estado; src/hooks/useNetworkStatus.tsx:218-236 motion.div sem role/aria-live; src/components/kiosk/KioskMode.tsx:151-155 <Wifi/>/<WifiOff/> sem rótulo; src/pages/KioskPage.tsx:139-142 Badge 'MODO RESILIÊNCIA ATIVO (OFFLINE)' sem 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1007 etapa 111
- **Foco inicial padronizado em modal de job** — ausente
  - Falta: Padronizar o foco no título (tabindex=-1, via onOpenAutoFocus) no dialog.tsx e usar autoFocus explícito só onde houver campo principal. Falta o e2e de activeElement.
  - Evidência: grep 'onOpenAutoFocus|tabIndex|autoFocus' em src/components/ui/dialog.tsx e src/components/jobs/JobDetailsModal.tsx sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1015 etapa 112
- **Nome acessível distinto para controles repetidos** — parcial
  - Falta: Os cards do Kanban e da Agenda já incluem o número da OS no nome. Outras listas repetem nomes genéricos (ex.: 'Editar template'/'Excluir template' em cada TemplateCard). Faltam as linhas de tabela (auditoria, inventário) e o e2e de nomes únicos.
  - Evidência: src/components/kanban/DraggableJobCard.tsx:89,155 `Abrir job ${job.order_number} - ${job.client}`; src/components/calendar/AgendaView.tsx:67; src/components/shift/checklist-templates/TemplateCard.tsx:50,58 aria-label="Editar template"/"Excluir template" fixos
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1023 etapa 113
- **Progresso 'Etapa X de N' no stepper** — ausente
  - Falta: Falta o rótulo visível e o aria-label 'Etapa N de M' no stepper do NewJobPage (e no Stepper compartilhado), a estimativa do que falta e o e2e/axe.
  - Evidência: src/pages/NewJobPage.tsx:246-271: o nav aria-label='Etapas do cadastro' só traz número, círculo e título. Não há texto 'Etapa ... de' em lugar nenhum: grep 'Etapa' no arquivo só acha essa linha 246.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1075 etapa 119
- **useFormDraft para todos os formulários longos** — ausente
  - Falta: Faltam o hook useFormDraft(key, values) com debounce e versão de esquema, a aplicação nos formulários de máquina, operador, técnica, override de SLA e relatório customizado, e o teste src/hooks/use-form-draft.test.ts. Hoje só o NewJobPage tem rascunho, gravado sem debounce a cada watch e sem versão.
  - Evidência: grep 'useFormDraft|use-form-draft|fg-draft:' em src e tests não acha nada. O rascunho é exclusivo de src/pages/NewJobPage.tsx:51 (DRAFT_KEY_BASE) e :143-166 (persistDraft em cada watch).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1083 etapa 120
- **Aviso de rascunho restaurado com Descartar** — parcial
  - Falta: Hoje só aparece um toast efêmero. Faltam a faixa persistente no topo do formulário com o horário do rascunho (saved_at já é gravado) e a ação 'Descartar' que limpa o localStorage e reseta o form, mais o e2e.
  - Evidência: src/pages/NewJobPage.tsx:139 mostra toast.info('Rascunho restaurado — continue de onde parou.') sem ação. saved_at é gravado na :151 e nunca é exibido. O clearDraft (:127-130) só roda pelo dirty-guard ou ao apagar todo o conteúdo.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1091 etapa 121
- **Modais longos com ?modal=** — ausente
  - Falta: Falta adotar useModalParam em JobDetailsModal, MaintenanceExecutionModal, ProductionRegistrationModal e PreProductionChecklistModal, com o dirty-guard no back, mais o e2e por modal.
  - Evidência: grep 'useModalParam' fora de testes acha só src/hooks/use-modal-param.ts, src/components/navigation/DialogHistoryGuard.tsx (comentário) e src/pages/InventoryPage.tsx:88-89. Os quatro modais são controlados por useState: KioskPage.tsx:131 (open={isProductionModalOpen}) e OperatorView.tsx:43-44,100.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1107 etapa 123
- **Deep link ?modal=job&id=** — ausente
  - Falta: Falta padronizar ?modal=job&id=<jobId>: o modal deve carregar o registro pelo id e, se o id for inválido, mostrar erro dentro do modal com 'Voltar para a fila'. Falta também o e2e em /kanban.
  - Evidência: grep "modal=job|searchParams.get('id')|'modal'" em src/*.tsx acha só src/pages/InventoryPage.tsx:78. JobDetailsModal não lê searchParams.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1115 etapa 124
- **Confirmação de ação irreversível nomeando objeto e quantidade** — ausente
  - Falta: Não existe hook useConfirm, e a pré-condição (etapa 20) não foi feita. A exclusão em massa do Kanban ainda usa window.confirm com texto genérico, sem quantidade e sem consequência. Faltam o diálogo com título 'Excluir N jobs?', o corpo com o que não volta, a exigência de digitar a quantidade acima de 10 itens e o e2e.
  - Evidência: src/pages/KanbanBoard.tsx:461 tem 'if (window.confirm('Excluir permanentemente estes jobs?')) handleBulkAction('delete')'. grep 'useConfirm' em src não retorna nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1123 etapa 125
- **Detectar e cortar loops de voltar** — parcial
  - Falta: Os redirects já usam replace. Falta instrumentar navHistory/navTelemetry para emitir 'nav.loop' quando a mesma rota aparecer 3 vezes em 5 entradas, e o e2e de /abc → Voltar.
  - Evidência: src/routes/AppRoutes.tsx:223 e :235 já usam <Navigate ... replace />. grep 'nav.loop|navLoop' em src não retorna nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1139 etapa 127
- **Pós-criação ir ao registro criado com replace** — ausente
  - Falta: Depois do insert, o código navega para '/' sem replace e sem o id. O insert não faz .select('id'), então não há id para abrir o job. Faltam navigate('/kanban?modal=job&id=<id>', {replace:true}), que depende da etapa 124, e o e2e.
  - Evidência: src/pages/NewJobPage.tsx:209-228: supabase.from('jobs').insert({...}) sem .select(), e depois navigate('/') na :228 sem { replace: true }.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1147 etapa 128
- **Dirty-guard com 'Salvar e sair'** — ausente
  - Falta: O diálogo só tem 'Continuar editando' e 'Sair sem salvar'. Faltam registrar no useDirtyForm um callback de save + isValid, a terceira ação 'Salvar e sair' e o motivo quando o form está inválido, mais o e2e.
  - Evidência: src/contexts/DirtyFormContext.tsx:133-138: AlertDialogCancel 'Continuar editando' e AlertDialogAction 'Sair sem salvar'. Não há opção de salvar.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1155 etapa 129
- **Card 'Continuar onde parou' no Dashboard** — ausente
  - Falta: Faltam o card no Dashboard listando rascunhos e checklists parciais com link para a etapa certa, que depende das etapas 118 e 120, e o e2e.
  - Evidência: grep -i 'continuar onde parou|ResumeCard|rascunho' em src/pages/Index.tsx e src/components/dashboard não retorna nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1163 etapa 130
- **Validação por etapa com foco no primeiro erro** — parcial
  - Falta: A validação por etapa e a mensagem inline existem. Faltam o foco no primeiro campo inválido (trigger(fields, { shouldFocus: true }) ou setFocus), a rolagem até ele, o anúncio aria-live de quantos campos faltam e o e2e com activeElement.
  - Evidência: src/pages/NewJobPage.tsx:186-190: 'await trigger(fields)' sem shouldFocus (no RHF o padrão é false). grep 'aria-live|setFocus|shouldFocus' no arquivo não acha nada. As mensagens inline estão nas linhas :293, :304 e seguintes.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1171 etapa 131
- **Voltar etapas sem perder o preenchido** — parcial
  - Falta: Os dados são preservados porque há um único useForm e o botão 'Anterior' existe. Faltam tornar as etapas concluídas clicáveis no stepper (hoje são divs) e o e2e de voltar à 1 e conferir 2 e 3. O fluxo tem só 2 etapas.
  - Evidência: src/pages/NewJobPage.tsx:116 tem um único useForm. :483-488 tem o botão 'Anterior' com setStep(s-1). :248-258: os indicadores são <div> sem onClick, com aria-current='step' na atual.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1179 etapa 132
- **Etapa 'Revisar e confirmar'** — ausente
  - Falta: O NewJobPage não tem etapa de revisão: são só 'Identificação' e 'Agendamento e detalhes', e o submit fica na 2ª. Faltam a etapa de resumo em leitura com 'Editar' por bloco e o e2e.
  - Evidência: src/pages/NewJobPage.tsx:76-87 define STEPS com 2 itens (identificacao, agendamento). :494-502 mostra 'Criar Job' já na última etapa de edição.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1187 etapa 133
- **Timeout de fluxo no kiosk com retomada** — ausente
  - Falta: Não há detecção de inatividade no kiosk nem no ProductionRegistrationModal. Faltam o aviso de 30s depois de 3 min, salvar parcial sem descartar, voltar à fila e o e2e com clock.
  - Evidência: grep -i 'idle|inativ|timeout|setTimeout' em src/pages/KioskPage.tsx, src/components/kiosk/KioskMode.tsx e src/components/operator/ProductionRegistrationModal.tsx acha só KioskMode.tsx:94 (setInterval do relógio).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1211 etapa 136
- **PIN para sair do kiosk** — ausente
  - Falta: O dono precisa decidir se exige PIN, por máquina ou global, e quem gerencia o PIN. Também falta a PR de proposta com o fluxo desenhado. A saída segue com um clique, sem reautenticação.
  - Evidência: src/pages/KioskPage.tsx:132-134 tem Button ghost opacity-50 onClick={() => navigate('/operator')} 'Sair do Kiosk'. grep 'useReauth|ReauthContext|pin' em KioskPage.tsx e src/components/kiosk não acha nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1219 etapa 137 [DONO]
- **Guard de leitura em andamento (scanner/kiosk)** — ausente
  - Falta: O dirty-guard só está registrado no NewJobPage. Faltam o registro para leitura e registro em andamento no /scanner e no kiosk, o texto próprio ('Há N itens lidos e não registrados') e o e2e.
  - Evidência: grep 'useDirtyForm(' fora de testes acha só src/contexts/DirtyFormContext.tsx e src/pages/NewJobPage.tsx. grep 'useDirtyForm|useBlocker|beforeunload' em QRScannerPage.tsx, components/qrcode, KioskPage.tsx, ProductionRegistrationModal.tsx e KioskMode.tsx não retorna nada (exit=1).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1227 etapa 138
- **Anterior/Próximo dentro do JobDetailsModal** — ausente
  - Falta: Faltam as setas Anterior/Próximo e os atalhos ←/→ trocando o ?id= na ordem filtrada da lista. Isso depende das etapas 124 e 26-28.
  - Evidência: grep -i 'anterior|próximo|onNext|onPrev|ChevronLeft|ChevronRight|ArrowRight' em src/components/jobs/JobDetailsModal.tsx não acha nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1235 etapa 139
- **Destacar item e devolver foco ao fechar modal** — parcial
  - Falta: A rolagem é preservada pelo ScrollRestoration e o Radix devolve o foco por padrão (não verificado em runtime). Falta aplicar 'deeplink-focus-highlight' no item ao fechar o modal: hoje esse destaque só roda via ?focus= no MainLayout. Falta também o e2e com o 8º item.
  - Evidência: src/hooks/use-deeplink-focus.ts:30 adiciona a classe e é chamado só em src/components/layout/MainLayout.tsx:69 (useDeepLinkFocus()). Nenhum modal o aciona ao fechar: grep 'deeplink-focus-highlight' não acha mais nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1243 etapa 140
- **Onboarding contextual por fluxo** — ausente
  - Falta: Continuam dois tours globais (SystemOnboarding no MainLayout e OnboardingTour no ProductDesignProvider), com chave localStorage global e não por usuário. Faltam as dicas por fluxo (primeiro job, primeiro checklist, primeira TPM) com 'não mostrar de novo' marcada por usuário e o e2e.
  - Evidência: src/components/layout/MainLayout.tsx:289 monta <SystemOnboarding />. src/components/design-system/ProductDesignProvider.tsx:41 monta <OnboardingTour>. SystemOnboarding.tsx:8 usa STORAGE_KEY='onboarding_completed_v1', sem userId. grep 'ContextualTip|firstVisit|não mostrar de novo' em src não acha nad
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1267 etapa 143
- **Etapa do fluxo no breadcrumb** — ausente
  - Falta: Nenhuma página alimenta o BreadcrumbContext: useBreadcrumbLabel existe e não tem nenhum consumidor. Faltam incluir a etapa atual do NewJobPage no breadcrumb, deixar os anteriores clicáveis com aria-current no atual e o e2e.
  - Evidência: grep 'useBreadcrumbLabel(' em src/*.tsx acha só a definição em src/contexts/BreadcrumbContext.tsx:53. grep 'useBreadcrumb' em NewJobPage.tsx não acha nada. Breadcrumbs.tsx:109 lê os contextItems, que ficam sempre vazios.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1283 etapa 145
- **Busca devolve o foco ao ponto anterior ao fechar** — parcial
  - Falta: Não há tratamento explícito do foco: nada guarda document.activeElement e não há onCloseAutoFocus. Só resta o retorno padrão do Radix, não comprovado aqui. focus:ring-0 continua no input. Falta o e2e que foca um card, abre com Cmd+K, aperta Escape e confere activeElement no card. O teste atual só confirma que o diálogo fecha.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:128 <CommandDialog open onOpenChange> sem onCloseAutoFocus; :133 className="border-0 focus:ring-0"; src/components/ui/command.tsx:26-39 sem onCloseAutoFocus; tests/e2e/accessibility.spec.ts:186-188 só afirma toBeHidden
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1499 (etapa 171)
- **Busca navega preservando o contexto de origem** — parcial
  - Falta: A navegação já é PUSH (navigate(path) sem replace), mas não passa state: { from: pathname }. O useBackNavigation que usaria esse state não existe. Falta o e2e: de /kanban, buscar 'OEE', abrir, Voltar e voltar a /kanban.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:70-73 navigateTo → navigate(path); src/components/navigation/useCommandEntities.tsx:15 navigate(path); grep 'useBackNavigation|state.from' em src: 0
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1507 (etapa 172)
- **Resultados de busca com a rota-pai visível** — ausente
  - Falta: O item mostra só nome, descrição e atalho, sem o caminho (ex.: 'Equipe › Produtividade'). Falta derivar o caminho de routeHierarchy + routeLabels, que não estão disponíveis como módulo. Falta também o e2e com um termo ambíguo.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:166-185 (render: name, description, badge, shortcut; sem caminho); grep 'routeHierarchy' em src: 0
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1515 (etapa 173)
- **Busca encontra registros, não só telas** — parcial
  - Falta: Hoje a busca acha job (order_number/cliente), máquina (nome/código) e material de estoque. Não acha operador por nome. Todo resultado só abre a lista (/kanban, /machines, /inventory) em vez do deep-link ?modal=job&id=. Os jobs vêm só do que useOperatorDashboardData carrega (não verificado se cobre todos). Falta o e2e: buscar o código de um job e o modal abrir direto.
  - Evidência: src/components/navigation/useCommandEntities.tsx:42-55 inventário → navigateTo('/inventory'); :58-71 máquinas → '/machines'; :74-87 jobs → '/kanban'; nenhuma busca de operador no arquivo (93 linhas)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1523 (etapa 174)
- **Histórico/favoritos da paleta por usuário** — ausente
  - Falta: Prefixar com userId as chaves command_recent e command_favorites e limpá-las no logout (SIGNED_OUT). Falta também o teste A busca → logout → B com histórico vazio.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:49-50 lê localStorage 'command_recent'/'command_favorites' sem userId, e as linhas 78 e 83 gravam sem prefixo. Um grep por 'command_recent' em src só encontra esse arquivo, então nenhuma limpeza acontece no logout.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1531 (etapa 175)
- **Botão de busca visível (tablet sem teclado)** — ausente
  - Falta: Montar um botão 'Buscar' no cabeçalho do MainLayout (desktop) e no MobileNavigation/FAB (tablet). O componente CommandPaletteTriggerAdvanced já existe, mas nenhum lugar o renderiza. Falta o e2e getByRole('button',{name:/Buscar/}).
  - Evidência: CommandPaletteTriggerAdvanced é definido em src/components/navigation/CommandPaletteAdvanced.tsx:204-215, e um grep por 'CommandPaletteTriggerAdvanced' em src só encontra essa definição. Grep por 'Buscar' em src/components/layout, MobileNavigation.tsx e MobileQuickActions.tsx: nenhum resultado. A pa
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1539 (etapa 176)
- **QuickFavoritesBar: revisar 500 linhas e custo** — parcial
  - Falta: Medir o bundle e o tempo de montagem, reduzir para no máximo 5 favoritos com menu de overflow e enxugar o componente. Faltam axe e visual regression do topo. O aria-label por atalho já existe.
  - Evidência: `wc -l` dá 500 linhas em src/components/layout/QuickFavoritesBar.tsx e 260 em src/hooks/useQuickFavorites.ts. MAX_FAVORITES = 6 (useQuickFavorites.ts:48). aria-label={fav.label} em QuickFavoritesBar.tsx:117. A barra é carregada em MainLayout.tsx:22 e 158.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1547 (etapa 177)
- **Favoritar tela atual com filtro (pathname+search) e nome do usuário** — parcial
  - Falta: O favorito precisa guardar pathname+search, aceitar o rótulo dado pelo usuário e ter estrela genérica no PageHeader (actions). Hoje o path é fixo no código, a lista fica em localStorage sem userId e há dois sistemas paralelos (user_favorites no banco e localStorage 'user_favorites'). Falta o e2e.
  - Evidência: Em src/components/navigation/FavoritesManager.tsx:25 STORAGE_KEY='user_favorites' (localStorage) e o item guarda só {path,name} (linhas 20-21, 48). O path vem fixo: KanbanBoard.tsx:376 <FavoriteButton path="/kanban" name="Kanban" /> e Index.tsx:221 path="/". O PageHeader.tsx:8,38 tem actions, mas se
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1555 (etapa 178)
- **Central de notificações com filtro na URL** — ausente
  - Falta: Levar activeTab, severityFilter e searchQuery para a URL (?tipo=, ?lidas=) e usar useDeepLinkFocus para destacar o item de origem. O useFilterParams (etapa 26) não existe. Falta o e2e.
  - Evidência: src/pages/NotificationsPage.tsx:58-60 guarda os filtros em useState('all'/''). Grep por 'useFilterParams|useTabParam' em src: nenhum resultado.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1587 (etapa 182)
- **Propagar preferências entre abas** — parcial
  - Falta: Tratar o evento 'storage' em useLocalStorage e em UserPreferencesContext (compactMode, fontSize etc.). O tema usa next-themes, que sincroniza via storage, mas isso é comportamento da biblioteca e está NÃO VERIFICADO. Falta o teste.
  - Evidência: src/hooks/useLocalStorage.ts:1-30 não tem addEventListener('storage'). src/contexts/UserPreferencesContext.tsx:34 e 44 usam localStorage 'user-preferences' sem listener. O único listener de storage em src é useThemeSound.ts:44. ThemeProvider do next-themes em AppProviders.tsx:100.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1635 (etapa 188)
- **Botão 'Copiar link desta visão'** — ausente
  - Falta: Botão no PageHeader (actions) que copia location.href e mostra toast, oculto no kiosk. Depende de os filtros estarem na URL (etapas 23-28, cujos hooks não existem). Falta o e2e.
  - Evidência: Grep por 'Copiar link|Link copiado|location.href)' em src/*.tsx: nenhum resultado. useFilterParams/useTabParam não existem em src.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1643 (etapa 189)
- **Link 'Ver status do sistema' nos estados de erro** — ausente
  - Falta: Incluir link para /status nos estados de erro e, no /status, mostrar o que está degradado em linguagem de negócio. Falta o e2e.
  - Evidência: Grep por '"/status"|'/status'|to="/status|status do sistema' em src (fora de AppRoutes): só um texto sem relação em Bitrix24ConfigPage.tsx:184. Rota em AppRoutes.tsx:268.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1707 (etapa 197)
- **Pré-requisito: zona de borda no swipe-back** — ausente
  - Falta: Implementar a zona de borda de 24px e desligar o swipe em superfícies de arraste (/kanban, /pending) antes de qualquer etapa de gesto. Hoje o swipe vale para o <main> inteiro, a partir de qualquer x.
  - Evidência: src/components/layout/MainLayout.tsx:112-123 usa useSwipeGesture({ onSwipeRight..., threshold: 80 }). src/hooks/use-swipe-gesture.tsx:61-67: o handleTouchStart grava touch.clientX sem checar a borda.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1742 (Riscos: drag-and-drop × swipe-back / etapa 44)
- **Base do Voltar (2→5), títulos, estado em URL** — ausente
  - Falta: A ordem recomendada começa pelas etapas 2-5 (routeHierarchy) e 23/26 (useTabParam/useFilterParams), e nenhuma existe. Isso bloqueia 178, 182, 189, 192 e 195 deste trecho.
  - Evidência: `ls` responde No such file para src/lib/routeHierarchy.ts e src/lib/routeLabels.ts. Grep por 'useFilterParams|useTabParam|useBackNavigation' em src: nenhum resultado.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1753 (Riscos: ordem recomendada)
- **Voltar com destino certo (routeHierarchy)** — ausente
  - Falta: Criar src/lib/routeHierarchy.ts e fazer use-smart-back e BackButton subirem um nível em vez de cair em '/'.
  - Evidência: src/lib/routeHierarchy.ts não existe. src/hooks/use-smart-back.ts:16 tem useSmartBack(fallbackTo = '/') e a linha 41 faz navigate(fallbackTo, { replace: true }). Grep por 'parent|hierarch' em BackButton.tsx: nenhum resultado relevante.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1757 (Próximos passos 1)

<a id="a19-offline-pwa-performance"></a>
## A.19. Offline, app instalável e desempenho (14 pendências)

- **Não repetir consultas negadas por permissão (AppError objeto literal)** — ausente
  - Falta: Em shouldRetry, antes do `instanceof Error`, falta tratar objetos com o campo 'retryable', o que reaproveitaria a classificação de errorHandling. Hoje um AppError (objeto literal) cai no 'return true' padrão e a consulta é repetida.
  - Evidência: src/lib/queryConfig.ts:74-76 `export function shouldRetry(error: unknown)` → `if (error instanceof Error)`; :127-128 `// Default: retry up to max retries  return true;`. src/lib/errorHandling.ts:9 `export interface AppError` com `retryable` (:16, :153, :162). 05-PROGRESSO.md:99 [ ].
  - Fontes: docs/qa/04-PLANO.md:866 Etapa 045 (EST-03)
- **Service worker com cache versionado e stale-while-revalidate** — ausente
  - Falta: Gerar um sufixo de build no CACHE_NAME e trocar 'cache primeiro' por stale-while-revalidate, sem perder o funcionamento offline.
  - Evidência: public/sw.js:1 tem const CACHE_NAME = 'fast-grava-v2' fixo. A limpeza em :25-28 filtra name !== CACHE_NAME e :61-65 devolve a resposta do cache antes de buscar na rede.
  - Fontes: docs/qa/04-PLANO.md:2766 (Etapa 143, INF-06)
- **Tirar html2canvas/jspdf do pacote da rota inicial** — ausente
  - Falta: Passar para importação dinâmica dentro dos tratadores em DashboardExport.tsx e TPMReports.tsx. Tornar DashboardExport preguiçoso em Index.tsx. Medir com bundle:report antes e depois.
  - Evidência: src/components/dashboard/DashboardExport.tsx:4-5 ainda tem `import html2canvas from 'html2canvas'; import jsPDF from 'jspdf'`. src/pages/Index.tsx:45 importa DashboardExport de forma estática e o usa em :232. src/features/maintenance/components/TPMReports.tsx:11-13 importa jspdf e jspdf-autotable de
  - Fontes: docs/qa/04-PLANO.md:3535 (Etapa 181, PERF-05)
- **Prefetch de rota no mobile (touchstart)** — parcial
  - Falta: Disparar prefetchRoute em touchstart no MobileNavigation e ao abrir grupo no AppSidebar mobile, com limite de 2 prefetches simultâneos. Falta também a medição Playwright em tablet.
  - Evidência: Existe prefetch no hover/foco do desktop (src/components/layout/sidebar/NavButton.tsx:33-38, onMouseEnter/onFocus) e prefetch em idle das rotas críticas (src/hooks/useRoutePrefetch.ts:5-35, chamado em AppRoutes.tsx:161). grep 'prefetch|touchstart|onTouchStart' em src/components/navigation/MobileNavi
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:415 (etapa 38)
- **Aviso quando o chunk da rota falha ao carregar** — parcial
  - Falta: Depois que as tentativas e o reload único se esgotam, o erro sobe para o GlobalErrorBoundary e derruba o app inteiro. Falta uma UI 'Não consegui carregar esta tela' por rota, com 'Tentar de novo' e 'Voltar' (depende da etapa 30), o evento em navTelemetry e o teste com page.route() bloqueando o chunk.
  - Evidência: src/lib/lazyWithRetry.ts:84-92: com attempt >= MAX_ATTEMPTS tenta tryReloadOnce() e depois faz 'throw error' (comentário em :11: 'propagados para o ErrorBoundary'). Não há boundary por rota (AppRoutes.tsx:126-150). src/components/error/GlobalErrorBoundary.tsx:40 só faz window.location.reload(), sem 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:423 (etapa 39)
- **Predictive back no PWA Android** — ausente
  - Falta: Avaliação e decisão do dono (etapa [DONO]). Se aprovada: flag desligada e roteiro de teste manual em tablet no docs/operacoes/RUNBOOK.md.
  - Evidência: public/manifest.json:6 'display': 'standalone' e :9 'orientation': 'portrait-primary' seguem iguais. grep 'predictive' em src só acha alertas de TPM preditivo, nada de navegação.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:439 (etapa 41, [DONO])
- **Corrigir o atalho /jobs do PWA que abre 404** — ausente
  - Falta: Adicionar <Route path='/jobs' element={<Navigate to='/kanban' replace />}> em AppRoutes.tsx, no padrão dos redirects /abc e /operators/productivity, ou apontar o shortcut para /kanban. Falta também o e2e page.goto('/jobs') terminando em /kanban.
  - Evidência: public/manifest.json:71 '"url": "/jobs"'. grep '/jobs' em src/routes e vercel.json: nada. AppRoutes.tsx:275 path='*' renderiza NotFound. Os redirects existentes ficam em AppRoutes.tsx:223 e :235.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:471 (etapa 45)
- **PullToRefresh órfão nas telas de operação** — morto
  - Falta: Adotar em /operator, /pending, /packaging e /kiosk, ligado ao refetch e sem conflitar com o scroll do <main> nem com o swipe-back. Falta o e2e mobile.
  - Evidência: grep 'PullToRefresh|usePullToRefresh|use-pull-to-refresh' src -> só os próprios arquivos e uma lista de nomes em src/features/admin/hooks/useCodeQualityMetrics.ts:109
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:747 (etapa 79)
- **Orientação livre no PWA** — ausente
  - Falta: Trocar "orientation" para "any" no manifest, validar o reflow do kiosk nas duas orientações e criar o e2e de 1280×800 e 800×1280.
  - Evidência: public/manifest.json:9 "orientation": "portrait-primary"
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:839 etapa 90
- **Fila offline com estado por item** — parcial
  - Falta: A UI só mostra contadores (pendingActionsCount). Faltam a lista por item com 'aguardando', 'enviando' e 'falhou — tentar de novo', a ação por item, a exibição das failedActions (o hook as expõe, mas nenhum componente renderiza) e o e2e offline.
  - Evidência: src/hooks/useOfflineSync.ts:776-792 retorna pendingActions, failedActions e clearFailedActions. grep 'failedActions|clearFailedActions' em componentes .tsx não acha nada. src/components/offline/OfflineSyncIndicator.tsx:50-67,126-129 e OfflineReadyIndicator.tsx:101-123,171-175 mostram só a contagem.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1251 etapa 141
- **Teste de carga de navegação no tablet real** — ausente
  - Falta: Depende de o dono liberar o tablet de produção. Falta a planilha antes/depois com tempo até o h1 e quedas de frame em /kiosk, /packaging/kiosk, /pending e /kanban.
  - Evidência: ls docs/relatorios → No such file or directory; nenhum artefato de medição em dispositivo real no repo
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1479 (etapa 169) [DONO]
- **Avisar nova versão do app** — parcial
  - Falta: Hoje só há reload único automático em falha de chunk. Faltam a faixa 'Nova versão disponível — Recarregar' (detecção por versão do build ou SW waiting) e a preservação explícita da rota. Falta o teste.
  - Evidência: src/lib/lazyWithRetry.ts:80-85: na última tentativa chama tryReloadOnce() (window.location.reload na linha 55). Grep por 'Nova versão|updatefound|controllerchange|__APP_VERSION__|version.json' em src, sw.js e vite.config.ts: só 'Nova versão criada!' em useDocuments.ts:195, sem relação. public/sw.js:
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1723 (etapa 199)
- **Remover GlobalSearch órfão (~317 linhas)** — morto
  - Falta: Apagar src/components/navigation/GlobalSearch.tsx, que nenhum arquivo importa, e medir o bundle a cada onda.
  - Evidência: `wc -l` dá 316 linhas em src/components/navigation/GlobalSearch.tsx. Grep por 'GlobalSearch' em src (fora do próprio arquivo): só comentários em MainLayout.tsx:287 e AppProviders.tsx:52, nenhum import.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1746 (Riscos: custo de bundle / etapa 78)
- **Atalho PWA '/jobs' abre NotFound** — ausente
  - Falta: Trocar a url do atalho 'Jobs' no manifest para uma rota existente (ex.: /kanban) ou registrar redirect /jobs.
  - Evidência: public/manifest.json:70-71 tem "name": "Jobs", "url": "/jobs". Grep por '"/jobs|'/jobs' em src/routes/AppRoutes.tsx: nenhum resultado. AppRoutes.tsx:275 manda path="*" para NotFound.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1759 (Próximos passos 3 / etapa 45)

<a id="a20-banco-rls-funcoes-migrations"></a>
## A.20. Banco: regras de acesso, funções e migrations (44 pendências)

- **SET search_path nas 5 funções SECURITY DEFINER** — ausente
  - Falta: Criar uma migration com ALTER FUNCTION ... SET search_path para estas cinco funções: app_private.runtime_config_get(text), public.auto_reassign_stale_packaging_tasks(), public.notify_loss_risk(), public.trigger_auto_promotion() e public.trigger_send_tpm_email(). Ela precisa de aprovação do dono (DDL) e da coleta seguinte do snapshot com 0 lints secdef_mutable_search_path.
  - Evidência: git show origin/contexto:docs/contexto/supabase/lints.md → linhas 7-11: 5 linhas '| ALTA | secdef_mutable_search_path | ...' (as cinco funções); README.md do snapshot 'lints ALTA | 5'
  - Fontes: docs/qa/04-PLANO.md:255-272 (Etapa 012, BD-04); 05-PROGRESSO.md:23
- **Migração de dados para recuperar evidências com link expirado** — ausente
  - Falta: Falta a migration de dados que extrai o caminho de /object/sign/<bucket>/ para o campo novo, com amostra de 10 linhas antes do UPDATE. Ela depende da 021, que não existe, e da aprovação do dono, porque escreve em dado de produção.
  - Evidência: Pré-requisito 021 não implementado (src/lib/storage.ts:30 ainda devolve só signedUrl); nenhuma migration em supabase/migrations com extração de '/object/sign/' (278 versões no repo = 278 no banco, sem pendência)
  - Fontes: docs/qa/04-PLANO.md:445-462 (Etapa 022, STO-01); 05-PROGRESSO.md:33
- **Retenção de error_logs de 7–14 dias e recuperação de espaço** — ausente
  - Falta: Criar uma migration com CREATE OR REPLACE de purge_old_logs que mude só o bloco de error_logs para 7 ou 14 dias. Depois, combinar com o dono uma janela para o VACUUM FULL. Depende das etapas 027 e 028.
  - Evidência: functions/public/purge_old_logs__12ae32cb1ec02d01.sql:26 "DELETE FROM public.error_logs WHERE created_at < now() - INTERVAL '30 days';"; stats.md:18 error_logs 1.3 GB total / 1.2 GB heap
  - Fontes: docs/qa/04-PLANO.md:578-595 (Etapa 029, BD-02); 05-PROGRESSO.md:40
- **Banco reconhecer o papel admin nas policies que o front libera** — ausente
  - Falta: Falta uma migration que inclua has_role(...,'admin') nas policies de jobs (INSERT/UPDATE/DELETE), audit_log (só SELECT), role_permissions, blocked_ips, ip_allowlist e rate_limit_settings. Depois, testar com uma conta admin as quatro operações: criar OS, ler auditoria, salvar permissão e bloquear IP. Exige aprovação do dono (DDL e autorização em produção).
  - Evidência: snapshot policies.md:94-97 (jobs só coordinator/manager/operator), :17 (audit_log coordinator/manager), :216 (role_permissions coordinator), :27-28 (blocked_ips), :88-89 (ip_allowlist), :206-207 (rate_limit_settings): nenhuma cita 'admin'. functions/app_private/has_role__582c15feaee5796c.sql compara
  - Fontes: docs/qa/04-PLANO.md:616 Etapa 031 (AUT-05)
- **Remover a policy 'Anyone can see defects' de packaging_defects** — ausente
  - Falta: Falta a migration com DROP POLICY "Anyone can see defects" ON public.packaging_defects. As três policies que cobrem os casos legítimos já existem. Depois, testar com um operador sem relação com a tarefa (deve vir lista vazia). Exige aprovação do dono (DDL).
  - Evidência: snapshot policies.md:156 `public.packaging_defects | Anyone can see defects | SELECT | ... | authenticated | true`. As policies substitutas estão em :157, :159 e :160. 05-PROGRESSO.md:44 [ ].
  - Fontes: docs/qa/04-PLANO.md:654 Etapa 033 (BD-05)
- **Permissão por coluna em jobs para o operador não alterar campos comerciais** — ausente
  - Falta: Faltam três coisas: (1) levantar as colunas que o front grava; (2) o dono confirmar essa lista; (3) a migration REVOKE UPDATE ON public.jobs FROM authenticated + GRANT UPDATE (colunas) TO authenticated. Depois, testar PATCH como operador: status deve dar 2xx e order_number deve dar 403. Exige aprovação do dono (DDL com risco de travar o fluxo).
  - Evidência: snapshot grants.md:125 `public.jobs | authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE` (UPDATE na tabela inteira, sem recorte por coluna). Policy 'Operators can update jobs on assigned machines' em policies.md:97, só por linha. 05-PROGRESSO.md:45 [ ].
  - Fontes: docs/qa/04-PLANO.md:675 Etapa 034 (RN-02)
- **is_staff() sem filtro is_active** — ausente
  - Falta: Uma migration recriando public.is_staff com `AND is_active = true`, medindo antes quantos papéis inativos são afetados, e a verificação profiles/user_roles com papel inativo. É DDL em produção e mudança de autorização: precisa da aprovação do dono (item 8).
  - Evidência: origin/contexto functions/public/is_staff__12ae32cb1ec02d01.sql: `SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('coordinator','manager','admin')` sem is_active; policies.md:188 'Staff can view all profiles ... OR is_staff()' e :326 'Staff can view all user_roles ... OR is_s
  - Fontes: docs/qa/04-PLANO.md:1578 Etapa 086 (BD-07)
- **Policies ALL amplas com has_any_active_role() que liberam DELETE** — ausente
  - Falta: Restam 11 tabelas com policy ALL: lot_quality_inspections, machine_downtime, maintenance_item_responses, shift_handover_checklist, shift_occurrences, shift_pending_tasks, tpm_execution_alerts, tpm_execution_parts, tpm_execution_supplies, tpm_notification_queue e tpm_severity_configs. energy_alerts já está separada por comando. Falta separar por comando, uma migration por tabela, com aprovação do dono.
  - Evidência: origin/contexto policies.md:107,110,126,221,227,233,280,283,286,294,301 '| ALL | PERMISSIVE | authenticated | has_any_active_role()'; :54-57 energy_alerts com INSERT/DELETE/UPDATE separados
  - Fontes: docs/qa/04-PLANO.md:1601 Etapa 087 (BD-08)
- **INSERT aberto a qualquer autenticado em error_logs, shift_handovers e telemetry_traces** — ausente
  - Falta: Trocar os predicados por has_any_active_role(); em shift_handovers, exigir também que o autor seja participante da passagem. Fazer junto com a etapa 010, porque o cadastro público segue aberto. É DDL em produção e precisa de aprovação do dono.
  - Evidência: origin/contexto policies.md:70 'error_logs | Users can insert error logs | INSERT | public | (( SELECT auth.uid() AS uid) IS NOT NULL)'; :224 'shift_handovers | Authenticated users can create handovers | INSERT | public | auth.uid() IS NOT NULL'; :279 'telemetry_traces | Authenticated users can inse
  - Fontes: docs/qa/04-PLANO.md:1624 Etapa 088 (BD-09)
- **Índice único de pedido de senha pendente por e-mail ausente no banco** — ausente
  - Falta: Uma migration nova com `CREATE UNIQUE INDEX idx_password_reset_requests_one_pending_per_email ... WHERE status='pending'`, conferindo antes se há duplicatas. É DDL em produção e precisa de aprovação do dono.
  - Evidência: origin/contexto tables/public/password_reset_requests.md (seção Índices): só idx_password_reset_requests_email (não único), _reviewed_by, _status e pkey; a migration supabase/migrations/20260719210000_rate_limit_password_reset_requests.sql consta como aplicada em migrations.md:191
  - Fontes: docs/qa/04-PLANO.md:1647 Etapa 089 (BD-10)
- **Default privileges do schema public concedem tudo a anon/authenticated** — ausente
  - Falta: Uma migration com `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated` e `REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon`, seguida da revisão das funções executáveis por anon. É DDL em produção e precisa de aprovação do dono.
  - Evidência: origin/contexto grants.md:457 'public | postgres | functions | ... anon=X/postgres, authenticated=X/postgres'; :459 'public | postgres | tables | ... anon=arwdDxtm/postgres, authenticated=arwdDxtm/postgres'; nenhuma migration recente com ALTER DEFAULT PRIVILEGES para public (`grep -rln 'ALTER DEFAUL
  - Fontes: docs/qa/04-PLANO.md:1670 Etapa 090 (BD-11)
- **Policies de bloqueio como RESTRICTIVE** — ausente
  - Falta: Falta a migration que recria como `AS RESTRICTIVE` as policies de bloqueio com `false`, só nos comandos de escrita: audit_log, job_status_audit, login_lockouts e bitrix24_oauth_states/tokens. Depois, provar que a leitura legítima continua funcionando.
  - Evidência: policies.md:18 audit_log 'Deny all changes' ALL PERMISSIVE `false`; :22-23 bitrix24_oauth_* PERMISSIVE `false`; :90 job_status_audit PERMISSIVE `false`; :102 login_lockouts PERMISSIVE `false`.
  - Fontes: docs/qa/04-PLANO.md:1820 (Etapa 093, BD-13); 05-PROGRESSO.md:145
- **Remover índices e restrições duplicados** — ausente
  - Falta: Falta a migration com DROP INDEX de idx_audit_log_entity e idx_audit_log_entity_created (mantendo audit_log_entity_idx, depois de conferir o uso em stats.md) e DROP CONSTRAINT dos CHECK duplicados de inventory_items.
  - Evidência: indexes.md:35, 37 e 38 do snapshot: três índices btree idênticos (entity_type, entity_id, created_at) em audit_log; tables/public/inventory_items.md Constraints: check_positive_stock, inventory_stock_positive e stock_non_negative, todos `CHECK (current_stock >= 0::numeric)`.
  - Fontes: docs/qa/04-PLANO.md:2081 (Etapa 107, BD-18); 05-PROGRESSO.md:280
- **Envolver auth.uid()/auth.jwt() em subselect nas policies** — ausente
  - Falta: Uma migration por lote de tabelas (começando por user_roles e profiles) com (select auth.uid()). É DDL em produção, então exige aprovação do dono. A contagem no lints.md tem de cair a cada lote.
  - Evidência: 'git show origin/contexto:docs/contexto/supabase/lints.md | grep -c policy_auth_fn_not_wrapped' → 80, acima das 71 citadas pelo plano. Exemplos em lints.md:17-19 (archived_jobs, backup_logs, bitrix24_sync_history).
  - Fontes: docs/qa/04-PLANO.md:2900 (Etapa 150, BD-20)
- **Índices nas FKs de packaging_defects.reported_by e packaging_task_checklist.checked_by/item_id** — ausente
  - Falta: Falta uma migration com três CREATE INDEX (idx_packaging_defects_reported_by, idx_packaging_task_checklist_checked_by, idx_packaging_task_checklist_item_id), aprovada pelo dono e aplicada pelo deploy.yml. Depois, a próxima coleta de lints.md precisa vir sem os três fk_without_index.
  - Evidência: git show origin/contexto:docs/contexto/supabase/lints.md linhas 14-16 ainda trazem fk_without_index para packaging_defects_reported_by_fkey, packaging_task_checklist_checked_by_fkey e packaging_task_checklist_item_id_fkey. Nenhuma migration em supabase/migrations cria esses índices (grep sem resulta
  - Fontes: docs/qa/04-PLANO.md:2922 Etapa 151 (BD-21)
- **REPLICA IDENTITY FULL em packaging_defects e packaging_tasks** — ausente
  - Falta: Falta a migration com ALTER TABLE public.packaging_defects/packaging_tasks REPLICA IDENTITY FULL, junto com a etapa 041, aprovada e aplicada. O alerta realtime_replica_identity precisa sumir da coleta seguinte.
  - Evidência: origin/contexto realtime.md:15-16 mostra 'supabase_realtime | public.packaging_defects | default' e '... packaging_tasks | default'. lints.md:98-99 ainda traz realtime_replica_identity para as duas tabelas. Nenhuma migration do repo tem REPLICA IDENTITY FULL para elas.
  - Fontes: docs/qa/04-PLANO.md:2941 Etapa 152 (BD-22)
- **Mover pg_net do schema public para extensions** — ausente
  - Falta: Depende de decisão do dono, porque o próprio plano diz 'se houver dúvida, não faça'. Se ele aprovar: migration ALTER EXTENSION pg_net SET SCHEMA extensions, aplicada em horário de baixo movimento, e depois cron-runs.md mostrando succeeded nas rotinas que usam net.http_post.
  - Evidência: origin/contexto lints.md:12 traz 'extension_in_public | pg_net'. cron.md tem 4 ocorrências de net.http_post. Nenhuma migration move a extensão.
  - Fontes: docs/qa/04-PLANO.md:2960 Etapa 153 (BD-23)
- **RLS por operação em energy_alerts** — parcial
  - Falta: A policy ALL ampla foi trocada por policies por comando, mas a escrita continua aberta. O DELETE ainda aceita o papel operator, quando deveria ficar só com coordinator/manager/admin. INSERT/UPDATE não estão restritos ao autor, só a qualquer papel ativo. A policy 'Authenticated users can view energy alerts' (has_any_active_role) continua ao lado de 'Energy readers can view' e anula o filtro energy:read. Faltam ainda a migration corretiva aprovada pelo dono e os quatro testes de verificação (operador e coordenador).
  - Evidência: origin/contexto policies.md:55 'Active roles can delete energy alerts | DELETE | ... has_role(auth.uid(),'operator') ...'. policies.md:54 e 56 mostram INSERT/UPDATE com operator. policies.md:57 traz SELECT com has_any_active_role(). A troca veio de supabase/migrations/20261123000000_enforce_energy_r
  - Fontes: docs/qa/04-PLANO.md:2985 Etapa 154 (BD-08)
- **RLS por operação em lot_quality_inspections** — ausente
  - Falta: Falta a migration <ts>_rls_lot_quality_inspections_por_operacao.sql. Ela cria SELECT/INSERT/UPDATE/DELETE separados por comando e remove 'Active roles can manage inspections', com aprovação do dono e verificação com operador e coordenador.
  - Evidência: origin/contexto policies.md:107 'public.lot_quality_inspections | Active roles can manage inspections | ALL | ... has_any_active_role()'.
  - Fontes: docs/qa/04-PLANO.md:3005 Etapa 155 (BD-08)
- **RLS por operação em machine_downtime** — ausente
  - Falta: Falta a migration que substitui 'Active roles can manage machine downtime' (ALL) por policies por comando, com DELETE só para papel elevado. Precisa de aprovação do dono e de verificação.
  - Evidência: origin/contexto policies.md:110 'public.machine_downtime | Active roles can manage machine downtime | ALL | ... has_any_active_role()'.
  - Fontes: docs/qa/04-PLANO.md:3025 Etapa 156 (BD-08)
- **RLS por operação em maintenance_item_responses** — ausente
  - Falta: Falta a migration que substitui 'Active roles can manage item responses' (ALL) por policies por comando. Precisa de aprovação do dono e de verificação.
  - Evidência: origin/contexto policies.md:126 'public.maintenance_item_responses | Active roles can manage item responses | ALL | ... has_any_active_role()'.
  - Fontes: docs/qa/04-PLANO.md:3045 Etapa 157 (BD-08)
- **RLS por operação em shift_handover_checklist** — ausente
  - Falta: Falta a migration que remove 'Active roles can manage handover checklist' (ALL) e cria policies por comando restritas a participante/autor. Precisa de aprovação do dono e de verificação.
  - Evidência: origin/contexto policies.md:221 'public.shift_handover_checklist | Active roles can manage handover checklist | ALL | ... has_any_active_role()'.
  - Fontes: docs/qa/04-PLANO.md:3065 Etapa 158 (BD-08)
- **RLS por operação em shift_occurrences** — ausente
  - Falta: As policies finas já existem: 'Elevated can delete', 'Handover participants can insert/update'. Mas a ALL 'Active roles can manage occurrences' continua lá e, somada às outras, anula todas. Falta a migration que a remove, com aprovação do dono e verificação.
  - Evidência: origin/contexto policies.md:227 traz 'Active roles can manage occurrences | ALL | ... has_any_active_role()' ao lado das finas nas linhas 230-232.
  - Fontes: docs/qa/04-PLANO.md:3085 Etapa 159 (BD-08)
- **RLS por operação em shift_pending_tasks** — ausente
  - Falta: As policies finas já existem: Elevated delete, participants insert/update e a de coordinator. Mas a ALL 'Active roles can manage pending tasks' anula todas. Falta a migration que a remove, com aprovação do dono e verificação.
  - Evidência: origin/contexto policies.md:233 traz 'Active roles can manage pending tasks | ALL | ... has_any_active_role()' ao lado das linhas 236-239.
  - Fontes: docs/qa/04-PLANO.md:3105 Etapa 160 (BD-08)
- **RLS por operação em tpm_execution_alerts** — ausente
  - Falta: Falta a migration que substitui 'Active roles can manage tpm execution alerts' (ALL) por policies por comando. Precisa de aprovação do dono e de verificação.
  - Evidência: origin/contexto policies.md:280 'public.tpm_execution_alerts | Active roles can manage tpm execution alerts | ALL | ... has_any_active_role()'.
  - Fontes: docs/qa/04-PLANO.md:3125 Etapa 161 (BD-08)
- **RLS por operação em tpm_execution_parts** — ausente
  - Falta: Falta a migration que substitui 'Active roles can manage tpm parts' (ALL) por policies por comando. Precisa de aprovação do dono e de verificação.
  - Evidência: origin/contexto policies.md:283 'public.tpm_execution_parts | Active roles can manage tpm parts | ALL | ... has_any_active_role()'.
  - Fontes: docs/qa/04-PLANO.md:3145 Etapa 162 (BD-08)
- **RLS por operação em tpm_execution_supplies** — ausente
  - Falta: Falta a migration que remove 'Active roles can manage execution supplies' (ALL) e cria UPDATE/DELETE restritos. Precisa de aprovação do dono e de verificação.
  - Evidência: origin/contexto policies.md:286 'public.tpm_execution_supplies | Active roles can manage execution supplies | ALL | ... has_any_active_role()'.
  - Fontes: docs/qa/04-PLANO.md:3165 Etapa 163 (BD-08)
- **RLS por operação em tpm_notification_queue** — ausente
  - Falta: Falta a migration que substitui 'Active roles can access tpm notification queue' (ALL), hoje a única policy da tabela. Precisa de aprovação do dono e de verificação.
  - Evidência: origin/contexto policies.md:294 'public.tpm_notification_queue | Active roles can access tpm notification queue | ALL | ... has_any_active_role()'.
  - Fontes: docs/qa/04-PLANO.md:3185 Etapa 164 (BD-08)
- **RLS por operação em tpm_severity_configs** — ausente
  - Falta: Falta a migration que substitui 'Active roles can manage severity configs' (ALL), deixando a escrita da configuração só para papel elevado. Precisa de aprovação do dono e de verificação.
  - Evidência: origin/contexto policies.md:301 'public.tpm_severity_configs | Active roles can manage severity configs | ALL | ... has_any_active_role()'.
  - Fontes: docs/qa/04-PLANO.md:3205 Etapa 165 (BD-08)
- **Envolver auth.uid() em subselect nas 5 policies de user_roles** — ausente
  - Falta: Criar a migration _rls_subselect_user_roles com os mesmos predicados e aplicar via deploy. É DDL em produção e precisa de aprovação do dono. Depois, provar o acesso por papel.
  - Evidência: No snapshot, lints.md tem 5 linhas policy_auth_fn_not_wrapped para public.user_roles. `ls supabase/migrations | grep -i subselect` não retorna nada.
  - Fontes: docs/qa/04-PLANO.md:3608 (Etapa 184, BD-20)
- **Subselect nas policies de embalagem (6 tabelas)** — ausente
  - Falta: Criar a migration do grupo de embalagem, que ainda soma 13 alertas. É DDL em produção e precisa de aprovação do dono.
  - Evidência: Contagem no lints.md: packaging_defects 4, packaging_tasks 3, packaging_sla_overrides 3, packaging_task_checklist 1, packaging_settings 1 e packaging_checklist_items 1, total 13. Não há migration de subselect.
  - Fontes: docs/qa/04-PLANO.md:3630 (Etapa 185, BD-20)
- **Subselect nas policies de turno** — ausente
  - Falta: Criar a migration para shift_occurrences e shift_pending_tasks, que somam 6 alertas. É DDL em produção e precisa de aprovação do dono.
  - Evidência: lints.md: shift_occurrences 3 e shift_pending_tasks 3.
  - Fontes: docs/qa/04-PLANO.md:3652 (Etapa 186, BD-20)
- **Subselect nas policies de manutenção (8 tabelas)** — ausente
  - Falta: Criar a migration do grupo de manutenção. Hoje são 13 alertas, não os 12 que o plano declara. É DDL em produção e precisa de aprovação do dono.
  - Evidência: lints.md: tpm_executions 3, maintenance_schedules 2, maintenance_alerts 2, tpm_parameter_alerts 2, maintenance_records 1, tpm_notification_logs 1, machine_predictions 1 e machine_health_metrics 1, total 13.
  - Fontes: docs/qa/04-PLANO.md:3674 (Etapa 187, BD-20)
- **Subselect nas policies de storage.objects** — ausente
  - Falta: Criar a migration para as 6 policies de storage.objects. É DDL em produção e precisa de aprovação do dono.
  - Evidência: lints.md: storage.objects com 6 linhas policy_auth_fn_not_wrapped.
  - Fontes: docs/qa/04-PLANO.md:3696 (Etapa 188, BD-20)
- **Subselect nas policies de registro/telemetria (11 tabelas)** — ausente
  - Falta: Criar a migration do grupo de logs e telemetria, com 11 alertas. É DDL em produção e precisa de aprovação do dono.
  - Evidência: lints.md tem 1 alerta em cada uma destas tabelas: security_events, login_audit, query_telemetry, rate_limit_logs, geo_blocking_logs, csp_violation_reports, edge_health_history, cron_p95_daily, system_metrics, push_notifications e technical_sheet_audit_logs.
  - Fontes: docs/qa/04-PLANO.md:3718 (Etapa 189, BD-20)
- **Subselect nas policies restantes** — ausente
  - Falta: Criar a migration das tabelas restantes. São 17 alertas, não 18: o plano lista inventory_items duas vezes. O catálogo também cresceu de 71 para 80 alertas. Os 9 novos estão em energy_targets (3), energy_consumption (3) e energy_alerts (3), e nenhuma etapa de 184 a 190 os cobre. É DDL em produção e precisa de aprovação do dono.
  - Evidência: `git show origin/contexto:docs/contexto/supabase/lints.md | grep -c policy_auth_fn_not_wrapped` retorna 80. Por tabela: efficiency_alert_history 2, bitrix24_sync_history 2, e 1 em cada uma de profiles, inventory_items, shipments, shipping_providers, spc_measurements, spc_capability_history, password
  - Fontes: docs/qa/04-PLANO.md:3740 (Etapa 190, BD-20)
- **Descontinuar o gatilho tr_audit_job_changes** — ausente
  - Falta: Comparar os corpos das funções e rodar DROP TRIGGER em migration. A dependência 108 está pendente. É DDL em produção e precisa de aprovação do dono.
  - Evidência: No triggers.md do snapshot, public.jobs mantém `tr_audit_job_changes ... audit_job_changes()` enabled. stats.md: job_status_audit com 3 linhas. No progresso, 108 está '[ ]'.
  - Fontes: docs/qa/04-PLANO.md:3971 (Etapa 205, BD-06)
- **Descontinuar o gatilho trigger_log_job_status_change** — ausente
  - Falta: Criar a migration com DROP TRIGGER e migrar os leitores de job_status_history. É DDL em produção e precisa de aprovação do dono.
  - Evidência: triggers.md: `trigger_log_job_status_change ... log_job_status_change()` enabled em public.jobs. stats.md: job_status_history com 0 linhas.
  - Fontes: docs/qa/04-PLANO.md:3985 (Etapa 206, BD-06)
- **Descontinuar o gatilho audit_jobs** — ausente
  - Falta: Confirmar no corpo da função que a remoção afeta só jobs e criar a migration com DROP TRIGGER. É DDL em produção e precisa de aprovação do dono.
  - Evidência: triggers.md: `audit_jobs AFTER INSERT OR DELETE OR UPDATE ON jobs ... audit_trigger_func()` enabled. O tr_audit_job_status também segue ativo.
  - Fontes: docs/qa/04-PLANO.md:3999 (Etapa 207, BD-06)
- **Restringir a escrita de query_telemetry** — ausente
  - Falta: Remover o ramo `user_id IS NULL`, exigir papel ativo e definir um limite de volume. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:203 mostra `query_telemetry | Users can insert own log entries` com `(user_id IS NULL)` no WITH CHECK.
  - Fontes: docs/qa/04-PLANO.md:4336 (Etapa 221, BD-12); 05-PROGRESSO.md:81 [ ] aprovação do dono
- **Tornar RESTRICTIVE o bloqueio de escrita em audit_log** — ausente
  - Falta: Recriar a policy como AS RESTRICTIVE, só para INSERT, UPDATE e DELETE, sem afetar o SELECT. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:18 mostra `public.audit_log | Deny all changes to audit logs | ALL | PERMISSIVE | public | false | false`.
  - Fontes: docs/qa/04-PLANO.md:4437 (Etapa 226, BD-13); 05-PROGRESSO.md:163 [ ] aprovação do dono
- **Tornar RESTRICTIVE o bloqueio de escrita em job_status_audit** — ausente
  - Falta: Recriar como AS RESTRICTIVE só para escrita, sem bloquear o gatilho SECURITY DEFINER. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:90 mostra `job_status_audit | Deny direct client writes to job_status_audit | ALL | PERMISSIVE | anon, authenticated | false | false`.
  - Fontes: docs/qa/04-PLANO.md:4456 (Etapa 227, BD-13); 05-PROGRESSO.md:164 [ ] aprovação do dono
- **Revogar de anon a execução das funções de papel** — parcial
  - Falta: Falta o REVOKE EXECUTE FROM anon (e PUBLIC) em public.get_user_role(uuid), public.has_any_active_role() e public.is_staff(). public.has_role já não aparece no lint, por causa da isolate_public_has_role. É DDL em produção e precisa de aprovação do dono.
  - Evidência: lints.md:104 (get_user_role), :105 (has_any_active_role) e :108 (is_staff) aparecem como `rpc_anon_executable`. has_role não aparece entre os lints.
  - Fontes: docs/qa/04-PLANO.md:4631 (Etapa 236, BD-11/AUT-12); 05-PROGRESSO.md:89 [ ] aprovação do dono
- **F-002 — admin puro não enxerga a lista de solicitações** — parcial
  - Falta: A edge function aceita admin como aprovador, mas a policy SELECT só libera coordinator ou manager, e has_role não trata admin como superconjunto. Um admin sem esses papéis vê a lista vazia. Falta incluir admin nas policies SELECT e UPDATE (DDL em produção).
  - Evidência: supabase/functions/approve-password-reset/index.ts:40 requireRole(['admin','coordinator','manager']); policies.md:174 SELECT USING has_role coordinator OR manager; functions/app_private/has_role.sql compara role = _role exato
  - Fontes: docs/pendencias/F-002-reset-de-senha-inacess-vel.md:24

<a id="a21-edge-functions-plataforma"></a>
## A.21. Funções de servidor (Edge Functions) (11 pendências)

- **Segredo APP_URL e remoção do domínio morto como padrão no código** — ausente
  - Falta: Duas coisas: (a) criar o segredo APP_URL com o endereço oficial; (b) em _shared/cors.ts e approve-password-reset/index.ts, recusar a requisição quando APP_URL faltar, em vez de cair em https://fastgravacoes.com.br. Hoje a aprovação de reset pelo gestor monta o link para um domínio que não resolve: o redirectUrl vindo do host da Vercel é rejeitado porque a origem difere de APP_URL e cai no padrão.
  - Evidência: supabase/functions/approve-password-reset/index.ts:9 "const APP_URL = Deno.env.get('APP_URL') || 'https://fastgravacoes.com.br';" e :139 'if (parsed.origin !== allowed.origin) return defaultUrl;'; supabase/functions/_shared/cors.ts:21 'Deno.env.get("APP_URL") || "https://fastgravacoes.com.br"'; edge
  - Fontes: docs/qa/04-PLANO.md:160-177 (Etapa 007, AUT-01/INT-01); 05-PROGRESSO.md:18
- **Chaves de autorização das funções chamadas por máquina (CRON_API_KEY/WEBHOOK_API_KEY/BACKUP_API_KEY)** — parcial
  - Falta: Não existe rota aberta por comparação undefined === undefined: todas falham fechadas. Falta padronizar em CRON_SECRET, como o plano pede. Hoje backup-scheduler, cleanup-security-logs e validate-login-ip exigem chaves que não existem, então respondem 401 sempre e nunca rodam. Falta também o par de provas (401 sem credencial, 200 com ela) para cada função.
  - Evidência: supabase/functions/backup-scheduler/index.ts:42-44 'const apiKey = Deno.env.get("BACKUP_API_KEY"); if (!apiKey) { ... 401'; cleanup-security-logs/index.ts:17-18 'Deno.env.get('CRON_API_KEY'); if (!apiKey) ... 401' (além de requireCronSecret na :13); validate-login-ip/index.ts:49-50 "Deno.env.get('WE
  - Fontes: docs/qa/04-PLANO.md:388-405 (Etapa 019, INT-01); 05-PROGRESSO.md:30
- **Decidir se o túnel external-db-bridge continua publicado** — ausente
  - Falta: Falta a decisão do dono: desativar a função ou, se houver consumidor externo, criar credencial e lista de tabelas por consumidor. A função segue ACTIVE, ninguém no app a chama, e config.toml ainda a declara.
  - Evidência: snapshot edge-functions.md:22 `external-db-bridge | ACTIVE | 264`; supabase/config.toml:71 `[functions.external-db-bridge]`; `grep -rn external-db-bridge src` sem resultado. 05-PROGRESSO.md:53 [ ].
  - Fontes: docs/qa/04-PLANO.md:1104 Etapa 057 (SEG-04, DEP-02)
- **update-operator sem validação do alvo e sem rate limit** — ausente
  - Falta: Faltam três coisas: validar operator_id com Zod (uuid), confirmar que o alvo tem papel operator ativo em user_roles e aplicar checkRateLimit com o mesmo teto do create-operator.
  - Evidência: supabase/functions/update-operator/index.ts:56-58 `const { operator_id, full_name, phone } = rawBody; if (!operator_id) {`; grep por 'checkRateLimit|z\.|uuid|user_roles' no arquivo → nenhuma ocorrência
  - Fontes: docs/qa/04-PLANO.md:1288 Etapa 065 (EDG-07)
- **Destino das dez edge functions publicadas sem uso** — ausente
  - Falta: Faltam três coisas: a lista com uma linha por função apresentada ao dono, a decisão de agendar, desativar ou manter, e a desativação no painel com REGISTRY.md atualizado. As dez seguem ACTIVE.
  - Evidência: edge-functions.md do snapshot, :9, 14, 20, 21, 22, 25, 26, 30, 31 e 38: backup-scheduler, cleanup-security-logs, erp-api, excel-export, external-db-bridge, image-optimizer, metrics-collector, security-alert, send-email-report e validate-login-ip, todas ACTIVE; baseline.json alertas.edges_orfas tem 1
  - Fontes: docs/qa/04-PLANO.md:2265 (Etapa 115, DEP-02); 05-PROGRESSO.md:283 e :443
- **Fixar versões de supabase-js e zod nas edge functions** — ausente
  - Falta: Fixar npm:@supabase/supabase-js@2.119.0 e npm:zod@<versão do package.json> no import_map.json e nos imports diretos, e conferir o deno.lock.
  - Evidência: A contagem de imports mostra 24 'from "npm:@supabase/supabase-js"' e 5 'from "npm:zod"' sem versão. supabase/functions/import_map.json mapeia '@supabase/supabase-js': 'npm:@supabase/supabase-js' e 'zod': 'npm:zod'.
  - Fontes: docs/qa/04-PLANO.md:2785 (Etapa 144, INF-07)
- **Decidir o destino de backup-scheduler** — ausente
  - Falta: Dono: decidir se a função deve funcionar. Se sim: criar o balde 'backups', definir o segredo BACKUP_API_KEY e agendar no cron. Se não: desativar no painel e retirar de config.toml e REGISTRY.md. Registrar a decisão em 05-PROGRESSO.md.
  - Evidência: edge-functions.md:9 mostra `backup-scheduler | ACTIVE`. O cron.md não tem nenhuma linha de backup. O storage.md só lista os baldes execution-evidence, production-photos, technical-documents e tpm-evidences, sem 'backups', enquanto a função faz `.storage.from("backups")` (index.ts:75-77). A seção Sec
  - Fontes: docs/qa/04-PLANO.md:4680 (Etapa 238, DEP-02/EDG-05); 05-PROGRESSO.md:306 [ ] aprovação do dono
- **Decidir o destino de cleanup-security-logs** — ausente
  - Falta: Dono: decidir sobre a retenção. Se aprovar, agendar (etapa 200, também [ ]). Se não, desativar e corrigir os documentos. Registrar a decisão.
  - Evidência: edge-functions.md:14 mostra `cleanup-security-logs | ACTIVE`. `cron.md | grep cleanup-security` não acha nada. REGISTRY.md:35 diz 'pg_cron (painel — não versionado)', mas o cron real não existe. 05-PROGRESSO.md:129 tem a etapa 200 como [ ].
  - Fontes: docs/qa/04-PLANO.md:4699 (Etapa 239, DEP-02/EDG-05); 05-PROGRESSO.md:307 [ ] aprovação do dono
- **Decidir o destino de excel-export** — ausente
  - Falta: Dono: confirmar que nenhuma automação externa usa a função. Depois, desativar ou remover (de config.toml:68 e de REGISTRY.md:42/98) e registrar a decisão.
  - Evidência: edge-functions.md:21 mostra `excel-export | ACTIVE`. `grep -rn excel-export src supabase/migrations` não acha nada. REGISTRY.md:42 diz '**órfã** — frontend usa src/lib/excelExport.ts' e REGISTRY.md:98 diz 'Manter por ora'.
  - Fontes: docs/qa/04-PLANO.md:4718 (Etapa 240, DEP-02/EDG-05); 05-PROGRESSO.md:308 [ ] aprovação do dono
- **F-005 — edge function validate-login-ip continua órfã e implantada** — morto
  - Falta: A lógica foi movida para check-login-lockout, mas validate-login-ip segue no repo e ACTIVE em produção, sem nenhum chamador. Falta remover a função do repo e do deploy, ou documentar por que fica.
  - Evidência: ls supabase/functions → validate-login-ip; edge-functions.md 'validate-login-ip | ACTIVE | 267'; `grep -rn validate-login-ip src supabase/functions` → só um comentário em check-login-lockout/index.ts:38
  - Fontes: docs/pendencias/F-005-allowlist-de-ip-in-cua.md:16 (causa: validate-login-ip órfã)
- **Linha de base — edge function image-optimizer ainda é stub** — morto
  - Falta: Ela responde 501 'not implemented', está implantada (ACTIVE) e nenhum código a chama. Falta implementar ou remover do repo e do deploy.
  - Evidência: supabase/functions/image-optimizer/index.ts:1 '// STUB' e :15 'image-optimizer is not implemented'; edge-functions.md image-optimizer ACTIVE 253; `grep -rn image-optimizer src` → nenhum resultado
  - Fontes: docs/pendencias/_linha-de-base.md:34 (seção 3: image-optimizer, stub conhecido)

<a id="a22-ci-testes-qualidade"></a>
## A.22. Testes e portão de qualidade (CI) (49 pendências)

- **Quality Gate falhar fechado** — ausente
  - Falta: No job quality-gate, falta: (1) separar 'skipped' por run substituída de 'skipped' por dependência que falhou, e reprovar o segundo caso; (2) com E2E vermelho, escrever uma linha explícita no resumo e abrir uma issue automática. Exige aprovação do dono (CI/workflows).
  - Evidência: .github/workflows/ci.yml:599 `quality-gate:`; :627 `elif [ "$status" = "skipped" ] || [ "$status" = "cancelled" ] || [ "$status" = "abandoned" ]` cai em :631 `superseded by newer push`, ou seja, todo skipped aprova. :638 `advisory — suíte em quarentena`. Não há passo que abra issue (grep 'issue' no 
  - Fontes: docs/qa/04-PLANO.md:696 Etapa 035 (CI-01)
- **Remover os trinta componentes órfãos** — ausente
  - Falta: Grupo 1, componentes de domínio: decidir item a item (por exemplo CreateLotModal e MachineDetailsModal podem ser funcionalidade incompleta), registrar em 'Achados novos' e apagar os substituídos. Grupo 2, src/components/ui/*: apagar os arquivos de catálogo. Registrar a contagem antes e depois.
  - Evidência: baseline.json alertas.componentes_orfaos = 30 (inclui src/components/auth/AuthSignupForm.tsx, src/components/machines/MachineDetailsModal.tsx, src/components/traceability/CreateLotModal.tsx, src/components/ui/carousel.tsx etc.); `ls` confirma que os arquivos existem no HEAD.
  - Fontes: docs/qa/04-PLANO.md:2334 (Etapa 119, CI-05); 05-PROGRESSO.md:285
- **Quebrar os nove ciclos de importação** — ausente
  - Falta: Listar os 9 ciclos e resolver um por PR, importando o arquivo específico em vez do index.ts e priorizando os ciclos de valor em runtime. O import dinâmico do logger fica como está.
  - Evidência: baseline.json alertas.ciclos_de_import = 9 (snapshot sobre 0292a5e); src/lib/logger.ts:60-63 mantém `await import('@/integrations/supabase/client')` com comentário sobre o ciclo.
  - Fontes: docs/qa/04-PLANO.md:2357 (Etapa 120, CI-06); 05-PROGRESSO.md:286
- **Medição de dívida (any/console.log) do gerador de contexto** — ausente
  - Falta: Mudar scripts/ai-context/gerar.mjs para contar console.log e any só em src/ sem testes, reaproveitar a contagem de scripts/check-any-baseline.mjs e publicar os números do aplicativo e das ferramentas separados. Depois, registrar no progresso os números de antes e depois.
  - Evidência: scripts/ai-context/gerar.mjs:987 continua somando any_count e console_count de todos os arquivos (FILE.values()). O snapshot origin/contexto:docs/contexto/codigo/baseline.json publica qualidade.any=182 e console_log=177, enquanto .any-baseline.json tem baseline 2.
  - Fontes: docs/qa/04-PLANO.md:2344 (Etapa 121, CI-03)
- **CI roda test:scripts e ci:test** — ausente
  - Falta: Adicionar ao job lint de .github/workflows/ci.yml os passos 'npm run test:scripts' e 'npm run ci:test'. Exige aprovação do dono (workflow).
  - Evidência: Em ci.yml:71 só há 'npm run quality:any'. grep 'test:scripts|ci:test' em .github/workflows/ não acha nada. package.json:23 e :51 definem os comandos e vitest.config.ts:34 exclui **/scripts/**.
  - Fontes: docs/qa/04-PLANO.md:2728 (Etapa 141, INF-04)
- **Orçamento de pacote por rota somar o fechamento transitivo de imports** — ausente
  - Falta: Calcular em scripts/bundle-report.mjs o fechamento transitivo das importações estáticas a partir do manifesto e reajustar os tetos em bundle-budget.json. A mudança mexe em CI e exige aprovação do dono antes do merge.
  - Evidência: scripts/bundle-report.mjs:79-107 ainda casa os chunks por nome (`files.filter(f => names.includes(...))` / `chunk.startsWith(key-)`) e soma só os casados (`matched.reduce(...)`). grep por 'imports|closure|transitive' no script não retorna nada.
  - Fontes: docs/qa/04-PLANO.md:3557 (Etapa 182, PERF-06)
- **Rodar no CI os testes Deno das funções (não só _shared)** — ausente
  - Falta: Ampliar o padrão em ci.yml para supabase/functions/**/*.test.ts e corrigir os testes que estiverem vermelhos. Mexe em workflow e precisa de aprovação do dono.
  - Evidência: .github/workflows/ci.yml:220 roda `deno test --frozen --allow-env --allow-read=supabase/functions/_shared supabase/functions/_shared/*.test.ts`. Ficam fora: supabase/functions/external-db-bridge/index.test.ts e supabase/functions/webhook-handler/index.test.ts.
  - Fontes: docs/qa/04-PLANO.md:4017 (Etapa 208, TST-01)
- **Teste do external-db-bridge testar o código real** — parcial
  - Falta: O módulo já exporta as funções puras, mas o teste continua com a cópia: falta importar de ./index.ts. Falta também um caso que falhe se user_roles ou audit_log voltarem para ALLOWED_TABLES. E sem a 208 o teste não roda no CI.
  - Evidência: supabase/functions/external-db-bridge/index.ts exporta classifySeverity (:21), validateColumns (:87), ALLOWED_TABLES (:106, já sem user_roles e audit_log) e validateBridgeRequest (:136). index.test.ts:21 ainda diz '// Re-implement the pure logic functions here'. O único import do teste é o std asser
  - Fontes: docs/qa/04-PLANO.md:4031 (Etapa 209, TST-02)
- **Testes de ponta a ponta reprovam quando o acesso é negado** — ausente
  - Falta: Separar cada tela em dois casos: a conta completa espera o conteúdo e a conta de operador (E2E_OPERATOR_EMAIL) espera a negação. Isso vale para dashboard, maintenance, system-status e packaging. Também é preciso tirar o padrão heading.or(denied) seguido de 'if denied return', que deixa a suíte verde mesmo quando a permissão some.
  - Evidência: tests/e2e/dashboard.spec.ts:13-17 e tests/e2e/maintenance.spec.ts:13-17 continuam com `heading.or(denied)` e `if (await denied.isVisible()...) return;`. tests/e2e/system-status.spec.ts:36-41 faz o mesmo (`if (await negado.isVisible()...) return; // skip se bloqueado`). O operador só aparece em tests
  - Fontes: docs/qa/04-PLANO.md:4134 (Etapa 211, TST-03); 05-PROGRESSO.md:299 [ ]
- **Testes do serviço e do esquema de embalagem** — ausente
  - Falta: Criar src/features/packaging/services/packagingService.test.ts e src/features/packaging/types/packaging.schema.test.ts, importando o código real. Devem cobrir o registro de defeito, a quantidade rejeitada e a validação de upload.
  - Evidência: `find src/features/packaging -name "*.test.*"` não retorna nada. `grep -rln "packagingService|packaging.schema" src tests --include=*.test.*` também não. Só existem packagingService.ts e packaging.schema.ts.
  - Fontes: docs/qa/04-PLANO.md:4153 (Etapa 212, TST-04); 05-PROGRESSO.md:300 [ ]
- **Testes da cadeia de alerta (cron-alert-email e health-monitor)** — ausente
  - Falta: Criar testes Deno em supabase/functions/cron-alert-email/ e supabase/functions/health-monitor/: sem credencial de e-mail a função não marca como enviado, e erro ao gravar o evento é reportado como falha. Depois, incluí-los no job 'Edge Functions (Deno)', que hoje só roda _shared/*.test.ts.
  - Evidência: `ls supabase/functions/cron-alert-email/` e `ls supabase/functions/health-monitor/` mostram só index.ts. .github/workflows/ci.yml:220 roda `deno test ... supabase/functions/_shared/*.test.ts`.
  - Fontes: docs/qa/04-PLANO.md:4172 (Etapa 213, TST-05); 05-PROGRESSO.md:301 [ ]
- **Trava de tipo solto (any) estendida às funções de servidor** — ausente
  - Falta: Incluir supabase/functions/ na varredura de scripts/check-any-baseline.mjs e gravar a contagem atual em .any-baseline.json. A PR exige aprovação do dono, porque mexe no portão de CI.
  - Evidência: scripts/check-any-baseline.mjs:30 define `const SRC_DIR = join(ROOT, 'src')` e a linha 137 chama `collectAny(ts, SRC_DIR, ROOT)`. O script não menciona supabase/functions. .any-baseline.json continua com `"baseline": 2`.
  - Fontes: docs/qa/04-PLANO.md:4191 (Etapa 214, TST-06/CI-03); 05-PROGRESSO.md:302 [ ] aprovação do dono
- **Remover o código morto confirmado** — morto
  - Falta: Os 18 arquivos órfãos listados continuam no disco e sem nenhum importador. Falta remover em lotes, preservando AccessibleIconButton e stepper para as etapas 125 e 129. Também falta remover o barril de animations, o useSessionManager vazio e o re-export dele, e renomear os 6 pares de nomes duplicados.
  - Evidência: Script de importadores (grep "from '.../<nome>'" em src): importers=0 para ui/sidebar.tsx, navigation/GlobalSearch.tsx, traceability/LotLabelPrint.tsx, layout/ResponsiveContainer.tsx, machines/MachineDetailsModal.tsx, traceability/CreateLotModal.tsx, mobile/PullToRefresh.tsx, auth/AuthSignupForm.tsx
  - Fontes: docs/plano-190-etapas-261122.md:1094 (etapa 162)
- **deploy.yml dependente do Quality Gate** — ausente
  - Falta: Falta workflow_run condicionado ao Quality Gate (ou needs equivalentes), falta environment: production com reviewer e falta lint, tsc e RLS antes do db push em produção.
  - Evidência: .github/workflows/deploy.yml:3-6 dispara on push [main] e workflow_dispatch, sem workflow_run. Não há 'environment:' no arquivo. :68 roda só 'npm run test -- --run'. :174 executa 'supabase db push --include-all ... --yes' e :231 'supabase functions deploy'.
  - Fontes: docs/plano-190-etapas-261122.md:1186 (etapa 176) [DONO]
- **Tirar o E2E da quarentena** — ausente
  - Falta: Medir 5 execuções e tornar o E2E bloqueante no quality-gate, começando pelo subconjunto crítico.
  - Evidência: .github/workflows/ci.yml:633-638: o ramo 'elif [ "$gate" = "e2e" ]' imprime '(advisory — suíte em quarentena)' sem FAILED=1; :627 trata skipped, cancelled e abandoned como não-falha.
  - Fontes: docs/plano-190-etapas-261122.md:1192 (etapa 177) [DONO]
- **Cobertura exigida e subindo em degraus** — parcial
  - Falta: O problema descrito está parcialmente errado: 'vitest run --coverage' já falha abaixo dos thresholds. Não rodei para comprovar (não há node_modules). Falta a parte de evolução: subir os thresholds em degraus (+3 pontos por sprint), porque continuam fixos desde 01/10/2026. Falta também trocar o passo 'Enforce coverage' (só echo, enganoso) por uma checagem real ou removê-lo.
  - Evidência: vitest.config.ts:50-57 tem coverage.thresholds lines 34, functions 27, branches 26, statements 32 (comentário 'medido em 01/10/2026'); package.json:19 'test:coverage': 'vitest run --coverage'; .github/workflows/ci.yml:152 roda test:coverage; :154-157 'Enforce coverage thresholds' é só echo.
  - Fontes: docs/plano-190-etapas-261122.md:1198 (etapa 178) [DONO]
- **Testes para as 15 maiores telas sem teste** — parcial
  - Falta: Faltam testes de render, caminho principal e erro para NewJobPage, OEEDashboard, Index, TraceabilityPage, ShiftHandoverPage, WeeklyCalendar, GamificationPage, SystemMonitoringPage, KPIDashboard e VoiceCommands. Falta também o caminho principal (login) do AuthPage, que hoje só tem o teste de 2FA bloqueado.
  - Evidência: find por <Nome>.test.*: existem KanbanBoard.test.tsx, PendingQueue.test.tsx, LogisticsPage.test.tsx, useOEE.test.ts e AuthPage.mfaBlocked.test.tsx (só 'etapa 032', :76). As outras 10 telas não têm arquivo de teste nem são importadas em nenhum *.test.*.
  - Fontes: docs/plano-190-etapas-261122.md:1204 (etapa 179)
- **Regressão de fuso horário e lint contra toISOString().split** — parcial
  - Falta: Já existe teste com TZ=America/Sao_Paulo para dateUtils e spcExport. Falta suíte com fake timers às 22h e 23h59 cobrindo os 11 pontos do bloco B.2. Falta a regra de lint proibindo toISOString().split('T')[0] e .slice(0,10) fora de dateUtils; o eslint.config.js não tem nenhuma regra com toISOString. Restam 17 ocorrências em src fora de teste e de dateUtils, entre elas OEELoadTrendWidget.tsx:29, que é lógica de data e não nome de arquivo.
  - Evidência: src/test/dateUtils.test.ts:46 define process.env.TZ = 'America/Sao_Paulo'. grep de toISOString em eslint.config.js não acha nada. grep -rn "toISOString().split('T')[0]|toISOString().slice(0,10)" src (sem test e dateUtils) → 17; src/components/dashboard/OEELoadTrendWidget.tsx:29 const dateStr = day.t
  - Fontes: docs/plano-190-etapas-261122.md:1210 (etapa 180)
- **axe nas 12 telas principais** — parcial
  - Falta: O sweep axe hoje cobre 4 rotas. Faltam kanban, jobs, produção, embalagem, manutenção, estoque, quiosque, calendários, relatórios e configurações. /traceability está excluída do sweep por dívida de contraste. Falta anexar o relatório por tela.
  - Evidência: tests/e2e/accessibility.spec.ts:9 const ROUTES = ['/', '/operator', '/kpis', '/oee']; :27-28 filtra critical e serious; o comentário em :5-8 exclui /traceability.
  - Fontes: docs/plano-190-etapas-261122.md:1216 (etapa 181)
- **Regressão visual das 12 telas principais** — parcial
  - Falta: Há 4 baselines (dashboard desktop e mobile, sidebar expandida e recolhida). Faltam as baselines das outras 11 telas em desktop e mobile e o procedimento de atualização por dispatch documentado.
  - Evidência: ls tests/e2e/visual-regression.spec.ts-snapshots/ mostra dashboard-desktop, dashboard-mobile, sidebar-collapsed e sidebar-expanded (-chromium-linux.png). tests/e2e/visual-regression.spec.ts:42-84 tem só esses 4 toHaveScreenshot com maxDiffPixelRatio 0.02.
  - Fontes: docs/plano-190-etapas-261122.md:1222 (etapa 182)
- **Remover test.skip condicional que esconde falha** — ausente
  - Falta: Trocar o skip condicional de jobs.spec.ts por asserção de presença do botão. Em auth.spec.ts, avaliar o uso das credenciais de operador existentes.
  - Evidência: tests/e2e/jobs.spec.ts:64 if (!await addBtn.isVisible()) return test.skip(); tests/e2e/auth.spec.ts:71 test.skip(!E2E_OPERATOR_EMAIL || !E2E_OPERATOR_PASSWORD, ...).
  - Fontes: docs/plano-190-etapas-261122.md:1228 (etapa 183)
- **mobile-chrome no CI** — ausente
  - Falta: Incluir --project=mobile-chrome em um subconjunto de testes (navegação, operador, quiosque, embalagem). Depende de aprovação de custo de minutos e de mudança em workflow.
  - Evidência: playwright.config.ts:18 e :22 definem os projetos chromium e mobile-chrome; .github/workflows/ci.yml:509 roda 'npm run test:e2e -- --project=chromium --workers=1' e o comentário em :508 diz que mobile-chrome fica para runs locais.
  - Fontes: docs/plano-190-etapas-261122.md:1234 (etapa 184) [DONO]
- **Um lockfile só e versão de Node fixada** — ausente
  - Falta: Remover bun.lock e bun.lockb, adicionar engines.node e packageManager no package.json e criar .nvmrc com 24, que é a versão do CI.
  - Evidência: ls mostra bun.lock, bun.lockb e package-lock.json presentes e .nvmrc e .node-version ausentes. grep de '"engines"|"packageManager"' em package.json não acha nada. deploy.yml:29/:61/:81 usam node-version: 24.
  - Fontes: docs/plano-190-etapas-261122.md:1240 (etapa 185)
- **Versão exata das actions e permissions por job** — parcial
  - Falta: As actions já estão fixadas por SHA. Falta o comentário com a versão exata em setup-deno (# v2) e setup-cli (# v1). Falta permissions explícito em 9 dos 12 jobs do ci.yml (só bundle-diff, e2e-guard e e2e declaram) e nos jobs do deploy.yml. Falta concurrency com cancelamento no deploy.yml, que hoje usa cancel-in-progress: false; pode ser decisão intencional, não verificado.
  - Evidência: .github/workflows/ci.yml:199 denoland/setup-deno@22d081f... # v2; deploy.yml:114/:161/:186, db-admin.yml:58 e migration-repair.yml:40 supabase/setup-cli@689adcf... # v1. O awk de permissions por job no ci.yml só encontra :327 bundle-diff, :376 e2e-guard e :430 e2e, em 12 jobs; :19 permissions global
  - Fontes: docs/plano-190-etapas-261122.md:1246 (etapa 186) [DONO]
- **Endurecer o scan de segredos e de dependências** — ausente
  - Falta: Falta TruffleHog com --only-verified mais um job de varredura histórica separado; hoje está sem a flag de propósito, conforme o comentário. Falta dependency-review em merge_group. Falta data de validade em cada exceção do audit-gate. Antes, o dono precisa decidir: o comentário atual justifica a retirada do --only-verified.
  - Evidência: .github/workflows/ci.yml:108-114 trufflehog com o comentário 'Removed --only-verified'; nenhum outro workflow tem varredura histórica. .github/workflows/dependency-review.yml:13-14 dispara só em pull_request, :30 pula dependabot e fork, :38 fail-on-severity: high. grep 'expires|validade|until|review
  - Fontes: docs/plano-190-etapas-261122.md:1252 (etapa 187) [DONO]
- **Revisão, enforce_admins e squash-only na main** — ausente
  - Falta: O dono não registrou decisão sobre exigir revisão. Ainda falta ligar enforce_admins, deixar só squash, incluir os checks de deploy depois da etapa 176 e atualizar o baseline do settings:guard.
  - Evidência: scripts/ci/github-settings-baseline.json (medido_em 2026-11-08) tem enforce_admins:false, required_status_checks ['Quality Gate ✅'], allow_merge_commit:true, allow_rebase_merge:true, allow_auto_merge:true, sem revisão exigida. Não há campo de decisão do dono no arquivo.
  - Fontes: docs/plano-190-etapas-261122.md:1258 (etapa 188) [DONO]
- **noUnusedLocals e lint de fronteiras e ciclos** — ausente
  - Falta: Ligar noUnusedLocals e noUnusedParameters, limpando o que aparecer. Adicionar eslint-plugin-boundaries ou import/no-cycle com no-restricted-imports.
  - Evidência: tsconfig.app.json:18 "noUnusedLocals": false; :19 "noUnusedParameters": false. grep 'boundaries|no-cycle|no-restricted-imports|import/' em eslint.config.js e package.json não acha nada.
  - Fontes: docs/plano-190-etapas-261122.md:1264 (etapa 189)
- **Catraca plano-190-ratchet.mjs** — ausente
  - Falta: Criar scripts/ci/plano-190-ratchet.mjs com os contadores (window.confirm, toISOString split, text-[Npx] menor que 12, TooltipProvider local etc.) e ligar o script no job lint do ci.yml.
  - Evidência: ls scripts/ci/ não mostra plano-190-ratchet.mjs. grep 'ratchet|plano-190' no ci.yml não acha nada; em package.json só existe 'graph:ratchet' (:39), que é outra coisa. Valores atuais que a catraca teria de travar: 3 confirm() nativos (TechniqueManagement.tsx:244, PackagingSlaOverridesManager.tsx:120,
  - Fontes: docs/plano-190-etapas-261122.md:1270 (etapa 190) [DONO]
- **Sweep axe nas rotas de kiosk e públicas** — ausente
  - Falta: Incluir /kiosk, /packaging/kiosk, /track, /install e /mfa-enrollment no sweep, com setup por grupo (com login, sem login e kiosk).
  - Evidência: tests/e2e/accessibility.spec.ts:9 `const ROUTES = ['/', '/operator', '/kpis', '/oee'];`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:975 etapa 107
- **Lint para aria-label em botão-ícone** — ausente
  - Falta: O plugin jsx-a11y está instalado, mas a regra control-has-associated-label (ou equivalente para o Button do shadcn) não está configurada. Também nada faz o lint falhar.
  - Evidência: eslint.config.js:6 import jsxA11y; :60-72 lista de regras sem 'control-has-associated-label'; package.json:171 eslint-plugin-jsx-a11y
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:983 etapa 108
- **Lint contra onClick em não interativo, com baseline** — parcial
  - Falta: As regras existem só como 'warn', e o lint-staged usa --max-warnings 9999, então nada bloqueia. Falta o baseline (no estilo do check-any-baseline.mjs) que falhe em caso novo.
  - Evidência: eslint.config.js:61-63 click-events-have-key-events/no-static-element-interactions/no-noninteractive-element-interactions = "warn"; package.json:189 "eslint --fix --max-warnings 9999"; scripts/ só tem check-any-baseline.mjs
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:991 etapa 109
- **Verificação automatizada de contraste dos tokens** — ausente
  - Falta: Criar scripts/check-contrast.mjs que leia os pares de tokens de src/index.css, falhe abaixo de 4,5:1 e seja ligado ao CI ou ao pre-commit.
  - Evidência: ls scripts | grep contrast sem resultado; grep 'contrast' em scripts/ sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:999 etapa 110
- **Teste e2e: Voltar fecha o modal antes de sair da página** — ausente
  - Falta: Falta adicionar a navigation.spec.ts o caso: abrir o modal → page.goBack() → modal fechado e URL da página → goBack() → sai da página.
  - Evidência: tests/e2e/navigation.spec.ts (148 linhas) tem só os casos das linhas 10,24,34,55,67,79,98,114,126,141; grep 'goBack' em tests/: só um comentário em navigation.spec.ts:46
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1367 (etapa 155)
- **Teste e2e: Voltar preserva filtro e aba** — ausente
  - Falta: Falta o caso de filtro em /kanban, abrir job, Voltar, filtro mantido na URL, e o mesmo para ?tab= em /settings. O pré-requisito também não existe: não há use-filter-params nem use-tab-param.
  - Evidência: grep 'useFilterParams|use-filter-params|useTabParam|use-tab-param' em src e tests: 0 ocorrências; ls src/hooks só tem use-modal-param.ts e use-deeplink-focus.ts
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1375 (etapa 156)
- **Teste e2e: deep link com modal e item** — parcial
  - Falta: Só ?modal=batch-qr está coberto. Faltam ?modal=job&id=<id>, ?focus=<id> com destaque e o caso de id inválido mostrando erro dentro do modal.
  - Evidência: tests/e2e/navigation.spec.ts:141 único caso de deep-link; grep 'modal=job|focus=' em tests/: 0 ocorrências
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1383 (etapa 157)
- **Teste e2e: fallback de rota-pai por rota** — ausente
  - Falta: Só existe o fallback para a home. Falta o mapa routeHierarchy (etapa 5) e a suíte parametrizada (rota, pai), com 10 rotas no CI e o conjunto completo em workflow_dispatch.
  - Evidência: tests/e2e/navigation.spec.ts:24 só cobre o fallback para home; grep 'routeHierarchy' em src e tests: 0 ocorrências
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1391 (etapa 158)
- **Teste e2e: dirty-guard em todos os formulários migrados** — parcial
  - Falta: Só /new-job está coberto. Faltam o helper expectDirtyGuard(page, rota, seletor) e os casos dos outros formulários (a verificação pede 5).
  - Evidência: tests/e2e/navigation.spec.ts:78-113 (só /new-job); grep 'expectDirtyGuard' em tests/: 0 ocorrências
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1399 (etapa 159)
- **Teste e2e: swipe-back não dispara durante arraste no Kanban** — ausente
  - Falta: Faltam dois casos em viewport mobile: touchstart/move/end dentro de um card de /kanban sem mudar a URL, e um swipe a partir de clientX<24 que volta.
  - Evidência: grep 'touchstart|swipe' em tests/: 0 ocorrências
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1407 (etapa 160)
- **Teste e2e: foco no h1 depois de navegar** — ausente
  - Falta: O foco no h1 está implementado, mas nenhum teste o cobre. Falta o caso em 5 rotas afirmando document.activeElement.tagName === 'H1' em até 1,5s.
  - Evidência: src/components/layout/MainLayout.tsx:71-98 implementa o foco (querySelector '#main-content-scroll h1'); grep 'tagName' em tests/ só acha accessibility.spec.ts:128 (outra finalidade)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1415 (etapa 161)
- **Teste e2e: títulos únicos por rota** — ausente
  - Falta: Falta percorrer as rotas protegidas coletando page.title() e afirmar que não é o título genérico e que não há duplicatas.
  - Evidência: grep 'page.title()|toHaveTitle' em tests/: 0 ocorrências
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1423 (etapa 162)
- **Teste e2e: aria-current único na navegação** — parcial
  - Falta: Só existem asserts pontuais em 2 rotas. Falta a suíte em 8 rotas contando [aria-current="page"] (1 na sidebar + 1 no breadcrumb) e conferindo o texto.
  - Evidência: tests/e2e/navigation.spec.ts:64 (breadcrumb em /alerts); tests/e2e/packaging.spec.ts:86 (sidebar /packaging) — sem contagem
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1431 (etapa 163)
- **Teste de unidade para routeHierarchy e routeLabels** — ausente
  - Falta: routeHierarchy não existe e routeLabels é uma constante privada dentro de Breadcrumbs.tsx. Faltam extrair os mapas e criar os 2 arquivos vitest lendo AppRoutes.tsx: toda rota com rótulo e pai, nenhum pai inexistente.
  - Evidência: src/components/navigation/Breadcrumbs.tsx:38 const routeLabels (não exportado); grep 'routeHierarchy' em src: 0; find src tests -name '*.test.*' | grep route: 0
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1439 (etapa 164)
- **Testes de unidade para use-tab-param e use-filter-params** — ausente
  - Falta: Os hooks não existem (etapas 23 e 26), então não há o que testar. Faltam criar os hooks e os 2 arquivos de teste com 5 casos cada, seguindo o modelo de use-modal-param.test.tsx.
  - Evidência: ls src/hooks | grep param → use-modal-param.ts, use-modal-param.test.tsx apenas
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1447 (etapa 165)
- **Baseline visual das telas de navegação** — ausente
  - Falta: Continuam só as 4 baselines antigas. Faltam as de PageHeader, breadcrumb colapsado, estado de erro de rota, /kiosk e /packaging/kiosk, regeradas pelo visual-baselines.yml.
  - Evidência: ls tests/e2e/visual-regression.spec.ts-snapshots/ → dashboard-desktop, dashboard-mobile, sidebar-collapsed, sidebar-expanded; visual-regression.spec.ts testes nas linhas 24,59,79 apenas
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1455 (etapa 166)
- **Teste axe por rota com orçamento zero nas rotas críticas** — parcial
  - Falta: O orçamento zero para critical/serious já existe, mas só cobre 4 rotas: /, /operator, /kpis e /oee. Ficam de fora as rotas de operação (/kiosk, /packaging/kiosk, /pending, /kanban). /traceability está excluída só por comentário, sem lista de exceções que aponte a etapa que resolve. A porta não bloqueia nada porque o job e2e é advisory.
  - Evidência: tests/e2e/accessibility.spec.ts:9 ROUTES; :23-28 withTags WCAG 2.2 AA, disableRules(['region']), filtro critical|serious; :48 expect(critical).toEqual([]); :5-8 exclusão de /traceability; .github/workflows/ci.yml:632-638 e2e advisory
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1463 (etapa 167)
- **Navegação e acessibilidade como bloqueantes no Quality Gate** — ausente
  - Falta: O job e2e continua advisory dentro do Quality Gate ✅. Falta a PR propondo tornar bloqueantes só os specs de navigation e accessibility. É mudança de workflow e branch protection (item 8 do Fluxo Git), então a decisão é do dono.
  - Evidência: .github/workflows/ci.yml:632-638 (gate e2e → '⚠️ advisory — suíte em quarentena', não chama exit 1)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1487 (etapa 170) [DONO]
- **Teste em tablet real** — ausente
  - Falta: O dono precisa decidir e dar acesso ao equipamento para as medições das etapas 7, 8, 52, 89, 90, 102 e 123. Não há registro dessa decisão.
  - Evidência: O próprio plano (linha 1748) diz que o teste 'depende de acesso ao equipamento — decisão do dono'. Não há artefato nem doc de teste em tablet entre os arquivos alterados desde a3d0c08.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1748 (Riscos: kiosk sem teclado / etapa 165)
- **Testes com dois contextos Playwright para 184-187** — ausente
  - Falta: Criar e2e multi-contexto para logout, contadores, kiosk e fila offline antes de mexer nesses fluxos.
  - Evidência: Grep por 'newContext|newPage' em tests/: nenhum resultado.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1749 (Riscos: multi-aba e integridade)
- **e2e deixar de ser advisory no Quality Gate** — ausente
  - Falta: O dono decide tornar o job e2e bloqueante. Até lá, todos os testes das etapas 155-168 podem falhar sem bloquear merge.
  - Evidência: .github/workflows/ci.yml:603 tem needs inclui e2e. Em ci.yml:632-638, quando gate = e2e, o resumo escreve '⚠️ $gate: $status (advisory — suíte em quarentena)'.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1751 (Riscos: CI advisory / etapa 170)

<a id="a23-deploy-observabilidade-operacao-lgpd"></a>
## A.23. Deploy, monitoramento, operação e LGPD (25 pendências)

- **Monitoramento de erros do servidor (SENTRY_DSN)** — ausente
  - Falta: Falta a decisão do dono, registrada no 05-PROGRESSO.md, sobre ter ou não conta Sentry. Se tiver: criar SENTRY_DSN no Supabase e conferir VITE_SENTRY_DSN na Vercel. Hoje não há segredo nem decisão registrada.
  - Evidência: supabase/functions/health-monitor/index.ts:124 'Deno.env.get("SENTRY_DSN")'; src/main.tsx:18-19 SENTRY_ENABLED depende de VITE_SENTRY_DSN; .env.example:35 'VITE_SENTRY_DSN='; Secrets do snapshot sem SENTRY_DSN; 05-PROGRESSO.md:440 ainda lista 'Etapa 020 — decisão do dono' como registro pedido
  - Fontes: docs/qa/04-PLANO.md:407-424 (Etapa 020, INT-01/CI-02); 05-PROGRESSO.md:31,440
- **PITR no banco de produção** — ausente
  - Falta: Falta a decisão de custo do dono. Se aprovar: habilitar PITR e testar uma restauração. Se recusar: registrar a decisão no RUNBOOK. Hoje o RUNBOOK diz apenas 'sem PITR confirmado', sem decisão, e o backup-scheduler não roda porque responde 401 sempre por falta de BACKUP_API_KEY.
  - Evidência: project-config.md (snapshot) '| PITR | não |' e '"pitr_enabled": false'; docs/operacoes/RUNBOOK.md:60-62 'Sem PITR automático confirmado no projeto canônico ... hoje não há evidência de agendamento ativo nem de restore testado'
  - Fontes: docs/qa/04-PLANO.md:521-538 (Etapa 026, BD-03); 05-PROGRESSO.md:37,441
- **Diagnóstico da origem do volume de error_logs** — ausente
  - Falta: Rodar as duas consultas de leitura (o agrupamento por componente/nível/mensagem em 7 dias e a contagem por hora em 48h) e registrar o resultado e a mensagem dominante no 05-PROGRESSO.md. Nada foi registrado, e o volume cresceu de ~2,3M para ~3,1M linhas.
  - Evidência: stats.md (snapshot) linha 18 '| public.error_logs | ~3.1M | 1.3 GB | 1.2 GB | 161.1 MB | ...'; stats.md:184 INSERT em error_logs por authenticated '~94.3k' chamadas; grep 'error_logs' em docs/qa/05-PROGRESSO.md só acha a linha 442 (lista de registros pedidos), sem resultado de consulta
  - Fontes: docs/qa/04-PLANO.md:540-557 (Etapa 027, BD-02); 05-PROGRESSO.md:38,442
- **Agregação/deduplicação no logger antes de gravar em error_logs** — ausente
  - Falta: Agrupar eventos por componente + mensagem normalizada + nível numa janela (~60s) e gravar uma linha com contador em metadata, com teste em src/lib/logger.test.ts. O logger continua gravando uma linha por evento. A etapa 030 entrou antes dela e passou a registrar falhas e queries lentas de todo /rest/v1/, o que aumenta o volume.
  - Evidência: src/lib/logger.ts:42-45 'const persistQueue: ErrorLogRow[] = []; const MAX_QUEUE = 100; ... FLUSH_AT_SIZE = 25;' e :64 "supabase.from('error_logs').insert(batch)" sem dedupe (grep 'dedup|occurrences|aggregate' sem resultado); src/integrations/supabase/client.ts:32 agora instrumenta todo '/rest/v1/' 
  - Fontes: docs/qa/04-PLANO.md:559-576 (Etapa 028, BD-02); 05-PROGRESSO.md:39
- **Web Vitals fixos com frase de procedência falsa na Telemetria** — fabricado
  - Falta: Remover a frase 'Métricas baseadas em amostras reais...' e então ligar o bloco ao web-vitals/telemetry_traces, removê-lo ou aplicar DemoDataBadge.
  - Evidência: src/pages/AdminTelemetriaPage.tsx:498-499 'LCP ... 1.2s'; :502-503 'FID ... 12ms'; :510 'Métricas baseadas em amostras reais capturadas via User Timing API.'
  - Fontes: docs/qa/04-PLANO.md:1517 Etapa 075 (UI-17)
- **error_logs com user_id + leitura para papel elevado + índice** — ausente
  - Falta: Faltam três partes: (1) o logger preencher user_id na linha; (2) uma policy SELECT para coordenador/gestor; (3) um índice em error_logs.user_id. Depende das etapas 028/029 (poda da tabela, hoje com ~3,1M linhas e 1,3 GB).
  - Evidência: src/lib/logger.ts:101-110 monta a linha com message/stack/component_name/url/metadata, sem user_id; tables/public/error_logs.md:63 SELECT `USING ((SELECT auth.uid()) = user_id)` e índices só em pkey e created_at (:40-41); stats.md:18 error_logs ~3.1M e 1.3 GB; src/features/admin/hooks/useMonitoringD
  - Fontes: docs/qa/04-PLANO.md:2045 (Etapa 103, BD-14); 05-PROGRESSO.md:218
- **backup-scheduler grava em tabela inexistente** — ausente
  - Falta: O dono precisa escolher: (a) backup próprio, que exige tabela de controle por migration, secret BACKUP_API_KEY, cron e um teste de restauração; ou (b) remover a função e ajustar o RUNBOOK. Hoje a função grava em `backups`, que não existe, não tem cron nem secret, e o RUNBOOK ainda recomenda um pg_dump sem agendamento confirmado.
  - Evidência: supabase/functions/backup-scheduler/index.ts:77 `.from("backups")`, :42 `Deno.env.get("BACKUP_API_KEY")`; `git show origin/contexto:.../tables.md | grep -c 'public.backups\b'` → 0 (só existe backup_logs, :14); edge-functions.md não lista o secret BACKUP; cron.md não tem 'backup'; docs/operacoes/RUNB
  - Fontes: docs/qa/04-PLANO.md:2288 (Etapa 116, BD-19); 05-PROGRESSO.md:62
- **health-monitor grava em security_events** — parcial
  - Falta: O contrato do insert já foi corrigido (event_type, severity, details). Falta checar o retorno de erro do insert, que o plano pede explicitamente, e provar em produção uma linha HEALTH_DEGRADED.
  - Evidência: supabase/functions/health-monitor/index.ts:109-121 faz 'await supabase.from("security_events").insert({ event_type, severity, details })' sem desestruturar { error }; a correção veio do commit 241116af (#320). As colunas batem com tables/public/security_events.md (sem description e metadata). O cron
  - Fontes: docs/qa/04-PLANO.md:2534 (Etapa 131, EDG-08)
- **Build de produção do site espera o deploy.yml** — ausente
  - Falta: Criar ignoreCommand no vercel.json e um script em scripts/ci/ que espere o Deploy do commit, valendo só para produção. É CI/infraestrutura, então exige aprovação do dono.
  - Evidência: grep 'ignoreCommand|installCommand' em vercel.json não acha nada. scripts/ci/ não tem script de espera (lista: actions-kpi, branch-podaveis, check-claude-md-integrity, github-settings-guard, render-workflow-docs...).
  - Fontes: docs/qa/04-PLANO.md:2671 (Etapa 138, INF-01)
- **Lockfile único (npm)** — ausente
  - Falta: Remover bun.lock e bun.lockb, declarar packageManager npm no package.json e fixar installCommand 'npm ci --legacy-peer-deps' no vercel.json. Exige aprovação do dono e a confirmação de que ninguém usa bun.
  - Evidência: 'git ls-files | grep lock' lista bun.lock, bun.lockb, deno.lock e package-lock.json. grep packageManager em package.json não acha nada. vercel.json não tem installCommand.
  - Fontes: docs/qa/04-PLANO.md:2690 (Etapa 139, INF-02)
- **Verificação pós-deploy (health-check) no deploy.yml** — ausente
  - Falta: Adicionar um passo final que invoque health-check e informe o estado parcial (esquema aplicado, funções antigas). Exige aprovação do dono (workflow).
  - Evidência: .github/workflows/deploy.yml termina no passo 'Deploy all Edge Functions' (:218-238), só com o laço de retentativa. grep 'health-check' em deploy.yml não acha nada.
  - Fontes: docs/qa/04-PLANO.md:2709 (Etapa 140, INF-03)
- **Renomear .env.production/.env.staging para .example** — ausente
  - Falta: Renomear para .env.production.example e .env.staging.example e conferir as referências aos nomes antigos.
  - Evidência: 'git ls-files | grep -E "^\.env"' lista .env.example, .env.production e .env.staging.
  - Fontes: docs/qa/04-PLANO.md:2747 (Etapa 142, INF-05)
- **Consulta de error_logs nos painéis admin (custo alto, zero linhas)** — parcial
  - Falta: A parte desta etapa já está no código: as duas consultas têm limit(200) e filtro por período. Mas o sintoma continua. O logger não grava user_id e a única policy de SELECT exige auth.uid() = user_id, então o painel segue sem nenhum erro listado. A consulta ainda custa ~2,7 s por chamada. Falta a etapa 103: preencher user_id em enqueuePersist, criar policy de leitura para papel elevado e criar índice em created_at/user_id. Depois, conferir em stats.md a queda do custo e o painel listando erros.
  - Evidência: src/features/admin/hooks/useMonitoringData.ts:44-48 '.from("error_logs")...gte("created_at", since)...limit(200)'. src/pages/AdminTelemetriaPage.tsx:177-182 tem gte/lte/limit(200). src/lib/logger.ts:101-110 monta o insert sem user_id. origin/contexto policies.md:71 'error_logs | Users can view their
  - Fontes: docs/qa/04-PLANO.md:3459 Etapa 177
- **Intervalo de get_cron_health de 60 s para 5 min** — ausente
  - Falta: Falta trocar refetchInterval de useCronHealth para 300_000. Hoje são 60_000, consumido por CronHealthCard. useMonitoringData repete a cada 30 s em SystemMonitoringPage. Depois, conferir a contagem em stats.md.
  - Evidência: src/features/admin/hooks/useCronHealth.ts:31 'refetchInterval: 60_000'. src/features/admin/hooks/useMonitoringData.ts:31 'refetchInterval: 30_000'. origin/contexto stats.md:188 mostra get_cron_health com ~760 chamadas e média de 4136.33 ms (piorou desde o plano, que falava em 3,57 s).
  - Fontes: docs/qa/04-PLANO.md:3478 Etapa 178
- **Gráfico de tendência de cron com dados truncados em 1000** — ausente
  - Falta: Falta ler cron_p95_daily, que já é consolidada (opção preferida do plano), ou paginar com fetchAllRowsByCursor. Também falta comparar o total de pontos com o count(*) do período.
  - Evidência: src/features/admin/hooks/useCronHealthHistory.ts:70-78 '.from("cron_health_history")...gte("captured_at", since)...limit(2000)'. origin/contexto project-config.md:9 'max_rows (PostgREST) | 1000'. stats.md:19 mostra cron_health_history com ~47.3k linhas.
  - Fontes: docs/qa/04-PLANO.md:3497 Etapa 179
- **Enviar exceções para o monitoramento externo** — ausente
  - Falta: Falta a decisão do dono na etapa 020: ligar o serviço ou remover a dependência. Se ligar: chamar captureException nos dois error boundaries e no tratador global, sem dados pessoais e sem duplicar o envio, e configurar VITE_SENTRY_DSN no Vercel e SENTRY_DSN no Supabase.
  - Evidência: `grep -rn captureException src/` só retorna o comentário em src/main.tsx:17. GlobalErrorBoundary.tsx e AuthErrorBoundary.tsx não referenciam Sentry. A seção Secrets do edge-functions.md não tem SENTRY_*. main.tsx:9-10 só inicializa se VITE_SENTRY_DSN existir. Essa env fica no Vercel e não foi verifi
  - Fontes: docs/qa/04-PLANO.md:4045 (Etapa 210, OBS-01)
- **Remover onFID e mandar Web Vitals como medição** — ausente
  - Falta: Tirar o import e a chamada de onFID. Trocar o Sentry.captureMessage por métrica ou medição, ou mandar para a telemetria própria.
  - Evidência: src/main.tsx:4 importa onFID; src/main.tsx:42 chama onFID(sendToSentry); src/main.tsx:34 usa Sentry.captureMessage(`Web Vital: ${name}`) para cada métrica; package.json:146 web-vitals ^4.2.4
  - Fontes: docs/plano-190-etapas-261122.md:1088 (etapa 161)
- **Voltar instrumentado como métrica contável** — ausente
  - Falta: trackNavBack ainda grava só um Sentry.addBreadcrumb. Breadcrumb só aparece junto de um erro, então sem erro nenhum dado chega. Falta trocar por evento contável (captureMessage amostrado a 10% ou Sentry.metrics) com tags via/to, mantendo o breadcrumb. Falta também registrar a contagem de 24h após o deploy. O DSN de produção na Vercel não pôde ser conferido.
  - Evidência: src/lib/navTelemetry.ts:9-16 (trackNavBack → Sentry.addBreadcrumb); :5 enabled = VITE_SENTRY_DSN && PROD
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1295 (etapa 146)
- **KPI de retrocessos repetidos (nav.back.streak)** — ausente
  - Falta: Falta contar voltas consecutivas sem interação em navHistory.ts e emitir nav.back.streak com o tamanho da sequência e a rota. Falta também o relatório semanal de origens.
  - Evidência: grep 'streak' em src só acha badges de gamificação (src/components/ui/badge.tsx:20); src/lib/navHistory.ts só mantém a pilha de keys, sem contador de voltas
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1303 (etapa 147)
- **KPI de tempo até a primeira ação útil por rota** — ausente
  - Falta: Faltam performance.mark('route:ready') quando o h1 existe e performance.mark('route:firstAction') no primeiro clique. Falta emitir a diferença por rota e publicar no docs/ as 5 piores rotas.
  - Evidência: grep 'performance.mark|performance.measure' em src: 0 ocorrências; src/main.tsx:43-45 só coleta web-vitals (onLCP/onINP...)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1311 (etapa 148)
- **KPI de 404 por rota de origem (nav.404)** — ausente
  - Falta: NotFound não emite nenhum evento. Falta emitir nav.404 com pathname, document.referrer e location.state, e montar o painel semanal das rotas inexistentes mais tentadas.
  - Evidência: src/pages/NotFound.tsx:57-59 só define document.title; grep 'nav.404|captureMessage' em src/pages: 0 ocorrências
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1319 (etapa 149)
- **KPI da taxa de uso do fallback de deep-link** — parcial
  - Falta: A coleta existe, mas só no BackButton. MobileHeader, Breadcrumbs, swipe e hotkey não chamam trackDeepLinkExit. Falta o relatório com a proporção de fallback por rota (7 dias de dados) e nenhum relatório foi publicado.
  - Evidência: src/lib/navTelemetry.ts:27-33 captureMessage('nav.deeplink.fallback'); chamado só em src/components/navigation/BackButton.tsx:63; docs/relatorios/ não existe (ls → No such file)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1327 (etapa 150)
- **KPI de rage click e toque duplo** — ausente
  - Falta: Falta o listener global amostrado (10% das sessões) que conta cliques por elemento em 1s e emite ux.rage_click com seletor e rota. Falta também o teste que clica 3 vezes num div sem handler.
  - Evidência: grep 'rage' em src: 0 ocorrências
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1335 (etapa 151)
- **KPI de abandono por etapa no NewJobPage** — ausente
  - Falta: Falta emitir flow.step {flow, step, action: enter|advance|abandon} ligado ao Stepper e à limpeza do rascunho. Falta também reconstruir o funil de 4 etapas.
  - Evidência: grep 'flow.step' em src: 0 ocorrências
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1343 (etapa 152)
- **KPI de uso real de cada atalho e gesto** — ausente
  - Falta: O campo 'via' já é passado em todos os pontos de chamada, mas só vira breadcrumb, portanto não é contável (depende da 146). Faltam a distribuição publicada por via e a decisão da etapa 43 registrada no docs/.
  - Evidência: src/lib/navTelemetry.ts:7 NavBackVia; chamadas em MainLayout.tsx:115 (swipe), use-navigation-hotkeys.ts:34,76 (hotkey), Breadcrumbs.tsx:114, MobileHeader.tsx:55, BackButton.tsx:50 — todas desembocam em addBreadcrumb
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1351 (etapa 153)

<a id="a24-documentacao-processo"></a>
## A.24. Documentação e processo (7 pendências)

- **Registro dos 28 arquivos acima de 500 linhas e da regra de extração** — ausente
  - Falta: Escrever em docs/qa/05-PROGRESSO.md a lista dos 28 arquivos e a regra (extrair só o trecho que a etapa tocar).
  - Evidência: docs/qa/05-PROGRESSO.md:288 está '[ ] 122'. Na linha 444 só aparece a exigência ('lista dos 28 arquivos ... e a regra combinada'). grep '500 linhas' no progresso não acha a lista. O baseline do contexto mostra arquivos_acima_500_linhas: 28.
  - Fontes: docs/qa/04-PLANO.md:2363 (Etapa 122, CI-03)
- **Diagnóstico do plano desatualizado frente ao HEAD** — parcial
  - Falta: Corrigir o plano. A lista de páginas sem h1 inclui páginas que têm h1 (calendários, BIDashboard, KioskPage). O plano cita 2 window.confirm, mas o PendingQueue já não usa e há outros 2 confirm() nativos. Diz que /operator está excluído do cabeçalho em MainLayout:224, mas já não está. Cita SecurityPage, que não existe (é SecurityDashboard). Sem a correção, quem executar as etapas parte de números errados.
  - Evidência: src/components/calendar/CalendarHeader.tsx:51 `<h1`; src/features/analytics/components/bi/BIHeader.tsx:20 `<h1`; src/pages/PendingQueue.tsx:361 AlertDialog; src/components/settings/TechniqueManagement.tsx:244 `confirm(msg)`; src/components/layout/MainLayout.tsx:224 sem '/operator'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:20,34,36 (Aviso de calibragem/Diagnóstico)
- **Ondas de execução (semanas 1-10 e contínuo)** — parcial
  - Falta: Nenhuma onda está concluída. Semana 1-2: a etapa 170 está pendente (QuickChat ascending:true) e a 111 também (QueryClient sem onError global). Semana 7-8: segue pendente a revisão das RPCs SECURITY DEFINER chamáveis por anon (etapa 89), que depende do dono. Semana 9-10: a etapa 119 segue pendente (3 confirm nativos) e a 124 também (977 text-[8-10px]). Contínuo: das 15 etapas 176-190, nenhuma está pronta. As semanas 3-6 (etapas 1-47) estão fora deste trecho e não foram verificadas aqui; cabem aos auditores desses trechos.
  - Evidência: src/components/chat/QuickChat.tsx:44; src/lib/queryConfig.ts:148-157 new QueryClient({ defaultOptions }) sem queryCache/mutationCache/onError; o snapshot lints.md tem 13 linhas rpc_anon_executable (ex.: has_permission, get_user_role, assign_packaging_task); src/pages/KanbanBoard.tsx:461 window.confi
  - Fontes: docs/plano-190-etapas-261122.md:1287-1294 (Ordem sugerida de execução)
- **Checklist de navegação no template de PR** — ausente
  - Falta: Adicionar ao template os itens: h1/PageHeader, aba/filtro na URL, erro/vazio, aria-label, alvo ≥44px, reduced-motion. A PR fica aberta para aprovação do dono, por tocar em .github/.
  - Evidência: .github/PULL_REQUEST_TEMPLATE.md:5-13: o checklist só tem commits/lint/tsc/test/migrations/secret; grep 'h1|PageHeader|aria-label|44px|reduced-motion' -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:755 (etapa 80) [DONO]
- **Documentar perfil de acessibilidade (docs/agentes/acessibilidade.md)** — ausente
  - Falta: Criar docs/agentes/acessibilidade.md (o que existe, o que está aberto, como verificar) e citá-lo no AGENTS.md em 'ler quando'.
  - Evidência: ls docs/agentes/ = arquitetura, banco, contexto, github-ci, graphify, mapa-repo, vercel-deploy (sem acessibilidade.md); grep 'acessibilidade' em AGENTS.md sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1031 etapa 114
- **Roteiro de teste com usuários reais (3 perfis)** — ausente
  - Falta: O dono não registrou decisão nem agenda das pessoas (coordenador, operador de tablet, gerente). Falta o relatório docs/relatorios/teste-usabilidade-<AAMM>.md com as 6 tarefas.
  - Evidência: ls docs/relatorios → No such file or directory
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1471 (etapa 168) [DONO]
- **docs/agentes/navegacao.md com as regras de navegação** — ausente
  - Falta: Criar docs/agentes/navegacao.md com as 15 regras e as referências arquivo:linha, e citá-lo no AGENTS.md. Vários hooks que ele deveria referenciar (useBackNavigation, routeHierarchy, useTabParam, useFilterParams, tabSync) ainda não existem.
  - Evidência: `ls docs/agentes/` mostra só arquitetura.md, banco.md, contexto.md, github-ci.md, graphify.md, mapa-repo.md e vercel-deploy.md. `ls docs/agentes/navegacao.md` responde No such file. O AGENTS.md não cita navegacao.md.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1731 (etapa 200)


---

# Parte B — Auditoria completa da rodada anterior (commit `a3d0c08`, 107 commits atrás da `main` de hoje)

Esta parte é o resultado de 8 relatórios de auditoria exaustiva, um por grupo de documentos, feitos sobre o commit `a3d0c08` (09h de 2026-11-20), cada achado com evidência própria. **Atenção**: o código avançou 107 commits desde então (lista de commits preservada fora do repositório, no scratchpad da sessão que fez esta auditoria); os quatro achados sistêmicos já corrigidos estão listados no Resumo executivo. Qualquer outro achado desta parte pode também já estar corrigido — foi para revalidar os 1.384 achados extraídos destes relatórios contra a `main` de hoje que o limite semanal de uso foi atingido (ver "O que não foi possível concluir"). Trate esta parte como **histórico verificado em a3d0c08**, não como o estado atual.

## B.1 — Plano mestre 10/10, Etapas 1–50 (Blocos A–E)

Repo `a3d0c08` (= main). Banco real: snapshot `origin/contexto` @ `2890315` (2026-11-20 01:42 UTC, `docs/contexto/supabase/*`). Somente leitura; nada rodado localmente (sem `node_modules`, sem `deno`) — gates locais são ⚠️, gates remotos lidos via `gh run list` (CI `ci.yml` em `main` @ `a3d0c08`: `success`).

## Contagem

**✅ 2 · 🟨 42 · ❌ 6 · ⚠️ 0 · N/A 0** (de 50). ✅: **21, 31**. ❌: 11, 20, 26, 41, 43, 50. Todas as demais 🟨.

## Tabela dos itens 🟨 / ❌ / ⚠️

| Etapa | Título | Status | O que falta exatamente | Evidência (arquivo:linha ou comando → saída) |
|---|---|---|---|---|
| 1 | Congelar e registrar a baseline | 🟨 | Sub 8–10: backlog rastreável em issues, owners e aprovação da janela não existem; só o próprio documento. Cabeçalho ainda diz "Bloco A em execução". | `docs/plano-mestre-10-10.md:4-5`; nenhuma referência a issue/owner no doc |
| 2 | `migrate-helper` como incidente | 🟨 | Sub 8–9 (rotação service-role/DB password, invalidar chave) ⚠️ só verificável no painel; post-mortem ainda marca "ações manuais pendentes". Repo limpo e remoto ausente ✅. | `docs/post-mortems/2026-09-10-migrate-helper.md:3,41-48`; `edge-functions.md` lista 34 funções, nenhuma `migrate-helper`; `deploy.yml:187-207` (delete idempotente); `grep migrate-helper index.html` → vazio |
| 3 | Encerrar superfície `exec_sql` | 🟨 | Sub 7: função **ainda existe** em produção (não removida). Sub 10: sem teste automatizado de RPC como anon/authenticated. Revogação e default privileges ✅ aplicados. | snapshot `functions.md:46` → `public.exec_sql(query text)` EXECUTE = `service_role` apenas; `migrations.md:223` (20260905120000 aplicada); `20260905120000_revoke_exec_sql_public_access.sql:26,37-39`; `docs/estado/exec-sql-acl.md` |
| 4 | Rotacionar e classificar segredos | 🟨 | Sub 5–8 (rotação Bitrix/Resend/Twilio, revisão GitHub/Supabase Secrets) ⚠️ não verificável; sub 10 (periodicidade documentada) não encontrada. Templates só com `VITE_*` ✅; TruffleHog com histórico completo ✅. | `.env.example`, `.env.production`, `.env.staging` (só `VITE_*`); `ci.yml:86-115` (`fetch-depth: 0`, TruffleHog sem `--only-verified`); `edge-functions.md` Secrets: sem RESEND/TWILIO/BITRIX listados no snapshot |
| 5 | Unificar ambientes Supabase | 🟨 | Sub 4: refs legados ainda em 2 migrations históricas (`xxroejpvloldkmqdydar`, `whnnzdreuwxczxelvqjh`) e ref de produção embutido em `vercel.json` (report-uri). Sub 9–10 (secrets por ambiente/teste isolado) ⚠️. Matriz, seed parametrizado, cron via GUC e validação de ref no deploy ✅. | `grep -o '[a-z]{20}.supabase.co'` → `vercel.json` (2×), `20260512110942…sql`, `20260508115941…sql`; `supabase/ENVIRONMENTS.md:40-48` (pendências abertas); `deploy.yml:130-134`; `seed-users.mjs:12` |
| 6 | Middleware comum de segurança Edge | 🟨 | Adoção parcial: `authenticate()` em 10/34 funções; envelopes `jsonOk/jsonError` usados em **0/34** `index.ts`; `checkRateLimit` em 8/34 e **fail-open**; `requireCronSecret` em 14. Helpers + testes existem ✅. | `grep -rl 'authenticate(' supabase/functions/*/index.ts` → 10; `grep -rl 'jsonOk(\|jsonError('` → 0; `_shared/rateLimit.ts:12-13` ("Fails OPEN"); `_shared/auth.ts:48-293` |
| 7 | MFA AAL2 a papéis elevados | 🟨 | Sub 4: só `create-operator`/`update-operator` exigem AAL2; `excel-export`, `pdf-generator`, `ml-predictions`, `send-email-report`, `approve-password-reset` dizem explicitamente "sem AAL2". Sub 8–9 (recuperação, break-glass) ❌ (`grep -ri break.glass src supabase` → vazio). Policies RESTRICTIVE em prod ✅; `ProtectedRoute` → `/mfa-enrollment` ✅. | `policies.md:305-307`; `create-operator/index.ts:41`, `update-operator/index.ts:39`; `excel-export/index.ts:35`, `pdf-generator/index.ts:36`, `ml-predictions/index.ts:29`, `approve-password-reset/index.ts:39`, `send-email-report/index.ts:42`; `ProtectedRoute.tsx:40-99` |
| 8 | Endurecer CORS e headers | 🟨 | Sub 7–8: CSP enforcing ainda com `script-src 'unsafe-eval'` e `style-src 'unsafe-inline'`. Checkpoint "scanner de headers passa": só existe guard de wildcard CORS, nenhum scanner de headers. Allowlist CORS sem `*` + CSP enforcing com report-uri + HSTS/frame-ancestors ✅. | `vercel.json` CSP (ambas as chaves); `index.html:26`; `_shared/cors.ts:20-45`; `ci.yml:116-131`; `grep -rli securityheaders scripts tests .github` → só `scripts/ai-context/gerar.mjs` (não é scanner) |
| 9 | Vulnerabilidades e supply chain | 🟨 | Sub 7 (SBOM) e 9 (license scan) ❌ — nenhuma referência em workflows/scripts. Allowlist do audit tem justificativa mas sem owner/expiração (checkpoint). Vitest 4, react-router v7, Deno `--frozen`, Actions por SHA, Dependabot, gate high/critical ✅. | `grep -rni 'sbom\|cyclonedx\|license' .github scripts package.json` → vazio; `scripts/audit-gate.mjs:12-25` (GHSA sem `expires`); `package.json` (`react-router-dom ^7.18.5`, `vitest ^4.1.12`); `.github/dependabot.yml`; `ci.yml` todos `uses:` com SHA |
| 10 | Certificar contenção P0 | 🟨 | Sub 5/8 (rotação) pendentes (ver 2/4); E2E é **advisory/quarentena** no Quality Gate; gates locais ⚠️ (sem `node_modules`/`deno` aqui). CI `main` verde ✅. | `ci.yml:538-547` (e2e advisory); `gh run list --workflow ci.yml --branch main` → `a3d0c08 success`; `ls node_modules \| wc -l` → 0; `which deno` → ausente |
| 11 | Tornar o banco reconstruível | ❌ | Nenhum `supabase db reset`/`supabase start` em workflow ou script; só `db push --dry-run`. Sem seeds validados no CI. | `grep -rni 'db reset\|supabase start' .github scripts package.json` → vazio; `deploy.yml:142,171` (push) |
| 12 | Reconciliar schema local e vivo | 🟨 | Drift report existe só sob `workflow_dispatch` (`migration-repair.yml`), não é gate nem agendado; sem migrations corretivas derivadas. Contagem repo = prod (246) ✅. | `migration-repair.yml:146-185` (`db dump`/`db diff`); `migrations.md` 246 linhas = `ls supabase/migrations \| wc -l` 246 |
| 13 | Versionar tabelas de geoblocking | 🟨 | Sub 10 (CRUD negativo) ❌: nenhum teste cita `geo_blocking`; função consumidora `validate-login-ip` é órfã (não ligada ao login). Tabelas, RLS, constraints e tipos ✅. | `tables.md` (`geo_blocking_logs/rules/settings` RLS sim); `policies.md:65-72`; `20261019140000_validation_hardening.sql:201-207`; `grep -rl geo_blocking src/**/*.test.* scripts` → vazio; `REGISTRY.md` validate-login-ip "órfã" |
| 14 | Governança de migrations | 🟨 | Sub 3 (template), 6 (timestamps duplicados), 7 (ordem), 8 (bloquear project refs) e 9 (snapshot) não têm lint/CI; só regra textual em `banco.md`. | `docs/agentes/banco.md:78-85`; `grep -rni migration scripts/audit/regras.json scripts/automation.config.json` → vazio; `ls supabase/migrations \| grep -v '^[0-9]{14}_'` → sem template |
| 15 | Regenerar e validar tipos Supabase | 🟨 | Sub 9–10: nenhum check de drift de `types.ts` no CI. Sub 4–5: 27 `as never` fora de testes mascaram drift (RPCs não tipadas). | `grep -rn 'as never' src --include=*.ts* \| grep -v test \| wc -l` → 27 (ex. `useTPMApprovalMutations.ts:61`, `useTPMLifecycleMutations.ts:228`); `contexto.yml:183` (types.ts não gerado ali) |
| 16 | Matriz RLS completa | 🟨 | Sub 9–10: sem decisão por célula/owner/justificativa/AAL. Existe matriz gerada tabela×operação a partir do banco real e inventário de policies permissivas. | `07-REGRAS-DE-NEGOCIO.md` seção B (l.110); `docs/estado/rls-inventario.md:1-25` |
| 17 | Testes RLS positivos e negativos | 🟨 | Sem pgTAP (`supabase/tests` inexistente); `rls-regression.mjs` cobre **1 tabela/1 operação** negativa (`technical_conversations` INSERT); sem SELECT/UPDATE/DELETE/autoelevação/AAL. | `scripts/rls-regression.mjs:1-12`; `ci.yml:468-518`; `ls supabase/tests` → inexistente |
| 18 | Endurecer funções SQL privilegiadas | 🟨 | Prod ainda com 5 lints ALTA `secdef_mutable_search_path` e 10 RPCs SECURITY DEFINER executáveis por `anon` (inclui `verify_audit_chain`, `snapshot_cron_health`, `rollup_cron_p95_daily`). | snapshot `lints.md:6-10, 85-94`; `migrations` `20260718200000_fix_search_path_all_functions.sql`, `20261109000001_fix_r3_3_revoke_public.sql` |
| 19 | Corrigir constraints e tipos | 🟨 | Sub 9–10: FKs de `tpm_execution_parts/supplies/alerts` e `tpm_parameter_alerts` → `maintenance_records` estão `NOT VALID` (não validadas = legado não conferido); sem ensaio de rollback. Sem float em dinheiro nem TEXT temporal em prod ✅. | `tables/public/tpm_execution_*.md` → `… REFERENCES maintenance_records(id) … NOT VALID \| validada: não`; `git grep 'double precision'` prod → só `threshold`, `metric_value` |
| 20 | Comprovar backup e restore | ❌ | PITR desligado; `backup_logs` com 0 linhas; nenhum drill; RUNBOOK admite ausência de restore testado e define RPO 24h (plano exige ≤1h). | `project-config.md:11,17` (`pitr_enabled: false`); `stats.md` `backup_logs 0`; `RUNBOOK.md:60-62,79`; `ls docs/operacoes/drills` → inexistente |
| 22 | Migrar `tpm_executions` com compatibilidade | 🟨 | Sub 8 (view de compatibilidade) ❌ — prod tem 0 views; FKs repontadas `NOT VALID`; `tpm_executions` segue viva com 3 policies e trigger de auditoria; sub 9–10 sem evidência. | `README.md` snapshot `views 0`; `tables/public/tpm_execution_parts.md` (FK NOT VALID); `lints.md` policies `tpm_executions`; `functions.md` `audit_tpm_execution_changes` |
| 23 | Tornar conclusão TPM atômica | 🟨 | Sub 3–5: RPC não valida checklist/fotos/assinatura (só `CASE WHEN … ELSE`), sub 10 sem envelope tipado (`void`), nenhum teste de gravação parcial. RPC existe, exige status não terminal e é chamada ✅. | `functions/public/complete_maintenance_record__d2762f2fe9095c6b.sql:14-32`; `useTPMLifecycleMutations.ts:228`; `grep -rl complete_maintenance_record src/**/*.test.*` → vazio |
| 24 | Aprovação TPM concorrente e idempotente | 🟨 | Sub 1 (versão esperada) ❌, sub 4 (papel/AAL dentro da RPC) ❌, sub 10 (teste de corrida) ❌. Guard `status='completed'` + exceção em dupla aprovação ✅. | `functions/public/approve_maintenance_record__5db177f44d48f661.sql:9-17`; `useTPMApprovalMutations.ts:61,163` |
| 25 | Centralizar state machine de jobs | 🟨 | Sub 2–4: nenhuma RPC/trigger de transição no banco (triggers de `jobs` são auditoria, overlap, cancel reason, rework depth); 20 arquivos em `src` escrevem `jobs.status` direto; ERP PATCH aceita qualquer status. | `triggers.md:24-34`; `functions.md` (sem `transition_job`); `src/features/jobs/services/jobStateMachine.ts` (só frontend); `_shared/contracts.ts:53-54` |
| 26 | Idempotência e concorrência geral | ❌ | Sem tabela de idempotência, sem header `Idempotency-Key` em nenhuma function, sem coluna `version`/optimistic locking. Única coluna: `tpm_notification_logs.idempotency_key`. | `grep -rli idempotency supabase/functions` → vazio; `git grep idempotency origin/contexto -- tables` → só `tpm_notification_logs.md:31`; `jobs.md`/`maintenance_records.md` sem `version` |
| 27 | Consolidar arquitetura offline | 🟨 | Sub 3–4: 7 arquivos ainda ouvem `navigator.onLine`/`online` por conta própria; sub 8 (criptografia local) e 9 (limpeza por usuário/logout) ❌. Fila única + dead-letter ✅. | `grep -rl 'navigator.onLine\|addEventListener("online"' src` → 7 arquivos; `src/lib/offline/offlineQueue.ts` sem `encrypt`/`logout`/`user`; `offlineQueue.ts:33` (`FAILED_ACTIONS`) |
| 28 | Corrigir pesagem de embalagem | 🟨 | Sub 2 (interface da balança) só declarada: `onScaleWeight` não tem implementação nem chamador; sub 4–6 (origem, device ID, calibração) ausentes do schema. Sem fallback aleatório ✅. | `PackagingRegisterForm.tsx:15,74-81`; `grep -rn onScaleWeight src \| grep -v Form` → vazio; `packaging.schema.ts:39,51` (só `total_weight_kg`) |
| 29 | Centralizar preços e métricas | 🟨 | Sub 3–5 (tabela de custos versionada/vigência/aprovação) ❌; fallback literal `2.5` ainda no código. `business_config.price_per_piece` consumido ✅. | `useKPIs.ts:170` (`getConfig('price_per_piece', 2.5)`); `20261001143300_seed_price_per_piece.sql`; `tables.md` `business_config` |
| 30 | Corrigir audit trail e retenção | 🟨 | Sub 2–3: encadeamento sem lock (`ORDER BY … LIMIT 1`), bifurcação possível sob concorrência; sub 4: sem coluna `request_id`; sub 6: `audit_log` fora de `purge_old_logs`; `verify_audit_chain` executável por anon. Imutabilidade + verificador ✅. | `functions/public/process_audit_log_hashing__…sql:12-15`; `tables/public/audit_log.md` (colunas 1-13); `functions/public/purge_old_logs__…sql:10-54`; `lints.md:93-94` |
| 32 | Padronizar dependências Deno | 🟨 | Sub 2–3/10: specifiers `npm:@supabase/supabase-js` e `npm:zod` sem versão (lock resolve `^2.119.0`/`^4.6.7` — major aberta); 16 funções importam `deno.land/std@0.224.0/http/server.ts` direto em vez do import map. `--frozen` no CI ✅. | `supabase/functions/import_map.json`; `deno.lock` → `"npm:@supabase/supabase-js@^2.119.0"`, `"npm:zod@^4.6.7"`; `grep -rh 'from "npm:\|https://' supabase/functions` → 24/16/5 |
| 33 | Contratos compartilhados reais | 🟨 | Sub 4: `.strict()` só em `ERPJobPatchSchema`; sub 8 (JSON Schema) ❌; sub 10: OpenAPI existe sem drift check no CI. Testes importam `_shared/contracts.ts` ✅. | `_shared/contracts.ts:61` (único strict); `src/test/webhookSimulation.test.ts:10`, `erpApiContracts.test.ts:9-14`; `grep -rli openapi scripts .github` → vazio; `docs/operacoes/openapi-edge-functions.yaml` |
| 34 | Registro operacional de functions | 🟨 | Sub 2, 5, 7–10: sem owner, AAL, timeout, idempotência, SLO nem validação automática (nenhum script/workflow lê o REGISTRY). | `supabase/functions/REGISTRY.md:27-30` (colunas Gatilho/Versionado/Validação); `grep -rl REGISTRY scripts .github package.json` → vazio |
| 35 | Conectar e monitorar crons | 🟨 | Sub 2: só 3 crons versionados; **10 funções declaradas "pg_cron (painel)" não têm job em produção** (`backup-scheduler`, `metrics-collector`, `cron-cleanup`, `cleanup-security-logs`, `security-alert`, `send-email-report`, `tpm-notifications`, `daily-maintenance-summary`, `calculate-rankings`, `calculate-inventory-intelligence`) → nunca rodam; sub 8 (dead-letter) ❌. Heartbeat/alerta de silêncio ✅. | snapshot `cron.md` (7 jobs: 3 `net.http_post` = cron-alert-email, health-monitor, auto-promote-jobs); `REGISTRY.md:31-62`; `cron-alert-email/index.ts:51-53` (stale) |
| 36 | Tornar health/status confiáveis | 🟨 | Sub 1–2: um único endpoint, sem `/live` vs `/ready`; sub 9–10 (monitor externo/SLO) ⚠️ — `verify_jwt=true` exige token. DB/storage/auth com timeout, histórico e `/status` ✅. | `health-check/index.ts:40-85` (sem `pathname`); `config.toml:74-75`; `AppRoutes.tsx:266`; `tables.md` `edge_health_history` |
| 37 | Restringir `external-db-bridge` | 🟨 | Sub 1: nenhum consumidor real (órfã); sub 5: só `requireRole(admin,manager)`, sem AAL2. Allowlists, `match` obrigatório, telemetria e teste ✅. | `external-db-bridge/index.ts:100-124,205,225-230`; `index.test.ts`; `grep -rl external-db-bridge src` → vazio; `REGISTRY.md` "órfã" |
| 38 | Completar e versionar ERP API | 🟨 | **Tabela `erp_api_keys` não existe em produção** → autenticação por `x-api-key` falha sempre; sub 1 (`/v1`) ❌; sub 6 (idempotência), 3/7 (rotação/escopos), 10 (sandbox) ❌. Hash SHA-256, paginação e contract tests ✅. | `erp-api/index.ts:47-62,91-95,163-173`; `grep -c erp_api_keys tables.md` → 0; `grep -c erp_api_keys types.ts` → 0 |
| 39 | Consolidar integração Bitrix24 | 🟨 | Sub 3 (refresh single-flight) ❌; sub 5: webhook valida shared secret (`?token=`/header), não assinatura; sub 7–8 (anti-loop, rate limit) ❌; sub 9–10 sem evidência. OAuth + state HMAC + tokens em tabela ✅. | `bitrix24-sync/index.ts:15-17,34-66,98,172-206`; `tables.md` `bitrix24_oauth_tokens/states/sync_history` |
| 40 | Fechar endpoints de login | 🟨 | Sub 1–2: IP = primeiro valor de `x-forwarded-for` sem trusted proxies (spoofável); sub 4: lockout por `upsert` + `update` (não atômico); sub 6: geoblocking/`validate-login-ip`/`rate-limit-check` não ligados ao login. Anti-enumeração, RLS `false` em `login_lockouts`, rate limit ✅. | `check-login-lockout/index.ts:14-16,130-148,233-318`; `authService.ts:48,64` (só `check-login-lockout`); `policies.md:90`; `REGISTRY.md` órfãs |
| 41 | Criar outbox unificado | ❌ | Nenhuma `notification_outbox`; só fila específica `tpm_notification_queue`. | `grep -rli outbox src supabase` → vazio; `tables.md` |
| 42 | Conectar Resend | 🟨 | Sub 1–2: remetente em domínio sandbox `notifications@resend.dev`; sub 3: sem client central (6 funções chamam `api.resend.com` direto); sub 7–9 (bounces/complaints/delivery) ❌. `htmlEscape` em 5 funções ✅. | `tpm-notifications/index.ts:76-84`; `grep -rl resend.com supabase/functions` → 6; `grep -rli bounce supabase/functions` → vazio |
| 43 | Implementar Twilio SMS/WhatsApp | ❌ | Zero referências a Twilio; `tpm-notifications` lança erro para canal `whatsapp`; UI/tabela expõem `whatsapp_enabled`/`whatsapp_number` (canal declarado sem envio). | `grep -rli twilio src supabase` → vazio; `tpm-notifications/index.ts:91-95`; `user_notification_settings.md` col 5-6; `useNotificationSettings.ts:11-12` |
| 44 | Corrigir Web Push | 🟨 | Sub 2–3/10: chave pública VAPID **hardcoded e divergente** em dois hooks do frontend; sem rotação; sub 9 (browser real) ⚠️. aes128gcm, SSRF guard, remoção só 404/410 ✅. | `useWebPushNotifications.ts:15` vs `usePushSubscription.ts:21` (chaves diferentes); `_shared/webpushEncrypt.ts`; `send-push-notification/index.ts:39,112-134` |
| 45 | Notificações TPM reais | 🟨 | Sub 7–8 (WhatsApp/SMS/push) ❌ (lançam erro); sub 4 throttling é comentário placeholder. `sent` só após envio real ✅; e-mail ✅. | `tpm-notifications/index.ts:51` ("Lógica de severidade e throttling aqui..."), `:91-104` |
| 46 | Consolidar preferências | 🟨 | Sub 6–8: sem timezone, horário silencioso nem frequência na tabela; sub 9 (preview) ❌. Tabela única ✅. | `tables/public/user_notification_settings.md` colunas 1-11 |
| 47 | Conectar exports e image optimizer | 🟨 | Sub 1: `excel-export` órfã (frontend usa `src/lib/excelExport.ts`); sub 3: `image-optimizer` é stub 501; sub 9 (URLs assinadas) ❌. `pdf-generator` ligado com `requireRole`; CSV anti-injection e limite 20k ✅. | `REGISTRY.md` excel-export/image-optimizer; `image-optimizer/index.ts:4,20`; `excel-export/index.ts:47,89,122`; `pdf-generator/index.ts:48`; `ExecutionDetailsModal.tsx` |
| 48 | Conectar ML e assistente | 🟨 | Sub 2–5: `model_version` fixo `"v1.0-lovable-ai"`, confiança fabricada por fallback `|| 50`; sub 3/9–10 (dataset, avaliação, qualidade) ❌; sub 7–8 (PII/prompt injection) sem evidência. Compila no CI e exige papel ✅. | `ml-predictions/index.ts:208,243,247`; `technical-assistant/index.ts:423,499,519` |
| 49 | Resiliência a integrações | 🟨 | Sub 4–5: `circuitBreaker.ts`/`retryWithBackoff.ts` existem sem nenhum consumidor; sub 6 (Retry-After) ❌; sub 7: `edgeFunctionFetch` não envia `x-request-id`. Timeouts `AbortSignal.timeout` em 8 funções ✅. | `grep -rl 'circuitBreaker\|retryWithBackoff' src \| grep -v lib/` → vazio; `src/lib/edgeFunctionFetch.ts:17-24`; `grep -rn AbortSignal.timeout supabase/functions` → 11 ocorrências |
| 50 | Certificar conexão das funções | ❌ | 5 órfãs reconhecidas (`excel-export`, `external-db-bridge`, `rate-limit-check`, `validate-login-ip`, `image-optimizer`) + 10 funções sem cron em produção (ver Etapa 35); sem owner por function. | `REGISTRY.md:50-62,101-109`; snapshot `cron.md` |

Etapas ✅: **21** (modelo canônico `maintenance_records`: FKs de prod apontam para ela, RPCs operam sobre ela, frontend grava `record.id` — `tpm_execution_*.md`, `TPMParameterAlerts.tsx:39`) e **31** (`ci.yml:203-220` `deno check --frozen` + testes `_shared`, run `main` `success`).

### Registro de execução — Bloco A (linhas 8–41)

| Linha do doc | Veredito atual |
|---|---|
| 1 ✅ Executada | 🟨 — ver Etapa 1 |
| 2 🟨 Contida | 🟨 — confirmado; remoto sem `migrate-helper`; rotação segue pendente no post-mortem |
| 3 🟨 Migration corrigida | 🟨 — migration aplicada em prod (`migrations.md:223`); função não removida |
| 4 🟨 Parcial | 🟨 — confirmado |
| 5 🟨 Parcial | 🟨 — ref canônico decidido (`ENVIRONMENTS.md:40`), pendências 41-48 abertas |
| 6 🟨 "apenas create-operator adota" | 🟨 — desatualizado: `authenticate()` em 10 funções, mas envelopes 0/34 |
| 7 🟨 "migration ainda não aplicada" | 🟨 — desatualizado: aplicada (`migrations.md:224`, `policies.md:305-307`) |
| 8 🟨 "CSP Report-Only" | 🟨 — desatualizado: CSP já enforcing; faltam `unsafe-*` e scanner |
| 9 🟨 "falta pin por SHA" | 🟨 — desatualizado: SHA ✅; faltam SBOM/licenças/expiração |
| 10 🟨 Gates locais verdes | 🟨 — CI remoto verde; E2E advisory; rotação pendente |

### Top 10 ações (linha ~160)

1 🟨 (rotação ⚠️) · 2 🟨 (exec_sql existe, só service_role) · 3 ✅ (Deno gate) · 4 🟨 (ref único, drift manual) · 5 🟨 (RLS 1 teste; AAL2 só user_roles + 2 functions) · 6 🟨 (RPCs atômicas sem validações/versão) · 7 🟨 (`deploy.yml` tem gates próprios — sem lint/typecheck; Vercel só via branch protection) · 8 🟨 (telemetria aleatória em `TechnicalTelemetryPanel.tsx:14-33`, `AutonomousEventLog.tsx:41`) · 9 🟨 (E2E em quarentena, contratos parciais) · 10 🟨 (budgets de bundle no CI; SLO/monitor externo ausentes).

## Alegações do documento que não resistiram

- **"Etapa 1 — ✅ Executada"**: não há backlog em issues nem owners; só o documento.
- **Recertificação 2026-09-24: "`npm ci` continua quebrado"** — obsoleto: todos os jobs de `ci.yml` rodam `npm ci --legacy-peer-deps` e o run de `main` @ `a3d0c08` está `success`.
- **Recertificação: "Deno check NAO_VERIFICADO"** — hoje é gate obrigatório (`ci.yml:203-220`), verde.
- **Registro Etapa 6: "Apenas `create-operator` o adota"** — 10 funções usam `authenticate()`; porém a alegação implícita de "envelopes padronizados" não se sustenta: `jsonOk/jsonError` não são usados por nenhuma function.
- **Registro Etapa 7: "migration ainda não aplicada no banco canônico"** — já aplicada (`20260910120000` em `migrations.md:224`); porém o checkpoint "AAL1 elevada recebe 403 nas funções" só vale para 2 de 34 functions.
- **Registro Etapa 8: "CSP Report-Only"** — já enforcing, mas mantém `unsafe-eval`/`unsafe-inline`, que a própria etapa prometia remover.
- **Registro Etapa 9: "falta pin por SHA"** — feito; o que falta (SBOM, license scan, expiração de exceções) não é citado.
- **`supabase/functions/REGISTRY.md`: 10 funções "pg_cron (painel — não versionado)"** — o banco real tem apenas 7 crons e nenhum aciona essas funções; são órfãs de fato, não "agendadas no painel".
- **`ENVIRONMENTS.md` / plano Etapa 5: "URLs de cron parametrizadas"** — sim para `auto-promote-jobs-fallback`, mas o ref de produção permanece embutido em `vercel.json` (report-uri) e refs legados em 2 migrations.
- **Plano Etapa 38 pressupõe API keys funcionais** — `erp-api` consulta `erp_api_keys`, tabela inexistente em produção (dropada; `types.ts` também não a tem): o caminho `x-api-key` está quebrado.

## B.2 — Plano mestre 10/10, Etapas 51–100 e critérios finais

Base: `/home/user/Fast_Gravacoes_V2` @ `a3d0c08` (= main). Snapshot de produção: `origin/contexto:docs/contexto/supabase/*` (131 tabelas, 309 policies, 34 edge functions, 7 crons, PITR não).
Limitação do ambiente: sem `node_modules` (sem `npm install` permitido) → `tsc`, `eslint` e `vitest` não rodam localmente (`scratchpad/tsc-app.log`, `eslint.log`, `vitest.log`: ERR_MODULE_NOT_FOUND). Gates foram verificados pela configuração do CI, não por execução.

## Contagem

**✅ 3 · 🟨 36 · ❌ 11 · ⚠️ 0 · N/A 0** (50 etapas)
✅: 53, 55, 86
❌: 58, 59, 61, 65, 78, 80, 83, 88, 90, 93, 100

## Tabela — itens 🟨, ❌ e ⚠️

| Etapa | Título | Status | O que falta exatamente | Evidência |
|---|---|---|---|---|
| 51 | Formalizar arquitetura modular | 🟨 | (10) lint de boundaries inexistente — nenhum `no-restricted-imports`/`import/no-restricted-paths`/plugin boundaries; (9) nenhum ADR de arquitetura (ADRs 0001–0005 são Supabase, CSP, fetchAllRows, i18n); (5)(6) contratos/eventos não definidos. Existe só descrição em `docs/agentes/arquitetura.md`. | `eslint.config.js` (grep `restricted` → 0); `ls docs/adr` |
| 52 | Quebrar ciclos de barrels | 🟨 | (9) nenhum bloqueio automático de ciclos novos (sem madge/dpdm no CI; `graphify-baseline.json` mede só `unresolved_relations`/`parallel_relation_groups`, modo report não bloqueante); (8) contagem de SCC não medida. Feito: nenhuma feature importa o próprio barrel. | `grep -rl "from '@/features/<f>'" src/features/<f>` → 0 em todas as 9 features; `graphify-baseline.json:3-7` |
| 54 | Remover ciclo páginas/prefetch | 🟨 | (1)(3)(6)(7) não há route registry: `prefetch.ts` duplica à mão 21 paths (de ~60 rotas); route IDs não tipados; permissões/skeletons ficam inline em `AppRoutes.tsx`. Ciclo estático não existe só porque `prefetch.ts` usa `import()` dinâmico. | `src/lib/prefetch.ts:5-25`; `src/routes/AppRoutes.tsx:24-71,188-273`; `src/components/layout/AppSidebar.tsx:19` |
| 56 | Reduzir providers globais | 🟨 | (1)(9) nenhuma medição de renders registrada; (5) Zustand não é usado em lugar nenhum (dependência instalada, 0 arquivos); (6) providers de feature (`EfficiencyNotificationProvider`, `RealtimeNotificationsProvider`, `CelebrationProvider`, watchers) continuam estáticos na árvore global (21 providers). Feito: `OfflineProvider` removido, `ProviderComposer`, `DialogHistoryGuard` lazy. | `src/providers/AppProviders.tsx:72-94,120-127`; `grep -rl "from 'zustand'" src` → 0 |
| 57 | Ownership de estado | 🟨 | (6) "UI global ao Zustand" não feito (0 usos); (9) estratégia de invalidação não documentada (só comentário em `queryConfig.ts`); (10) sem teste de concorrência. Feito: `QUERY_KEYS` centralizado, React Query para server state. | `src/lib/queryConfig.ts:16-21`; `docs/agentes/arquitetura.md:81` ("Zustand where used" — falso) |
| 58 | Decompor páginas gigantes | ❌ | Checkpoint (<300 linhas) falha nas 15 maiores: AdminTelemetriaPage 589, OEEDashboard 580, KanbanBoard 576, Index 541, PendingQueue 514, NewJobPage 513, ShiftHandoverPage 500, WeeklyCalendar 484, TraceabilityPage 477, LogisticsPage 431… Complexidade não é medida (nenhum script/regra `complexity`). | `wc -l src/pages/*.tsx \| sort -rn`; `grep -rl complexity scripts eslint.config.js .github` → 0 |
| 59 | Decompor componentes/hooks gigantes | ❌ | Checkpoint falha: `useOfflineSync.ts` 662 linhas concentra efeitos, IO (IndexedDB/Supabase/SW) e regra de conflito; `ui/sidebar.tsx` 638; `useOEE.ts` 539; `MaintenanceExecutionModal.tsx` 499 (UI + upload + regra). | `find src/hooks src/components src/features -name "*.ts*" \| xargs wc -l \| sort -rn` |
| 60 | Ratchets de manutenção | 🟨 | (1)(2) sem baseline de linhas/complexidade; (3) ciclos não rastreados; (9) `graphify-baseline` é "deliberadamente não bloqueante"; (10) sem dashboard. Regra "novo arquivo ≤200 linhas / complexidade ≤15" não existe. Feito: ratchet de `any` (baseline 2, CI), budgets de bundle, `scripts/audit/regras.json`. | `.any-baseline.json`; `graphify-baseline.json:7`; `scripts/maintenance/lib.mjs:720` (limite 400 linhas é para PRs do autofix, não para arquivos) |
| 61 | Registro único de rotas | ❌ | Nenhum registry: paths literais em `AppRoutes.tsx` (49 `<Route path=…>`), `prefetch.ts`, hrefs da sidebar e 55 `to="/…"`/`navigate('/…')` espalhados; nenhum teste gerado. | `src/routes/AppRoutes.tsx:188-273`; `grep -rn "to=\"/\|navigate('/" src \| wc -l` → 55 |
| 62 | Corrigir links/rotas inválidas | 🟨 | Link para 404 ainda existe: `navigate('/jobs/new')` — rota registrada é `/new-job`. Sem crawler automatizado de links internos. Feito: os 8 links citados no plano resolvem (aliases `/abc`, `/operators/productivity`, `/admin/telemetria`, `/audit`, `/track`). | `src/components/kanban/KanbanFiltersBar.tsx:149`; crawler ad hoc (node) → só `/jobs/new` órfão |
| 63 | Unificar RBAC rota × operação | 🟨 | (9) sem teste de matriz UI × Edge × RLS (só `admin_bypass.test.ts`); só 10/34 functions usam `authenticate()`; `requireAal2` definido mas usado por 0 functions. Feito: `ROLE_PERMISSIONS` central, `allowedRoles` por rota, `admin:all`. | `src/features/auth/hooks/useRBAC.tsx:6-34`; `grep -rl "authenticate(" supabase/functions/*/index.ts \| wc -l` → 10; `grep -rl requireAal2 supabase/functions --include=*.ts \| grep -v _shared` → 0 |
| 64 | Isolar simulações | 🟨 | (1)(2) sem `RuntimeMode`/`DataProvenance`; (4)(5) geradores ainda em páginas de produção: `VirtualSensorPanel` (Math.random) montado em `TPMDashboard.tsx:329`; `FactoryFloorMap` (load/temp/efficiency aleatórios) em `/digital-twin`; `TechnicalTelemetryPanel` (temp/pressure aleatórios) em `/assistant`; (9) nada impede em prod. Feito: rota `/simulation`, badge "Telemetria (Simulação)" no VirtualSensorPanel. | `src/features/maintenance/components/VirtualSensorPanel.tsx:33-40,70`; `src/components/digital-twin/FactoryFloorMap.tsx:91-93`; `src/components/technical-assistant/TechnicalTelemetryPanel.tsx:14-17` |
| 65 | Corrigir painéis de telemetria/IA | ❌ | `HyperInsights` (OEEDashboard) e `AIWorkforceAdvisor` (OperatorProductivityPage) exibem arrays hardcoded como insights de IA ("operador Ricardo Silva…"); uptime literal `'99.9'` em `AuthPage.tsx:206`; telemetria aleatória (ver 64). Nenhum painel mostra fonte/timestamp/proveniência. | `src/features/analytics/components/oee/HyperInsights.tsx:7-33`; `src/components/operators/AIWorkforceAdvisor.tsx:7-23`; `src/pages/AuthPage.tsx:206` |
| 66 | Validação compartilhada | 🟨 | (4) contrato não é reutilizado: nenhum código de produção em `src/` importa `_shared/contracts.ts`/`validation.ts` (só testes); só 4 functions usam zod. Feito: zod em 20 arquivos front, `_shared/validation.ts` nas functions. | `grep -rn "_shared/contracts" src --include=*.ts* \| grep -v test` → 0; `grep -rl zod supabase/functions \| grep -v test \| wc -l` → 4 |
| 67 | Endurecer uploads | 🟨 | Magic bytes só em 2 dos 5 fluxos de upload (`MaintenanceExecutionModal`, `useDocuments` ×2 não validam); nome via `Math.random()` (não UUID) em 5 fluxos; `getPublicUrl` em 5 pontos (objetos públicos); sem malware scan; signed URL só em `packagingService` (30 dias). Buckets não aparecem no snapshot (0) → privacidade dos buckets ⚠️. | `src/lib/file-validation.ts:1-15`; `grep -rn getPublicUrl src` → 5; `src/features/maintenance/components/MaintenanceExecutionModal.tsx:270,296`; `src/features/packaging/services/packagingService.ts:206` |
| 68 | Completar i18n | 🟨 | es-ES: 59 chaves faltando vs pt-BR (390 chaves no total); 12/58 páginas sem `t()`; sem lint i18n. **ADR 0004** decide que en/es são stubs — paridade foi deliberadamente abandonada, mas o checkpoint "100% strings via i18n" não vale nem para pt-BR. | script node (flatten) → `es-ES faltam 59`; `docs/adr/0004-i18n-ptbr.md`; `grep -rl "t(" src/pages \| wc -l` → 46/58 |
| 69 | Acessibilidade | 🟨 | Gate WCAG só em 4 rotas (`/`, `/operator`, `/kpis`, `/oee`) e o job `e2e` é advisory no Quality Gate (não bloqueia); sem testes de reduced-motion, contraste, leitor de tela. Feito: axe autenticado (serious/critical falham), jsx-a11y com `--max-warnings 0` no CI (warnings viram bloqueio). | `tests/e2e/accessibility.spec.ts:5-38`; `.github/workflows/ci.yml:61,548-553` |
| 70 | Loading/erro/vazio | 🟨 | (6) nenhum request ID no `error-boundary.tsx`; (9)(10) e2e cobre só erro de login + 404 (`error-states.spec` 3 testes) e 1 cenário offline; estados por tela crítica não testados. Feito: skeleton por rota, `SkeletonLibrary`, `empty-state`, `ErrorBoundary`. | `grep -n requestId src/components/ui/error-boundary.tsx` → 0; `tests/e2e/error-states.spec.ts:9,17,34` |
| 71 | Budgets de bundle | 🟨 | (2) entry `/` com budget **800 KB** gzip (plano: ≤250); (3) sem budget de CSS; (9) sem fluxo de exceção aprovada. Feito: `bundle-budget.json`, `bundle:report` falha o CI, `bundle-diff` por PR. | `bundle-budget.json:29-35`; `scripts/bundle-report.mjs:8`; `ci.yml:297-357` |
| 72 | Isolar Mermaid | 🟨 | (10) `'unsafe-eval'` continua no CSP (vercel.json e index.html); (4)(5)(8) sem SSR/worker/cache. Feito: `import('mermaid')` sob demanda, `securityLevel: 'strict'`, chunk `lib-mermaid` assíncrono, sem preload. | `vercel.json` CSP `script-src 'self' 'unsafe-eval'`; `index.html:26`; `src/components/technical-assistant/TechnicalArtifacts.tsx:13-21` |
| 73 | Isolar bibliotecas pesadas | 🟨 | `DashboardExport.tsx` importa `html2canvas` e `jspdf` estaticamente e é importado estaticamente por `Index.tsx` (rota `/`) → lib-pdf + lib-html2canvas entram no dashboard inicial; `qrcode.react` estático em 7 componentes; `exceljs` estático em `lib/excel.ts` (só em rotas lazy — ok). | `src/components/dashboard/DashboardExport.tsx:4-5`; `src/pages/Index.tsx:45`; `vite.config.ts:94-100` |
| 74 | Otimizar bootstrap | 🟨 | (2)(7) watchers `InAppNotificationWatcher`/`SmartAlertsWatcher`/`BIAlertsWatcher` e `CelebrationProvider` montados estaticamente no bootstrap; (6) `saveData` é lido mas não altera prefetch; checkpoint LCP/INP/CLS depende de staging real (⚠️). Feito: web-vitals → Sentry, `DialogHistoryGuard` lazy. | `src/providers/AppProviders.tsx:124-127`; `src/hooks/useNetworkStatus.tsx:77`; `src/main.tsx:31-34` |
| 75 | Paginação e N+1 | 🟨 | (5) 123 ocorrências de `select('*')`; (7) nenhuma view; (8)(9) sem teste com dataset grande/planos; (10) nada bloqueia query sem limite (sem lint). Feito: `fetchAllRows` + ADR 0003, 68 `.range/.limit`. | `grep -rn "select('\*')" src \| wc -l` → 123; `docs/adr/0003-fetchallrows-paginacao.md` |
| 76 | React Query e Realtime | 🟨 | 8 arquivos ainda abrem `supabase.channel()` fora do registry (`QuickChat`, `ActivityFeedWidget`, `useQuickFavorites`, `WebSocketContext`, `NotificationsPage`, `AdminTelemetriaPage`, `ShiftHandoverPage`, `useRealtimeConnection`); (9) sem instrumentação de hit rate; (10) sem teste de eventos concorrentes. Feito: `realtimeChannel.ts` com refcount (25 consumidores), `refetchOnWindowFocus:false`, staleTime por tipo. | `src/lib/realtimeChannel.ts:26`; `grep -rl "\.channel(" src \| grep -v realtimeChannel` |
| 77 | Imagens, ícones e fontes | 🟨 | (7)(8) Google Fonts externo (Inter 7 pesos + JetBrains Mono + Outfit variável), não self-hosted; (4)(5)(6) sem WebP/AVIF além de `logo.webp`, sem `width/height`/sizes auditados. Feito: 8 PNGs em `/pwa-icons` nas dimensões do manifest, cache immutable em `/assets`. | `index.html:74-76`; `public/manifest.json`; `ls public/pwa-icons`; `vercel.json` headers |
| 78 | Migrar PWA para Workbox | ❌ | `vite-plugin-pwa`/Workbox ausentes; `public/sw.js` manual: cache-first para **todo** GET same-origin (inclui `/manifest.json` não hashado), `skipWaiting()` imediato sem update prompt, um único `CACHE_NAME`, sem rollback. Ok: navegação network-first com `offline.html`, cross-origin (APIs) ignorado. | `package.json` (sem vite-plugin-pwa); `public/sw.js:1-19,44-73`; `src/main.tsx:69-71` |
| 79 | Sync offline ponta a ponta | 🟨 | Sem testes para: quota cheia (só `getStorageInfo`), troca de usuário/vazamento entre usuários (nenhum `userId` em `offlineQueue.ts`), atualização de SW; e2e offline tem 1 teste. Feito: fila, replay, retries, conflito detectado, dead-letter, QR idempotente (unit). | `src/hooks/useOfflineSync.test.ts:55-198`; `src/lib/offlineStorage.test.ts:252-538`; `tests/e2e/offline.spec.ts:5`; `grep -n userId src/lib/offline/offlineQueue.ts` → 0 |
| 80 | Performance e carga | ❌ | Nenhum k6/Lighthouse/lhci no repo ou CI; `loadStress.test.ts` é microbenchmark in-process (rateLimiter, circuitBreaker, sanitize), não carga de API/cron/Realtime; P50/P95 não registrados. | `grep -rl "k6\|lighthouse" .github scripts package.json` → 0; `src/test/loadStress.test.ts:33-124` |
| 81 | Pirâmide e fixtures | 🟨 | (1)-(6) pirâmide não documentada; (7) sem factories; (8) seeds só `seed.sql`/`seed-users.mjs` (conta E2E viva, não determinística por run). Feito: `tests/e2e/README.md`, contas por papel (`E2E_OPERATOR_*`). | `tests/e2e/README.md:1-12`; `supabase/seed.sql`; `grep -rl factory src/test tests` → 0 |
| 82 | Cobrir jobs e produção | 🟨 | 85% de branches não comprovado (threshold global de branches = 26%); sem testes de RBAC/offline específicos de jobs; cache (7) não testado. Feito: `jobStateMachine`, `scheduling`, `useSchedulingConflicts`, `oeeCalculations`, `useJobs.realtime`, `useMachines.realtime`, `useOperatorProductivity`. | lista `find src -name "*.test.ts*"`; `vitest.config.ts` thresholds |
| 83 | Cobrir manutenção e embalagem | ❌ | Zero testes unitários em `src/features/maintenance` e `src/features/packaging`; e2e: `maintenance.spec` = 2 smoke (carrega dashboard, aba alertas), `packaging.spec` = só roteamento/auth. Nenhum teste de início/conclusão/aprovação TPM, foto, assinatura, pesagem, rollback. | `find src/features/maintenance src/features/packaging -name "*.test.*"` → 0; `tests/e2e/maintenance.spec.ts:9,25`; `tests/e2e/packaging.spec.ts:15-107` |
| 84 | Estoque, logística, rastreabilidade | 🟨 | Sem teste de estoque negativo, concorrência, reserva ou auditoria de movimento; tracking público/QR só via e2e indireto. Feito: `useInventory`, `useLogistics`, `useTraceability`, `traceabilityService` tests. | `src/features/inventory/hooks/useInventory.test.ts:125-198`; `grep -rn negativ src/features/inventory/**/*.test.ts` → 0 |
| 85 | Auth, MFA e RBAC | 🟨 | Sem testes de lockout, refresh concorrente, recuperação, AAL step-up, papel nulo, cache entre usuários; `requireAal2` sem teste de uso (0 callers). Feito: `AuthProvider.test` (login/logout), `useMFA.test` (enrollment), `authFlow.test`, `admin_bypass.test`, `auth.spec` e2e (10 asserções de URL). | `src/features/auth/hooks/useMFA.test.tsx:32-70`; `grep -rl lockout src --include=*.test.*` → 0 |
| 87 | Integrar testes Deno e DB | 🟨 | CI roda só `_shared/*.test.ts` (7 arquivos); `external-db-bridge/index.test.ts` e `webhook-handler/index.test.ts` **não rodam** no CI; sem pgTAP; "DB" = `rls-regression.mjs` contra produção viva (fail-closed sem secrets). Feito: `deno check --frozen` em todas as functions, lockfile congelado. | `ci.yml:203-220`; `find supabase/functions -name "*.test.ts" -not -path "*/_shared/*"` → 2 |
| 88 | Ambiente E2E determinístico | ❌ | Sem Supabase E2E dedicado: suíte loga em instância viva com conta MFA/TOTP; sem isolamento por run nem reset; terceiros reais não desabilitados; por isso `e2e` está "em quarentena" (advisory). | `tests/e2e/README.md:3-9`; `ci.yml:548-553` (comentário "nunca ficou verde de forma estável") |
| 89 | Reparar suíte Playwright | 🟨 | (1) sem registry; (3) skip condicional silencioso em `jobs.spec.ts:64`; (10) CI roda só `--project=chromium` (mobile-chrome existe no config mas só local); `admin.spec`/`dashboard.spec` sem asserção de URL. Feito: `login()` + TOTP, `expectContentOrDenied`, snapshots versionados. | `tests/e2e/jobs.spec.ts:64`; `ci.yml:91`; `playwright.config.ts` projects |
| 90 | Cobertura e estabilidade | ❌ | Thresholds em 34/27/26/32 (lines/functions/branches/statements) vs meta 70/80; sem mutation testing (nenhum stryker); sem detecção de flaky (CI usa `retries: 2`, que mascara). | `vitest.config.ts` coverage.thresholds; `playwright.config.ts` retries; `grep -rli stryker package.json scripts` → 0 |
| 91 | Unificar quality gates | 🟨 | `e2e` é advisory dentro do `Quality Gate ✅` (falha não bloqueia) → gate não "representa honestamente" E2E; RLS depende de secrets (fail-closed, ok). Feito: lint `--max-warnings 0`, tsc app+node, any-ratchet, audit-gate, TruffleHog, CORS guard, unit+coverage, deno check/test, simulation, build+budgets, summary. | `ci.yml:30-77,517-560` |
| 92 | Frontend oficial na Vercel | 🟨 | (8) `<link rel="canonical">` ainda aponta para `id-preview--….lovable.app`; (6)(7)(9)(10) preview por PR, domínio, cache e rollback são configuração de painel — não verificáveis no repo (⚠️). Feito: `vercel.json` com rewrite SPA, headers de segurança, CSP, cache immutable. | `index.html:53`; `vercel.json` |
| 93 | Deploy Supabase para staging | ❌ | Nenhum workflow/job de staging (`grep staging .github/workflows` → 0); `deploy.yml` só valida (dry-run) e aplica em produção; `.env.staging` é só template de variáveis front. | `.github/workflows/deploy.yml:3-6,105-171`; `.env.staging` |
| 94 | Promoção controlada à produção | 🟨 | Sem `environment:` com aprovação; sem backup pré-migration; sem smoke pós-deploy; sem registro de versão/release; sem passo Vercel (deploy do front é integração Git fora do pipeline). Feito: `deploy.yml` em push `main` exige security-scan + unit + build + `db push --dry-run` antes de migrations → functions, com retry. | `deploy.yml:17-236` (grep `environment:\|backup\|smoke` → 0) |
| 95 | Rollout e rollback | 🟨 | Flags só booleanas (`is_enabled`), sem percentuais nem kill switch; sem down migrations (nenhum arquivo `down`/`rollback` em `supabase/migrations`); rollback de Edge Function/Vercel só documentado, sem ensaio nem medição. Feito: tabela `feature_flags` (RLS, 2 policies), `useFeatureFlags`, RUNBOOK §Rollback (front painel/git, edge fn, migration). | `src/features/admin/hooks/useFeatureFlags.ts:9-28`; `contexto tables.md` (feature_flags); `docs/operacoes/RUNBOOK.md:36-57` |
| 96 | Observabilidade e SLOs | 🟨 | Sem SLO 99,9%/error budget definidos (0 ocorrências em `docs/`), sem métricas RED, alertas não vinculam runbook, dashboards só `AdminTelemetriaPage`/`SystemMonitoringPage`; Sentry depende de `VITE_SENTRY_DSN` (⚠️ painel). Feito: logger JSON com `requestId` nas functions, Sentry + web-vitals, crons `health-monitor`/`cron-alert-email`. | `supabase/functions/_shared/logger.ts:1-25`; `src/main.tsx:16-30`; `grep -rli "SLO\|error budget" docs` → 0; `contexto cron.md` |
| 97 | Atualizar arquitetura e APIs | 🟨 | (10) nenhum exemplo/OpenAPI validado no CI (`grep openapi .github scripts/ci` → 0); `ARCHITECTURE.md` sem data e centrado em `useDataBridge`/`external-db-bridge`. Feito: `openapi-edge-functions.yaml` (34 functions), `REGISTRY.md`, ERD/dicionário gerados em `contexto` (`relationships.md`, `tables/`). | `docs/ARCHITECTURE.md:1-12`; `docs/operacoes/openapi-edge-functions.yaml:1-8`; `supabase/functions/REGISTRY.md:26-30` |
| 98 | ADRs, runbooks e onboarding | 🟨 | Faltam ADR de hosting Vercel (só `docs/agentes/vercel-deploy.md`), ADR de TPM e ADR de auth/MFA; runbook de terceiros ausente; (10) teste de onboarding (<4h) sem evidência. Feito: 5 ADRs, RUNBOOK (deploy, rollback, backup/restore, incidentes), README setup. | `ls docs/adr`; `docs/operacoes/RUNBOOK.md:6-81`; `README.md:17` |
| 99 | Segurança, LGPD e operação | 🟨 | (4)(5) exportação/anonimização não implementadas — LGPD.md manda rodar SQL manual; (6) sem registro de consentimento; (7)(8)(9)(10) sem severidades, on-call, template de post-mortem (há 1 post-mortem) nem revisão trimestral com owner/SLA. Feito: `LGPD.md` (inventário, direitos, incidente, encarregado), `RETENCAO-DE-LOGS.md` + cron `purge-old-logs-daily`. | `docs/operacoes/LGPD.md:27-46`; `ls docs/post-mortems` → 1; `grep -rli "lgpd\|anonimiz" supabase/functions src` → 0 implementações |
| 100 | Reauditar e certificar 10/10 | ❌ | Nenhum scorecard final/certificação; sem pen test, teste de carga, restore ou rollback ensaiados com evidência; `BALANCO-DOCS-2026-10-28.md` é balanço intermediário (commit 23da9a4) e já está defasado. | `grep -rl scorecard docs` → só planos; `docs/estado/BALANCO-DOCS-2026-10-28.md:1-13` |

Implementadas (✅): **53** (import dinâmico quebra ciclo, fila com cap 100/debounce, anti-recursão, testes `logger.test.ts:26-125`), **55** (0 imports internos do barrel, tipos/hooks/services separados, `AuthProvider.test`/`useMFA.test`), **86** (`erpApiContracts`/`webhookSimulation`/`webhookFuzz` importam `supabase/functions/_shared/contracts.ts` real via alias `npm:zod`; só falta mutation score).

## Critérios finais de aceite

| Critério | Veredito | Evidência |
|---|---|---|
| Zero backdoor, segredo privado ou RPC arbitrária | ✅ (pelo snapshot) | `exec_sql` só `service_role` (`contexto functions.md:46`); `migrate-helper` removida no deploy (`deploy.yml:187`); `csp-report`/`bitrix24-sync` sem JWT por desenho (ADR 0002, webhook assinado) |
| Zero erro TS/Deno e zero warning ESLint | ⚠️ | CI impõe (`ci.yml:61,66-68,213`); não reproduzível aqui (sem `node_modules`) |
| Banco reconstruível e sem drift não documentado | 🟨 | 246 migrations + `db push --dry-run`; drift conhecido: cron `backup-scheduler` "painel — não versionado" (`REGISTRY.md:30`), 5 lints ALTA `secdef_mutable_search_path` (`contexto lints.md:7-11`) |
| RLS testada +/- em todas as tabelas | 🟨 | 130/131 tabelas com RLS (`app_private.runtime_config` sem RLS/0 policies); `rls-regression.mjs` cobre papel operator contra prod, não todas as tabelas nem casos positivos |
| MFA AAL2 obrigatório server-side para papéis elevados | ❌ | `requireAal2` existe em `_shared/auth.ts:102` mas **nenhuma** function o chama |
| Zero dado simulado persistido/apresentado como real | ❌ | Etapas 64/65: `HyperInsights`, `AIWorkforceAdvisor`, `VirtualSensorPanel` em `/tpm`, `FactoryFloorMap`, `TechnicalTelemetryPanel`, uptime 99.9 |
| Edge Functions conectadas, tipadas, testadas e monitoradas | 🟨 | 34 ACTIVE, `REGISTRY.md`, `deno check` em todas; testes só `_shared` + 2 (não rodam no CI); monitoramento via `health-monitor` cron |
| Cobertura ≥70% global / ≥80% crítico | ❌ | thresholds 34/27/26/32 (`vitest.config.ts`) |
| E2E determinístico Chromium desktop e mobile | ❌ | Supabase vivo + MFA, `e2e` advisory, CI só `--project=chromium` |
| Bundle inicial ≤250 KB gzip; pesadas sob demanda | ❌ | Budget configurado para `/` = 800 KB; `DashboardExport` (jspdf+html2canvas) estático em `Index.tsx:45`; tamanho real exige build (⚠️) |
| LCP p75 <2,5s, INP <200ms, CLS <0,1 | ⚠️ | web-vitals só enviados ao Sentry quando DSN configurado; nenhum relatório no repo |
| SLO ≥99,9%, restore trimestral e rollback comprovado | ❌ | SLO inexistente nos docs; restore "drill trimestral obrigatório" só como texto (`RUNBOOK.md:72`); PITR desligado (`project-config.md:11`) |
| Deploy Vercel/Supabase subordinado ao quality gate | 🟨 | Supabase: `deploy.yml` com gates próprios (não o `Quality Gate ✅`), sem aprovação; Vercel: deploy por integração Git fora de workflow, gate só indireto via branch protection |
| OpenAPI, ERD, ADRs, runbooks e onboarding atualizados | 🟨 | Existem (openapi, ERD gerado em `contexto`, 5 ADRs, RUNBOOK, README) mas OpenAPI não validada no CI e faltam ADRs de Vercel/TPM/MFA |

## Alegações do documento que não resistiram

- `docs/agentes/arquitetura.md:75` — "PWA via `vite-plugin-pwa`": o pacote não existe em `package.json`; o SW é `public/sw.js` manual.
- `docs/agentes/arquitetura.md:81` — "Zustand where used": 0 arquivos em `src/` importam `zustand`.
- `BALANCO-DOCS-2026-10-28.md:13` — F–J com 11 implementadas / 5 pendentes: reverificação dá 3 ✅ / 11 ❌ (critérios de checkpoint aplicados literalmente, código em a3d0c08).
- Premissa do plano "Simulações permanecerão exclusivamente no modo demo": `VirtualSensorPanel` (aleatório) está em `/tpm`, `FactoryFloorMap` em `/digital-twin`, `TechnicalTelemetryPanel` em `/assistant`.
- Premissa "Papéis elevados exigirão AAL2": o helper `requireAal2` nunca é chamado por nenhuma Edge Function.
- Premissa "Vercel será o host oficial": `index.html:53` ainda publica canonical `lovable.app`.
- `supabase/functions/REGISTRY.md:30` — `backup-scheduler` acionado por pg_cron "no painel": `contexto cron.md` lista 7 crons e nenhum nomeia `backup-scheduler` (os `net.http_post` são redigidos; não dá para confirmar — tratar como NÃO VERIFICADO).

## B.3 — Planos de consolidação de 50 etapas (13/09 e 24/09)

**Repo:** `/home/user/Fast_Gravacoes_V2` @ `a3d0c08` (= `main`) · **Data da auditoria:** 2026-11-20 · **Snapshot do banco:** `origin/contexto:docs/contexto/supabase/*` (`manifest.json.gerado_em = 2026-11-20T01:41:49Z`, ref `uoujzvpecohinketylud`).

**Método:** para cada etapa, leitura do checkpoint e verificação direta em código, workflows, docs e snapshot do banco. Nenhum marcador dos planos nem `docs/estado/BALANCO-DOCS-2026-10-28.md` foi usado como evidência. Limites deste ambiente: sem `node_modules` (não é possível rodar `vitest --coverage`, `npm audit`), sem Docker/Supabase CLI (sem `db reset`), sem acesso a painel Sentry/Supabase/GitHub Environments. Clone raso (53 commits) — histórico de PRs antigos não é verificável por `git log`.

Legenda: ✅ implementado · 🟨 parcial · ❌ não implementado · ⚠️ não verificável aqui · N/A obsoleto/superado.

---

## PLANO 1 — `docs/plano-50-etapas-consolidacao.md` (2026-09-13)

**Contagem:** ✅ 10 · 🟨 26 · ❌ 11 · ⚠️ 2 · N/A 1
**✅:** 2, 13, 17, 18, 19, 20, 25, 28, 31, 40 · **N/A:** 22 · **⚠️:** 15, 48

Evidência das ✅ (resumo): E2 — `deploy.yml:106-142` valida alvo; snapshot `edge-functions.md` mostra 34 functions `ACTIVE` v93 com entrypoint `file:///home/runner/work/...` e `migrations.md` inclui `20261118100000` (deploy pelo CI funciona) · E13 — `supabase/functions/_shared/graphify-out` inexistente, `.gitignore:48-52`, guard em `ci.yml:37-49` · E17 — `docs/estado/rls-inventario.md` (via `pg_policies`, 4 policies classificadas, P2 justificadas) · E18 — `docs/ARCHITECTURE.md:188-223` (§6 Modelo de Autorização) · E19/E20 — `policies.md`: única policy `true` restante é `packaging_defects` SELECT (L144, P2 aceita); nenhuma em `user_roles`/PII; guard de banco `supabase/migrations/20261107010000_verify_no_using_true_write_policies.sql:25-29` · E25 — `supabase/functions/README.md` 34 functions classificadas · E28 — `ls supabase/functions/erp-api/` → só `index.ts` · E31 — `deno.lock` na raiz, `ci.yml:213,220` `deno check/test --frozen`, `deno.lock:83` pina `@supabase/supabase-js@^2.119.0` · E40 — `src/components/technical-assistant/TechnicalArtifacts.tsx:13-16` `import('mermaid')` dinâmico; `vite.config.ts:103,145` chunk `lib-mermaid` + `optimizeDeps.exclude`.

### Tabela — itens 🟨 / ❌ / ⚠️ (Plano 1)

| Plano | Etapa | Título | Status | O que falta exatamente | Evidência (arquivo:linha ou comando → saída) |
|---|---|---|---|---|---|
| P1 | 1 | Projeto Supabase canônico | 🟨 | Só o ref de produção está decidido; matriz `prod/staging/preview/local` não existe (não há staging); pendência de secrets ainda `[ ]`. | `supabase/ENVIRONMENTS.md:10,29-30` (único ref listado; checkbox aberto) |
| P1 | 3 | Secrets E2E / Quality Gate | 🟨 | E2E roda só `--project=chromium`; `mobile-chrome` fora do CI; `e2e` é **advisory** no gate ("suíte em quarentena"); 2 `test.skip` condicionais; presença dos secrets ⚠️. | `ci.yml:450` (`--project=chromium`), `ci.yml:~548-553` (e2e advisory), `docs/agentes/github-ci.md:62-63`; `grep test.skip tests/e2e` → `auth.spec.ts:71`, `jobs.spec.ts:64` |
| P1 | 4 | Não-determinismo do CI | 🟨 | Config OK (`push: [main]` + `pull_request: [main]`, `concurrency` em todos os workflows); porém gate aceita `skipped/cancelled/abandoned` como passagem e e2e falho não bloqueia; ensaio "3 runs idênticos" nunca registrado (⚠️). | `ci.yml:12-25`; `ci.yml:~541-553` (`skipped` → "superseded", `e2e` → advisory) |
| P1 | 5 | MFA AAL2 aplicada e validada | 🟨 | Policies `RESTRICTIVE` AAL2 **estão vivas** em produção, mas: sem teste SQL negativo/positivo, sem rollback ensaiado, sem runbook de recuperação de admin, `docs/runbooks/` não existe. | `policies.md:305-307` (3 RESTRICTIVE em `user_roles`); `ls docs/runbooks` → inexistente; `grep -i mfa docs/operacoes/RUNBOOK.md` → 0 |
| P1 | 6 | Superfície de secrets do CI | 🟨 | `permissions:` declarado em 12/12 workflows, 0 `pull_request_target`, 0 `write-all`; **falta** `environment: production` em `deploy.yml` (jobs `apply-migrations`/`deploy-edge-functions` usam secrets de repositório) e *required reviewers* (⚠️ painel). | `grep -n environment: .github/workflows/deploy.yml` → 0; `scripts/ci/github-settings-baseline.json` lista environments `production` mas sem leitura de proteção |
| P1 | 7 | Rotação de segredos migrate-helper | ❌ | Post-mortem continua "ações manuais pendentes"; nenhuma seção "Rotação concluída em" nem "Auditoria de logs". Rotação real ⚠️ (painel). | `docs/post-mortems/2026-09-10-migrate-helper.md:3,41-48` |
| P1 | 8 | Revogação de `exec_sql` | 🟨 | Evidência publicada e grants OK (só `service_role`); **falta** teste de regressão no CI (o `rls-regression.mjs` testa 1 policy de `technical_conversations`, não grants de função); staging N/A. | `docs/estado/exec-sql-acl.md`; snapshot `functions.md:46` (grants = `service_role`); `scripts/rls-regression.mjs:1-4` |
| P1 | 9 | CSP enforcement | 🟨 | Header enforcing existe, mas com `script-src 'self' 'unsafe-eval'` e `style-src 'unsafe-inline'`; o Report-Only tem o **mesmo** `unsafe-eval` (não há política mais restrita em observação). | `vercel.json:47-53` |
| P1 | 10 | Vulnerabilidades + supply chain | 🟨 | ✅ react-router 7.18.5, 14/14 actions pinadas por SHA, Dependabot semanal agrupado; **falta** `docs/estado/supply-chain.md` (aceites vivem só em `scripts/audit-gate.mjs`), `npm ci --ignore-scripts` não usado; `npm audit` atual ⚠️ (sem node_modules). | `package-lock.json:13727-13750`; `grep uses: .github/workflows` → 14 ações todas `@<sha>`; `.github/dependabot.yml`; `scripts/audit-gate.mjs:33-63`; `find docs -iname '*supply*'` → vazio |
| P1 | 11 | Certificar CORS | 🟨 | ✅ guard de wildcard no CI + `cors.test.ts` + allowlist fixa; **falta** check "função nova importa `_shared/cors.ts` ou é cron-only"; preflight em staging ⚠️. | `ci.yml:116-131`; `supabase/functions/_shared/cors.ts:22-42`; `grep requireCronSecret .github scripts` → 0 |
| P1 | 12 | `verify_jwt` explícito | 🟨 | ✅ 34/34 declaradas; **falta** check de CI para function nova não declarada; README diz "todas `true` exceto csp-report" mas `bitrix24-sync` também é `false` (auth alternativa = token estático, não HMAC). | `grep -c '^\[functions\.' supabase/config.toml` → 34; `config.toml:34-39,132-133`; `supabase/functions/README.md:3-6`; `grep verify_jwt .github scripts` → nenhum check |
| P1 | 14 | Certificar contenção P0 / merge Bloco A | 🟨 | Artefatos do Bloco A estão em `main`; tabela "Registro de execução — Bloco A" do plano-mestre ainda tem 10 marcadores `🟨` sem link de evidência; TruffleHog roda só no diff (`base..head`), não no histórico completo. | `docs/plano-mestre-10-10.md:7-40` (`🟨 Parcial` ×6, `🟨 Gates locais verdes`, …); `ci.yml:106-112`, `deploy.yml:41-49` (`base: github.event.before`) |
| P1 | 15 | Banco reconstruível (`db reset` 2×) | ⚠️ | Exige Docker + Supabase CLI (indisponíveis aqui). Nenhum job de CI ou script faz `db reset` — logo também não há evidência registrada. | `grep -rn "db reset\|supabase start" .github scripts package.json` → 0 |
| P1 | 16 | Drift report | ❌ | Nenhum relatório de drift; o snapshot `contexto` mostra estado vivo, mas não há comparação formal com migrations nem aceites. | `find docs -iname '*drift*'` → vazio |
| P1 | 21 | Suíte RLS no CI | 🟨 | Job `rls-regression` existe e bloqueia o gate, mas cobre **1 tabela** (`technical_conversations`, só INSERT negativo) — não 100% de P0/P1; `test_rls_policies()` do banco não é usado (só checa GRANT). | `ci.yml:468-512`; `scripts/rls-regression.mjs:1-45` |
| P1 | 23 | Índices alta cardinalidade | ❌ | Nenhuma medição p95 antes/depois publicada; nenhum `DROP INDEX` desde 09/2026; snapshot ainda lista 6 índices nunca usados. | `grep -l "DROP INDEX" supabase/migrations/2026{09,10,11}*` → 0; snapshot `stats.md:151-160` |
| P1 | 24 | Governança de migrations | 🟨 | ✅ regra de nome + forward-only em `banco.md`; validação do `project_id` no deploy; **falta** lint SQL, template com rollback, check de timestamp duplicado/ref hardcoded no CI. | `docs/agentes/banco.md:78-86`; `deploy.yml:129`; `grep -rn "squawk\|sqlfluff" package.json scripts .github` → 0; `ls supabase/migrations/*TEMPLATE*` → 0 |
| P1 | 26 | Funções P0 no middleware | 🟨 | ✅ 7 funções P0 importam `_shared/auth.ts`; **falta** teste Deno por função (só `external-db-bridge` e `webhook-handler` têm `index.test.ts`; CI roda só `_shared/*.test.ts`). | `grep -rl _shared/auth supabase/functions/*/index.ts` → 10; `find supabase/functions -name '*.test.ts' \| grep -v _shared` → 2; `ci.yml:220` |
| P1 | 27 | 33/33 no middleware | ❌ | Checkpoint "33/33 importam `_shared/auth.ts`; 0 JWT local" **não cumprido**: 10/34 importam; `erp-api`, `validate-login-ip`, `send-push-notification`, `rate-limit-check`, `check-login-lockout`, `bitrix24-sync` mantêm `auth.getUser()` próprio. A marcação "✅ CONCLUÍDA (17/09)" do documento é falsa frente ao checkpoint (as exceções foram só "legitimadas" no README). | saída do grep acima (24 functions sem import); `supabase/functions/README.md:37,43,49` |
| P1 | 29 | Webhook Bitrix24 | ❌ | Zero TODOs, mas a marcação "HMAC padronizado com `timingSafeEqual`" é falsa: duas comparações `!==` de token estático; não importa `_shared/auth.ts`; sem HMAC do payload. Idempotência parcial via `upsert` do mapeamento. | `supabase/functions/bitrix24-sync/index.ts:876` (`provided !== BITRIX24_WEBHOOK_SECRET`), `:1001` (`providedToken !== webhookToken`), `:4` (único import `_shared` = cors), `:1101` (upsert) |
| P1 | 30 | Rotação/escopo credenciais de integração | ❌ | Nenhum inventário nem política de rotação documentada. | `find docs -iname '*credenci*'` → vazio |
| P1 | 32 | Denominador da cobertura | ❌ | `vitest.config.ts` não tem `coverage.include`; em Vitest 4 (`^4.1.12`) `coverage.all` não existe mais e o default instrumenta **só arquivos carregados pelos testes** — denominador continua inflado. Sem antes/depois em `docs/estado/`. Thresholds foram recalibrados (34/27/26/32) sobre o denominador errado. | `vitest.config.ts:47-66`; `package.json:185`; `grep -rn "all: true\|denominador" docs/estado` → nada aplicável |
| P1 | 33 | Estratégia de testes por camada | ❌ | Documento não existe. | `ls docs/estrategia-testes.md` → inexistente |
| P1 | 34 | Regras de negócio críticas | 🟨 | Testes **existem** para agendamento e estoque (não existiam em 24/09); "≥80% branches" NÃO VERIFICADO (sem node_modules). | `src/features/jobs/services/scheduling.test.ts` (115 l.), `hooks/useSchedulingConflicts.test.tsx` (193), `useSchedulingData.test.tsx` (236), `src/features/inventory/hooks/useInventory.test.ts` (350), `useLogistics.test.ts` (233), `useTraceability.test.ts` (330) |
| P1 | 35 | Integração dos fluxos de dados / `offlineStorage` ≥70% | 🟨 | `offlineStorage` tem 2 arquivos de teste (720 linhas); hooks testados com mocks, não contra Supabase local; % NÃO VERIFICADO. | `src/lib/offlineStorage.test.ts` (552 l.), `src/test/offlineStorage.test.ts` (168 l.) |
| P1 | 36 | Cobertura E2E | 🟨 | 18 specs (jornadas críticas presentes), mas 21 `waitForTimeout` (esperas fixas), suíte em quarentena (advisory), 0-flaky em 5 execuções nunca certificado. | `ls tests/e2e/*.spec.ts` → 18; `grep -rn waitForTimeout tests/e2e` → 21 |
| P1 | 37 | Módulos de exportação | 🟨 | Os 5 módulos têm teste; "≥70%" NÃO VERIFICADO. | `src/lib/{pdfExport,excelExport,spcExport,calendarExports,oeeExport}.test.ts` (266/130/159/200/157 l.) |
| P1 | 38 | Acessibilidade como gate | 🟨 | Spec falha em `critical`/`serious`, mas vive dentro do job `e2e` (advisory → não bloqueia merge) e cobre só 4 rotas. | `tests/e2e/accessibility.spec.ts:5,23-38`; `ci.yml:~548` |
| P1 | 39 | Regressão visual estável | 🟨 | ✅ `animations:'disabled'`, `document.fonts.ready`, README de baseline, workflow `visual-baselines.yml`; **falta** evidência de 10 execuções sem falso-positivo (⚠️) e roda sob job advisory. | `tests/e2e/visual-regression.spec.ts:15,55,65`; `tests/e2e/README.md:12-60` |
| P1 | 41 | Conflito de Service Worker | 🟨 | ✅ `vite-plugin-pwa` removido (0 ocorrências em package.json/lock); `public/sw.js` com `skipWaiting`/`clients.claim`; **falta** teste de upgrade documentado; `docs/agentes/arquitetura.md:75` ainda afirma "PWA via `vite-plugin-pwa`". | `grep -c vite-plugin-pwa package-lock.json` → 0; `public/sw.js:19,33`; `src/main.tsx:69-71` |
| P1 | 42 | Paginação server-side | ❌ | `usePaginatedJobs` só é exportado pelo barrel — nenhum consumidor; `jobsService.getAll()` sem `.range()` (cap silencioso de 1000 do PostgREST); `useInventory` usa `fetchAllRows` (carrega a tabela inteira em páginas de 1000 — ADR 0003 decidiu isso por correção, não paginação). | `grep -rn usePaginatedJobs src` → só `src/features/jobs/index.ts:4`; `jobsService.ts:25-36`; `useInventory.ts:56-57`; `docs/adr/0003-fetchallrows-paginacao.md` |
| P1 | 43 | Logger fora do hot path | 🟨 | ✅ fila + flush em lote debounced, import dinâmico, nunca instrumenta `error_logs`; **falta** p95 antes/depois registrado. | `src/lib/logger.ts:37-78`; `src/integrations/supabase/client.ts:17-48` |
| P1 | 44 | Orçamento de performance no CI | ❌ | Só budget de tamanho de bundle; nenhum Lighthouse CI / LCP / TTI. | `bundle-budget.json`, `ci.yml:297-298`; `grep -rln "lighthouse\|lhci" package.json .github scripts` → 0 |
| P1 | 45 | `features/` × `components/` | 🟨 | ✅ regra escrita; **falta** lint de fronteira (`no-restricted-imports` ausente) e há 287 imports profundos `@/features/X/{components,hooks,...}` (eram 154 em 24/09 — regrediu). | `docs/agentes/arquitetura.md:65-66`; `grep -n no-restricted-imports eslint.config.js` → 0; contagem via `grep -rhoE "@/features/[^/]+/(components\|hooks\|services\|pages\|utils\|types)/" src \| wc -l` → 287 |
| P1 | 46 | Árvore de providers | 🟨 | Ordem existe em lista única, uma frase de justificativa em `arquitetura.md`; nenhuma justificativa por provider; "nenhum provider global que só serve uma rota" não avaliado. | `src/providers/AppProviders.tsx:74-96` (lista sem comentários); `docs/agentes/arquitetura.md:56` |
| P1 | 47 | Dívida de tipos | 🟨 | ✅ 0 `any` fora de testes, `no-explicit-any: error`, ratchet no pre-commit; **falta** 1 TODO sem issue. | `eslint.config.js:52`; `.husky/pre-commit`; `src/test/exportSimulation.test.ts:198` |
| P1 | 48 | Observabilidade e alertas | ⚠️ | Sentry inicializado e Web Vitals enviados; alertas/dashboard/escalonamento vivem no painel Sentry — nada documentado no repo. Seria preciso acesso ao painel ou doc de configuração. | `src/main.tsx:4-34`; `grep -rln -i alerta docs/operacoes` → só retenção de logs |
| P1 | 49 | Runbooks | 🟨 | `docs/operacoes/RUNBOOK.md` cobre deploy, rollback (front/edge/migration), backup/restore, incidentes comuns; **faltam** rotação de credenciais, recuperação de admin MFA, incidente de dados, falha Bitrix24; nenhum ensaio registrado (`docs/operacoes/drills/` não existe). | `docs/operacoes/RUNBOOK.md:18-81`; `ls docs/operacoes/drills` → inexistente |
| P1 | 50 | Certificação final e manutenção | ❌ | `ESTADO_ATUAL.md` (2026-08-16) e `ANALISE_TECNICA_SISTEMA.md` (2026-05-20) não atualizados; plano-mestre com `🟨` órfãos; nenhum calendário de manutenção com responsáveis. `docs/prod-readiness.md` (2026-11-17) é certificação nova, mas não é o scorecard pedido. | cabeçalhos dos 3 arquivos; `docs/prod-readiness.md:1-4` |

---

## PLANO 2 — `docs/plano-50-etapas-260924.md` (2026-09-24)

**Contagem:** ✅ 5 · 🟨 12 · ❌ 28 · ⚠️ 4 · N/A 1
**✅:** 1, 8, 12, 13, 34 · **N/A:** 23 · **⚠️:** 9, 19, 44, 45

Evidência das ✅: E1 — `docs/estado/exec-sql-acl.md` + snapshot `functions.md:46` (grant só `service_role`); regressão em CI fica aberta como o próprio checkpoint admite · E8 — `package-lock.json:13727-13750` `react-router`/`react-router-dom` 7.18.5 · E12 — `docs/estado/rls-inventario.md` · E13 — `supabase/migrations/20260924174928_fix_packaging_waste_insert_check.sql` aplicada (snapshot `migrations.md:226`); tabela depois dropada em `20261001150000_drop_dead_tables_and_functions.sql`; as 3 SELECT documentadas como aceitas · E34 — `tests/e2e/visual-regression.spec.ts:15,55,65` + `tests/e2e/README.md:12-60`.
N/A: E23 — secrets de Edge Function no Supabase são por projeto, não por function; "escopo mínimo por function" não existe na plataforma.

### Tabela — itens 🟨 / ❌ / ⚠️ (Plano 2)

| Plano | Etapa | Título | Status | O que falta exatamente | Evidência (arquivo:linha ou comando → saída) |
|---|---|---|---|---|---|
| P2 | 2 | Rotacionar `SERVICE_ROLE_KEY` e senha do banco | ❌ | Post-mortem sem seção de rotação/auditoria; rotação em si ⚠️ (painel). | `docs/post-mortems/2026-09-10-migrate-helper.md:3,41-48` |
| P2 | 3 | Rotacionar tokens Bitrix24/Resend/Twilio | ❌ | Idem — nada registrado. | idem |
| P2 | 4 | Admin com MFA + runbook de recuperação AAL2 | ❌ | `docs/runbooks/recuperacao-admin-mfa.md` não existe; RUNBOOK.md não menciona MFA/AAL2; "≥1 admin com TOTP verificado" ⚠️ (`auth.mfa_factors` não está no snapshot). | `ls docs/runbooks` → inexistente; `grep -i "mfa\|aal2" docs/operacoes/RUNBOOK.md` → 0 |
| P2 | 5 | Teste SQL AAL2 negativo/positivo + rollback | ❌ | Nenhum teste SQL (sem `supabase/tests`, sem pgTAP); só o guard Deno `requireAal2` em `auth.test.ts`; rollback não ensaiado. | `ls supabase/tests` → inexistente; `grep -c aal2 supabase/functions/_shared/auth.test.ts` → 16 (Deno, não policy) |
| P2 | 6 | GitHub Environments + reviewers | ❌ | `deploy.yml` não referencia `environment:`; secrets continuam de repositório; reviewers ⚠️. | `grep -n environment: .github/workflows/deploy.yml` → 0; `deploy.yml:148-180` |
| P2 | 7 | CSP sem `unsafe-eval` | ❌ | Enforcing **e** Report-Only têm `script-src 'self' 'unsafe-eval'`; não há política restrita em observação. | `vercel.json:48,52` |
| P2 | 9 | 3× mesmo commit, determinismo | ⚠️ | Exige histórico de runs no GitHub Actions; nada registrado em docs. Config (`concurrency`, gatilhos) está OK. | `ci.yml:12-25` |
| P2 | 10 | `bitrix24-sync` timing-safe | ❌ | Ambas as comparações continuam `!==`; `verifyWebhook`/`timingSafeEqual` de `_shared/auth.ts:270-293` não são usados. | `bitrix24-sync/index.ts:876,1001`; `grep _shared bitrix24-sync/index.ts` → só `cors.ts` |
| P2 | 11 | README das Edge Functions | ❌ | README ainda classifica `bitrix24-sync` como "user + hmac / valida assinatura" e afirma "todas `verify_jwt=true` exceto csp-report", contradizendo `config.toml:39` (`bitrix24-sync` = false). | `supabase/functions/README.md:3-6,37`; `supabase/config.toml:34-39` |
| P2 | 14 | Modelo de autorização documentado | 🟨 | §6 escrito; **falta** registrar/decidir as 85 policies `cmd=ALL` (ação explícita da etapa). | `docs/ARCHITECTURE.md:188-223`; `grep -n "ALL" docs/ARCHITECTURE.md` → 0 |
| P2 | 15 | Suíte RLS no CI | 🟨 | Job bloqueante existe, mas cobre 1 tabela/1 operação; P0 (`user_roles`, `profiles`, auditoria) não coberto. | `ci.yml:468-512`; `scripts/rls-regression.mjs:1-45` |
| P2 | 16 | Destino dos ~95 índices ociosos | ❌ | Nenhuma decisão registrada; nenhum `DROP INDEX` desde então; snapshot atual lista 6 nunca usados (estatísticas mudaram, não por decisão). | snapshot `stats.md:151-160`; `grep -l "DROP INDEX" supabase/migrations/2026{09,10,11}*` → 0 |
| P2 | 17 | p95 antes/depois | ❌ | Nada publicado em `docs/estado/`. | `grep -rln p95 docs/estado` → só lotes de 08/2026 (não é esta medição) |
| P2 | 18 | Governança de migrations | ❌ | Sem lint SQL, template com rollback, check de timestamp duplicado/ref hardcoded. (Só regra textual em `banco.md:78-86`.) | `grep -rn "squawk\|sqlfluff\|lint.*migration" package.json scripts .github` → 0 |
| P2 | 19 | `db reset` reprodutível | ⚠️ | Precisa Docker + Supabase CLI; nenhuma automação/evidência no repo. | `grep -rn "db reset" .github scripts package.json` → 0 |
| P2 | 20 | Drift report | ❌ | Inexistente. | `find docs -iname '*drift*'` → vazio |
| P2 | 21 | `db reset` no CI | ❌ | Nenhum job. | idem E19 |
| P2 | 22 | Inventário de credenciais de integração | ❌ | `docs/estado/credenciais-integracao.md` não existe. | `find docs -iname '*credenci*'` → vazio |
| P2 | 24 | Denominador da cobertura | ❌ | Sem `coverage.include`; Vitest 4 só instrumenta arquivos carregados; sem baseline publicado. | `vitest.config.ts:47-66`; `package.json:185` |
| P2 | 25 | Recalibrar thresholds | 🟨 | Thresholds recalibrados (34/27/26/32, 01/10/2026) e aplicados pelo vitest — mas sobre o denominador errado (depende da E24); o passo "Enforce coverage thresholds" do CI é só `echo`. | `vitest.config.ts:50-58`; `ci.yml:154-158` |
| P2 | 26 | Estratégia de testes | ❌ | `docs/estrategia-testes.md` inexistente. | `ls docs/estrategia-testes.md` → inexistente |
| P2 | 27 | Testes de agendamento | 🟨 | 3 arquivos de teste existem; "≥80% branches" NÃO VERIFICADO. | `scheduling.test.ts`, `useSchedulingConflicts.test.tsx`, `useSchedulingData.test.tsx` |
| P2 | 28 | Testes de estoque | 🟨 | 3 arquivos existem; % NÃO VERIFICADO. | `useInventory.test.ts`, `useLogistics.test.ts`, `useTraceability.test.ts` |
| P2 | 29 | Testes `offlineStorage` | 🟨 | 2 arquivos (720 l.); % NÃO VERIFICADO. | `src/lib/offlineStorage.test.ts`, `src/test/offlineStorage.test.ts` |
| P2 | 30 | Testes dos 5 módulos de exportação | 🟨 | Os 5 têm teste; % NÃO VERIFICADO. | `src/lib/*Export*.test.ts`, `calendarExports.test.ts` |
| P2 | 31 | Integração React Query × Supabase local | ❌ | Não há Supabase local no repo/CI; hooks testados com mocks. | idem E19 |
| P2 | 32 | Ampliar sweep axe-core | ❌ | Continua exatamente 4 rotas. | `tests/e2e/accessibility.spec.ts:5` (`['/', '/operator', '/kpis', '/oee']`) |
| P2 | 33 | 0 flaky em 5× + decisão `mobile-chrome` | 🟨 | Decisão existe só como comentário no workflow ("cobertos por runs locais"); 5 execuções ⚠️; suíte em quarentena. | `ci.yml:444-450`; `playwright.config.ts:16-22` |
| P2 | 35 | Registrar "0 violações críticas" pós-ampliação | ❌ | Depende da E32 (não feita). | — |
| P2 | 36 | Ligar `usePaginatedJobs` | ❌ | Hook só exportado pelo barrel; nenhum consumidor; não existe rota `/jobs` (Kanban/PendingQueue usam outros caminhos sem paginação). | `grep -rn usePaginatedJobs src` → `src/features/jobs/index.ts:4`; `src/routes/AppRoutes.tsx` sem `/jobs` |
| P2 | 37 | Paginar `useInventory` | ❌ | Usa `fetchAllRows` (carrega **toda** a tabela em lotes de 1000 — decisão ADR 0003 pela correção do cap do PostgREST; não é paginação). | `src/features/inventory/hooks/useInventory.ts:56-57`; `docs/adr/0003-fetchallrows-paginacao.md` |
| P2 | 38 | Remover `vite-plugin-pwa` | 🟨 | Dependência removida; decisão não documentada e `arquitetura.md:75` ainda afirma "PWA via `vite-plugin-pwa`". | `grep -c vite-plugin-pwa package.json package-lock.json` → 0/0; `docs/agentes/arquitetura.md:75` |
| P2 | 39 | Caminho de upgrade do SW | ❌ | `skipWaiting`/`clients.claim` presentes, mas sem teste documentado. | `public/sw.js:19,33`; `grep -rln -i "service worker" docs tests/e2e/README.md` → só planos |
| P2 | 40 | Lighthouse CI | ❌ | Inexistente. | `grep -rln "lighthouse\|lhci" package.json .github scripts` → 0 |
| P2 | 41 | Imports profundos → barrels + lint | ❌ | 287 imports profundos (eram 154); nenhuma regra `no-restricted-imports`/`boundaries`. | contagem acima; `eslint.config.js` |
| P2 | 42 | Documentar ordem dos providers | 🟨 | Lista `APP_PROVIDERS` sem comentário por provider; só frase geral em `arquitetura.md:56`. | `src/providers/AppProviders.tsx:74-96` |
| P2 | 43 | Resolver o único TODO | ❌ | TODO continua, sem issue vinculada. | `src/test/exportSimulation.test.ts:198` |
| P2 | 44 | SLIs e alertas Sentry | ⚠️ | Configuração de painel; nada documentado no repo. | `src/main.tsx:16-34` (só init + web vitals) |
| P2 | 45 | Dashboard operacional | ⚠️ | Idem — painel; escalonamento não documentado. | — |
| P2 | 46 | 6 runbooks em `docs/runbooks/` | 🟨 | `docs/runbooks/` não existe; `docs/operacoes/RUNBOOK.md` cobre rollback de deploy/migration e restore; faltam rotação de credenciais, MFA, incidente de dados, Bitrix24. | `docs/operacoes/RUNBOOK.md:18-81` |
| P2 | 47 | Ensaiar 2 runbooks | ❌ | Nenhum registro de ensaio (`docs/operacoes/drills/` inexistente). | `ls docs/operacoes/drills` → inexistente |
| P2 | 48 | Calendário de manutenção | ❌ | Só "drill trimestral obrigatório" de restore e inventário semanal automatizado; sem calendário consolidado com responsáveis. | `docs/operacoes/RUNBOOK.md:72`; `.github/workflows/inventario-estado-semanal.yml` |
| P2 | 49 | Reexecutar matriz de gates e comparar | 🟨 | `docs/prod-readiness.md` (2026-11-17) é uma auditoria de gates por evidência, mas não compara dimensão a dimensão com a seção 0 deste plano. | `docs/prod-readiness.md:1-12` |
| P2 | 50 | Atualizar documentos-mestre | ❌ | `ESTADO_ATUAL.md` (08/2026), `ANALISE_TECNICA_SISTEMA.md` (05/2026) e scorecard do plano-mestre não atualizados. | cabeçalhos dos arquivos; `docs/plano-mestre-10-10.md:7-40` |

---

## Alegações dos documentos que não resistiram

1. **Plano 13/09, Etapa 27 "✅ CONCLUÍDA — 33 de 33 importam `_shared/auth.ts`"** — falso: 10/34 importam (`grep -rl _shared/auth supabase/functions/*/index.ts`); 6 functions mantêm `auth.getUser()` local, o que o próprio checkpoint proibia ("0 implementações locais").
2. **Plano 13/09, Etapa 29 "✅ SUPERADA — HMAC padronizado com `timingSafeEqual`"** — falso então e **ainda falso hoje**: `bitrix24-sync/index.ts:876` e `:1001` comparam token estático com `!==`. O plano 24/09 já apontou e a Etapa 10 dele também **não foi executada**.
3. **Plano 24/09, Etapa 11 / `supabase/functions/README.md:3-6`** — "todas as functions rodam com `verify_jwt = true` exceto `csp-report`": `config.toml:39` tem `bitrix24-sync` = `false` (confirmado no snapshot `edge-functions.md:10` → "não"). O README também mantém `bitrix24-sync` como "hmac".
4. **Plano 24/09, seção 0.1 marca Etapas 19/20 (RLS P0/P1) como ✅ e Etapa 13 corrige `packaging_waste`** — verdadeiro no momento, mas a tabela `packaging_waste` (e `packaging_equipment`) foi **dropada** em `20261001150000`; `rls-inventario.md` e `ARCHITECTURE.md:201-202` citam tabelas que não existem mais; a única policy `true` viva é `packaging_defects` SELECT (`policies.md:144`), com a policy restrita "Operators view defects…" (`:147`) ainda morta.
5. **Plano 24/09, Etapa 41 mediu 154 imports profundos** — hoje são 287: a dívida dobrou sem lint de fronteira.
6. **Plano 24/09, Etapa 29 "offlineStorage 0%"** e **Etapa 27/28 "cobertura ZERO"** — superados: há testes substanciais para agendamento, estoque, offline e exportação (ver tabela); o que não há é prova de ≥70–80% (ambiente sem node_modules).
7. **Plano 24/09, seção 0.2 "exec_sql ainda existe → crítico"** — já reclassificado pelo próprio plano; o snapshot confirma grant só a `service_role` (`functions.md:46`). Permanece aberto apenas o teste de regressão em CI.
8. **Plano 13/09, Etapa 3 "Quality Gate verde = E2E verde"** — hoje o gate **aceita e2e vermelho** ("advisory — suíte em quarentena", `ci.yml:~548`; `docs/agentes/github-ci.md:62-63`). Verde na `main` não é evidência de E2E.
9. **`docs/agentes/arquitetura.md:75` "PWA via `vite-plugin-pwa`"** — a dependência foi removida (0 ocorrências em `package.json`/`package-lock.json`); doc de referência dos agentes está errado.
10. **Plano 13/09, Etapa 32 "thresholds recalibrados"** — recalibrados (01/10) mas sobre denominador que continua sendo "arquivos importados por teste" (Vitest 4 sem `coverage.include`); o passo "Enforce coverage thresholds" do CI (`ci.yml:154-158`) é um `echo`.

## B.4 — Plano Graphify (50 etapas) e automação local

Repo `/home/user/Fast_Gravacoes_V2`, HEAD `a3d0c08` (= main). Somente leitura; comandos executados: `graph:doctor`, `graph:detect`, `graph:check`, `graph:query`, `graph:explain`, `graph:affected`, `graph:path`, `graph:audit`, `graph:benchmark`, `graph:ratchet -- --mode report`, `graph:diff` (sem baseline), `graph:html`, `graph:test`, `node scripts/automation.mjs doctor --static`, `node scripts/automation.mjs graph status`, `gh run list`. Nenhum `graph:build`, `npm install` ou edição.

## Contagem

**✅ 27 · 🟨 18 · ❌ 3 · ⚠️ 2 · N/A 0** (total 50)

✅: 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 41, 42
🟨: 26, 28, 29, 30, 31, 33, 34, 35, 36, 37, 38, 39, 40, 43, 44, 45, 49, 50
❌: 27, 32, 46
⚠️: 47, 48

Critérios transversais (9): ✅ 7 · 🟨 2 (itens 2 e 3 — ver tabela).

### Evidência das etapas ✅ (resumo)

- 01: `grep -rln graphify src/` → 0 arquivos; `package.json` só cita graphify em `scripts` (15 linhas, nenhuma em `dependencies`).
- 02/03: `npm run graph:detect` → `eligible 1358, detected 1433, skipped_sensitive 0`; `graphify.config.json` define extensões e 4 perfis.
- 04: `.graphifyignore` (env, chaves, node_modules, graphify-out, types.ts…); `scripts/graphify/corpus.py:22-24` rejeita symlink/fora da raiz; teste `test_excludes_sensitive_outputs_and_outside_symlinks` passou.
- 05: `scripts/graphify/requirements.in` = `graphifyy[sql]==0.9.48`; `requirements.lock` com 435 hashes; `run.py:33-35` aborta se versão instalada ≠ config; `graphify.mjs:38-50` recusa `GRAPHIFY_PYTHON` com versão errada.
- 06: `.venv-graphify/bin/python --version` → 3.11.18; `graph:install` usa `uv venv --python 3.11` ou `python3 -m venv`; `.gitignore:48-52`.
- 07: 15 scripts `graph:*` em `package.json:28-42`; `spawnSync(..., shell:false)` e `process.exit(status ?? 1)` (`graphify.mjs:24-33`); `scripts/graphify.test.mjs` cobre argv/exit code.
- 08: `corpus.py:output_dir` → `graphify-out/` (all) ou `graphify-out/profiles/<perfil>/`; teste `test_profiles_have_independent_snapshots`.
- 09: `maxWorkers 4`, `warnFiles 500`, `htmlNodeLimit 5000` em `graphify.config.json`; manifest: `seconds 20.07`, `api_input_tokens 0`.
- 10: `graph:explain requireAal2` mostra `[EXTRACTED]` e `auth.ts:L102`; `relation-catalog.json` + `health.json` publicados; README seção "Como interpretar".
- 11: manifest `nodes 6963, edges 21491`, `health.unrepresented_files: []`.
- 12: `enrich.py:_relation_catalog`; overview `preserved_relations 22049`, `unresolved 3587`, `parallel_relation_groups 523`; teste `test_relation_catalog_preserves_parallel_raw_edges`.
- 13: `GRAPH_REPORT.md` com `Cohesion: 0.04…` (517 comunidades) e `.graphify_labels.json`.
- 14: `corpus.py:34-42` assina fontes + controles (tsconfig, deno.json, lock, baseline, benchmark, planos); manifest `commit a3d0c08…`, `dirty false`, `built_at` UTC.
- 15: `extract(files, cache_root=root…)` (`pipeline.py`), `graphify-out/cache/` presente; testes no-op/edição/exclusão passaram.
- 16: staging em `tempfile.TemporaryDirectory(dir=out)`, `validate_graph`, hashes de todos os artefatos, manifest por último (`pipeline.py`); `check_snapshot` rejeita hash divergente.
- 17: `build_lock` com `flock` + PID (`pipeline.py:28-63`); comparação de assinatura pós-extração; testes de concorrência/SIGTERM passaram.
- 18: `health.json` traz `dangling_endpoint_edges 3587`, `directed_same_endpoint_collapsed_edges 566`, `unrepresented_files`; `graph:check` imprime tudo.
- 19: `npm run graph:html` → `graph.html` (474 KB, agregado em 517 comunidades, SRI presente); fora de `public/`/`dist/`.
- 20: `npm run graph:test` → **31 testes, OK** (corrupção, extração vazia, arquivo removido, corrida, lock morto).
- 21: `graph:query "AppRoutes" --budget 800` funcionou; `run.py` exige budget 100–10000 e `check_snapshot` antes.
- 22/23: `graph:path AppRoutes ProtectedRoute` → 1 hop; `graph:explain`/`graph:affected requireAal2` listam `create-operator`, `update-operator`.
- 24: `CLAUDE.md` = `@AGENTS.md`; `AGENTS.md:132-141` seção "Grafo de código (graphify)"; `docs/agentes/graphify.md` com bloco copiável.
- 25: `docs/graphify/README.md` (instalação, perfis, falhas, retirada); `README.md:36-45` vincula guia e plano.
- 41: `.github/workflows/graphify.yml` — actions pinadas por SHA, `graph:install` (lock com hashes), `graph:test/build/check/audit/benchmark/ratchet`, summary; `gh run list --workflow graphify.yml` → 6 runs recentes `completed success` (19/11/2026, PRs).
- 42: step `Diff graph against PR base (etapa 42)` com `fetch-depth: 0`, worktree do merge-base, `run.py diff --baseline`, upload `graph-diff`; `quality.graph_diff` compara IDs e tuplas (origem, destino, relação), não comunidades.

## Itens 🟨 / ❌ / ⚠️

| Fonte | Etapa/Item | Título | Status | O que falta exatamente | Evidência (arquivo:linha ou comando → saída) |
|---|---|---|---|---|---|
| Plano | 26 | Conjunto de perguntas de referência | 🟨 | Dataset só tem `expected_terms` (sem arquivos nem relações obrigatórias); nenhuma pergunta de deploy; nenhum caso "sem resposta/ambíguo"; revisão por segundo dev inexistente | `graphify-benchmark.json` (20 ids, nenhum `deploy`; só `expected_terms`); `enrich.py:_benchmark` só testa presença de termo no haystack; `graph:benchmark` → 20/20 |
| Plano | 27 | Resolução de aliases e barrels | ❌ | Nenhuma medição de acerto de `@/`, nenhuma fixture de reexport/lazy, nenhum adaptador | `grep -n "def test" scripts/graphify/tests/test_integration.py` → nenhum teste de alias/barrel; `health.json` → `dangling_endpoint_edges 3587` sem classificação por causa |
| Plano | 28 | Visão de rotas e providers | 🟨 | Guards, papéis, skeletons e consumidores de provider não são relacionados; extração é regex em uma linha (`<Route path=`), não AST | `enrich.py:_routes` / `_providers` (regex); `architecture.json` → 58 rotas, 5 providers, sem campos guard/role |
| Plano | 29 | Visão de funções Edge | 🟨 | URLs construídas estaticamente não mapeadas; chamada dinâmica vira `function: "unknown"` sem flag "não resolvida"; sem vínculo ao plano mestre de segurança | `enrich.py:_edge_functions` (regex `functions.invoke`); `architecture.json` → 33 consumidores, 1 `unknown` |
| Plano | 30 | Visão de testes e contratos | 🟨 | Imports relativos não resolvidos a módulo; sem distinção handler vs cópia de schema; fluxos críticos sem teste não apontados | `enrich.py:_test_contracts` (só `from '...'` e regex `zod|z\.|schema`); `test-contract-map.json.limitation` |
| Plano | 31 | Extração SQL histórica | 🟨 | Sem fixtures de PL/pgSQL, SQL dinâmico e objetos condicionais; `sql-history.json` é regex linha a linha (não parser); plano cita 218 migrations, hoje 246 | `enrich.py:_sql_history`; `overview.json` → `migration_files 246`; único teste SQL: `test_sql_migration_is_represented_without_database` |
| Plano | 33 | Rastrear as 100 etapas | 🟨 | Só IDs de etapas (50 + 100); `substeps_detected` = 0 em todos; sem matriz requisito→código→teste→ambiente; sem distinção planejado/local/commit/CI/runtime | `requirements-traceability.json` → `stages 50, master_stages 100`, nenhum `substeps_detected` > 0; `enrich.py:_requirements` |
| Plano | 34 | UI → API → banco | 🟨 | Candidatos regex (`.from(`/`.rpc(`/`functions.invoke`) sem ligação a contrato/handler/tabela; nenhuma jornada fim a fim validada | `enrich.py:enrich` → `data_access_candidates`; `architecture.json.limitation` |
| Plano | 35 | Segurança por operação | 🟨 | Não relaciona operação→auth requerida→papel/AAL; só lista guards por handler, menções a service_role e policies históricas; sem cruzamento com suíte negativa | `enrich.py:security`; `security-map.json.limitation` |
| Plano | 36 | Simulações e proveniência | 🟨 | Lista `Math.random` sem classificar ID vs métrica nem trilha página→persistência | `enrich.py` regex `\bMath\.random\s*\(`; `architecture.json.simulation_candidates` |
| Plano | 37 | Notificações e rotinas | 🟨 | Regex lexical (`notification|push|email|resend|webhook`); sem producer→preferência→handler→provider, sem outbox/dead-letter, sem distinção envio/entrega | `enrich.py:notification_hits`; `_sql_history` regex `cron.schedule|pg_cron|schedule` |
| Plano | 38 | Duplicação e ciclos | 🟨 | SCCs medidos (10) mas sem separar ciclos de tipos/barrels/execução, sem priorização por domínio nem proposta/regressão | `enrich.py:_cycles`; `cycle-report.json` → `strongly_connected_components 10` |
| Plano | 39 | Módulos candidatos a abandono | 🟨 | Fila estática (129) sem classificação candidato/confirmado/não verificável e sem revisão de carga dinâmica/reflexão | `dead-code-candidates.json` → 129 candidatos; `enrich.py:_dead_code_candidates` (exclui pastas por prefixo) |
| Plano | 40 | Visualizações por jornada | 🟨 | Só JSON lexical (5 views, cap 250 nós); sem HTML interativo, filtros por camada/confiança, "último build" ou link para diagnósticos | `enrich.py:_journeys`; `journey-views.json.limitation`; `graph.html` é agregado único (517 comunidades), sem jornadas |
| Plano | 43 | Ratchets de arquitetura | 🟨 | **Baseline desatualizada: `graph:ratchet -- --mode report` em main reporta `would_fail: true`** (3587 > 3415 unresolved; 523 > 490 paralelos) sem exceção — `--mode enforce` falharia hoje; não separa regressão nova de limitação antiga do parser; precisão em PR real não medida; ainda só `report` no CI | `npm run graph:ratchet -- --mode report` → `"would_fail": true`, 2 regressões `blocking: true`; `graphify-baseline.json` (`reviewed_on 2026-10-05`); `graphify.yml` step "non-blocking ratchet" |
| Plano | 44 | Atualização automática opcional | 🟨 | Existe ponte de hooks (`automation install-hooks`: post-commit/merge/checkout → `graphify-local mark`, pre-push → doctor), mas: não instalada, sem debounce/watcher, não reconstrói o grafo (só marca sujo), cadeia nunca gerou `graphify-local-out/` aqui; checkpoint de 10 commits sem evidência; plano/README/VALIDACAO dizem "não ativada/pendente" | `scripts/automation.mjs:1086-1124`; `node scripts/automation.mjs doctor --static` → `"hooks":"not_installed"`; `automation graph status` → `"status":"missing_graph"` exit 3; `ls graphify-local-out` → inexistente |
| Plano | 45 | Medir utilidade e economia | 🟨 | Sem comparação com/sem grafo, tempo mediano, hardware, cache quente/frio nem análise de respostas incompletas; benchmark só verifica presença de termos | `enrich.py:_benchmark` (`method: "Presença de termos esperados…"`); `benchmark.json` |
| Plano | 46 | MCP local opcional | ❌ | Nenhuma configuração stdio, lock MCP ou teste de conexão; CLI 0.9.48 não expõe subcomando `mcp` | `ls .mcp.json` → inexistente; `.venv-graphify/bin/graphify --help` → sem `mcp`; `grep -rni mcp docs/graphify scripts/graphify*` → só menções "planejado" |
| Plano | 47 | Evolução e rollback da ferramenta | ⚠️ | Mecanismo (pin + lock + `graph:diff`) existe e funciona; o ensaio 0.9.48→0.9.77→0.9.48 é só relato em VALIDACAO (sem log, baseline preservada ou lock da 0.9.77 versionados) — não reproduzível sem rede/instalação | `requirements.in`, `graphify.config.json` (0.9.48); `VALIDACAO.md` "Ensaio de upgrade/rollback" sem artefato anexado |
| Plano | 48 | Homologação por outro desenvolvedor | ⚠️ | Nenhum checklist assinado, log de instalação ou registro de dificuldades no repo; depende de pessoa externa | `grep -rn "checklist" docs/graphify/` → nada; VALIDACAO "Ainda não certificado" |
| Plano | 49 | Integridade e isolamento finais | 🟨 | Falta revisão independente e verificação de permissões efetivas do workflow/branch protection; `graph:audit` só checa existência de 8 arquivos/flags | `npm run graph:audit` → 8/8 (checks são `is_file()` + `static_only`); `gh api …/branches/main/protection/required_status_checks` → 403; `ci.yml:38-50` guarda artefatos em `supabase/functions` ✅ |
| Plano | 50 | Aceite e roadmap | 🟨 | Consolidação (VALIDACAO) desatualizada em testes, Python, métricas e HEAD; sem aceite técnico explícito nem anexos (logs/dataset revisado/homologação) | `VALIDACAO.md:1-3` (HEAD 2d424182, 05/10) vs HEAD a3d0c08; "15/15" vs `graph:test` 31 testes |
| Plano | 41 (sub-item 5/branch protection) | Exigência do job no merge | ⚠️ | Job roda e passa em PR, mas não é check obrigatório (AGENTS: único obrigatório é `Quality Gate ✅`); proteção não consultável com o token atual | `gh run list` → success; `gh api …protection/required_status_checks` → HTTP 403 |
| Plano | 42 (sub-item) | Casos rename/exclusão testados | 🟨 | Testes cobrem diff idêntico, JSON inválido e nó removido; não há caso explícito de renomeação nem de exclusão real de fonte entre dois builds | `test_integration.py:183-190`, `:344-357` |
| Transversal | 2 | Falhas de extração não mascaradas por verde | 🟨 | Pipeline paralelo em `contexto.yml` roda `uvx graphify update . --force` com `continue-on-error: true` (aceita grafo menor e ignora falha) fora do wrapper/manifest/health | `.github/workflows/contexto.yml:147-155` |
| Transversal | 3 | Local/commit/CI/runtime não se confundem | 🟨 | Marcadores [I]/[P] do plano e VALIDACAO não refletem o estado atual (baseline regressa, testes 31, Python 3.11) | ver "Divergências" |
| Plano | 24 (sub-item 3) | Guia copiável para Cline/Codex | 🟨 | README não traz snippet explícito para ferramentas que não leem CLAUDE/AGENTS; só remete aos arquivos | `docs/graphify/README.md:160-164` |

## Divergências doc × realidade

1. **`docs/graphify/VALIDACAO.md` desatualizado (05/10/2026, HEAD 2d424182)**: "`graph:test` 15/15" → hoje **31 testes** (`Ran 31 tests … OK`); "Python 3.12.13" → venv **3.11.18** (README exige 3.11; `graphify.local.json` `pythonVersion 3.11`); "1.277 fontes / 5.499 nós / 18.737 relações" → **1.358 / 6.963 / 21.491**; "232 migrations" → **246**; "4 providers" → **5**; "20 consumidores literais" → **33**; "3.415 / 490" → **3.587 / 523**; runs citados 37356507967–37360559734 → runs atuais 4451xxxxxxx–4459xxxxxxx.
2. **`graphify-baseline.json` vencida**: `reviewed_on 2026-10-05`; o snapshot de main já excede ambas as métricas → `ratchet --mode report` imprime `would_fail: true`. README promete "`--mode enforce` já disponível"; se ativado, bloqueia todo PR sem revisar a baseline.
3. **`docs/AUTOMACAO_LOCAL.md`**: lista 4 suites; `scripts/automation.config.json.testSuites` tem **5** (inclui `scripts/audit/audit.unit.mjs`). "Workflows anteriores preservados: 7" → há **12** workflows em `.github/workflows/`. "estado local fica em `.tools/graphify/local-state/`" → `graphify.local.json.state` = `.venv-graphify/graphify-local-state`. Registra `scripts/graphify/{corpus,enrich,pipeline,quality}.py` e `tests/test_integration.py` como "sem chamador literal; manter manual" — na verdade são importados por `run.py` e executados por todo `graph:*`/`graph:test`. `metadata` cita `.graphifyrc`, inexistente (tolerado pelo `validateConfig`).
4. **`contexto.yml:147-155`** executa um segundo pipeline Graphify (`uvx --from graphifyy[sql]==0.9.48 graphify update . --force`, `continue-on-error`) sem perfis, manifest, health ou lock — não citado em `docs/graphify/README.md`, no plano nem em VALIDACAO; só o `GRAPH_REPORT.md` resultante é copiado ao contexto.
5. **Plano etapa 44 [F] / VALIDACAO "hooks automáticos… pendentes" vs `scripts/automation.mjs`**: já existe `automation:install-hooks` com ponte em `.tools/repo-automation/` (post-commit/merge/checkout → `graphify-local mark`); AGENTS.md também cita `graphify-local.mjs`/`graphify-local-out/`. Os docs do Graphify ignoram essa cadeia; AUTOMACAO_LOCAL a descreve como entregue.
6. **`docs/graphify/README.md:160-164`**: diz que `PreToolUse` é "lembrete de consultar o grafo"; `.claude/settings.json` registra **dois** hooks `PreToolUse` (`Bash|Grep` → `graphify hook-guard search`; `Read|Glob` → `hook-guard read`) executando o binário do venv — comportamento ativo, não só lembrete.
7. **`docs/agentes/graphify.md:4`**: "comandos do dia a dia estão na seção 9 de `AGENTS.md`" — AGENTS.md não tem seções numeradas; a seção é "## Grafo de código (graphify)" (`AGENTS.md:132`).
8. **Plano etapa 31**: "218 migrations atuais" → 246 (`overview.json`). Etapa 02: grafo legado em `supabase/functions/_shared/graphify-out` já removido (README confirma; `ci.yml:38-50` guarda contra reaparecer).
9. **`scripts/graphify/run.py`**: para `ratchet --profile security`, a mensagem é "Grafo ainda não gerado (…/profiles/security/manifest.json ausente)" porque `check_snapshot` roda antes da validação de perfil (`run.py:52` vs `:73`); README diz que o comando "só existe para o perfil all" — a mensagem prevista nunca aparece sem snapshot do perfil.
10. **Scripts existentes não documentados em `docs/graphify/`**: `scripts/graphify-local.mjs` (+ `graphify-local.unit.mjs`, `graphify.local.json`), `automation:graph|status`. Comandos documentados em `docs/graphify/README.md` **todos existem** em `package.json:28-42` (15/15); nenhum comando `graph:*` fantasma encontrado nos docs (`grep -rnoE "graph:[a-z-]+" docs AGENTS.md README.md` → 15 nomes, todos reais).
11. **`docs/estado/BALANCO-DOCS-2026-10-28.md:14`** repete "28 I / 17 P / 5 F" do plano; esta auditoria dá 27 ✅ / 18 🟨 / 3 ❌ / 2 ⚠️ (43 cai de I para 🟨 pela baseline; 47 é ⚠️).
12. **`graphify.yml` só dispara em `pull_request`/`workflow_dispatch`** (não em push para main): o snapshot "verde" certifica o HEAD do PR, não a main pós-merge — o `graph:ratchet` em main (hoje regressivo) nunca é executado remotamente.

## Verificações que não puderam ser feitas

- Proteção de branch (`required_status_checks`): HTTP 403 com o token atual.
- Reprodução do ensaio de upgrade 0.9.77 (exige rede/instalação).
- Build dos perfis `security|frontend|backend` (`graph:build` proibido nesta auditoria; `graphify-out/profiles/` ausente localmente).

## B.5 — Inventário de estado, lotes 01–07 (produção, analytics, manutenção, estoque, operadores, auth, admin)

- Base: HEAD `a3d0c08` (= `main`), snapshot do banco real `origin/contexto:docs/contexto/supabase/` (coleta 2026-11-20).
- Método: leitura estática (grep/sed + `graph:query`), sem runtime. Marcadores originais ignorados; cada item reclassificado.
- Estrutura: (1) contagem por lote no topo de cada seção e consolidada ao final; (2) tabela exaustiva só de 🟨/❌/⬛/⚠️ dentro de cada lote; (3) e (4) consolidados ao final (e por lote).
- Legenda: ✅ ponta a ponta · 🟨 parcial · ❌ ausente/quebrado · ⬛ código morto · ⚠️ não verificável estaticamente · N/A.

## Achados transversais (afetam vários lotes — verificados no banco real)

1. **Realtime de Postgres Changes só existe para 2 tabelas**: `supabase_realtime` publica apenas `public.packaging_defects` e `public.packaging_tasks` (`contexto:docs/contexto/supabase/realtime.md`). Todo `postgres_changes` em `jobs`, `machine_predictions`, `efficiency_alert_history`, `maintenance_records`, `inventory_*`, `profiles`, `shift_*`, `notifications` etc. **nunca recebe evento em produção** (ex.: `tables/public/jobs.md` → "realtime (publication) | não"; `replica identity | default`). Todos os itens "Realtime de X ✅" dos inventários caem.
2. **Nenhum bucket de Storage existe** (`storage.md` → "_nenhum_"; README: `buckets | 0`). O código faz upload em `production-photos` (`src/components/operator/ProductionRegistrationModal.tsx:151`, `src/components/traceability/LotInspectionsTab.tsx:63`, `src/features/packaging/services/packagingService.ts:199`), `execution-evidence`/`tpm-evidences` (`src/features/maintenance/components/MaintenanceExecutionModal.tsx:273,299`) e `technical-documents`. **Todo upload de foto/evidência/documento falha em produção.**
3. **RPCs chamadas que não existem no banco**: `increment_job_lost_pieces` (`src/features/production/hooks/useProductionLosses.ts:99`, cai em fallback read-modify-write), `count_active_operators_since` e `count_running_machines` (`supabase/functions/metrics-collector/index.ts:36,51`). Todas as tabelas `.from('<tabela>')` do código existem no banco (diff `code_from` × `tables.md` vazio, exceto nomes de bucket).
4. `jobs` tem **4 triggers de auditoria** em UPDATE (`audit_jobs`, `tr_audit_job_changes`, `tr_audit_job_status`, `trigger_log_job_status_change` — `tables/public/jobs.md` §Triggers).

---

## Lote 01 — Produção e Jobs

**Contagem (75 itens: 69 linhas de tabela + 6 achados distintos): ✅ 34 · 🟨 26 · ❌ 3 · ⬛ 10 · ⚠️ 2 · N/A 0**

| Lote | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 01 | Listagem de jobs (query + Zod + realtime) | 🟨 | Query/Zod OK; o canal realtime nunca dispara: `jobs` não está na publication `supabase_realtime` | `src/features/jobs/hooks/useJobs.ts:43`; `contexto:supabase/realtime.md` (só packaging_*) |
| 01 | Realtime de `jobs` (invalidação de cache) | ❌ | Tabela fora da publication e `replica identity default` (a migration `REPLICA IDENTITY FULL` não vale em prod) | `contexto:supabase/tables/public/jobs.md` ("realtime (publication) \| não") |
| 01 | Mudança de status via `jobsService.updateStatus` (operator_id + actual_* + Bitrix) | 🟨 | Drag&drop do Kanban agora usa o serviço; ações rápidas, undo e ações em massa do Kanban e da Fila continuam gravando direto no PostgREST (sem `operator_id`/push Bitrix) | `src/features/jobs/hooks/useKanbanDragDrop.ts:121` (corrigido); `src/pages/KanbanBoard.tsx:185,194,229,251`; `src/pages/PendingQueue.tsx:254` |
| 01 | Push de status para Bitrix24 | 🟨 | Mesmo fio: só via `jobsService.updateStatus` (`edgeFunctionFetch('bitrix24-sync?action=push')`); quick actions/bulk/Fila não sincronizam | `src/features/jobs/services/jobsService.ts:111`; `src/pages/KanbanBoard.tsx:185,229` |
| 01 | Kanban: limite WIP | 🟨 | Só visual; `handleStatusChange` não consulta `wipLimit` | `src/pages/KanbanBoard.tsx:40-51`; `src/features/jobs/hooks/useKanbanDragDrop.ts:104-129` |
| 01 | Kanban: cobertura de todos os status | 🟨 | Sem coluna para `buffer`, `packaging`, `cancelled` | `src/pages/KanbanBoard.tsx:40-51` |
| 01 | Config. de thresholds no KanbanAIAdvisor | 🟨 | Salvar ainda sobrescreve `alert-thresholds` com 2 chaves (apaga as de Settings) e força `window.location.reload()` | `src/components/kanban/KanbanAIAdvisor.tsx:361-367`; `src/pages/SettingsPage.tsx:57` |
| 01 | Sequenciamento inteligente com ação | 🟨 | Usa `techniques.low/medium/high_threshold` como minutos (fallback 300/480/600), mas no banco real os defaults são 30/70/90 (%); `highT` calculado e não usado | `src/features/jobs/hooks/useSmartSequencingWithActions.ts:278-280`; `contexto:tables/public/techniques.md` (low 30, medium 70, high 90) |
| 01 | Sequenciamento — versão legada duplicada | 🟨 | `useSmartSequencing` ainda vivo em `KanbanMetricsBar`, `KanbanFiltersBar`, `EfficiencyDashboard`; nova versão no `SmartSequencingPanel`/`KanbanAIAdvisor` → números divergentes na mesma tela | `src/components/kanban/KanbanMetricsBar.tsx`; `src/pages/EfficiencyDashboard.tsx` |
| 01 | Colisão semântica `techniques.*_threshold` (achado) | 🟨 | Também em `useLoadBalancingWithActions` (`medium_threshold` usado como minutos de capacidade diária) | `src/features/analytics/hooks/useLoadBalancingWithActions.ts:112,143` |
| 01 | Dashboard de Eficiência de Planejamento | 🟨 | Badge `+2.4%` literal; fallback score 85 e OEE 75 inventados | `src/components/planning/PlanningEfficiencyDashboard.tsx:67,72,105` |
| 01 | Painel de saúde de capacidade por técnica | 🟨 | `DAILY_CAPACITY = 480` fixo | `src/hooks/useTechniqueCapacityAlerts.ts:27` |
| 01 | Detalhe de sugestão de IA (side panel) | 🟨 | Único botão é fechar; não aplica sugestão | `src/components/planning/AISuggestionDetails.tsx:146-151` |
| 01 | Reagendamento drag&drop semanal | 🟨 | Sem slot livre só emite `toast.warning` e grava assim mesmo (depende do trigger `check_job_overlap`, que existe em prod) | `src/features/jobs/hooks/useWeeklyDragDrop.ts:67-74` |
| 01 | Registro de produção (finalizar com qtd/perdas/fotos) | 🟨 | Qtd/perdas gravam; upload de fotos falha: bucket `production-photos` não existe | `src/components/operator/ProductionRegistrationModal.tsx:151-156`; `contexto:supabase/storage.md` |
| 01 | Fotos de produção | ❌ | Bucket `production-photos` inexistente em prod → nenhuma foto é salva/exibida | idem |
| 01 | Triagem de defeitos + foto (embalagem) | 🟨 | Defeito grava; foto vai para bucket inexistente | `src/features/packaging/services/packagingService.ts:199-206` |
| 01 | Auditoria paralela `job_status_audit` / 2 triggers | 🟨 | Agora são 4 triggers de auditoria em `jobs`; `job_status_audit` só lida em `useDetailedAuditTrail` | `contexto:tables/public/jobs.md` §Triggers; `src/features/admin/hooks/useDetailedAuditTrail.ts:49` |
| 01 | Auditoria automática de mudança de status (integração) | 🟨 | Redundância (4 triggers / 3 tabelas) | idem |
| 01 | Retorno do fluxo de embalagem para o job | 🟨 | Defeito `rework` agora cria job de retrabalho via trigger `on_packaging_defect_create_rework_job`; mas nada grava `jobs.status='packaging'` (embalagem vive só em `packaging_tasks`) | `contexto:supabase/functions.md` (`on_packaging_defect_create_rework_job`); grep `status: 'packaging'` só em `packagingService.ts:150` (packaging_tasks) |
| 01 | Status `buffer` do job | ⬛ | Nenhuma escrita; contador sempre 0 | `src/features/jobs/hooks/useSchedulingData.ts:195` |
| 01 | `useMachineStatusHub` | ⬛ | Só barrel + definição | `src/features/production/index.ts`; `src/features/production/hooks/useMachineStatusHub.ts` |
| 01 | `useMachineDowntime` / tabela `machine_downtime` | ⬛ | Só o próprio hook toca a tabela (existe em prod, 9 colunas) | `src/features/production/hooks/useMachineDowntime.ts` |
| 01 | `usePaginatedJobs` | ⬛ | Só barrel + definição | `src/features/jobs/index.ts:4` |
| 01 | `useRecordDuplication` | ⬛ | Nenhum import | `src/features/jobs/hooks/useRecordDuplication.ts` |
| 01 | `lotSchema`/`lotFormSchema` | ⬛ | Só `src/schemas/index.ts` reexporta | `src/features/jobs/types/lot.schema.ts` |
| 01 | `jobFormSchema`/`JobFormData` | ⬛ | Sem consumidor; `NewJobPage` usa schema local | `src/features/jobs/types/job.schema.ts`; `src/pages/NewJobPage.tsx:30` |
| 01 | `OperatorsService` / `MaintenanceService` | ⬛ | Só a definição (nem o barrel referencia mais por nome em uso) | `src/features/production/services/operatorsService.ts`, `maintenanceService.ts` |
| 01 | `CalendarSkeleton` | ⬛ | Só definição | `src/components/calendar/CalendarSkeleton.tsx` |
| 01 | RPC `get_packaging_manifest` | ⬛ | Existe em prod, zero chamadores | `contexto:supabase/functions.md`; grep em `src/` vazio |
| 01 | Tabelas `packaging_waste` / `packaging_equipment` | ❌ | Tabela fantasma: só em migration, **não existe no banco real** e sem consumidor | `supabase/migrations/20260802113432_*`; ausente em `contexto:supabase/tables.md` |
| 01 | Cálculo de OEE base (`oeeCalculations`) | 🟨 | `PLANNED_MINUTES_PER_DAY = 11*60` fixo; OEE = 100 sem jobs finalizados | `src/features/production/services/oeeCalculations.ts:19,68` |
| 01 | Tendência de OEE em `useSchedulingData` | 🟨 | Dia sem tempo real → `oee = 100` | `src/features/jobs/hooks/useSchedulingData.ts:240` |
| 01 | `auto-promote-jobs`: alvo do buffer | 🟨 | `BUFFER_TARGET = 3` fixo; UI mostra `buffer_size` da config | `supabase/functions/auto-promote-jobs/index.ts:5,86`; `src/features/jobs/hooks/useAutoBufferPromotion.ts:20` |
| 01 | `promoteForTechnique(techniqueId)` | 🟨 | Edge function nunca lê `techniqueId` (grep vazio) → promove todas | `src/features/jobs/hooks/useAutoBufferPromotion.ts:26-28`; `supabase/functions/auto-promote-jobs/index.ts` |
| 01 | Detecção de jobs travados na edge function | 🟨 | Só `console.warn` ("In a real scenario…") | `supabase/functions/auto-promote-jobs/index.ts:158-160` |
| 01 | Pull de deals Bitrix24 → `jobs` | ⚠️ | Código existe; execução depende de OAuth/tokens em runtime | `supabase/functions/bitrix24-sync/index.ts` |
| 01 | Edge `erp-api` | ⚠️ | Deployada (v92), sem chamador interno (API externa); consumidor externo não verificável | `contexto:supabase/edge-functions.md`; grep `erp-api` em `src/` vazio |
| 01 | Colisão de tipos no barrel (`SequencingSuggestion`/`ColorGroup` 3×) | 🟨 | Ainda declarados 3 vezes; só o re-export explícito resolve | `src/features/jobs/types/sequencing.ts:3,9`; `useSmartSequencing.ts:28,45`; `useSmartSequencingWithActions.ts:15,37`; `src/features/jobs/index.ts:34` |
| 01 | Validação duplicada de job (`NewJobPage` schema local) | 🟨 | Schema local concorrente | `src/pages/NewJobPage.tsx:30` |
| 01 | Imports profundos contra a convenção de barrel | 🟨 | Persistem | `src/pages/PendingQueue.tsx:2,36`; `src/features/packaging/components/PackagingSlaOverridesManager.tsx:18` |

**Corrigidos desde o inventário (lote 01):** KanbanAIAdvisor (botões "Aplicar Sequenciamento"/"Mover OS" agora têm `onClick`, `KanbanAIAdvisor.tsx:231,274`); Drag&drop do Kanban via `jobsService.updateStatus` (parcial do item maior); Cron fallback de promoção (`auto-promote-jobs-fallback`, `*/5`, auth por `x-cron-secret` — `auto-promote-jobs/index.ts:19-28`); Trigger `on_job_finished_promote` (usa `app_private.runtime_config` e `x-cron-secret`); RPC `auto_reassign_stale_packaging_tasks` (agendada: cron id 12 `*/5`); RLS permissiva de `jobs` (agora `has_any_active_role()`/coordinator/manager/operador da máquina); Defeito "rework" devolvendo trabalho (trigger cria job de retrabalho).

**✅ derrubados (lote 01):** Listagem de jobs com realtime; Realtime de `jobs`; Sequenciamento inteligente com ação; Registro de produção (fotos); Fotos de produção; Triagem de defeitos + foto.

---

## Lote 02 — Analytics e OEE

**Contagem (90 itens = 75 funcionalidades + 15 integrações; achados são duplicatas das linhas): ✅ 45 · 🟨 25 · ❌ 12 · ⬛ 8 · ⚠️ 0 · N/A 0**

Achado novo: **`LOVABLE_API_KEY` não existe entre os secrets das Edge Functions** (`contexto:supabase/edge-functions.md` §Secrets lista só `CRON_SECRET`, `CSP_REPORT_ALLOWED_HOSTS`, `SUPABASE_*`). `ml-predictions` lança `"LOVABLE_API_KEY not configured"` antes de qualquer cálculo (`supabase/functions/ml-predictions/index.ts:17,22`).

| Lote | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 02 | Leitura de `kpi_alerts` | ⬛ | Tabela escrita (~7,1 mil linhas em prod) e nunca lida; zero refs em `src/` fora de `types.ts` | `contexto:supabase/stats.md` (kpi_alerts ~7.1k); `src/features/production/hooks/useOEEAlerts.ts:70` |
| 02 | RPC `check_and_notify_kpi_alert` | 🟨 | Escreve em `kpi_alerts` sem leitor | idem |
| 02 | Simulador OEE | 🟨 | Estado local; nada salvo/comparado | `src/pages/OEEDashboard.tsx:126,483` |
| 02 | Export OEE em Excel | ❌ | `downloadReport('excel')` é stub (`logger.debug`) e a página mostra `toast.success` mesmo assim | `src/features/production/hooks/useOEE.ts:533-536`; `src/pages/OEEDashboard.tsx:163-165` |
| 02 | Consumíveis por estúdio | ❌ | `consumables` sempre `[]`, sem fonte de dados | `src/features/production/hooks/useOEE.ts:349-360` |
| 02 | Health score por estúdio | 🟨 | `healthScore = OEE` arredondado | `src/features/production/hooks/useOEE.ts:356` |
| 02 | "AI Hyper Insights" | ❌ | Array literal `INSIGHTS` com números inventados, ainda renderizado na aba Insights | `src/features/analytics/components/oee/HyperInsights.tsx:16-40`; `src/pages/OEEDashboard.tsx:97,487` |
| 02 | PredictiveAlerts na tela OEE | 🟨 | Botões "Agendar Manutenção"/"Ignorar" sem `onClick`; é threshold, não predição | `src/features/analytics/components/oee/PredictiveAlerts.tsx:66,69` |
| 02 | OEERecommendations | 🟨 | Texto fixo fora do domínio ("esteiras", "bicos injetores") | `src/features/analytics/components/oee/OEERecommendations.tsx:37,47` |
| 02 | Metas de KPI editáveis | 🟨 | `useState` sem persistência | `src/pages/KPIDashboard.tsx:50` |
| 02 | Previsão 7 dias (KPIPrediction) | 🟨 | Média repetida + `confidence: 0.9 - i*0.05` inventada | `src/features/analytics/hooks/useKPIs.ts:338` |
| 02 | Dashboard Executivo | 🟨 | `averageCycleTime`, `maintenanceCompleted`, `maintenancePending`, `averageDowntime` = 0 "Placeholder" | `src/features/analytics/hooks/useExecutiveDashboard.ts:169-175` |
| 02 | OEE por máquina (Executivo) | 🟨 | Lê `machine_health_metrics.oee_score`; nenhum writer (insert/upsert) em código/edge → sempre 0 | `src/features/analytics/hooks/useExecutiveDashboard.ts:159` |
| 02 | Eficiência do top operador | 🟨 | Denominador `jobs * 100` (assume 100 pç/job) | `src/features/analytics/hooks/useExecutiveDashboard.ts:316` |
| 02 | Meta global do Executivo | 🟨 | `useState(85)` + toast; não persiste | `src/pages/ExecutiveDashboard.tsx:43,96-104` |
| 02 | Drill-down dos cards do Executivo | ❌ | Só `toast.info('Drill-down: …')` | `src/features/analytics/components/executive/ExecutiveNorthStar.tsx:15`; `ExecutiveChartsRow1.tsx:12,71` |
| 02 | BIAIInsights ("Neural Analytics") | 🟨 | `avgPiecesPerHour = 52`, `toDoJobs * 85`, textos fixos ("12%", "Studio Alfa") | `src/features/analytics/components/bi/BIAIInsights.tsx:57-58,77,82` |
| 02 | "Simulador Preditivo" do BI | 🟨 | `setTimeout` + `OEE × 1,12` (agora rotulado "Estimativa") | `src/features/analytics/components/bi/BIAIInsights.tsx:42-44,311` |
| 02 | AIInsights ("Gerados por IA") | 🟨 | Regras if/else com rótulo de IA | `src/features/analytics/components/bi/AIInsights.tsx:69` |
| 02 | BIComparisonView | ⬛ | Só barrel | `src/features/analytics/index.ts` |
| 02 | SPC Cp/Cpk / histórico | 🟨 | `spc_capability_history` só lida, nunca escrita | `src/features/analytics/hooks/useSPC.ts:137` |
| 02 | SPC Western Electric / Run Rules | 🟨 | Regra de tendência dispara com 6 pontos (`countTrend` inicia em 1, `>= 6`) em vez de 7 | `src/features/analytics/hooks/useSPC.ts:399-405` |
| 02 | ML — geração de predições | ❌ | Edge `ml-predictions` aborta: secret `LOVABLE_API_KEY` ausente em prod | `supabase/functions/ml-predictions/index.ts:22`; `contexto:supabase/edge-functions.md` §Secrets |
| 02 | Edge `ml-predictions` → Lovable AI Gateway | ❌ | idem | idem |
| 02 | Fallback determinístico do `ml-predictions` | 🟨 | `confidence: 60` fixo, mesmo `model_version` da IA; inalcançável enquanto o secret faltar | `supabase/functions/ml-predictions/index.ts:208,247` |
| 02 | `prediction_history` (acurácia) | ⬛ | Só leitura; zero writer | `src/features/analytics/hooks/useMLPredictions.ts` |
| 02 | Realtime de predições ML | ❌ | `machine_predictions` fora da publication | `contexto:supabase/realtime.md` |
| 02 | Realtime de alertas de eficiência | ❌ | `efficiency_alert_history` fora da publication | idem |
| 02 | Realtime de manutenção (MTBF) | ❌ | `maintenance_records` fora da publication | idem |
| 02 | AI Financial Advisor (ABC) | 🟨 | "Redução de 10% no setup → ~3,5%" inventado | `src/components/abc/AIFinancialAdvisor.tsx:44` |
| 02 | Report Builder — agendamento por e-mail | ❌ | A fachada desabilitada foi removida; não há agendamento nem chamada a `send-email-report` | grep "Agendamento" em `src/pages/ReportBuilderPage.tsx` vazio |
| 02 | Balanceamento de carga + aplicar | 🟨 | `useLoadBalancingWithActions` usa `technique.medium_threshold` (70 em prod, %) como minutos/dia | `src/features/analytics/hooks/useLoadBalancingWithActions.ts:112,143` |
| 02 | Dashboard de energia | 🟨 | Fator CO₂ 0,088 fixo; `energyScore` sem base | `src/features/analytics/hooks/useEnergy.ts:206` |
| 02 | AI Energy Advisor | 🟨 | "~4%" e "15 kg/árvore" constantes | `src/features/analytics/components/energy/AIEnergyAdvisor.tsx:39,49` |
| 02 | Digital Twin — KPIs | 🟨 | Fallback `92.4`; botões "Resetar Simulação"/"Iniciar What-If" sem `onClick` | `src/pages/DigitalTwin.tsx:28,53-60` |
| 02 | Simulation Dashboard | 🟨 | Harness de fuzz de webhook rotulado como analítico | `src/lib/simulation.ts` |
| 02 | Widget `QuickActions` | ⬛ | Sem importador | `src/components/dashboard/QuickActions.tsx` |
| 02 | Botões "Histórico"/"Otimizar" do Efficiency | ❌ | `<Button>` sem `onClick` | `src/pages/EfficiencyDashboard.tsx:65,67` |
| 02 | `calculate-inventory-intelligence` | 🟨 | Retorna `accuracy: 98.5 // Simulated` | `supabase/functions/calculate-inventory-intelligence/index.ts:98` |
| 02 | `metrics-collector` → `system_metrics` | ⬛ | Sem cron em prod (`cron.md` não o lista), sem caller, sem leitor | `contexto:supabase/cron.md`; refs `system_metrics` só na própria edge |
| 02 | RPCs `count_active_operators_since` / `count_running_machines` | ❌ | Não existem no banco real (só migration) | `supabase/functions/metrics-collector/index.ts:36,51`; ausentes em `contexto:supabase/functions.md` |
| 02 | `send-email-report` | ⬛ | Zero caller em `src/` e cron; sem `RESEND_API_KEY` nos secrets | grep vazio; `contexto:edge-functions.md` §Secrets |
| 02 | `calculate-rankings` → `operator_rankings`/`operator_achievements` | ⬛ | Único `functions.invoke` está numa mutation (`calculateRankings`) que nenhum componente chama; não há cron em prod | `src/hooks/useGamification.ts:131-133,262`; grep `calculateRankings` em `.tsx` vazio; `contexto:supabase/cron.md` |
| 02 | `excel-export` | ⬛ | Zero caller | grep `excel-export` em `src/` vazio |
| 02 | `pdf-generator` | 🟨 | Devolve `text/plain`, não PDF | `supabase/functions/pdf-generator/index.ts:6-10` |

**Corrigidos desde o inventário (lote 02):** Receita estimada/custo de perdas (usa `business_config.price_per_piece` + custo médio ABC, `useKPIs.ts:166-172,405`); Indicador "última atualização" do BI (sem `Math.random`); "Projeção ROI IA" (usa `averageUnitCost` do ABC, `BIPredictiveROI.tsx:14-21`); SPC "Plano de Ação IA" (regras sobre Cp/Cpk e run rules reais, `SPCDashboard.tsx:102-125`).

**✅ derrubados (lote 02):** SPC Run Rules (off-by-one); ML — geração de predições; Edge `ml-predictions`; Realtime de predições ML; Realtime de alertas de eficiência; Realtime de manutenção; Balanceamento de carga + aplicar sugestões; `calculate-rankings` (edge sem chamador efetivo).

---

## Lote 03 — Manutenção (TPM) e Máquinas

**Contagem (76 itens = 61 funcionalidades + 15 integrações): ✅ 41 · 🟨 15 · ❌ 13 · ⬛ 6 · ⚠️ 1 · N/A 0**

Achado novo: **secrets de envio ausentes em prod** — `RESEND_API_KEY` (send-tpm-email, send-loss-risk-alert, tpm-notifications, daily-maintenance-summary, cron-alert-email, send-email-report), `WEBHOOK_API_KEY`, `VAPID_*`, `LOVABLE_API_KEY` não constam em `contexto:supabase/edge-functions.md` §Secrets. Nenhum e-mail/alerta externo sai do sistema.

| Lote | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 03 | Realtime de schedules/records/alerts | ❌ | Tabelas `maintenance_*` fora da publication `supabase_realtime` | `src/features/maintenance/hooks/useTPMData.ts:17-25`; `contexto:supabase/realtime.md` |
| 03 | Canais realtime do domínio | ❌ | idem (+ `tpm_parameter_alerts`) | `src/features/maintenance/components/TPMParameterAlerts.tsx:62` |
| 03 | Notificações push realtime de alertas TPM | ❌ | Depende de realtime em `maintenance_alerts` (não publicado) | `src/features/notifications/hooks/useTPMNotifications.ts:233-249` |
| 03 | Criação de agendamento | 🟨 | Só INSERT; sem editar/excluir/desativar agendamento | `src/features/maintenance/hooks/useTPMLifecycleMutations.ts:32`; grep update/delete em `maintenance_schedules` só no recálculo de aprovação |
| 03 | Modal de execução (fotos/assinatura) | 🟨 | Uploads vão para buckets `execution-evidence`/`tpm-evidences` inexistentes | `src/features/maintenance/components/MaintenanceExecutionModal.tsx:273,299`; `contexto:supabase/storage.md` |
| 03 | Storage de evidências TPM | ❌ | Nenhum bucket existe em prod | idem |
| 03 | Solicitação de correção ao técnico | 🟨 | Grava `correction_requested`, mas não há fluxo de reenvio pelo técnico nem badge no histórico | `src/features/maintenance/hooks/useTPMApprovalMutations.ts:96`; grep `correction_requested` só em `ExecutionRecordView.tsx:54`, `ExecutionDetailsModal.tsx:268` |
| 03 | Alertas preditivos por IA ("Verificar Alertas") | 🟨 | `ml-predictions` falha (sem `LOVABLE_API_KEY`), erro vira `logger.warn` e o usuário vê "Nenhum novo risco detectado" | `src/features/maintenance/hooks/useTPMAlertMutations.ts` (~:98,116) |
| 03 | Edge `ml-predictions` (TPM) | ❌ | Secret ausente | `supabase/functions/ml-predictions/index.ts:22` |
| 03 | Saúde preditiva por máquina | 🟨 | `confidence * 100` sobre coluna já 0-100; e não há predições geradas | `src/features/maintenance/components/PredictiveHealthCard.tsx:88` |
| 03 | "Telemetria / Sensores Virtuais" | ❌ | 100% `Math.random()`, ainda renderizado no TPM | `src/features/maintenance/components/VirtualSensorPanel.tsx:33-42`; `src/pages/TPMDashboard.tsx` |
| 03 | Card "Monitoramento Ativo" | ❌ | "OK"/"OK"/"Nominal" literais | `src/pages/TPMDashboard.tsx:307-322` |
| 03 | Teste de notificação (email/WhatsApp/push) | 🟨 | Grava log `status: 'success'` e toast "enviada" sem enviar e-mail/WhatsApp | `src/features/notifications/hooks/useTPMNotifications.ts:210,225` |
| 03 | Templates de notificação TPM | 🟨 | CRUD/publicação real; nenhuma edge lê `tpm_notification_templates_published` | grep em `supabase/functions/` vazio |
| 03 | Fila de notificações TPM + retentativa | 🟨 | Nada enfileira (zero INSERT em `tpm_notification_queue`) | grep insert vazio |
| 03 | Configurações de severidade | 🟨 | CRUD sem consumidor | refs `tpm_severity_configs` só em `TPMSeverityConfigs.tsx` |
| 03 | Digital Twin (página) | 🟨 | Fallback `92.4`; badge "SECURE HASH: 100% OK" | `src/pages/DigitalTwin.tsx:28,51` |
| 03 | Digital Twin — Mapa do chão | 🟨 | `load/temp/efficiency` por `Math.random()` | `src/components/digital-twin/FactoryFloorMap.tsx:91-93` |
| 03 | Digital Twin — Supply Chain | 🟨 | Provedor/ETA "4h"/"98%" fabricados | `src/components/digital-twin/SupplyChainPanel.tsx:29-33,85` |
| 03 | Digital Twin — What-If Cost | 🟨 | ×0,65 / ×1,1 fixos | `src/components/digital-twin/CostSimulationCard.tsx:16-17` |
| 03 | Digital Twin — "Insight Espacial IA"/"Alertas de Espelhamento" | ❌ | Texto fixo e `[1, 2].map` falsos | `src/pages/DigitalTwin.tsx:130,145` |
| 03 | Digital Twin — botões inertes | ❌ | "Resetar Simulação"/"Iniciar What-If"/"Ver Detalhes" sem `onClick` | `src/pages/DigitalTwin.tsx:53-60` |
| 03 | `AutonomousEventLog` | ❌ | Eventos sorteados por `Math.random()`, rotulado LIVE; usado no Executivo | `src/components/autonomous/AutonomousEventLog.tsx:41`; `src/features/analytics/components/executive/ExecutiveNorthStar.tsx` |
| 03 | "Manutenção autônoma" (pilar TPM) | ❌ | Inexistente | — |
| 03 | `MachineDetailsModal` | ⬛ | Sem importador | `src/components/machines/MachineDetailsModal.tsx` |
| 03 | Tabela `tpm_executions` | ⬛ | Só fallback legado em `send-loss-risk-alert` | `supabase/functions/send-loss-risk-alert/index.ts:78` |
| 03 | Tabela `tpm_execution_checklist` | ❌ | Fantasma: só em migration, **não existe no banco real** | ausente em `contexto:supabase/tables.md` |
| 03 | `tpm_execution_audit_logs` + trigger | ⬛ | Zero refs; trigger em tabela sem linhas | grep vazio |
| 03 | Edge `tpm-notifications` | ⬛ | Stub removido (agora falha honesto sem provedor), mas sem caller, sem cron, sem produtor de fila e sem `RESEND_API_KEY` | `supabase/functions/tpm-notifications/index.ts:66,92-95`; `contexto:cron.md` |
| 03 | Edge `send-tpm-email` | 🟨 | Auth corrigida (`requireCronSecret`) e trigger via `runtime_config`; sem `RESEND_API_KEY` não envia | `supabase/functions/send-tpm-email/index.ts:18,36,107` |
| 03 | Trigger `on_tpm_execution_alert` → `send-loss-risk-alert` | 🟨 | Agora dispara (RPC `complete_maintenance_record` insere em `tpm_execution_alerts`); a edge não envia sem `RESEND_API_KEY`/`WEBHOOK_API_KEY` | `contexto:functions/public/complete_maintenance_record*.sql:35`; `tables/public/tpm_execution_alerts.md` §Triggers |
| 03 | `check_tpm_schedules_notifications()` | ⬛ | Corpo vazio em prod | `contexto:functions/public/check_tpm_schedules_notifications*.sql` |
| 03 | `process_tpm_notifications_cron()` | ⬛ | Corpo `NULL;` em prod | `contexto:functions/public/process_tpm_notifications_cron*.sql` |
| 03 | Agendamento pg_cron de rotina TPM | ❌ | `cron.md` tem 7 jobs, nenhum TPM | `contexto:supabase/cron.md` |
| 03 | Frota de 52 máquinas | ⚠️ | Seed cria 9; heatmap corta em 48; `stats.md` é aproximado | `src/components/machines/FactoryHeatmap.tsx:69`; `supabase/functions/send-tpm-email/index.ts:123` |

**Corrigidos desde o inventário (lote 03):** Conclusão de manutenção (FKs `tpm_execution_*`/`tpm_parameter_alerts` realinhadas para `maintenance_records` + RPC atômica `complete_maintenance_record`); Alertas de parâmetro fora de faixa; QR Code de máquina (botão falso "Enviar" removido, `MachineQRDialog.tsx`); Widget "Holographic Reliability" (removido); Testes E2E de manutenção (reescritos, `tests/e2e/maintenance.spec.ts`); RLS das tabelas do domínio (sem `USING (true)` em prod); Trigger de loss-risk (agora alcançável).

**✅ derrubados (lote 03):** Realtime de schedules/records/alerts; Canais realtime do domínio; Notificações push realtime de alertas TPM; Edge `ml-predictions`.

---

## Lote 04 — Estoque, Rastreabilidade, Logística e Documentos

**Contagem (68 itens = 59 funcionalidades + 9 integrações): ✅ 23 · 🟨 18 · ❌ 17 · ⬛ 9 · ⚠️ 0 · N/A 1**

| Lote | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 04 | Cadastro de item de estoque (CRUD) | ❌ | Botão "Novo Item" removido; não existe create/update/delete de item no front | `src/pages/InventoryPage.tsx:129` (comentário "removido") |
| 04 | Registro de movimentação IN/OUT | ❌ | `inventory_movements` em prod só tem policy SELECT → INSERT negado por RLS | `contexto:supabase/policies.md` (linha `inventory_movements` única); `src/features/inventory/hooks/useInventory.ts:108-109` |
| 04 | Rollback de movimentação | ❌ | Sem policy DELETE em `inventory_movements` | `src/features/inventory/hooks/useInventory.ts:128-129` |
| 04 | Transferência entre localizações | 🟨 | UPDATE de `inventory_items.location` passa; INSERT do histórico em `inventory_movements` é negado → estado inconsistente | `src/features/inventory/hooks/useInventory.ts:152,166` |
| 04 | Mapa WMS | 🟨 | Grade A–D × 1–4 literal; sem tabela de localizações | `src/components/inventory/WarehouseMap.tsx:26-27` |
| 04 | "Sugestões de Re-alocação (AI)" | ❌ | Texto fixo "Tinta Azul… B4 para A1"; botão só `toast.success` | `src/pages/InventoryPage.tsx:237,240` |
| 04 | Edge `calculate-inventory-intelligence` | 🟨 | Média simples 30d; `accuracy: 98.5 // Simulated`; sem cron | `supabase/functions/calculate-inventory-intelligence/index.ts:98`; `contexto:cron.md` |
| 04 | Modal "Validação de Previsão IA" | 🟨 | Acurácia 94.2→98.5 cravada, "0.8 dias", "124", "+1.2%" literais | `src/features/inventory/components/inventory-page/AIPredictionValidationModal.tsx:19,24,44,51,58` |
| 04 | Etiqueta QR de item | 🟨 | Scanner aceita só `type === "job"` | `src/components/qrcode/QRScanner.tsx:100` |
| 04 | Etiquetas QR em lote | 🟨 | Idem + botão `Maximize2` sem `onClick` | `src/features/inventory/components/inventory-page/BatchQRLabelModal.tsx:79` |
| 04 | Curva ABC de estoque | ❌ | Inexistente | — |
| 04 | Cadastro de fornecedores | ❌ | Inexistente (só texto livre `supplier`) | `src/components/traceability/LotComponentsTab.tsx` |
| 04 | Ligação estoque ↔ ficha técnica (`inventory_item_id`) | ⬛ | Coluna sem uso no código | grep vazio em `src/` |
| 04 | Estoque offline | ❌ | `create_lot`/movimentação não tratados em `useOfflineSync` | `src/lib/offlineStorage.ts:21`; `src/hooks/useOfflineSync.ts:10` |
| 04 | `produced_quantity` do lote | 🟨 | Só leituras; nenhuma escrita/trigger | `src/components/traceability/LotDetailsModal.tsx:47` |
| 04 | Componentes de lote / BOM | 🟨 | `material_id` nunca preenchido; texto livre | `src/components/traceability/LotComponentsTab.tsx` (grep `material_id` vazio) |
| 04 | Movimentações de lote | 🟨 | Insert não preenche `performed_by`; sem trigger em `lot_movements` | `src/features/inventory/hooks/useTraceability.ts:276-281`; `contexto:tables/public/lot_movements.md` §Triggers "_nenhum_" |
| 04 | Inspeções de qualidade por lote (com fotos) | 🟨 | Registro grava; fotos vão para bucket inexistente | `src/components/traceability/LotInspectionsTab.tsx:63` |
| 04 | "Blockchain Integrity Monitor" | ❌ | Blocos/hashes/"12 ms"/"SLA 100%" literais | `src/components/traceability/BlockchainIntegrityCard.tsx:23,58,63` |
| 04 | Assinatura eletrônica (21 CFR Part 11) | ❌ | Senha nunca validada ("Em um sistema real…" + `setTimeout`) | `src/components/traceability/ElectronicSignatureDialog.tsx:48-49` |
| 04 | Exportação CSV de rastreabilidade | 🟨 | `join(';')` sem escape | `src/pages/TraceabilityPage.tsx:196` |
| 04 | `LotLabelPrint` | ⬛ | Nem importado mais (só citado em comentário) | `src/components/qrcode/JobQRCode.tsx:104` |
| 04 | `CreateLotModal` | ⬛ | Sem importador | `src/components/traceability/CreateLotModal.tsx` |
| 04 | `TraceabilityService` | ⬛ | Só a definição | `src/features/inventory/services/traceabilityService.ts` |
| 04 | Filtro por período (`dateFrom`/`dateTo`) | ⬛ | Setters removidos: `const [dateFrom] = useState('')` — filtro morto | `src/pages/TraceabilityPage.tsx:70-71,104-105` |
| 04 | Histórico de scans (realtime) | 🟨 | Lista/filtros OK; realtime em `qr_scan_history` nunca dispara (fora da publication) | `src/components/qrcode/ScanHistory.tsx:26`; `contexto:realtime.md` |
| 04 | Supabase Realtime do domínio | ❌ | Única assinatura (scans) não recebe eventos | idem |
| 04 | Transportadoras | 🟨 | Sem CRUD (só seed) | refs `shipping_providers` só no select |
| 04 | Custos de frete | 🟨 | Só `freight_cost` editável; `insurance_cost`/`tax_cost` sem input | grep `insurance_cost` em `src/components/logistics/` vazio |
| 04 | Tabela `shipment_costs` | ❌ | Fantasma: migration existe, **tabela não existe no banco real**, zero consumidor | ausente em `contexto:supabase/tables.md` |
| 04 | Aba "Análise de Custos" | 🟨 | "8.4%", "Expresso Veloz… 15%", "CT-e Validados" fictícios | `src/pages/LogisticsPage.tsx:376,380,395` |
| 04 | Aba "Auditoria" da logística | ❌ | Placeholder "Hyper-Audit Hash Chain"/"21 CFR Part 11" | `src/pages/LogisticsPage.tsx:421-422` |
| 04 | KPI "Eficiência Logística" | ❌ | `94.2%` literal | `src/pages/LogisticsPage.tsx:162` |
| 04 | Portal público de rastreamento (`/track`) | ❌ | Rota pública consulta `jobs`/`shipments` como `anon`, mas as policies SELECT exigem `authenticated` + `has_any_active_role()` → cliente sem login não vê nada | `src/pages/PublicTrackingPage.tsx:89-99`; `contexto:tables/public/jobs.md` §Policies; `policies.md:228,230` |
| 04 | Documentos — upload | ❌ | Bucket `technical-documents` não existe em prod | `src/hooks/useDocuments.ts`; `contexto:supabase/storage.md` |
| 04 | Storage `technical-documents` | ❌ | idem | idem |
| 04 | Storage `production-photos` | ❌ | idem | idem |
| 04 | Documentos — listar/visualizar/baixar/excluir | 🟨 | Lista lê `technical_documents`; visualizar/baixar dependem do bucket inexistente | `src/components/documents/DocumentViewer.tsx` |
| 04 | Documentos — aprovação/rejeição | ⬛ | `approveDocument`/`rejectDocument` sem caller | `src/hooks/useDocuments.ts` |
| 04 | Documentos — versionamento | ⬛ | `createVersion`/`useDocumentVersions` sem caller | `src/hooks/useDocuments.ts` |
| 04 | Edge `image-optimizer` | ⬛ | Stub 501, sem caller (2 linhas: funcionalidade + integração) | `supabase/functions/image-optimizer/index.ts` |
| 04 | Permissões RBAC de estoque | 🟨 | Só `inventory:adjust` usado na UI | `src/features/inventory/components/inventory-page/InventoryCard.tsx:175` |

**Corrigidos desde o inventário (lote 04):** Validação de estoque insuficiente no servidor (trigger `tr_validate_inventory_stock` checa `type='OUT'` contra saldo — `contexto:functions/public/validate_inventory_stock*.sql:11-17`); Botão decorativo "Novo Item" (removido — mas o CRUD continua ausente); Interpolação em `.or()` do `/track` (agora `.eq()` parametrizado).

**✅ derrubados (lote 04):** Inspeções de qualidade por lote (fotos); Exportação CSV de rastreabilidade; Histórico de scans (realtime); Portal público de rastreamento; Documentos — upload; Documentos — listar/visualizar/baixar; Supabase Storage `production-photos`/`technical-documents` (descritos como funcionais).

---

## Lote 05 — Operadores, Turnos, Gamificação e Calendário

**Contagem (63 itens = 56 funcionalidades + 7 integrações): ✅ 34 · 🟨 13 · ❌ 7 · ⬛ 9 · ⚠️ 0 · N/A 0**

Nota: `user_roles` tem 3 policies **RESTRICTIVE** "AAL2 required" (INSERT/UPDATE/DELETE) — ativar/desativar/remover operador exige sessão MFA aal2; `ProtectedRoute` força MFA para papéis elevados (`src/components/auth/ProtectedRoute.tsx:45-56,97-109`), então o fluxo é coerente.

| Lote | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 05 | Presença online de operadores | 🟨 | Só Presence em memória; `lastSeen` zera no reload, sem persistência | `src/features/production/hooks/useOperatorPresence.ts:21` |
| 05 | Crachá digital QR do operador | 🟨 | Payload `operator_badge` rejeitado pelo scanner (`type !== "job"`) | `src/components/operators/OperatorQRBadgeDialog.tsx`; `src/components/qrcode/QRScanner.tsx:100` |
| 05 | QR Scanner ↔ crachá (integração) | ❌ | Incompatível | idem |
| 05 | "IA Workforce Advisor" | ❌ | Insights literais ("Ricardo Silva", "CNC 02", "+8.4% OEE"); badge "Recalcular" sem ação | `src/components/operators/AIWorkforceAdvisor.tsx:16,23,70,72` |
| 05 | Registro de produção (modal) | 🟨 | Upload de foto para bucket inexistente | `src/components/operator/ProductionRegistrationModal.tsx:151` |
| 05 | Quiosque de produção | 🟨 | OEE "94.2%", "1.2" kWh, "42s", "16:45" literais | `src/components/kiosk/KioskMode.tsx:189-204` |
| 05 | Resumo automático de turno + PDF | 🟨 | Janela 7h/14h/22h fixa, divergente de `getCurrentShiftType` (6h) | `src/components/shift/AutoShiftSummary.tsx:24-27,49,83` |
| 05 | Definição de turnos / escalas | ❌ | Sem tabela/config de turnos | `src/hooks/shift-handover/shiftHandoverTypes.ts` |
| 05 | Treinamento / certificação | ❌ | Inexistente | — |
| 05 | Ranking persistido (leaderboard) | 🟨 | Só lê `operator_rankings`; nenhum writer ativo (edge sem caller) | `src/features/production/hooks/useOperatorRankings.ts:29-30` |
| 05 | Ranking/pódio (Gamification) | 🟨 | Só funciona via fallback `calculateRankingsLocally`, nada persiste | `src/hooks/useGamification.ts:89,270` |
| 05 | Edge `calculate-rankings` (2 linhas: funcionalidade + integração) | ⬛ | Mutation `calculateRankings` sem consumidor; sem cron | `src/hooks/useGamification.ts:262`; `contexto:supabase/cron.md` |
| 05 | Conquistas / badges (concessão) | ⬛ | Só a edge sem caller insere em `operator_achievements` | `supabase/functions/calculate-rankings/index.ts:310,335` |
| 05 | Saldo de pontos | ⬛ | Depende de `operator_achievements` vazio → sempre 0 | `src/hooks/useGamification.ts:162-188` |
| 05 | Resgate de recompensa | 🟨 | Saldo 0 bloqueia; sem fluxo de aprovação (policies só INSERT/SELECT do próprio usuário) | `src/hooks/useGamification.ts:239`; `contexto:policies.md` (`reward_redemptions`) |
| 05 | Ícones de conquista | 🟨 | Edge grava emoji ("🏆","⭐"), mapa espera `trophy/star…` → sempre ícone genérico | `supabase/functions/calculate-rankings/index.ts:310,335`; `src/pages/GamificationPage.tsx:22-30,396` |
| 05 | Tabela `gamification_settings` | ❌ | Fantasma: só em migration, **não existe no banco real** e sem consumidor | ausente em `contexto:supabase/tables.md` |
| 05 | Widgets de gamificação no dashboard | 🟨 | Herdam fallback client-side; pontos não persistidos | `src/components/dashboard/GamificationBanner.tsx` |
| 05 | `OperatorsService` | ⬛ | Sem consumidor; `.order('name')`/`.order('rank')` em colunas inexistentes | `src/features/production/services/operatorsService.ts:5,30` |
| 05 | `OperatorCardDetailed` | ⬛ | Sem importador | `src/components/operators/OperatorCardDetailed.tsx` |
| 05 | `OperatorStatCard` | ⬛ | Sem importador | `src/components/operators/OperatorStatCard.tsx` |
| 05 | `ActivityLog` no dashboard | ⬛ | `addActivityEntry` nunca chamado; render condicionado a `entries.length > 0` | `src/pages/Index.tsx:192,460` |
| 05 | Exportar calendário (PDF/iCal) | 🟨 | Semanal: `onExportPdf={() => {}}`, `onExportICal={() => {}}` | `src/pages/WeeklyCalendar.tsx:347-348` |
| 05 | Painel de conflitos | 🟨 | "Otimizar via IA" com `onClick` vazio (`// Trigger AI resolution`) | `src/components/calendar/ConflictResolutionPanel.tsx:64-68` |
| 05 | Assistente de otimização | 🟨 | "SUGESTÃO DE IA" fixa, "142 min" literal, link de simulação sem ação | `src/components/calendar/OptimizationAssistant.tsx:113,121,131` |
| 05 | `CalendarSkeleton` | ⬛ | Só definição | `src/components/calendar/CalendarSkeleton.tsx` |
| 05 | Realtime `operator_machines`/`operator_goals` | ❌ | Tabelas fora da publication | `src/features/production/hooks/useOperatorMachines.ts:52`; `contexto:realtime.md` |
| 05 | Push/e-mail para turno/ranking | ❌ | Ausente (e sem `RESEND_API_KEY`/`VAPID_*` em prod) | `contexto:edge-functions.md` §Secrets |

**Corrigidos desde o inventário (lote 05):** Divergência de validação de senha no "Criar operador" (modal usa `newPasswordSchema`; edge exige ≥8 — `src/components/operators/CreateOperatorModal.tsx:14`, `supabase/functions/create-operator/index.ts:90`).

**✅ derrubados (lote 05):** Registro de produção (modal) — fotos; "Supabase Realtime — operator_machines/operator_goals: Ativa".

---

## Lote 06 — Auth e Segurança

**Contagem (75 itens = 61 funcionalidades + 7 integrações + 7 linhas da tabela de chamadores): ✅ 34 · 🟨 20 · ❌ 2 · ⬛ 16 · ⚠️ 1 · N/A 2** (N/A: `signUp` stub intencional; Sentry fora do lote)

| Lote | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 06 | RLS exigindo AAL2 | 🟨 | Só `user_roles` (3 policies RESTRICTIVE INSERT/UPDATE/DELETE); demais tabelas sensíveis (`role_permissions`, `ip_allowlist`, `blocked_ips`, `geo_blocking_*`) aceitam AAL1 | `contexto:supabase/policies.md` (grep `aal` → só `user_roles`) |
| 06 | Hook `useMFA` (caminho paralelo) | 🟨 | Duplica `TwoFactorSetup`; não grava `user_mfa_settings` | grep `user_mfa_settings` em `src/features/auth/hooks/useMFA.ts` vazio |
| 06 | RBAC estático (`useRBAC`) | 🟨 | Permissões só no cliente; consumido só em Inventário e Packaging SLA | `src/features/auth/hooks/useRBAC.tsx`; consumidores `InventoryPage.tsx`, `InventoryCard.tsx`, `PackagingSlaOverridesManager.tsx` |
| 06 | `RoleGate` | ⬛ | Sem consumidor | `src/features/auth/hooks/useRBAC.tsx` |
| 06 | `ROUTE_PERMISSIONS`/`canAccessRoute` | ⬛ | Sem consumidor | idem |
| 06 | RBAC dinâmico `role_permissions` | 🟨 | Toggle grava, mas nada aplica as permissões (provider morto) | `src/features/auth/hooks/useRolePermissions.ts` |
| 06 | `PermissionsProvider`/`usePermissionsContext` | ⬛ | Montado, nenhum consumidor do hook | `src/contexts/PermissionsContext.tsx` |
| 06 | Catálogo `AVAILABLE_PERMISSIONS` | 🟨 | Vocabulário (`jobs:view`, `production:register`…) incompatível com `ROLE_PERMISSIONS` | `src/features/auth/types/auth.types.ts:39,44` |
| 06 | `PermissionMatrix` | 🟨 | Lista permissões que o RBAC não usa | `src/features/admin/components/security/PermissionMatrix.tsx:14` |
| 06 | Gestão de usuários / troca de papel | ❌ | `upsert(..., { onConflict: 'user_id' })` sem UNIQUE só em `user_id` (prod tem `UNIQUE(user_id, role)`) → erro; e `profiles` UPDATE só permite o próprio usuário | `src/components/settings/UserManagement.tsx:95,103`; `contexto:tables/public/user_roles.md` §Constraints; `policies.md` (profiles) |
| 06 | `has_role()` SECURITY DEFINER | 🟨 | `public.has_role` e `public.get_user_role` executáveis por `anon` (sondagem de papéis) | `contexto:supabase/functions.md` (EXECUTE: anon, authenticated, service_role) |
| 06 | Alerta de novo dispositivo | 🟨 | Registro em `user_devices` OK; e-mail depende de `RESEND_API_KEY` ausente | `supabase/functions/new-device-alert/index.ts:25`; `contexto:edge-functions.md` §Secrets |
| 06 | Resend (integração) | ❌ | Secret ausente em prod | idem |
| 06 | Indicador de força de senha | 🟨 | Só no `CreateOperatorModal`; não em `ResetPasswordPage` | refs `PasswordStrengthIndicator` |
| 06 | `AuthSignupForm` | ⬛ | Sem montagem | `src/components/auth/AuthSignupForm.tsx` |
| 06 | `AuthService.resetPassword`/`getUser` | ⬛ | Sem caller | `src/features/auth/services/authService.ts:24,35` |
| 06 | Login social Google | 🟨 | Fora do pipeline de lockout/novo dispositivo | `src/pages/AuthPage.tsx:119`; `src/integrations/lovable/index.ts:15` |
| 06 | `@lovable.dev/cloud-auth-js` (integração) | ⚠️ | Provider fora do repo; não verificável | `src/integrations/lovable/index.ts:3` |
| 06 | `ReauthProvider` | ⬛ | Montado, sem `useReauth` em uso | `src/contexts/ReauthContext.tsx` |
| 06 | `validate-login-ip` (2 linhas) | ⬛ | Sem caller/cron | grep vazio |
| 06 | IP allowlist (CRUD) | 🟨 | CRUD real; nunca aplicado no login | `src/components/settings/IPAllowlist.tsx:42,70,97` |
| 06 | `rate-limit-check` (2 linhas) | ⬛ | Sem caller | grep vazio |
| 06 | Rate limiter de cliente | ⬛ | `apiLimiter`/`searchLimiter`/`authLimiter` sem uso | `src/lib/rateLimiter.ts` |
| 06 | UI de configuração de rate limit | 🟨 | Só `rate-limit-check` (morta) lê `rate_limit_settings` | `src/features/admin/hooks/useRateLimitLogs.ts` |
| 06 | Painel de IPs bloqueados | 🟨 | CRUD ok; bloqueio não aplicado; realtime não publicado | `src/features/admin/hooks/useSecurityEvents.ts:36-47` |
| 06 | `security-alert` (2 linhas) | ⬛ | Sem caller/cron | grep vazio |
| 06 | `cleanup-security-logs` (2 linhas) | ⬛ | Sem caller/cron; redundante com cron `purge-old-logs-daily` | `contexto:supabase/cron.md` (id 7) |
| 06 | `logSecurityEvent` (cliente) | ⬛ | Sem caller | `src/features/admin/hooks/useSecurityEvents.ts` |
| 06 | Log de eventos de segurança + realtime | 🟨 | Leitura OK; realtime em `security_events` não publicado | `contexto:realtime.md` |
| 06 | Auditoria de login (visualização) | 🟨 | Sem produtor ativo (único writer é `validate-login-ip`, morto) | `src/components/settings/LoginAuditLog.tsx:38` |
| 06 | `SecurityOverviewCard` | 🟨 | "Senha Forte" sempre `pass` (+20 pts) | `src/features/admin/components/security/SecurityOverviewCard.tsx:53-58` |
| 06 | Geo-blocking (config) | 🟨 | Nenhuma edge/policy aplica regras | grep `geo_blocking` em `supabase/functions/` vazio |
| 06 | `AuthErrorBoundary` | 🟨 | INSERT em `error_logs` exige `auth.uid() IS NOT NULL` → falha na tela de login (anon) | `contexto:policies.md` (error_logs) |
| 06 | Testes de autenticação | 🟨 | Há `useMFA.test.tsx`; sem cobertura de lockout/AAL/RBAC dinâmico | `src/features/auth/hooks/useMFA.test.tsx`; `tests/e2e/auth.spec.ts` |
| 06 | api.ipify.org | 🟨 | Chamada externa cujo valor o servidor sobrescreve | `src/hooks/useDeviceDetection.ts:89` |

**Corrigidos desde o inventário (lote 06):** Solicitação de reset de senha (policy `Anyone can request password reset` para `anon` com `status='pending'`); Policies `USING (true)` (em prod resta só `packaging_defects` SELECT); Policy morta `error_logs` (removida); `CyberResilienceScore` e `AICyberAdvisor` (removidos); `useSessionManager` (removido); `verify_jwt` por função (explícito em `supabase/config.toml`); Retenção de logs de segurança via pg_cron (`purge-old-logs-daily` → `purge_old_logs` cobre `security_events`, `login_audit`, `rate_limit_logs`…).

**✅ derrubados (lote 06):** Alerta de novo dispositivo (e-mail); Log de eventos de segurança (realtime); Resend "configurado" (secret inexistente).

---

## Lote 07 — Admin e Integrações

**Contagem (111 itens = 43 funcionalidades + 15 integrações + 13 variáveis de ambiente + 33 edge functions + 7 mecanismos de agendamento): ✅ 49 · 🟨 17 · ❌ 13 · ⬛ 26 · ⚠️ 3 · N/A 3** (N/A: Twilio, Google Maps, Google Analytics — variáveis removidas do `.env.example`, nenhuma funcionalidade prometida)

| Lote | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 07 | Preferências gerais/notificações | 🟨 | Só `localStorage` (`app-settings-<userId>`) | `src/pages/SettingsPage.tsx:22-34` |
| 07 | Limiares de alerta | 🟨 | Só `localStorage` (`alert-thresholds`, `entity-thresholds`); sobrescritos pelo KanbanAIAdvisor | `src/pages/SettingsPage.tsx:41,50,57` |
| 07 | IP Allowlist (CRUD) | 🟨 | Enforcement só em `validate-login-ip` (sem caller) | `src/components/settings/IPAllowlist.tsx` |
| 07 | Rate limit — painel | 🟨 | Único leitor é `rate-limit-check` (órfã) | `src/features/admin/hooks/useRateLimitLogs.ts` |
| 07 | Bloqueio de IPs (`blocked_ips`) | 🟨 | CRUD real; nenhuma edge ativa consulta `blocked_ips` (grep em `_shared/` e `check-login-lockout` vazio) | `src/features/admin/hooks/useRateLimitLogs.ts:78,94` |
| 07 | Geo-blocking | 🟨 | Sem enforcement server-side | grep `geo_blocking` em `supabase/functions/` vazio |
| 07 | Telemetria de queries | 🟨 | Único produtor é `external-db-bridge` (sem caller); realtime não publicado | `src/pages/AdminTelemetriaPage.tsx`; `supabase/functions/external-db-bridge/index.ts:65` |
| 07 | Opt-out de e-mail de alerta de cron | 🟨 | Cron `cron-alert-email-every-30min` agora existe; envio exige `RESEND_API_KEY` (ausente) | `contexto:supabase/cron.md` (id 5); `supabase/functions/cron-alert-email/index.ts` |
| 07 | Status consolidado (`/status`) | ⚠️ | `health-monitor` agora agendado (id 6, `*/5`), mas `edge_health_history` aparece com 0 linhas no `stats.md` (aproximado) — não dá para confirmar que popula | `contexto:supabase/cron.md`; `contexto:supabase/stats.md` |
| 07 | Backup agendado | ❌ | Sem cron; grava no bucket `backups`, que não existe | `supabase/functions/backup-scheduler/index.ts:76-77`; `contexto:storage.md` |
| 07 | Feature flags (DB) | ⬛ | `useFeatureFlags` (hook DB) sem consumidor | `src/features/admin/hooks/useFeatureFlags.ts` |
| 07 | Feature flags (contexto) | ⬛ | Provider montado; ninguém chama o hook do contexto | `src/contexts/FeatureFlagsContext.tsx:25,50`; `src/providers/AppProviders.tsx:79` |
| 07 | Log de atividade (in-memory) | ⬛ | Nenhum `addActivityEntry` chamado | `src/pages/Index.tsx:192` |
| 07 | Histórico de versões | ⬛ | Sem consumidor | `src/features/admin/hooks/useVersionHistory.ts` |
| 07 | Importação de dados | ⬛ | Sem consumidor | `src/features/admin/hooks/useDataImport.ts` |
| 07 | Filtros salvos | ⬛ | Sem consumidor | `src/features/admin/hooks/useSavedFilters.ts` |
| 07 | `ReportsService` | ⬛ | Sem consumidor | `src/features/admin/services/reportsService.ts` |
| 07 | `IntegrationsService` | ⬛ | Sem consumidor | `src/features/admin/services/integrationsService.ts` |
| 07 | Dashboard de qualidade de código | ❌ | `TEST_FILES`/`HOOKS` escritos à mão | `src/features/admin/hooks/useCodeQualityMetrics.ts:69,84,114` |
| 07 | "Audit AI Advisor" | ❌ | Array literal, ainda montado | `src/features/admin/components/audit/AuditAIAdvisor.tsx`; `src/pages/AuditTrailPage.tsx` |
| 07 | "Master API Hub" | ❌ | Chave agora vem de `VITE_MASTER_API_DISPLAY_KEY`, mas endpoints `/api/v1/*` documentados não existem | `src/pages/MasterAPIPage.tsx:27,36-38` |
| 07 | CircuitBreaker / retryWithBackoff / RateLimiter | ⬛ | Só testes | `src/lib/circuitBreaker.ts`, `retryWithBackoff.ts`, `rateLimiter.ts` |
| 07 | ERP externo (`erp-api`) — integração e edge | ❌ | Autentica contra `erp_api_keys`, **tabela inexistente no banco real** → toda chamada falha | `supabase/functions/erp-api/index.ts:47`; ausente em `contexto:supabase/tables.md` |
| 07 | Resend (e-mail) | ❌ | `RESEND_API_KEY` ausente em prod | `contexto:edge-functions.md` §Secrets |
| 07 | Web Push (VAPID) + `send-push-notification` | ❌ | `VAPID_PRIVATE_KEY`/`VAPID_PUBLIC_KEY`/`VAPID_SUBJECT` ausentes → 500 | `supabase/functions/send-push-notification/index.ts:181,205` |
| 07 | Lovable AI Gateway + `ml-predictions` + `technical-assistant` | ❌ | `LOVABLE_API_KEY` ausente | `supabase/functions/ml-predictions/index.ts:22` |
| 07 | Sentry | ⚠️ | `SENTRY_DSN` não está nos secrets das edges; `VITE_SENTRY_DSN` depende do Vercel (não verificável aqui) | `src/main.tsx:18`; `contexto:edge-functions.md` |
| 07 | Lovable Cloud Auth | ⚠️ | Provider externo | `src/integrations/lovable/index.ts` |
| 07 | Webhook de alertas críticos | 🟨 | Depende de `VITE_ALERT_WEBHOOK_URL` (vazio no template) | `src/lib/logger.ts:341` |
| 07 | `webhook-handler` (2 linhas) | 🟨 | Único chamador interno é o simulador | `src/lib/simulation.ts` |
| 07 | `external-db-bridge` (2 linhas) | ⬛ | Sem caller | grep vazio em `src/` |
| 07 | `VITE_SUPABASE_PROJECT_ID` | ⬛ | Documentada, não lida | grep vazio |
| 07 | `VITE_APP_DEBUG` | ⬛ | Documentada, não lida | grep vazio |
| 07 | `VITE_GOOGLE_MAPS_API_KEY` / `VITE_GOOGLE_ANALYTICS_ID` | ⬛ | Ainda no `.env.example`, não lidas (2 linhas) | `.env.example` |
| 07 | `VITE_VAPID_PUBLIC_KEY` | 🟨 | Lida com fallback hardcoded; não documentada | `src/features/notifications/hooks/usePushSubscription.ts:41` |
| 07 | `calculate-inventory-intelligence` | 🟨 | `accuracy: 98.5` simulada | `supabase/functions/calculate-inventory-intelligence/index.ts:98` |
| 07 | `calculate-rankings` | ⬛ | Mutation sem consumidor; sem cron | `src/hooks/useGamification.ts:262` |
| 07 | `cleanup-security-logs` | ⬛ | Sem caller/cron (redundante com `purge_old_logs`) | `contexto:cron.md` |
| 07 | `cron-cleanup` | ⬛ | Sem caller/cron | `supabase/functions/cron-cleanup/index.ts` |
| 07 | `excel-export` | ⬛ | Sem caller | — |
| 07 | `image-optimizer` | ⬛ | Stub 501 | `supabase/functions/image-optimizer/index.ts` |
| 07 | `metrics-collector` | ⬛ | Sem caller/cron; RPCs ausentes no banco | `supabase/functions/metrics-collector/index.ts:36,51` |
| 07 | `new-device-alert` | 🟨 | Persiste dispositivo; e-mail sem `RESEND_API_KEY` | `supabase/functions/new-device-alert/index.ts:25` |
| 07 | `rate-limit-check` | ⬛ | Sem caller | — |
| 07 | `security-alert` | ⬛ | Sem caller | — |
| 07 | `send-email-report` | ⬛ | Sem caller | — |
| 07 | `send-loss-risk-alert` | 🟨 | Trigger alcançável; sem `RESEND_API_KEY`/`WEBHOOK_API_KEY` | `supabase/functions/send-loss-risk-alert/index.ts` |
| 07 | `send-tpm-email` | 🟨 | Trigger `on_maintenance_alert_insert` agora existe; sem `RESEND_API_KEY` | `contexto:tables/public/maintenance_alerts.md` §Triggers |
| 07 | `tpm-notifications` | ⬛ | Sem caller/cron/produtor | — |
| 07 | `validate-login-ip` | ⬛ | Sem caller | — |

**Corrigidos desde o inventário (lote 07):** "AI Cyber Advisor" e "Cyber-Resilience Index" (removidos); `health-monitor`/`health-check` (cron `health-monitor-every-5min`); `cron-alert-email` agendado (id 5); Trigger para `send-tpm-email` (agora criado: `on_maintenance_alert_insert` → `trigger_send_tpm_email`); Trigger `on_tpm_execution_alert` alcançável; `VITE_BITRIX_WEBHOOK_URL`, `VITE_RESEND_API_KEY`, `VITE_TWILIO_*` removidas do `.env.example`; chave falsa `sk_live_fast_XXXX` substituída por env.

**✅ derrubados (lote 07):** Web Push (VAPID); Lovable AI Gateway; `calculate-rankings`; `ml-predictions`; `send-push-notification`; `technical-assistant`; `new-device-alert` (e-mail); Bloqueio de IPs (sem enforcement).

---

## `rls-inventario.md` (consulta de 2026-09-24)

**Contagem (9 itens): ✅ 3 · 🟨 2 · ❌ 0 · ⬛ 1 · ⚠️ 0 · N/A 3**

Estado atual: 309 policies; a única com `USING true` é `packaging_defects` "Anyone can see defects" (SELECT, `authenticated`) — `contexto:supabase/policies.md:144`. `packaging_equipment` e `packaging_waste` foram dropadas (`supabase/migrations/20261001150000_drop_dead_tables_and_functions.sql`; ausentes em `tables.md`) → os 3 itens sobre elas viram N/A.

| Lote | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| RLS | `packaging_defects` "Anyone can see defects" (`true`) | 🟨 | Continua ativa; anula a policy restrita de leitura | `contexto:supabase/policies.md:144` |
| RLS | Policy morta "Operators view defects of accessible tasks" | ⬛ | Sem efeito enquanto a `true` existir | `contexto:supabase/policies.md` (1 ocorrência) |
| RLS | Suíte de regressão de RLS em CI | 🟨 | Existe gate `rls-regression` no CI, mas cobre **uma** tabela (`technical_conversations`, teste negativo) | `.github/workflows/ci.yml:468-512`; `scripts/rls-regression.mjs:1-12` |

## `exec-sql-acl.md` (consulta de 2026-09-24)

**Contagem (3 itens): ✅ 1 · 🟨 0 · ❌ 1 · ⬛ 0 · ⚠️ 0 · N/A 1** (N/A: recomendação "manter a função")

| Lote | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| EXEC | Regressão de grant de `exec_sql` em CI | ❌ | Nenhum job/script checa `has_function_privilege` de `exec_sql`; grep `exec_sql` em `.github/workflows/` e `scripts/` vazio | `.github/workflows/ci.yml`; `scripts/` |

(✅: `exec_sql` segue `SECURITY DEFINER` com EXECUTE só para `service_role` — `contexto:supabase/functions.md`.)

---

## 1. Contagem consolidada

| Escopo | Itens | ✅ | 🟨 | ❌ | ⬛ | ⚠️ | N/A |
|---|---|---|---|---|---|---|---|
| Lote 01 — Produção/Jobs | 75 | 34 | 26 | 3 | 10 | 2 | 0 |
| Lote 02 — Analytics/OEE | 90 | 45 | 25 | 12 | 8 | 0 | 0 |
| Lote 03 — Manutenção/Máquinas | 76 | 41 | 15 | 13 | 6 | 1 | 0 |
| Lote 04 — Estoque/Rastreabilidade | 68 | 23 | 18 | 17 | 9 | 0 | 1 |
| Lote 05 — Operadores/Turnos | 63 | 34 | 13 | 7 | 9 | 0 | 0 |
| Lote 06 — Auth/Segurança | 75 | 34 | 20 | 2 | 16 | 1 | 2 |
| Lote 07 — Admin/Integrações | 111 | 49 | 17 | 13 | 26 | 3 | 3 |
| rls-inventario | 9 | 3 | 2 | 0 | 1 | 0 | 3 |
| exec-sql-acl | 3 | 1 | 0 | 1 | 0 | 0 | 1 |
| **Total** | **570** | **264** | **136** | **68** | **85** | **7** | **10** |

Observação de método: linhas do inventário que repetem o mesmo objeto em tabelas diferentes (ex.: edge function listada na seção de funcionalidades e na tabela de chamadores) foram contadas uma vez por linha; os "Achados" de cada lote que só repetem linhas de tabela não foram recontados — os achados com conteúdo próprio entraram como item.

## 3. Corrigidos desde o inventário (eram 🟨/❌/⬛ e hoje são ✅ — só nomes)

- L01: KanbanAIAdvisor (botões com ação) · Cron fallback `auto-promote-jobs` · Trigger `on_job_finished_promote` · RPC `auto_reassign_stale_packaging_tasks` (agendada) · RLS de `jobs` · Defeito "rework" gera job de retrabalho
- L02: Receita estimada/custo de perdas · "Última atualização" do BI · "Projeção ROI IA" · SPC "Plano de Ação IA"
- L03: Conclusão de manutenção (FKs + RPC atômica) · Alertas de parâmetro fora de faixa · QR Code de máquina · Widget "Holographic Reliability" (removido) · Testes E2E de manutenção · RLS do domínio · Trigger loss-risk alcançável
- L04: Validação de estoque insuficiente no servidor · Interpolação em `.or()` do `/track`
- L05: Validação de senha no "Criar operador"
- L06: Solicitação de reset de senha (anon) · Policies `USING (true)` · Policy morta `error_logs` · `CyberResilienceScore` · `AICyberAdvisor` · `useSessionManager` · `verify_jwt` versionado · Retenção de logs via pg_cron
- L07: "AI Cyber Advisor" · "Cyber-Resilience Index" · `health-monitor` · `health-check` · `cron-alert-email` agendado · Trigger `send-tpm-email` · Trigger `on_tpm_execution_alert` · Env `VITE_BITRIX_WEBHOOK_URL`/`VITE_RESEND_API_KEY`/`VITE_TWILIO_*` removidas
- RLS: Modelo de autorização documentado (`docs/ARCHITECTURE.md:199-201`)

## 4. ✅ do inventário derrubados (eram ✅ e não são)

- L01: Listagem de jobs (realtime) · Realtime de `jobs` · Sequenciamento inteligente com ação · Registro de produção (fotos) · Fotos de produção · Triagem de defeitos + foto
- L02: SPC Run Rules · ML — geração de predições · Edge `ml-predictions` · Realtime de predições ML · Realtime de alertas de eficiência · Realtime de manutenção · Balanceamento de carga + aplicar · `calculate-rankings`
- L03: Realtime de schedules/records/alerts · Canais realtime do domínio · Push realtime de alertas TPM · Edge `ml-predictions` (TPM)
- L04: Inspeções de lote (fotos) · CSV de rastreabilidade · Histórico de scans (realtime) · Portal público `/track` · Upload de documentos · Visualizar/baixar documentos · Storage `production-photos`/`technical-documents`
- L05: Registro de produção (fotos) · Realtime `operator_machines`/`operator_goals`
- L06: Alerta de novo dispositivo (e-mail) · Log de eventos de segurança (realtime) · Resend
- L07: Bloqueio de IPs · Web Push (VAPID) · Lovable AI Gateway · `calculate-rankings` · `ml-predictions` · `send-push-notification` · `technical-assistant` · `new-device-alert`

## B.6 — Inventário de estado, lotes 08–14 (notificações, IA/conhecimento, UX, dados/schema, testes/CI, componentes, features/lib)

Base: HEAD `a3d0c08` (main) + snapshot do banco real `origin/contexto:docs/contexto/supabase/` gerado em 2026-11-20T10:38Z.
Método: estático (sem node_modules); `graph:query` para orientação, grep/sed para evidência.
Legenda: ✅ ponta a ponta · 🟨 parcial · ❌ ausente/inoperante · ⬛ código morto · ⚠️ não verificável · N/A.
Item "removido" (código/tabela morto apagado depois do inventário) conta como ✅ (resolvido) e vai em "Corrigidos".

## Achados transversais do banco real (afetam vários lotes)

- **T1 — Secrets das Edge Functions em produção** (`edge-functions.md` §Secrets): só `CRON_SECRET`, `CSP_REPORT_ALLOWED_HOSTS` e os `SUPABASE_*`. **Não existem `RESEND_API_KEY`, `VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT`, `LOVABLE_API_KEY`, `GEMINI/OPENAI`, `TWILIO_*`, `BITRIX24_*`.** Todo e-mail (Resend), Web Push e chamada de IA está inoperante em produção.
- **T2 — Realtime** (`realtime.md`): a publication `supabase_realtime` só contém `packaging_defects` e `packaging_tasks`. O front assina `postgres_changes` em 27 tabelas (`jobs` ×9, `maintenance_alerts` ×5, `machine_predictions` ×3, `efficiency_alert_history` ×3, `push_notifications`, `chat_messages`, `password_reset_requests`, `technical_conversations`…) — nenhum desses eventos chega em produção.
- **T3 — Storage** (`storage.md`): **0 buckets**. Uploads em `src/features/packaging/services/packagingService.ts:199` (`production-photos`), `src/components/operator/ProductionRegistrationModal.tsx:151`, `src/components/traceability/LotInspectionsTab.tsx:63`, `src/hooks/useDocuments.ts:89,177` falham em produção.
- **T4 — Cron** (`cron.md`): 7 jobs (`snapshot_cron_health`, `cron-alert-email` 30 min, `health-monitor` 5 min, `purge_old_logs`, `rollup_cron_p95_daily`, `auto_reassign_stale_packaging_tasks`, `auto-promote-jobs`). **Nenhum** agenda `tpm-notifications`, `send-email-report`, `backup-scheduler`, `cron-cleanup`, `metrics-collector`, `cleanup-security-logs`, `calculate-rankings`.

---

## Lote 08 — Notificações, alertas e comunicação

Contagem (72 itens: 44 inventário + 15 canais + 13 achados): ✅ 20 · 🟨 25 · ❌ 13 · ⬛ 14 · ⚠️ 0 · N/A 0

| Lote | Item (funcionalidade/módulo/componente/teste) | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 08 | Toast em tempo real ao inserir `push_notifications` | ❌ | Tabela não está na publication `supabase_realtime`; o evento nunca chega em produção | `src/features/notifications/hooks/useNotifications.ts:191`; `contexto:realtime.md` (só packaging_*) |
| 08 | Marcar como lida / excluir | 🟨 | Marcar lida agora trata `m-`/`p-` (corrigido); "Excluir" só renderiza para `push-*`, id que a página nunca gera → botão invisível | `src/features/notifications/hooks/useNotifications.ts:101-125`; `src/features/notifications/components/NotificationsList.tsx:96`; `src/pages/NotificationsPage.tsx:98-100` |
| 08 | Página `/notifications` | 🟨 | Não lista `push_notifications` (fonte do badge); 2 fontes de verdade | `src/pages/NotificationsPage.tsx:98-100,133` |
| 08 | `NotificationCard` | ⬛ | Zero importadores | `src/features/notifications/components/NotificationCard.tsx` (grep só a definição) |
| 08 | `NotificationsContext` | ⬛ | Write-only: 4 produtores chamam `add`, nenhum leitor | `src/hooks/useSmartDelayAlerts.ts`, `src/hooks/useTechniqueCapacityAlerts.ts`, `src/features/jobs/hooks/usePriorityEscalation.ts`, `InAppNotificationWatcher.tsx` |
| 08 | `InAppNotificationWatcher` | 🟨 | Grava em contexto sem leitor; além disso assina `efficiency_alert_history`/`jobs` sem realtime publicado | `src/features/notifications/components/InAppNotificationWatcher.tsx:80` |
| 08 | `SmartAlertsWatcher` | 🟨 | Mesmo destino morto (contexto sem leitor), sem toast | `src/providers/AppProviders.tsx` monta; hooks só `add()` |
| 08 | `ToastWithUndo` / `ToastContainer` | ⬛ | `ToastContainer` montado, mas nenhum produtor importa a API `toast` dele | `src/components/design-system/ProductDesignProvider.tsx:5,52` |
| 08 | `FeedbackProvider` / `useFeedback` | ⬛ | Montado, zero consumidores de `useFeedback` | `src/providers/AppProviders.tsx:15,95` |
| 08 | `CelebrationMoment` / `MiniCelebration` | ⬛ | Zero importadores | `src/components/feedback/CelebrationMoment.tsx` |
| 08 | `useEfficiencyNotifications` / alertas de eficiência | 🟨 | Toast depende de realtime em `efficiency_alert_history`, não publicada | `src/features/analytics/hooks/useEfficiencyAlertHistory.ts:68`; `realtime.md` |
| 08 | Alertas OEE/KPI (`kpi_alerts`) | 🟨 | Tabela write-only (RPC grava, nenhuma tela lê) | `src/features/production/hooks/useOEEAlerts.ts:70`; grep `kpi_alerts` em `src/` → só `types.ts` |
| 08 | Alertas TPM em tempo real (`maintenance_alerts` → Notification) | ❌ | `maintenance_alerts` fora da publication realtime | 5 assinaturas `table: 'maintenance_alerts'`; `realtime.md` |
| 08 | Alertas de predição ML (`machine_predictions`) | ❌ | `machine_predictions` fora da publication realtime | 3 assinaturas; `realtime.md` |
| 08 | Desvio de parâmetro TPM (trigger) | 🟨 | In-app OK (`handle_parameter_alert_notification` grava `push_notifications`); ramo e-mail depende de Resend sem `RESEND_API_KEY` | `contexto:functions/public/handle_parameter_alert_notification*.sql`; T1 |
| 08 | Fila TPM (`tpm_notification_queue`) | 🟨 | Falso envio corrigido (agora lança erro sem provedor), mas: sem agendador (nenhum cron), sem `RESEND_API_KEY`, WhatsApp/push sem provedor | `supabase/functions/tpm-notifications/index.ts:72-95`; `cron.md` |
| 08 | Logs TPM (`tpm_notification_logs`) | 🟨 | Teste de canal ainda grava `status: 'success'` sem envio | `src/features/notifications/hooks/useTPMNotifications.ts:203-213` |
| 08 | Teste de notificação TPM por canal | 🟨 | email/whatsapp só gravam log + `toast.success`; só push faz `new Notification` local | `src/features/notifications/hooks/useTPMNotifications.ts:217-225` |
| 08 | Templates de notificação TPM | 🟨 | Nenhuma edge function lê `tpm_notification_templates` | grep em `supabase/functions` → 0 |
| 08 | Opt-out e-mail de cron (`CronEmailPreferenceCard`) | 🟨 | Agendador agora existe (cron job 5 `cron-alert-email-every-30min`), mas sem `RESEND_API_KEY` nada é enviado | `cron.md`; T1 |
| 08 | `useNotificationPreferences` | ⬛ | Só definição + barrel | `src/features/notifications/hooks/useNotificationPreferences.ts` |
| 08 | Alerta de novo dispositivo | 🟨 | Fluxo UI→function→`new_device_alerts` OK; e-mail exige `RESEND_API_KEY` (ausente) e push exige VAPID (ausente) | `supabase/functions/new-device-alert/index.ts:50,152`; T1 |
| 08 | `QuickChat` (`chat_messages`) | 🟨 | Mensagens novas não chegam ao vivo (`chat_messages` fora da publication); sem paginação (limit 100) | `src/components/chat/QuickChat.tsx:58`; `realtime.md` |
| 08 | `AlertCard` (`components/alerts`) | ⬛ | Zero importadores | `src/components/alerts/AlertCard.tsx` |
| 08 | `AlertSummaryStats` | ⬛ | Zero importadores | `src/components/alerts/AlertSummaryStats.tsx` |
| 08 | `PushNotificationManager` | ⬛ | Só definição + barrel | `src/features/notifications/components/PushNotificationManager.tsx` |
| 08 | `NotificationIntegrator` | 🟨 | Guardado por permissão; assina `jobs`/`efficiency_alert_history` sem realtime publicado | `src/features/notifications/components/NotificationIntegrator.tsx:84,129` |
| 08 | `RealtimeNotificationsProvider` (reset de senha) | ❌ | Assina `password_reset_requests`, fora da publication → nunca dispara | `src/hooks/useRealtimeResetRequests.tsx:13`; `realtime.md` |
| 08 | `EfficiencyNotificationProvider` | 🟨 | Depende de realtime em `efficiency_alert_history` (não publicada) | idem |
| 08 | Teste unitário de notificações | 🟨 | Só `useNotifications.test.ts`; nada para push, e-mail, fila TPM, watchers | `src/features/notifications/hooks/useNotifications.test.ts` |
| 08 | Canal in-app persistido | 🟨 | Persistência+badge OK; atualização ao vivo inexistente (T2) | `realtime.md` |
| 08 | Canal in-app volátil | ⬛ | Contexto sem leitor | ver `NotificationsContext` |
| 08 | Canal Toast com Undo | ⬛ | Sem produtor | ver `ToastWithUndo` |
| 08 | Canal Notification API local | 🟨 | Depende de permissão + eventos realtime que não chegam (T2) | — |
| 08 | Canal Web Push | ❌ | Criptografia corrigida (`_shared/webpushEncrypt.ts`), mas: VAPID ausente em produção (T1), prompt não assina, 2 chaves hardcoded | `supabase/functions/send-push-notification/index.ts:3,180-182,316-319` |
| 08 | Canal E-mail (Resend) | ❌ | `RESEND_API_KEY` não existe nos secrets de produção | `edge-functions.md` §Secrets |
| 08 | ↳ `send-loss-risk-alert` | ❌ | Chamado por trigger `notify_loss_risk`, mas sem `RESEND_API_KEY` | `contexto:functions/public/notify_loss_risk*.sql`; T1 |
| 08 | ↳ `send-email-report` | ⬛ | Nenhum chamador (src/migrations/cron) | grep `send-email-report` fora do diretório → 0 |
| 08 | ↳ `cron-alert-email` | ❌ | Agendado (cron 5), mas sem `RESEND_API_KEY` | `cron.md`; T1 |
| 08 | ↳ `send-tpm-email` | 🟨 | Agora chamado por `trigger_send_tpm_email` via runtime config, mas sem `RESEND_API_KEY` | `supabase/migrations/20261019140000_validation_hardening.sql:54`; T1 |
| 08 | Canal SMS (Twilio) | ❌ | Zero código Twilio | grep -i twilio em src/supabase → 0 |
| 08 | Canal WhatsApp | ❌ | Zero integração; UI ainda expõe número/canal WhatsApp | `src/features/maintenance/components/TPMNotificationSettings.tsx:29-49` |
| 08 | Canal Chat interno | 🟨 | Sem realtime (T2) | `QuickChat.tsx:58` |
| 08 | Achado 2 — chaves VAPID divergentes | 🟨 | Ainda 2 chaves hardcoded (uma é a demo pública `BEl62…`) | `src/features/notifications/hooks/usePushSubscription.ts:21,41`; `useWebPushNotifications.ts:15` |
| 08 | Achado 3 — prompt de push não assina | ❌ | `PushNotificationPrompt` só chama `requestPermission`; `usePushNotifications` não tem `subscribe` | `src/features/notifications/components/PushNotificationPrompt.tsx:69`; `usePushNotifications.ts:226-240` |
| 08 | Achado 4 — sucesso falso sem VAPID | ❌ | Ainda incrementa `successCount` sem VAPID; VAPID ausente em produção → todo push "sent" falso; `sendTestNotification` mostra sucesso incondicional | `send-push-notification/index.ts:316-319,345`; `useWebPushNotifications.ts:198` |
| 08 | Achado 5 — Twilio inexistente | ❌ | Igual | ver canais SMS/WhatsApp |
| 08 | Achado 6 — `tpm-notifications` | 🟨 | Falso sucesso corrigido; continua sem agendador | `cron.md` |
| 08 | Achado 7 — notificações "smart" sem leitor | ⬛ | Igual | ver `NotificationsContext` |
| 08 | Achado 8 — duas fontes de verdade | 🟨 | Igual (página ≠ badge) | `NotificationsPage.tsx:60,98-100` |
| 08 | Achado 10 — `kpi_alerts` write-only | 🟨 | Igual; policy SELECT só admin/manager | `contexto:policies.md:86` |
| 08 | Achado 12 — código morto de peso | ⬛ | Removidos: `NotificationCenter` e tabelas/RPCs `notifications`; restam `PushNotificationManager`, `ToastWithUndo`, `useNotificationPreferences`, `CelebrationMoment`, `FeedbackProvider`, `NotificationCard`, `AlertCard`, `AlertSummaryStats`, `send-email-report`; `security-alert` segue sem chamador | grep acima |

## Lote 09 — Conhecimento, IA, voz e exportações

Contagem (94 itens: 70 inventário + 11 integrações + 13 achados): ✅ 37 · 🟨 16 · ❌ 24 · ⬛ 14 · ⚠️ 0 · N/A 3

| Lote | Item (funcionalidade/módulo/componente/teste) | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 09 | Chat com IA — chamada real de LLM (`technical-assistant`) | ❌ | Código chama Lovable AI Gateway com `LOVABLE_API_KEY`, mas o secret **não existe** em produção → toda pergunta cai em erro | `supabase/functions/technical-assistant/index.ts:469,497`; `edge-functions.md` §Secrets |
| 09 | `customKnowledge` (injeção de base) | ⬛ | Backend aceita, nenhum cliente envia; `technical_sheets` nunca chega ao prompt | `technical-assistant/index.ts:438,493`; grep `customKnowledge` em `src/` → 0 |
| 09 | Streaming SSE (página) | 🟨 | `TechnicalAssistantPage` ainda faz split por chunk e engole JSON parcial; versão do componente flutuante faz buffering correto | `src/pages/TechnicalAssistantPage.tsx:100,119` |
| 09 | Mermaid | 🟨 | System prompt não pede mermaid; caminho quase inalcançável | grep `mermaid` em `technical-assistant/index.ts` → 0 |
| 09 | `ParameterTable` | ⬛ | Definido e nunca usado | `src/components/technical-assistant/TechnicalArtifacts.tsx` (único arquivo com o símbolo) |
| 09 | `BiometricSecurity` | ⬛ | Zero importadores | `src/components/technical-assistant/BiometricSecurity.tsx` |
| 09 | `SafetyAlert` | ❌ | Dispara por string literal `'800 mm/s'`; "bypass" só emite toast | `src/components/technical-assistant/ChatMessage.tsx:85-89` |
| 09 | `FileAnalyzer` | ❌ | Arquivo nunca enviado; só concatena `[DOCUMENTO TÉCNICO: nome]` | `src/components/technical-assistant/ChatArea.tsx:275-277` |
| 09 | Botão Mic no chat de IA | ❌ | `<Button>` sem `onClick` | `ChatArea.tsx:280-287` |
| 09 | "Copiar Tudo" / "Gerar PDF Técnico" | ❌ | Sem `onClick` | `ChatArea.tsx:326-331` |
| 09 | "Gerar JSON" / "Aplicar Parâmetros" / "Compartilhar" | ❌ | Sem `onClick` | `ChatMessage.tsx:111,131,135` |
| 09 | Feedback 👍/👎 | 🟨 | Só `useState`, nada persistido | `ChatMessage.tsx:21,114-121` |
| 09 | "Diagnostic Mode" | ❌ | Só muda `className` | `ChatArea.tsx:48,245,318` |
| 09 | Cabeçalho "CPU 4% / LAT 12ms / ELITE 10/10" | ❌ | Literais fabricados | `ChatArea.tsx:107-112` |
| 09 | "Exportar SPC" | ❌ | Só `toast.info` com nome de arquivo fictício, sem download | `src/pages/TechnicalAssistantPage.tsx:175-181` |
| 09 | Badge "Sincronizado com SPC" / "Online" | ❌ | Estático | `TechnicalAssistantPage.tsx:166` |
| 09 | Painel de Telemetria Industrial | ❌ | 100% sintético (12ms, GPU Clusters, alerta fixo) | `src/components/technical-assistant/TechnicalTelemetryPanel.tsx:174,180` |
| 09 | `AssistantButton` → `TechnicalAssistant` | ❌ | Mesma edge function sem `LOVABLE_API_KEY`; não persiste conversas | `src/components/assistant/TechnicalAssistant.tsx:57`; T1 |
| 09 | Comandos de voz → ação real | 🟨 | 9 de 11 `VoiceButton` montados sem `onCommand` (só `OperatorView` e `ExecutiveDashboard` tratam) | `src/pages/OEEDashboard.tsx:229`, `TPMDashboard.tsx:134`, `KPIDashboard.tsx:295`, `MachinesPage.tsx:179`… |
| 09 | Respostas de voz com números fixos | ❌ | "8 jobs em produção ativa" hardcoded | `src/components/voice/VoiceCommands.tsx:201` |
| 09 | `VoiceFeedbackButton` | ⬛ | Zero importadores | `src/components/voice/VoiceCommands.tsx` |
| 09 | Realtime das fichas | ❌ | `technical_sheets` fora da publication realtime | `realtime.md` (T2) |
| 09 | Checklist de execução | 🟨 | Progresso só em `useState`; recarregar zera | `src/components/knowledge/TechnicalSheetViewer.tsx:36` |
| 09 | `consumables` | 🟨 | Editável, mas nunca exibido no viewer/tab | só `src/components/knowledge/editor/EditorBasicInfo.tsx:38-386` |
| 09 | Referência visual | 🟨 | Só URL digitada; sem upload (e sem buckets em produção, T3) | grep `storage` em `src/components/knowledge` → 0 |
| 09 | `technical_sheet_audit_logs` | ⬛ | Tabela existe no banco, sem leitor/escritor no app | `contexto:tables/public/technical_sheet_audit_logs.md`; grep em `src/` → só `types.ts` |
| 09 | `view_count` | 🟨 | RPC agora executável por `authenticated` (grant ok), mas nenhum cliente chama | `contexto:functions.md:58`; grep `increment_sheet_view_count` em `src/` → só `types.ts` |
| 09 | Status da ficha | 🟨 | Sem UI para alterar status | grep em `src/components/knowledge/editor` → 0 |
| 09 | Versão da ficha | 🟨 | Não há bump; payload só ecoa `version` | `src/components/knowledge/TechnicalSheetEditor.tsx:49,99` |
| 09 | Permissão de edição da base | 🟨 | `canEdit = role === 'coordinator'`; manager/admin excluídos; rota sem `allowedRoles` | `src/pages/TechnicalKnowledgeBase.tsx:91`; `src/routes/AppRoutes.tsx:247` |
| 09 | Upload de documento técnico | ❌ | Bucket `technical-documents` não existe em produção (0 buckets) | `src/hooks/useDocuments.ts:89,177`; `storage.md` |
| 09 | Visualizar / baixar documento | ❌ | URLs públicas apontam para bucket inexistente | `useDocuments.ts:96,183`; T3 |
| 09 | Excluir documento | 🟨 | Apaga só a linha; objeto de storage nunca removido | `src/hooks/useDocuments.ts:276-281` |
| 09 | Aprovação/rejeição de documento | ⬛ | `approveDocument`/`rejectDocument` sem consumidor; docs nascem `pending` e RLS só mostra `approved` a não-coordenadores | `useDocuments.ts:113,230`; `contexto:policies.md:246` |
| 09 | Versionamento de documento | ⬛ | `useDocumentVersions`/`createVersion` sem consumidor; página promete o recurso | `src/pages/DocumentsPage.tsx:18` |
| 09 | `src/lib/oeeExport.ts` | ⬛ | Só usado por testes; ainda `doc.autoTable(...)` (API v3) | `src/lib/oeeExport.ts:46`; usos em `src/test/exportRegression.test.ts`, `exportSimulation.test.ts`, `src/lib/oeeExport.test.ts` |
| 09 | Edge Function `excel-export` | ⬛ | Deployada, sem chamador | grep `excel-export` em `src/` → 0 |
| 09 | Edge Function `image-optimizer` | ⬛ | Stub 501, sem chamador | `supabase/functions/image-optimizer/index.ts:1-6` |
| 09 | Integração — origem da chave (`LOVABLE_API_KEY`) | ❌ | Secret ausente em produção | T1 |
| 09 | Integração — RAG/grounding | ❌ | Ausente | ver `customKnowledge` |
| 09 | Integração — base do modelo hardcoded | 🟨 | 13 blocos fixos no arquivo da função | `technical-assistant/index.ts:7-332` |
| 09 | Integração — runtime | ❌ | Sem chave → gateway nunca chamado com sucesso | T1 |
| 09 | Achado 1 — base e IA desconectadas | ❌ | Igual | ver `customKnowledge` |
| 09 | Achado 3 — "chrome industrial" sem lógica | ❌ | Igual | linhas acima |
| 09 | Achado 4 — `SafetyAlert` por literal | ❌ | Igual | `ChatMessage.tsx:85` |
| 09 | Achado 5 — documentos sem aprovação/versão na UI | ⬛ | Igual, agravado por bucket inexistente | `useDocuments.ts` |
| 09 | Achado 6 — `view_count` fachada | 🟨 | Grant resolvido; falta chamada | idem |
| 09 | Achado 7 — export server-side órfão | ⬛ | `pdf-generator` corrigido; `excel-export`/`image-optimizer` órfãos | idem |
| 09 | Achado 8 — `oeeExport` morto | ⬛ | Igual | idem |
| 09 | Achado 9 — Mermaid | 🟨 | Igual | idem |
| 09 | Achado 10 — parser SSE duplicado | 🟨 | Igual | idem |
| 09 | Achado 11 — órfãos | ⬛ | `BiometricSecurity`, `ParameterTable`, `VoiceFeedbackButton`, `technical_sheet_audit_logs` seguem órfãos | idem |
| 09 | Achado 12 — bucket `technical-documents` público | ❌ | Em produção o bucket **nem existe** (0 buckets) — upload/visualização quebrados | `storage.md` |
| 09 | Achado 13 — nenhum teste do domínio | ❌ | Continua sem teste (fichas, assistente, voz, documentos) | grep em `tests/` e `*.test.*` → 0 |

## Lote 10 — UX transversal, rotas, offline/PWA, i18n

Contagem (250 itens: 57 rotas, 4 itens de navegação/layout, 173 linhas de inventário e código morto, 16 achados): ✅ 164 · 🟨 14 · ❌ 0 · ⬛ 71 · ⚠️ 0 · N/A 1

| Lote | Item (funcionalidade/módulo/componente/teste) | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 10 | Rota `/design-system` | 🟨 | Continua `PublicPage` (sem auth), expondo catálogo interno | `src/routes/AppRoutes.tsx:190` |
| 10 | Rota `/assistant` | 🟨 | Rota OK; função principal (IA) inoperante sem `LOVABLE_API_KEY` | ver L09; T1 |
| 10 | Rota `/documents` | 🟨 | Rota OK; upload/visualização falham (0 buckets) | ver L09; T3 |
| 10 | Rota `/notifications` | 🟨 | Rota OK; lista ≠ badge, excluir invisível | ver L08 |
| 10 | Rotas sem ponto de entrada na navegação | 🟨 | Sidebar agora tem `/admin/telemetria`, `/digital-twin`, `/inventory`, `/master-api`; ainda sem entrada: `/admin/monitoring`, `/status`, `/simulation` (só URL direta) | `src/components/layout/sidebar/sidebarNavConfig.ts`; grep das 3 rotas fora de `AppRoutes.tsx` → 0 |
| 10 | Design system — rota do catálogo pública | 🟨 | Mesma causa da rota `/design-system` | `AppRoutes.tsx:190` |
| 10 | `GlobalSearch` / `CompactSearch` | ⬛ | Zero importadores | `src/components/navigation/GlobalSearch.tsx` |
| 10 | `SearchContext` / `useSearchContext` | ⬛ | Provider montado, hook sem consumidor | `src/contexts/SearchContext.tsx`; `AppProviders.tsx` |
| 10 | `SidebarContext` / `useSidebarContext` | ⬛ | Idem | `src/contexts/SidebarContext.tsx` |
| 10 | `CelebrationProvider` (`ui/celebration`) | ⬛ | Montado; `useCelebration`/`Confetti`/… sem nenhum consumidor | `src/components/ui/celebration.tsx`; `AppProviders.tsx:14` |
| 10 | `FeedbackProvider` | ⬛ | Montado, `useFeedback` sem consumidor | `src/components/feedback/FeedbackProvider.tsx` |
| 10 | `CelebrationMoment` / `MiniCelebration` | ⬛ | Zero importadores | `src/components/feedback/CelebrationMoment.tsx` |
| 10 | `ResponsiveContainer.tsx` (layout, 8 exports) | ⬛ | `layout/ResponsiveContainer` sem importador (os 42 hits são o `ResponsiveContainer` do recharts) | grep `layout/ResponsiveContainer` → 0 |
| 10 | `FadeTransition`/`ScaleFade`/`SlideTransition`/`LoadingOverlay` | ⬛ | Só barrel | `src/components/loading/index.ts` |
| 10 | `LoadingSpinner.tsx` (10 exports) | ⬛ | Só barrel | `src/components/loading/LoadingSpinner.tsx` |
| 10 | `OfflineOverlay` / `NetworkStatusIcon` | ⬛ | 0 consumidores | `src/hooks/useNetworkStatus.tsx` |
| 10 | `AccessibilityProvider` | 🟨 | Montado, mas `useLiveAnnounce` tem 0 consumidores → live regions mudas | `src/main.tsx:80`; `AccessibilityProvider.tsx` |
| 10 | `LiveRegion` | ⬛ | 0 consumidores | `src/components/accessibility/index.tsx` |
| 10 | `FocusTrap` | ⬛ | 0 consumidores | `src/components/accessibility/FocusTrap.tsx` |
| 10 | `AccessibleIconButton` / `VisuallyHidden` | ⬛ | 0 consumidores | `src/components/accessibility/AccessibleIconButton.tsx` |
| 10 | `usePrefersReducedMotion` (accessibility/hooks.ts) | ⬛ | 0 consumidores (o vivo é o de `hooks/use-device.tsx`) | `src/components/accessibility/hooks.ts` |
| 10 | `useKeyboardNavigation` / `useAnnounce` | ⬛ | 0 consumidores | idem |
| 10 | Contagem de chaves i18n | 🟨 | pt-BR 390, en-US 389, **es-ES 331** (59 faltando) | `src/i18n/locales/*.json` |
| 10 | Cobertura real de `t()` | 🟨 | 33 de 643 `.tsx` usam `useTranslation` (≈5%); resto PT hardcoded | grep `useTranslation` |
| 10 | `TranslationKey` type | ⬛ | Definido, 0 usos | `src/i18n/index.ts`; grep fora → 0 |
| 10 | `SwipeActionPresets` | ⬛ | 0 consumidores | `src/components/mobile/SwipeActions.tsx` |
| 10 | `PullToRefresh` / `MobilePullToRefresh` | ⬛ | 0 consumidores | `src/components/mobile/PullToRefresh.tsx` |
| 10 | `KioskModeButton` | ⬛ | 0 consumidores | `src/components/kiosk/KioskMode.tsx` |
| 10 | `KeyboardShortcutsProvider` | 🟨 | Defaults funcionam; `registerShortcut`/`useKeyboardShortcuts` nunca usados | `src/components/shortcuts/KeyboardShortcuts.tsx` |
| 10 | `ToastContainer` (toast com undo) | ⬛ | Montado, nenhum produtor chama a API | `ProductDesignProvider.tsx:52` |
| 10 | `ThemeContext` / `useThemeContext` | ⬛ | Montado, sem consumidor | `src/contexts/ThemeContext.tsx` |
| 10 | `UserPreferencesContext` / `useUserPreferences` | ⬛ | Idem | `src/contexts/UserPreferencesContext.tsx` |
| 10 | `FeatureFlagsContext` / `useFeatureFlags` | ⬛ | Montado; **nenhum** `useFeatureFlags()` chamado (nem do contexto nem do hook admin homônimo) | `src/contexts/FeatureFlagsContext.tsx:50`; `src/features/admin/hooks/useFeatureFlags.ts:17` |
| 10 | `settingsSchema` | ⬛ | Só barrel morto | `src/schemas/settingsSchema.ts` |
| 10 | `NotificationsContext` | ⬛ | Inventário dizia "8 consumidores": são 4 produtores `add`, 0 leitores | ver L08 |
| 10 | `PermissionsContext` | ⬛ | Montado, sem consumidor | `src/contexts/PermissionsContext.tsx` |
| 10 | `ReauthContext` / `withReauth` | ⬛ | Idem | `src/contexts/ReauthContext.tsx` |
| 10 | `WebSocketContext` | ⬛ | Idem; mantém `setInterval` de 5 s à toa | `src/contexts/WebSocketContext.tsx:40,56` |
| 10 | `lib/validation.ts` | ⬛ | Só o teste e o barrel `lib/index.ts` (que ninguém importa) | `src/test/validation.test.ts`; grep `from '@/lib'` → 0 |
| 10 | `src/constants/index.ts` | ⬛ | `JOB_STATUSES` etc. sem uso | grep → só o arquivo |
| 10 | `src/schemas/index.ts` | ⬛ | 0 importadores | grep `@/schemas` → 0 |
| 10 | `<html lang="pt-BR">` fixo | 🟨 | Não acompanha troca de idioma | `index.html:2` |
| 10 | `useBulkActions` | ⬛ | 0 consumidores | `src/hooks/useBulkActions.ts` |
| 10 | `useDirtyStateGuard` | ⬛ | 0 | `src/hooks/use-dirty-state-guard.ts` |
| 10 | `useClickOutside` | ⬛ | Só barrel morto | `src/hooks/useClickOutside.ts` |
| 10 | `useMediaQuery` | ⬛ | Só barrel morto | `src/hooks/useMediaQuery.ts` |
| 10 | `useInfiniteScroll` | ⬛ | Só barrel morto | `src/hooks/useInfiniteScroll.ts` |
| 10 | `useThrottle` / `useThrottleCallback` | ⬛ | Só barrel + comentário | `src/hooks/useThrottle.ts` |
| 10 | Barrel `src/hooks/utils/index.ts` | ⬛ | 0 importadores | grep `hooks/utils'` → 0 |
| 10 | Arquivo morto `GlobalSearch.tsx` | ⬛ | idem acima | — |
| 10 | Arquivo morto `PullToRefresh.tsx` | ⬛ | idem | — |
| 10 | Arquivo morto `FocusTrap.tsx` | ⬛ | idem | — |
| 10 | Arquivo morto `AccessibleIconButton.tsx` | ⬛ | idem | — |
| 10 | Arquivo morto `accessibility/hooks.ts` | ⬛ | idem | — |
| 10 | Arquivo morto `layout/ResponsiveContainer.tsx` | ⬛ | idem | — |
| 10 | Arquivo morto `feedback/CelebrationMoment.tsx` | ⬛ | idem | — |
| 10 | Arquivo morto `loading/LoadingSpinner.tsx` | ⬛ | idem | — |
| 10 | Arquivos mortos `schemas/index.ts` + `settingsSchema.ts` | ⬛ | idem | — |
| 10 | Arquivo morto `constants/index.ts` | ⬛ | idem | — |
| 10 | Arquivo morto `lib/validation.ts` | ⬛ | idem | — |
| 10 | Export parcial `KioskModeButton` | ⬛ | idem | — |
| 10 | Export parcial `SwipeActionPresets` | ⬛ | idem | — |
| 10 | Export parcial `OfflineOverlay`/`NetworkStatusIcon` | ⬛ | idem | — |
| 10 | Export parcial `FadeTransition`/`ScaleFade`/`SlideTransition`/`LoadingOverlay` | ⬛ | idem | — |
| 10 | Export parcial `Confetti`/`CelebrationToast`/`useCelebration`/`AchievementBadge`/`ProgressMilestone` | ⬛ | 0 consumidores | `src/components/ui/celebration.tsx` |
| 10 | Export parcial `LiveRegion` | ⬛ | idem | — |
| 10 | Export parcial `useLiveAnnounce` | ⬛ | idem | — |
| 10 | Export parcial `useKeyboardShortcuts`/`registerShortcut`/`unregisterShortcut` | ⬛ | idem | — |
| 10 | Export parcial `useFeedback` | ⬛ | idem | — |
| 10 | Provider sem leitor `SearchProvider` | ⬛ | idem | `AppProviders.tsx` |
| 10 | Provider sem leitor `SidebarProvider` (contexto próprio) | ⬛ | idem | — |
| 10 | Provider sem leitor `ThemeContextProvider` | ⬛ | idem | — |
| 10 | Provider sem leitor `UserPreferencesProvider` | ⬛ | idem | — |
| 10 | Provider sem leitor `ReauthProvider` | ⬛ | idem | — |
| 10 | Provider sem leitor `PermissionsProvider` | ⬛ | idem | — |
| 10 | Provider sem leitor `WebSocketProvider` | ⬛ | idem | — |
| 10 | Provider sem leitor `FeedbackProvider` | ⬛ | idem | — |
| 10 | Provider sem leitor `CelebrationProvider` | ⬛ | idem | — |
| 10 | Achado 5 — providers sem leitor | ⬛ | 9 seguem montados sem leitor (+ `FeatureFlagsProvider`) | `src/providers/AppProviders.tsx` |
| 10 | Achado 7 — i18n casca | 🟨 | Igual | ver i18n |
| 10 | Achado 8 — `/design-system` pública | 🟨 | Igual | `AppRoutes.tsx:190` |
| 10 | Achado 9 — API de atalhos não adotada | ⬛ | Igual | `KeyboardShortcuts.tsx` |
| 10 | Achado 10 — `AccessibilityProvider` mudo | 🟨 | Igual | idem |
| 10 | Achado 13 — barrels canônicos mortos | ⬛ | Igual (`constants`, `schemas`, `hooks/utils`) | idem |
| 10 | Achado 14 — `lib/validation.ts` só no teste | ⬛ | Igual | idem |

## Lote 11 — Dados, schema, RLS, RPCs, cron

Contagem (267 itens: 135 tabelas, 8 grupos dormentes, 7 tabelas fantasma, 9 RPCs, 2 classes de função, 14 órfãs, 8 triggers/views/índices, 8 panorama/MFA, 48 policies permissivas+observações, 6 cron, 11 drift/reconstrução, 11 achados): ✅ 220 · 🟨 15 · ❌ 6 · ⬛ 15 · ⚠️ 3 · N/A 8

Método das 135 tabelas: script cruzando cada nome com `contexto:tables/public/<t>.md` (existe + "RLS habilitado | sim"), nº de policies em `policies.md` e `.from('<t>')`/realtime em `src/`+`supabase/functions/`. 129 OK (incluindo 12 dropadas por `20261001150000`).

| Lote | Item (funcionalidade/módulo/componente/teste) | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 11 | Tabela `erp_api_keys` | ❌ | **Não existe no banco real**, embora a migration `20260520000001` conste como aplicada; `erp-api` autentica lendo dela → toda chamada ERP falha | `supabase/functions/erp-api/index.ts:47`; `contexto:tables/public/` (ausente); `contexto:migrations.md:142` |
| 11 | Tabela `kpi_alerts` | 🟨 | Existe com RLS; só escrita por RPC, nenhum leitor | ver L08 |
| 11 | Tabela `rls_test_results` | ⬛ | Existe; `test_rls_policies` foi dropada → nada escreve nem lê | `20261001150000_drop_dead_tables_and_functions.sql:40`; grep em `src` → 0 |
| 11 | Tabela `technical_sheet_audit_logs` | ⬛ | Existe, sem leitor no app | grep em `src` → só `types.ts` |
| 11 | Tabela `technical_sheet_versions` | ⬛ | Existe (2 policies), sem leitor | idem |
| 11 | Tabela `tpm_execution_audit_logs` | ⬛ | Alimentada por trigger, nunca lida | idem |
| 11 | Grupo "Auditoria/versionamento duplicado de fichas" | ⬛ | `technical_sheet_audit_logs` e `technical_sheet_versions` seguem sem leitor | idem |
| 11 | Grupo "TPM: escrita por trigger, leitura inexistente" | ⬛ | `tpm_execution_checklist` dropada; `tpm_execution_audit_logs` segue sem leitor | idem |
| 11 | Grupo "Config/analytics sem leitor" | 🟨 | `gamification_settings`/`shipment_costs` dropadas; `kpi_alerts` e `rls_test_results` seguem sem leitor | idem |
| 11 | `backups` (usado por `backup-scheduler`) | ❌ | É bucket de storage, e não há nenhum bucket em produção; função também não tem cron | `supabase/functions/backup-scheduler/index.ts:77`; `storage.md`; `cron.md` |
| 11 | RPC `increment_job_lost_pieces` | ❌ | Migration registrada, função **ausente** no banco; app cai no fallback read-modify-write (sujeito a corrida) | `src/features/production/hooks/useProductionLosses.ts:99-112`; `contexto:functions.md` (sem a função) |
| 11 | RPC `count_active_operators_since` | ❌ | Ausente no banco; `metrics-collector` loga erro (e não tem cron) | `supabase/functions/metrics-collector/index.ts:36` |
| 11 | RPC `count_running_machines` | ❌ | Ausente no banco | `metrics-collector/index.ts:51` |
| 11 | RPC dinâmica via `external-db-bridge` | ⬛ | Function deployada sem nenhum chamador | grep `external-db-bridge` em `src/` → 0 |
| 11 | Função órfã `check_tpm_schedules_notifications` | ⬛ | Existe, sem cron/chamador | `cron.md`; grep → 0 |
| 11 | Função órfã `process_tpm_notifications_cron` | ⬛ | Idem | idem |
| 11 | Função órfã `refresh_operator_rankings` | ⬛ | Só citada em `external-db-bridge` (sem chamador) | `supabase/functions/external-db-bridge/index.ts` |
| 11 | Função órfã `get_packaging_manifest` | ⬛ | 0 chamadores | grep → 0 |
| 11 | Função órfã `packaging_task_sla_status` | ⬛ | 0 chamadores | grep → 0 |
| 11 | Função órfã `increment_sheet_view_count` | ⬛ | 0 chamadores | grep → só `types.ts` |
| 11 | Função órfã `log_security_violation` | ⬛ | 0 chamadores (SQL e TS) | grep → 0 |
| 11 | Panorama — `SECURITY DEFINER` | 🟨 | 5 lints ALTA: SECDEF sem `search_path` em `runtime_config_get`, `auto_reassign_stale_packaging_tasks`, `notify_loss_risk`, `trigger_auto_promotion`, `trigger_send_tpm_email` | `contexto:lints.md:7-11` |
| 11 | Panorama — policies exigindo aal2 | 🟨 | Só 3 RESTRICTIVE em escrita de `user_roles`; nenhum dado de negócio exige MFA | `contexto:policies.md:305-307` |
| 11 | MFA/aal2 — ausência total | 🟨 | Idem | idem |
| 11 | Policy permissiva `packaging_defects` "Anyone can see defects" | 🟨 | Única `USING (true)` que restou | `contexto:policies.md` (`public.packaging_defects`) |
| 11 | Observação 3 — policies sem `TO <role>` | 🟨 | 109 policies vigentes com role `public` (eram 127) | `contexto:policies.md` (contagem por coluna roles) |
| 11 | Ponto de atenção — rotinas sem `cron.schedule` | 🟨 | Agora agendadas: `snapshot_cron_health`, `purge_old_logs`, `auto_reassign_stale_packaging_tasks`; continuam sem: `process_tpm_notifications_cron`, `check_tpm_schedules_notifications`, `refresh_operator_rankings` | `contexto:cron.md` |
| 11 | Drift — em migration mas ausente do banco | ❌ | 4 tabelas dez/2024 dropadas (ok); `erp_api_keys` segue ausente | ver linha `erp_api_keys` |
| 11 | Drift — funções `.rpc()` ausentes | 🟨 | `verify_audit_chain` agora tipada; `increment_job_lost_pieces`, `count_active_operators_since`, `count_running_machines` ausentes do banco e dos tipos (cast `as never`) | `src/integrations/supabase/types.ts`; `useProductionLosses.ts:99` |
| 11 | `operator_rankings` recriada com `IF NOT EXISTS` | ⚠️ | Reconstrução do zero vs produção não comparável sem rodar as migrations | `20260512174926_9fee57af….sql:26` |
| 11 | `operator_status_audit` recriada com `IF NOT EXISTS` | ⚠️ | Idem | `20260512174926_9fee57af….sql:47` |
| 11 | Gerações de migration — 22+ manuais | 🟨 | Hipótese "manuais não aplicadas" confirmada em parte: `20260520000001` (erp_api_keys), `20260531000001` (increment_job_lost_pieces) e `20260614000001` (count_*) constam em `schema_migrations` mas os objetos não existem | `contexto:migrations.md:142,151,152` |
| 11 | Achado 1 — tabelas sem consumidor | 🟨 | 12 de 17 dropadas; restam 5 | linhas acima |
| 11 | Achado 2 — tabelas fantasma | 🟨 | `geo_blocking_*`, `archived_jobs`, `backup_logs`, `system_metrics` existem; `backups` (bucket) não | idem |
| 11 | Achado 3 — 44 policies permissivas | 🟨 | 43 resolvidas; resta `packaging_defects` | idem |
| 11 | Achado 4 — zero MFA | 🟨 | Só `user_roles` exige aal2 | idem |
| 11 | Achado 8 — ~14 funções órfãs | ⬛ | 7 seguem órfãs | idem |
| 11 | Achado 10 — `IF NOT EXISTS` divergente | ⚠️ | Não verificável estaticamente | idem |
| 11 | Achado 11 — duas gerações de migrations | 🟨 | Ver "Gerações de migration" | idem |

## Lote 12 — Testes, CI/CD e qualidade

Contagem (82 itens: 7 baterias, 21 suítes/gates, 27 linhas das 6 armadilhas, 12 garantias, 1 estado, 1 deploy, 14 achados — achado 8 tratado como 1 item): ✅ 58 · 🟨 21 · ❌ 0 · ⬛ 0 · ⚠️ 0 · N/A 3

Evidência de execução real: CI `main` run 44643425695 (sha 3d7a497, 20/11/2026) — Lint&Type Check, Security, RLS Regression, Unit&Integration (com cobertura), Edge Functions (Deno), Simulation&Fuzz, Build, E2E (7 min executando) e Quality Gate: todos `success`. Run de `a3d0c08` não encontrada (só 'Automação local'); a de 7c1df38 foi `cancelled` (concorrência).

| Lote | Item (funcionalidade/módulo/componente/teste) | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 12 | Suíte "Simulation & Fuzz" | 🟨 | Schemas agora importados do contrato real (`_shared/contracts`), mas o **handler** segue reimplementado no teste (`simulateWebhookHandler`) — não exercita `webhook-handler/index.ts` | `src/test/webhookSimulation.test.ts:10,20` |
| 12 | `loadStress.test.ts` | 🟨 | Bloco de webhook ainda usa schema espelhado com `event: z.string().min(1)` (produção: `z.string()`) | `src/test/loadStress.test.ts:19-21`; `supabase/functions/_shared/contracts.ts:15` |
| 12 | Suíte e2e (17 specs) | 🟨 | Roda no CI (run 44643425695, job e2e 7 min, success), mas é **advisory/quarentena**: falha não bloqueia | `.github/workflows/ci.yml:546-553` |
| 12 | Gate CI `simulation-tests` | 🟨 | Sumário ainda com números literais (`500+`, `10k–50k`) impressos com `if: always()` | `ci.yml:253-263` |
| 12 | Gate CI `e2e` | 🟨 | Agora falha fechado sem secrets (`exit 1`), mas o `quality-gate` trata falha de e2e como aviso | `ci.yml:411-426,546-553` |
| 12 | Gate CI `quality-gate` | 🟨 | `skipped`/`cancelled` ainda contam como não-falha; e2e advisory | `ci.yml:540-545` |
| 12 | Pipeline `deploy.yml` | 🟨 | Não roda lint/tsc/cobertura/e2e e não espera o `ci.yml` (sem `workflow_run`) | `.github/workflows/deploy.yml:3-6,68,74,177` |
| 12 | Armadilha 1 — teste-espelho | 🟨 | Ver Simulation & Fuzz / loadStress | idem |
| 12 | Drift do espelho em `loadStress.test.ts:21` | 🟨 | `.min(1)` vs contrato real | idem |
| 12 | Armadilha 2 — skip condicional | 🟨 | `if (!await addBtn.isVisible()) return test.skip();` continua | `tests/e2e/jobs.spec.ts:64` |
| 12 | Armadilha 3b — `system-status` aceita painel **ou** "acesso negado" | 🟨 | Igual | `tests/e2e/system-status.spec.ts:20,40` |
| 12 | Armadilha 3b — `system-status` aceita estado **ou** indisponível | 🟨 | Igual | `tests/e2e/system-status.spec.ts:25` |
| 12 | Armadilha 3c — guardas `if (isVisible())` | 🟨 | Seguem em `jobs.spec.ts:22,29,40,71` e `visual-regression.spec.ts:70` | idem |
| 12 | Armadilha 6c — métricas de simulação não medidas | 🟨 | Igual | `ci.yml:253-263` |
| 12 | Armadilha 6d — deploy não espera CI | 🟨 | Igual | `deploy.yml` |
| 12 | Garantia "Fluxos de usuário funcionam" | 🟨 | e2e roda, mas não bloqueia merge | `ci.yml:546-553` |
| 12 | Achado 2 — espelhos | 🟨 | Parcial (schemas reais, handler simulado) | idem |
| 12 | Achado 4 — e2e não bloqueante | 🟨 | Verde-vazio corrigido; agora é advisory | idem |
| 12 | Achado 7 — pipelines assimétricos | 🟨 | Igual | idem |
| 12 | Achado 9 — `quality:gate` sem uso em workflow | 🟨 | grep em `.github/workflows` → 0 | `package.json:22` |
| 12 | Achado 10 — ESLint ignora `scripts/` | 🟨 | Igual | `eslint.config.js:9` |

## Lote 13 — Varredura de componentes

Contagem (30 itens: 10 primitivos órfãos, 1 agregado dos 48 primitivos, 3 órfãos, 1 divergência, 9 fachadas, 7 grupos íntegros; tabela de método não contada): ✅ 11 · 🟨 4 · ❌ 1 · ⬛ 11 · ⚠️ 0 · N/A 3 (vitrine declarada: KPIs `Math.random` em `DataHooksDemos`, partículas decorativas, `href="#"` no design system)

| Lote | Item (funcionalidade/módulo/componente/teste) | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 13 | Primitivo `src/components/ui/accordion.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/accordion` em `src`+`tests` → 0 |
| 13 | Primitivo `src/components/ui/aspect-ratio.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/aspect-ratio` em `src`+`tests` → 0 |
| 13 | Primitivo `src/components/ui/carousel.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/carousel` em `src`+`tests` → 0 |
| 13 | Primitivo `src/components/ui/drawer.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/drawer` em `src`+`tests` → 0 |
| 13 | Primitivo `src/components/ui/input-otp.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/input-otp` em `src`+`tests` → 0 |
| 13 | Primitivo `src/components/ui/resizable.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/resizable` em `src`+`tests` → 0 |
| 13 | Primitivo `src/components/ui/responsive-table.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/responsive-table` em `src`+`tests` → 0 |
| 13 | Primitivo `src/components/ui/sidebar.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/sidebar` em `src`+`tests` → 0 |
| 13 | Primitivo `src/components/ui/stepper.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/stepper` em `src`+`tests` → 0 |
| 13 | Primitivo `src/components/ui/toggle-group.tsx` | ⬛ | Zero importadores (caminho) | grep `ui/toggle-group` em `src`+`tests` → 0 |
| 13 | Barril `sections/animations/index.ts` | ⬛ | 6 reexports sem importador (a seção importa os arquivos direto) | grep `sections/animations['"]` → 0 |
| 13 | "Salvar Thresholds" | 🟨 | `setBottleneckThresholds` só reatribui variáveis de módulo; toast de sucesso sem persistência — recarregar perde | `src/components/settings/SettingsGeneralTab.tsx:25-28`; `src/features/analytics/hooks/useBottleneckPrediction.ts:28-31` |
| 13 | Cards de status de infraestrutura | 🟨 | "Lovable Cloud — Conectado" / "Autenticação — Ativa e segura" literais, sem sonda | `SettingsGeneralTab.tsx:136,144` |
| 13 | Badges Core Web Vitals | 🟨 | `status: 'Bom'`/`'Precisa Melhorar'` fixos, não derivados do valor | `src/components/design-system/sections/code-quality/CodeQualityPerformanceTab.tsx:42-44` |
| 13 | Feed "em Tempo Real" (`ActivityFeedWidget`) | ❌ | Começa vazio e só recebe eventos realtime de `jobs`, tabela fora da publication → em produção fica **sempre vazio** | `src/components/dashboard/ActivityFeedWidget.tsx:45,52-57`; `realtime.md` |
| 13 | Atalho `Escape` "Fechar Modal/Dialog" | 🟨 | `action: () => {}` | `src/components/shortcuts/KeyboardShortcuts.tsx:72` |

## Lote 14 — Features, hooks e lib (packaging, analytics, _shared)

Contagem (71 itens: 21 funcionalidades de packaging, 2 achados P, 19 exports mortos, 1 falsos positivos, 7 analytics/constantes, 2 OEE, 9 helpers _shared, 3 schemas mortos, 1 script, 6 outros): ✅ 26 · 🟨 14 · ❌ 1 · ⬛ 26 · ⚠️ 0 · N/A 4

| Lote | Item (funcionalidade/módulo/componente/teste) | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| 14 | Assumir tarefa (lock otimista) | 🟨 | Update sem `.select()`/contagem: disputa perdida ainda mostra "Tarefa assumida" | `src/features/packaging/services/packagingService.ts:95-106` |
| 14 | Triagem de defeito + foto obrigatória | ❌ | Schema exige foto para `critical`/`rework`, upload vai para bucket `production-photos` **inexistente** (0 buckets) → registro desses defeitos falha; `rejected_quantity` ainda read-modify-write no cliente | `packagingService.ts:183-199`; `storage.md` |
| 14 | Badge de atrasadas na sidebar | 🟨 | Baixa todas as tarefas abertas e filtra no cliente; `if (error) return 0` / `catch → 0` | `src/features/packaging/hooks/usePackagingOverdueCount.ts:36-49` |
| 14 | Reatribuição em massa | 🟨 | Retorna `taskIds.length`, não linhas afetadas | `packagingService.ts:114-122` |
| 14 | RPC `get_packaging_manifest()` | ⬛ | Sem chamador | grep em `src`/`supabase/functions` → 0 |
| 14 | Função `packaging_task_sla_status()` | ⬛ | Sem chamador (SLA calculado no cliente) | idem |
| 14 | Achado P2 — workaround `UntypedSupabase` obsoleto | 🟨 | `as any` do leaderboard removido, mas `UntypedSupabase` segue em 3 arquivos com comentário falso | `packagingService.ts:10,24,31`; `usePackagingSettings.ts:26,34`; `usePackagingOverdueCount.ts:14,38` |
| 14 | `useHapticButton` | ⬛ | Sem consumidor de produção | `src/hooks/use-haptic-feedback.tsx`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `useHapticInteraction` | ⬛ | Sem consumidor de produção | `src/hooks/use-haptic-feedback.tsx`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `useDebouncedCallback` | ⬛ | Sem consumidor de produção | `src/hooks/useDebounce.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `useDebouncedState` | ⬛ | Sem consumidor de produção | `src/hooks/useDebounce.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `useDebounceWithLoading` | ⬛ | Sem consumidor de produção | `src/hooks/useDebounce.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `useSearchDebounce` | ⬛ | Sem consumidor de produção | `src/hooks/useDebounce.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `useFuseSearchWithDetails` | ⬛ | Sem consumidor de produção | `src/hooks/useFuseSearch.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `createFuseInstance` | ⬛ | Sem consumidor de produção | `src/hooks/useFuseSearch.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `highlightMatches` | ⬛ | Sem consumidor de produção | `src/hooks/useFuseSearch.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `showSuccessToast` | ⬛ | Sem consumidor de produção | `src/lib/errorHandling.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `withErrorHandling (só teste)` | ⬛ | Sem consumidor de produção | `src/lib/errorHandling.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `isErrorCode (só teste)` | ⬛ | Sem consumidor de produção | `src/lib/errorHandling.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `prefetchRoutes` | ⬛ | Sem consumidor de produção | `src/lib/prefetch.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `getPrefetchHandler` | ⬛ | Sem consumidor de produção | `src/lib/prefetch.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `isRoutePrefetched` | ⬛ | Sem consumidor de produção | `src/lib/prefetch.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `sanitizeControlChars (só testes)` | ⬛ | Sem consumidor de produção | `src/lib/sanitize.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `NotificationSettings (tipo)` | ⬛ | Sem consumidor de produção | `src/features/notifications/types/index.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `useDashboardSettings (só barrel)` | ⬛ | Sem consumidor de produção | `src/features/admin/hooks/useDashboardSettings.ts`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | `AuditTrailDrawer` | ⬛ | Sem consumidor de produção | `src/features/admin/components/audit/AuditTrailDrawer.tsx`; grep do símbolo em `src`/`tests` → só a definição (ou teste/barrel) |
| 14 | "Confiança do Modelo" (previsão de KPI) | 🟨 | Ainda `confidence: 0.9 - (i * 0.05)` (reta fixa) | `src/features/analytics/hooks/useKPIs.ts:338` |
| 14 | Badge "Análise em Tempo Real" | 🟨 | Texto estático; dados por query com `staleTime` (e sem realtime publicado) | `src/features/analytics/components/oee/MaterialEfficiencyChart.tsx:36` |
| 14 | Lista de Studios duplicada | 🟨 | `STUDIOS_MAP` hardcoded em 2 lugares | `src/features/production/hooks/useOEE.ts:154`; `src/features/analytics/constants/oee.ts:13-20` |
| 14 | Turnos hardcoded | 🟨 | Faixas 7–15/15–23 no código | `src/features/production/hooks/useOEE.ts:300-308` |
| 14 | Peças/hora e valor por peça em insights | 🟨 | `BIPredictiveROI` corrigido; `BIAIInsights` mantém `avgPiecesPerHour = 52` e `toDoJobs * 85` | `src/features/analytics/components/bi/BIAIInsights.tsx:57-58` |
| 14 | `_shared/validate.ts` (`parseOrError`) | 🟨 | Adoção subiu de 2 para 6 de 34 functions | grep `parseOrError` → approve-password-reset, ml-predictions, send-loss-risk-alert, validate-login-ip, send-tpm-email, check-login-lockout |
| 14 | `_shared/validation.ts` (schemas) | 🟨 | 3 dos 5 schemas mortos (abaixo) | `supabase/functions/_shared/validation.ts` |
| 14 | `webhookPayloadSchema` | ⬛ | Sem importador | `supabase/functions/_shared/validation.ts:3` |
| 14 | `bitrix24DataSchema` | ⬛ | Sem importador | `validation.ts:11` |
| 14 | `stripeDataSchema` | ⬛ | Sem importador | `validation.ts:17` |
| 14 | `external-db-bridge/validate_contract.ts` | ⬛ | Script sem referência | grep `validate_contract` → 0 |
| 14 | Três implementações de som | 🟨 | Hook do packaging cria `AudioContext` próprio sem consultar preferência | `src/features/packaging/hooks/useSoundFeedback.ts:7,21`; `src/lib/soundFeedback.ts` |
| 14 | `assignToMe`/`bulkAssign` sem confirmar efeito | 🟨 | Igual | `packagingService.ts` |
| 14 | Erros engolidos viram zero | 🟨 | Igual | `usePackagingOverdueCount.ts` |
| 14 | Outros achados — `AuditTrailDrawer` (97 l.) sem porta de entrada | ⬛ | Igual | `src/features/admin/components/audit/AuditTrailDrawer.tsx:22` |

## Metas 00–02 — consolidado e refutações

Contagem meta-00 (42 itens: 11 testes, 5 piores ✅, 6 linhas numéricas, 1 nota ⬛, 5 fantasmas, 10 'sobreviveram', 4 falsos alarmes): ✅ 11 · 🟨 8 · ❌ 4 · ⬛ 3 · ⚠️ 0 · N/A 16

Contagem meta-01 (27 itens: 25 da amostra + 2 achados sistêmicos; detalhes D1–D8 são os mesmos itens): ✅ 16 · 🟨 7 · ❌ 3 · ⬛ 0 · ⚠️ 0 · N/A 1

Contagem meta-02 (59 itens: 38 da amostra, 11 providers, 2 locales, 8 métricas do /code-quality): ✅ 26 · 🟨 5 · ❌ 16 · ⬛ 12 · ⚠️ 0 · N/A 0

| Lote | Item (funcionalidade/módulo/componente/teste) | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| meta-00 | Pior ✅ #1 — `/code-quality` | ❌ | Continua 100% literal (`totalPages: 30`, `edgeFunctions: 18`, `lighthouseScore: 85`, `typeSafetyScore: 99.8`, `anyUsageCount: 0` com baseline real 2) | `src/features/admin/hooks/useCodeQualityMetrics.ts:159-189`; `.any-baseline.json` |
| meta-00 | Pior ✅ #3 — `/master-api` | ❌ | Zero `supabase` no arquivo; exemplo com `Bearer sk_live_fast_XXXX` e domínio `api.fastgravacoes.com`; não há emissão/rotação de chave (e `erp_api_keys` não existe no banco) | `src/pages/MasterAPIPage.tsx:201-204` |
| meta-00 | Pior ✅ #4 — Notificações TPM | 🟨 | Falso "sent" corrigido; teste de canal ainda grava `success`; sem cron; sem `RESEND_API_KEY`; WhatsApp sem provedor | ver L08 |
| meta-00 | Pior ✅ #5 — `FeatureFlagsContext` | ⬛ | Contexto e hook homônimo seguem com 0 chamadas | ver L10 |
| meta-00 | Fantasma `archived_jobs` | 🟨 | Tabela criada (`20261029001000`); `cron-cleanup` segue sem cron/chamador | `contexto:cron.md`; grep `cron-cleanup` em `src` → 0 |
| meta-00 | Fantasma `backups` | ❌ | Bucket de storage inexistente; `backup-scheduler` sem cron | `supabase/functions/backup-scheduler/index.ts:77`; `storage.md` |
| meta-00 | Fantasma `backup_logs` | 🟨 | Tabela existe; produtor nunca agendado | idem |
| meta-00 | Fantasma `system_metrics` | 🟨 | Tabela existe; `metrics-collector` sem cron e com RPCs ausentes | `metrics-collector/index.ts:36,51` |
| meta-00 | "18/33 edge functions órfãs" | 🟨 | Hoje ~13 de 34 sem chamador em `src`/trigger/cron: `backup-scheduler`, `cleanup-security-logs`, `cron-cleanup`, `excel-export`, `external-db-bridge`, `health-check`, `image-optimizer`, `metrics-collector`, `rate-limit-check`, `security-alert`, `send-email-report`, `tpm-notifications`, `validate-login-ip` (`erp-api` é externo) | grep do slug em `src/`, `supabase/migrations`, `cron.md` |
| meta-00 | Twilio com zero linhas | ❌ | Igual | grep -i twilio → 0 |
| meta-00 | 17 tabelas sem consumidor | 🟨 | Restam 5 | ver L11 |
| meta-00 | Fachada de thresholds | 🟨 | Igual | ver L13 |
| meta-00 | Teste-espelho com drift | 🟨 | Parcial | ver L12 |
| meta-00 | Falso alarme `ActivityLog` | ⬛ | `useActivityLog`/`ActivityLog` seguem sem produtor; nem é mais renderizado no `Index` | `src/features/admin/hooks/useActivityLog.ts:34`; `src/components/activity/ActivityLog.tsx` |
| meta-00 | Falso alarme `AlertCard` | ⬛ | Igual | ver L08 |
| meta-01 | #4 Registro de produção (qtd/perdas/fotos) | 🟨 | UPDATE ok; upload de fotos falha (0 buckets) | `src/components/operator/ProductionRegistrationModal.tsx:151`; T3 |
| meta-01 | #7 Alertas de threshold OEE → persistência | 🟨 | `kpi_alerts` sem leitor | ver L08 |
| meta-01 | #9 ML — predições de falha | ❌ | `ml-predictions` lança `LOVABLE_API_KEY not configured` (secret ausente) | `supabase/functions/ml-predictions/index.ts:17,22`; T1 |
| meta-01 | #13 Histórico de alertas de eficiência | 🟨 | Escrita+leitura ok; "realtime" inexistente em produção | T2 |
| meta-01 | #15 Conclusão TPM | 🟨 | `quality_checklist_results`/`failure_risk_detected` validados e não enviados ao RPC `complete_maintenance_record` | `src/features/maintenance/hooks/useTPMLifecycleMutations.ts:166-167,228-250` |
| meta-01 | #16 Logs de notificação TPM | 🟨 | Teste de canal ainda grava `success` | `useTPMNotifications.ts:210` |
| meta-01 | #17 Configurações de notificação TPM | 🟨 | Trigger agora chama `send-tpm-email`, mas sem `RESEND_API_KEY`; WhatsApp sem provedor | T1 |
| meta-01 | #20 Heatmap térmico | ❌ | Ainda `machines.slice(0, 48)` e ocupação `(todayCount / 5) * 100` | `src/components/machines/FactoryHeatmap.tsx:40,69` |
| meta-01 | #25 Portal público `/track` | ❌ | Bug UUID corrigido (`.eq`), mas a página anônima lê `jobs` direto e a única policy SELECT de `jobs` é `authenticated` + `has_any_active_role()` → cliente sem login não vê nada | `src/pages/PublicTrackingPage.tsx:90-114`; `contexto:policies.md` (`public.jobs`) |
| meta-01 | Achado sistêmico — `tpm_executions` nunca escrita | 🟨 | Continua só lida (`send-loss-risk-alert:78` como fallback legado) | grep `tpm_executions` |
| meta-02 | Alerta de novo dispositivo | 🟨 | Persistência ok; e-mail/push sem secrets | T1 |
| meta-02 | Bloqueio de IPs (`blocked_ips`) | ❌ | Único leitor de bloqueio é `rate-limit-check`, sem chamador; nenhuma função SQL consulta | `supabase/functions/rate-limit-check/index.ts`; grep em `src`/migrations → 0 |
| meta-02 | `/admin/monitoring` | 🟨 | `query_telemetry` só produzida por `external-db-bridge` (sem chamador) → painel vazio | `src/features/admin/hooks/useMonitoringData.ts:50` |
| meta-02 | Bitrix24 (CRM) | ❌ | Function exige `BITRIX24_*` (client id/secret/webhook); nenhum desses secrets existe em produção | `supabase/functions/bitrix24-sync/index.ts:7-20`; T1 |
| meta-02 | Web Push (VAPID) | ❌ | VAPID ausente → envio "sucesso" falso | ver L08 |
| meta-02 | Chat com IA | ❌ | `LOVABLE_API_KEY` ausente | ver L09 |
| meta-02 | Upload de documento técnico | ❌ | Bucket `technical-documents` não existe | ver L09 |
| meta-02 | Árvore de 21 providers | ⬛ | 9 providers sem leitor | ver L10 |
| meta-02 | `FeatureFlagsContext` | ⬛ | Igual | ver L10 |
| meta-02 | 3 locales (i18n) | 🟨 | es-ES −59, en-US −1 | ver L10 |
| meta-02 | Rota `/code-quality` | ❌ | Igual | `useCodeQualityMetrics.ts` |
| meta-02 | Rota `/master-api` | ❌ | Igual | `MasterAPIPage.tsx` |
| meta-02 | Rota `/digital-twin` | ❌ | `load`/`temp`/`efficiency` ainda `Math.random()` exibidos como telemetria | `src/components/digital-twin/FactoryFloorMap.tsx:91-93` |
| meta-02 | `NotificationsContext` (PROCEDE na meta) | ⬛ | Meta errou: os 4 arquivos só chamam `add`; nenhum lê | ver L08 |
| meta-02 | Provider `usePermissionsContext` | ⬛ | 0 consumidores | `src/contexts/PermissionsContext.tsx` |
| meta-02 | Provider `useWebSocketContext` | ⬛ | 0 | `src/contexts/WebSocketContext.tsx` |
| meta-02 | Provider `useSearchContext` | ⬛ | 0 | `src/contexts/SearchContext.tsx` |
| meta-02 | Provider `useSidebarContext` | ⬛ | 0 | `src/contexts/SidebarContext.tsx` |
| meta-02 | Provider `useThemeContext` | ⬛ | 0 | `src/contexts/ThemeContext.tsx` |
| meta-02 | Provider `useUserPreferences` | ⬛ | 0 | `src/contexts/UserPreferencesContext.tsx` |
| meta-02 | Provider `useReauth` | ⬛ | 0 | `src/contexts/ReauthContext.tsx` |
| meta-02 | Provider `useFeedback` | ⬛ | 0 | `src/components/feedback/FeedbackProvider.tsx` |
| meta-02 | Provider `useCelebration` | ⬛ | Único "consumidor" era o `CelebrationMoment` morto | `src/components/ui/celebration.tsx` |
| meta-02 | Locale `en-US` | 🟨 | 389 vs 390 folhas | `src/i18n/locales/en-US.json` |
| meta-02 | Locale `es-ES` | 🟨 | 331 vs 390 folhas | `src/i18n/locales/es-ES.json` |
| meta-02 | `/code-quality` — `anyUsageCount` | ❌ | Literal `0` (baseline real 2) | `useCodeQualityMetrics.ts:189` |
| meta-02 | `/code-quality` — `totalPages` | ❌ | Literal `30` (real 56 arquivos em `src/pages`) | `:159` |
| meta-02 | `/code-quality` — `edgeFunctions` | ❌ | Literal `18` (real 34) | `:160` |
| meta-02 | `/code-quality` — `lighthouseScore` | ❌ | Literal `85`, não medido | `:166` |
| meta-02 | `/code-quality` — `typeSafetyScore` | ❌ | Literal `99.8` | `:187` |
| meta-02 | `/code-quality` — `buildStatus` | ❌ | Literal `'passing'` | `:188` |
| meta-02 | `/code-quality` — `TEST_FILES` | ❌ | Lista fixa | `:69-80` |
| meta-02 | `/code-quality` — `COMPONENT_METRICS` | ❌ | LOC inventadas | `:114-130` |

---

## Total geral

**994 itens** (lotes 08–14 + metas 00–02): ✅ 589 · 🟨 129 · ❌ 68 · ⬛ 166 · ⚠️ 3 · N/A 39

| Lote | Itens | ✅ | 🟨 | ❌ | ⬛ | ⚠️ | N/A |
|---|---:|---:|---:|---:|---:|---:|---:|
| 08 | 72 | 20 | 25 | 13 | 14 | 0 | 0 |
| 09 | 94 | 37 | 16 | 24 | 14 | 0 | 3 |
| 10 | 250 | 164 | 14 | 0 | 71 | 0 | 1 |
| 11 | 267 | 220 | 15 | 6 | 15 | 3 | 8 |
| 12 | 82 | 58 | 21 | 0 | 0 | 0 | 3 |
| 13 | 30 | 11 | 4 | 1 | 11 | 0 | 3 |
| 14 | 71 | 26 | 14 | 1 | 26 | 0 | 4 |
| meta-00 | 42 | 11 | 8 | 4 | 3 | 0 | 16 |
| meta-01 | 27 | 16 | 7 | 3 | 0 | 0 | 1 |
| meta-02 | 59 | 26 | 5 | 16 | 12 | 0 | 0 |

Nota: itens repetidos entre lotes/metas (ex.: `NotificationsContext`, `FeatureFlagsContext`, `/code-quality`) foram reclassificados em cada documento onde aparecem, como pedido ("cada linha"); o número de funcionalidades distintas é menor.

## Corrigidos desde o inventário

- L08: `NotificationCenter` removido; tabelas `notifications`/`notification_preferences` e RPCs `mark_*notification*_read` dropadas (`20261001150000_drop_dead_tables_and_functions.sql:18-36`); criptografia RFC 8291 do Web Push (`_shared/webpushEncrypt.ts`); `tpm-notifications` não marca mais "sent" sem enviar; marcar lida para `m-`/`p-`; project-refs legados em triggers (`20261001143100_fix_legacy_supabase_urls_cron.sql`); `cron-alert-email` agora agendado (cron job 5); `send-tpm-email` chamado via runtime config; `vite-plugin-pwa` fantasma e `VITE_RESEND_API_KEY` removidos do `package.json`/`.env.example`.
- L09: `FloatingAIAssistant` (respostas fake) removido; `pdf-generator` agora vira PDF real no cliente (`ExecutionDetailsModal.tsx:167-184`) e a function responde `text/plain`; grant de `increment_sheet_view_count` para `authenticated`.
- L10: links quebrados do Command Palette (`/pending-queue`, `/knowledge-base`); `<link rel="manifest">` em `index.html:37` (destrava `/install`); `vite-plugin-pwa` fantasma removido; `OfflineProvider` (subsistema offline #1) removido; `OfflineSyncProvider` agora consumido via `useOfflineSyncContext` (8 arquivos); `BreadcrumbContext` consumido por `Breadcrumbs.tsx`; `FloatingAIAssistant` removido; 6 páginas passaram a usar `MainLayout` (`/alerts`, `/oee`, `/ml-predictions`, `/packaging`, `/shift-handover`, `/status`); `data-migrate-deploy` e preconnect para project-ref legado removidos do `index.html`; CSP também como header em `vercel.json:47`; sidebar ganhou `/admin/telemetria`, `/digital-twin`, `/inventory`, `/master-api`.
- L11: 12 tabelas dormentes dropadas (`notifications`, `notification_preferences`, `saved_filters`, `entity_versions`, `gamification_settings`, `packaging_waste`, `packaging_equipment`, `shipment_costs`, `tpm_execution_checklist`, `webauthn_*`, `email_verification_tokens`) + funções `mark_*`, `test_rls_policies`, `update_audit_hash`; `geo_blocking_*` versionadas (`20261001143000`); `archived_jobs`, `backup_logs`, `system_metrics` criadas (`20261029001000`); 43 de 44 policies `USING (true)` substituídas (incl. `jobs`, `role_permissions`, `chat_messages`); INSERT anônimo de reset com `WITH CHECK (status='pending')`; AAL2 em escrita de `user_roles`; `config.toml` aponta para `uoujzvpecohinketylud`; cron com URL via runtime config (sem GUC/URL hardcoded); 7 cron jobs ativos e com execuções `succeeded`; `types.ts` regenerado; `auto_reassign_stale_packaging_tasks` agendada.
- L12: suíte unitária verde (4 arquivos realtime); cobertura gerada e thresholds 34/27/26/32 coerentes com o echo; ESLint `--max-warnings 0`; tsc com `-p tsconfig.app.json`/`node.json`; job `deno-tests` executa os 21 `Deno.test` + `deno check`; espelhos importam o schema real; a11y com login e rota `/kpis`; baselines visuais commitados (4 PNG); e2e falha fechado sem secrets; any-ratchet via TypeScript (não falha para verde); budget de bundle reporta rota sem chunk; bytes NUL removidos de `webhookFuzz.test.ts`; tautologia `toBeGreaterThanOrEqual(0)` removida; `react-hooks/refs` não gera mais erro (lint verde).
- L13: `Bitrix24FieldMapping` órfão removido; `SidebarNavData.tsx` (duplicata divergente) removido.
- L14: Achado P1 (peso de balança `Math.random()` persistido) — botão só aparece com `onScaleWeight` (`PackagingRegisterForm.tsx:74`), ramo mock removido; `as any` do `PackagingLeaderboard`; "Última atualização" por sorteio em `FuturisticBI`; `avgPieceValue = 15.5` do `BIPredictiveROI`; `packaging_waste`/`packaging_equipment` dropadas; `auto_reassign_stale_packaging_tasks` agendada (cron 12); `parseOrError` adotado por +4 functions.
- Metas: par QR gerador↔leitor (`JobQRCode.tsx:26` emite `/track?q=&j=`, `QRScanner.tsx:92-99` aceita URL e JSON legado) — destrava "ações via scan" e `qr_scan_history`; checklist pré-produção obrigatório (`onSkip` não é mais passado); bug UUID do `/track` (`.or` → `.eq` parametrizado); `app-settings-<uid>` agora lido (`useThemeSound.ts:40`, `useNotificationSounds.ts:116`); headers de segurança migrados de `public/_headers` para `vercel.json`; 8 testes vermelhos e 9 erros de ESLint zerados; peso de balança fabricado removido; "Última atualização" sorteada no BI removida.

## ✅ do inventário derrubados

- L08: Toast realtime de `push_notifications`; Alertas TPM em tempo real; Alertas ML; `RealtimeNotificationsProvider`; `useEfficiencyNotifications`; `EfficiencyNotificationProvider`; Alerta de novo dispositivo ("e-mail real → push"); `QuickChat`; canal in-app persistido; canal chat interno — todos dependem de realtime não publicado (T2) ou de `RESEND_API_KEY`/VAPID ausentes (T1).
- L09: "Chat com IA — chamada real de LLM"; "Assistente flutuante `AssistantButton`"; "Streaming SSE"; "Realtime das fichas"; "Upload de documento técnico"; "Visualizar documento + download"; "Excluir documento" (objeto de storage órfão).
- L10: `NotificationsContext` ("8 consumidores" — são 4 produtores, 0 leitores); `FeatureFlagsContext` ("2 consumidores" — 0 chamadas de `useFeatureFlags()`); `ToastContainer` (montado sem produtor); rotas `/assistant`, `/documents`, `/notifications` (rota OK, função principal quebrada).
- L11: tabela `erp_api_keys` (inventário marcava como consumida por `erp-api` — não existe no banco); RPCs `increment_job_lost_pieces`, `count_active_operators_since`, `count_running_machines` ("chamadas explicitamente" — ausentes no banco apesar de migration registrada).
- L13: "Feed em Tempo Real" (`ActivityFeedWidget`) — marcado 🟦 "limitação declarada", na prática sempre vazio em produção (realtime de `jobs` não publicado).
- L14: "Triagem de defeito + foto obrigatória" (bucket `production-photos` inexistente); "Assumir tarefa (lock otimista)" e "Reatribuição em massa" (não confirmam linhas afetadas).
- Metas (itens que a meta deu como PROCEDE e caem hoje): meta-01 #4 "Registro de produção (fotos)" (bucket ausente), #9 "ML — predições de falha" (sem `LOVABLE_API_KEY`), #13 "Histórico de alertas de eficiência" (realtime); meta-02 "Alerta de novo dispositivo", "Bitrix24 (CRM)" (sem secrets `BITRIX24_*`), "Web Push (VAPID)", "Chat com IA", "Upload de documento técnico", "`NotificationsContext`" (0 leitores).

## 5 achados mais graves

1. **Secrets ausentes em produção (T1):** sem `RESEND_API_KEY`, `VAPID_*`, `LOVABLE_API_KEY`, `BITRIX24_*` → todo e-mail, Web Push (com "sent" falso), assistente de IA, predições ML e Bitrix24 inoperantes.
2. **Realtime não publicado (T2):** só `packaging_*` na publication; 25 tabelas assinadas pelo front (jobs, alertas, chat, notificações, reset de senha) nunca emitem evento — feed "tempo real", toasts e alertas TPM/ML mortos.
3. **Zero buckets de storage (T3):** upload de documentos técnicos, fotos de produção/defeito (que bloqueiam defeito crítico/retrabalho), inspeções de lote e backups falham.
4. **Drift migration registrada × objeto ausente:** `erp_api_keys` (quebra `erp-api`), `increment_job_lost_pieces`, `count_active_operators_since`, `count_running_machines` constam em `schema_migrations` mas não existem.
5. **`/track` público não funciona para cliente anônimo:** lê `jobs` direto e a única policy SELECT é `authenticated` + `has_any_active_role()`.

## B.7 — Documentos da raiz (ANALISE_TECNICA, auditorias de 05/07, CODE_REVIEW, ESTADO_ATUAL, PENDENCIAS, RELATORIO_CI) e balanço de 28/10

Verificação estática (sem node_modules; nada executado). Banco = snapshot `origin/contexto:docs/contexto/supabase/` gerado 2026-11-20T10:38:29Z (manifest sem erros).
Legenda: ✅ implementado/corrigido · 🟨 parcial · ❌ não implementado · ⬛ código morto · ⚠️ não verificável aqui · N/A obsoleto.
Itens repetidos entre documentos aparecem uma vez (na primeira fonte) com todas as fontes citadas; nas contagens dos demais docs entram como "dup".

## 1. Contagem por documento

| Documento | Itens | ✅ | 🟨 | ❌ | ⬛ | ⚠️ | N/A |
|---|---|---|---|---|---|---|---|
| docs/estado/BALANCO-DOCS-2026-10-28.md (A, C, D, E) | 84 | 17 | 13 | 45 | 3 | 4 | 2 |
| ANALISE_TECNICA_SISTEMA.md (§1–§6 + roadmap §7, dedup) | 23 | 12 | 7 | 3 | 0 | 1 | 0 |
| AUDITORIA_CORRECOES_2026-05-29.md | 26 | 22 | 1 | 2 | 0 | 0 | 1 |
| AUDITORIA_EXAUSTIVA_2026-07-18.md (Partes C, D, E, G) | 36 | 24 | 10 | 0 | 1 | 0 | 1 |
| CODE_REVIEW_FINDINGS.md | 6 | 5 | 0 | 0 | 0 | 1 | 0 |
| ESTADO_ATUAL.md (§4, §5, §7, §8) | 38 | 18 | 5 | 7 | 1 | 5 | 2 |
| PENDENCIAS.md (§0–§3; §4 = resumo do balanço) | 4 | 3 | 1 | 0 | 0 | 0 | 0 |
| RELATORIO_CI.md | 9 | 6 | 0 | 2 | 0 | 1 | 0 |
| README.md | 5 | 3 | 1 | 0 | 0 | 0 | 1 |
| **Total (dup conta uma vez em cada doc onde aparece)** | **231** | **110** | **38** | **59** | **5** | **12** | **7** |

Leitura: dos 43 bugs da seção C do balanço, só 10 estão corrigidos, 4 parciais, 1 código morto e **28 seguem abertos** depois dos PRs #113–#227.

Itens ✅ não entram na tabela da seção 2 — lista curta de ✅/N/A ao fim de cada bloco.

---

## 2. Itens 🟨 / ❌ / ⬛ / ⚠️

### 2.1 BALANCO-DOCS-2026-10-28.md

#### A. Depende do Joaquim
| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| BALANCO:63-66; PENDENCIAS:47-48 | Rotação service-role + DB password | ⚠️ | Rotação é ação de painel; não auditável por código | — |
| BALANCO:65-66; PENDENCIAS:48 | Rotação Bitrix/Resend/Twilio | ⚠️ | Snapshot de secrets da produção lista só `CRON_SECRET`, `CSP_REPORT_ALLOWED_HOSTS` e os `SUPABASE_*` padrão — **não existem** `BITRIX24_*`, `RESEND_API_KEY`, `VAPID_*`, `LOVABLE_API_KEY`, `CRON_API_KEY`, `WEBHOOK_API_KEY`, `BACKUP_API_KEY`. Não há o que rotacionar; há o que **cadastrar** (ver achado grave #1) | origin/contexto:docs/contexto/supabase/edge-functions.md (tabela "nome" de secrets); uso: bitrix24-sync/index.ts:10-22, tpm-notifications/index.ts:66, technical-assistant (LOVABLE_API_KEY), send-push-notification/index.ts:180-182 |
| BALANCO:68; PENDENCIAS:49 | PITR/restore testado | ❌ | PITR desligado no projeto; nenhum restore registrado | origin/contexto:…/project-config.md:11,17 (`pitr_enabled: false`) |
| BALANCO:68; PENDENCIAS:49; ANALISE §5.2 | Monitor externo / SLOs | ⚠️ | Monitor interno existe (`health-monitor-every-5min`); monitor externo e SLO não estão no repo | cron.md id 6 |
| BALANCO:68; PENDENCIAS:49 | Reviewers de Environments | ❌ | `deploy.yml` não declara `environment:` em nenhum job → reviewers do env `production` nunca são acionados | .github/workflows/deploy.yml (grep `environment:` = 0); scripts/ci/github-settings-baseline.json (`environments: copilot, Preview, production`) |
| BALANCO:69; PENDENCIAS:50 | Alertas Sentry | ⚠️ | Sentry só inicializa se `VITE_SENTRY_DSN` existir (opcional); regras de alerta ficam no painel Sentry | src/main.tsx:18-22 |

✅ A: `verify_jwt=false` em bitrix24-sync (config.toml:34 + snapshot edge-functions.md `verify_jwt=não`) — fecha também PENDENCIAS §2 e RELATORIO_CI §6; branch protection com required check `Quality Gate ✅` (scripts/ci/github-settings-baseline.json `required_status_checks`); secrets E2E (prereq fail-closed .github/workflows/ci.yml:411-425).

#### C. Bugs reais registrados
| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| BALANCO:85-91,272; PENDENCIAS:53-54 | NotificationsList: marcar-lida m-/p-, excluir só push- | 🟨 | Código ok, mas as policies só deixam coordinator/manager/admin fazer UPDATE em `maintenance_alerts`/`machine_predictions`: operador recebe "Sem permissão". Estado de leitura é global (marca lido para todos). `s-` sem ação (decisão de produto pendente) | src/features/notifications/hooks/useNotifications.ts:114-120,130; NotificationsList.tsx:87,96; policies.md (maintenance_alerts "Elevated can update"; machine_predictions "Only coordinators can manage") |
| BALANCO:92-95; PENDENCIAS:51-52; ESTADO:265-268 | Web Push sem criptografia | 🟨 | Criptografia RFC 8291 feita. Faltam: (1) **duas chaves VAPID públicas hardcoded diferentes** no client — `useWebPushNotifications.ts:15` e fallback demo do Google em `usePushSubscription.ts:21,41` — assinaturas não casam com o par do servidor; (2) secrets `VAPID_*` ausentes na produção | supabase/functions/_shared/webpushEncrypt.ts:2-3; send-push-notification/index.ts:124-128,180-182 |
| BALANCO:98-101,273; PENDENCIAS (decisão) | PreProductionChecklist: pular/salvar parcial = concluído | 🟨 | `onSkip` não é mais passado (pular sumiu). Mas "Salvar Parcial" ainda chama `onComplete` → OperatorView move o job para `production`; linha existente é exibida "concluído" sem checar `completed_at` | src/components/operator/PreProductionChecklist.tsx:47-55,72,75,155; src/pages/OperatorView.tsx:72-76 |
| BALANCO:104; PENDENCIAS:55 | useMFA.unenroll sem challenge e sem user_mfa_settings | 🟨 | Challenge+verify TOTP feito; **não grava `user_mfa_settings`** (só TwoFactorSetup grava) e usa `window.prompt` | src/features/auth/hooks/useMFA.ts:129-145; src/components/settings/TwoFactorSetup.tsx:116,166 |
| BALANCO:56-57,105-113; AUDITORIA_EXAUSTIVA:83 | Fallback `produced_quantity \|\| quantity` (BI e Bitrix) | ❌ | Os 6 pontos do balanço continuam + 1 novo; e o Bitrix ainda recebe a quantidade planejada | FuturisticBI.tsx:93; LossesTable.tsx:87; KPIDashboard.tsx:87; MachineComparisonPage.tsx:67; ShiftSummaryCard.tsx:24; shiftReportPdf.ts:53; **OperatorQuickHistory.tsx:43 (novo)**; supabase/functions/bitrix24-sync/index.ts:699 |
| BALANCO:114-116 | TPM `correction_requested` terminal | ❌ | Nenhuma ação reabre/ressubmete; histórico só tem ação para `completed` | useTPMApprovalMutations.ts:96; ExecutionRecordView.tsx:54; TPMExecutionHistory.tsx:216 |
| BALANCO:117-121 | Thresholds com unidade ambígua | ❌ | UI grava % (70/90); hooks tratam como minutos | TechniqueManagement.tsx:93-94,225; useLoadBalancingWithActions.ts:112,143; useSmartSequencingWithActions.ts:279-280 |
| BALANCO:122-124 | auto-promote-jobs ignora techniqueId | ❌ | Function itera todas as técnicas, não lê body | supabase/functions/auto-promote-jobs/index.ts:64-86; src/features/jobs/hooks/useAutoBufferPromotion.ts:26 |
| BALANCO:125,274-275 | useMTBFMTTR 24h/dia | ❌ | Decisão de domínio (horas úteis) não tomada | src/features/production/hooks/useMTBFMTTR.ts:116 |
| BALANCO:126 | useSessionManager exporta arquivo vazio | ⬛ | Arquivo de 87 bytes ainda reexportado | src/features/auth/hooks/useSessionManager.tsx; src/features/auth/index.ts:6 |
| BALANCO:127; PENDENCIAS:57 | KanbanBoard escreve `jobs.status` direto | ❌ | 5 escritas diretas, sem jobsService | src/pages/KanbanBoard.tsx:185,194,229,251,266 |
| BALANCO:130-134; ESTADO:259-262 | Canais TPM de teste falsos (WhatsApp/E-mail) | ❌ | Log `status:'success'` e toast de sucesso; só `push` envia | src/features/notifications/hooks/useTPMNotifications.ts:210,217; TPMNotificationSettings.tsx:167-168,210 |
| BALANCO:135-137 | PredictiveHealthCard ×100 | ❌ | `confidence` 0–100 multiplicada por 100 de novo (60% → 6000%). Extra: `.maybeSingle()` sem `.limit(1)` erra com >1 predição ativa | PredictiveHealthCard.tsx:20-26,88; ml-predictions/index.ts:155,243 |
| BALANCO:138-142 | Upload de evidência de alerta negado | ❌ | Path `execution-alerts/<file>` (e `execution-evidences/<file>`) sem `auth.uid()` no 1º segmento | MaintenanceExecutionModal.tsx:271,297; migration 20260712231142:25-33 |
| BALANCO:143-146 | inventory_movements sem escrita | ❌ | Produção tem só policy SELECT; hook faz INSERT/DELETE (usado por InventoryPage `recordMovement`) | policies.md (`inventory_movements` só "Active roles can view"); useInventory.ts:107-109,128-130,166; InventoryPage.tsx:42 |
| BALANCO:147-150; ESTADO:196-198 | Bloqueio de IP inócuo | ❌ | Só `rate-limit-check` (sem chamador) lê `blocked_ips` | grep blocked_ips → só supabase/functions/rate-limit-check, cleanup-security-logs |
| BALANCO:151-153 | Troca de papel 42P10 | ❌ | Upsert `onConflict:'user_id'`; prod só tem UNIQUE(user_id, role) | src/components/settings/UserManagement.tsx:103; tables/public/user_roles.md (`user_roles_user_id_role_key`) |
| BALANCO:158-161 | /track sem acesso anon | ❌ | Rota pública consulta `jobs` com client anon; policy SELECT só `authenticated` | src/pages/PublicTrackingPage.tsx:90-112; AppRoutes.tsx:192; policies.md (jobs SELECT `authenticated`) |
| BALANCO:162-164 | recordDefect lost update | ❌ | Read-modify-write no cliente | src/features/packaging/services/packagingService.ts:183-193 |
| BALANCO:165-167 | Ranking mistura períodos | ❌ | Filtra só `ranking_type` | src/features/production/hooks/useOperatorRankings.ts:26-30 |
| BALANCO:168-170; ESTADO §4.3 | Geo-blocking sem enforcement | ❌ | Tabelas existem em prod; nenhuma function/login lê | grep geo_blocking → só src/features/admin/hooks/useGeoBlocking.ts (admin) |
| BALANCO:171-173; AUDITORIA_EXAUSTIVA:64 | Allowlist de IP inócua | ❌ | Só `validate-login-ip` (sem chamador) lê | IPAllowlist.tsx; supabase/functions/validate-login-ip |
| BALANCO:174-176 | PermissionManager inócuo | ❌ | Autorização real segue no mapa hard-coded | src/features/auth/hooks/useRBAC.tsx:6,140; useRolePermissions.ts:24-63 |
| BALANCO:177-179 | assignToMe não detecta corrida | ❌ | Update sem `.select()`/checagem de linhas | packagingService.ts:95-105 |
| BALANCO:180-183 | SSE do assistente perde fragmentos | ❌ | `chunk.split('\n')` sem buffer | src/pages/TechnicalAssistantPage.tsx:99-100 |
| BALANCO:184-186 | Exportações inertes no calendário | ❌ | Handlers vazios | src/pages/WeeklyCalendar.tsx:347-348 |
| BALANCO:187-189 | buffer_size da config ignorado | ❌ | Constante fixa | auto-promote-jobs/index.ts:5,86 |
| BALANCO:194-197 | Assinatura eletrônica falsa | ❌ | `setTimeout` aceita qualquer senha (comentário admite) | ElectronicSignatureDialog.tsx:38-55 |
| BALANCO:198-200 | Resumo de turno sem turno noite | ❌ | Dois ramos (>=14h Tarde, senão Manhã) | src/components/shift/AutoShiftSummary.tsx:24-27,49,83 |
| BALANCO:201-203 | "QR Lote" inerte | ❌ | Estado descartado (`[, setLabelLots]`), LotLabelPrint não renderizado | src/pages/TraceabilityPage.tsx:76,285 |
| BALANCO:204-207 | "Verificar Alertas" truncado em 10 máquinas | ❌ | batch sem paginação | useTPMAlertMutations.ts:74; ml-predictions/index.ts:80-85 |
| BALANCO:208-210 | Convite de usuário via API admin no browser | ❌ | `supabase.auth.admin.inviteUserByEmail` com chave publishable | UserManagement.tsx:146 |
| BALANCO:211-214 | Thresholds de alerta ignorados | ❌ | Só `bottleneckRiskMinutes` é lido; tudo em localStorage do navegador | SettingsPage.tsx:39-44,124; KanbanMetricsBar.tsx:27; DroppableColumn.tsx:86; AlertsWidget.tsx:37-43 |

✅ C: JobQRCode↔QRScanner (JobQRCode.tsx:26; QRScanner.tsx:92-110); guarda atômica de aprovação TPM (RPC `approve_maintenance_record` com `WHERE status='completed'` em prod — functions/public/approve_maintenance_record…sql); "Novo Item" removido (InventoryPage.tsx:129); KanbanAIAdvisor "Aplicar Sequenciamento"/"Mover OS" ligados (KanbanAIAdvisor.tsx:231,274); MachineQRDialog sem toast fake; reset de senha anon (policy prod `Anyone can request password reset` anon,authenticated); PDF de execução via jsPDF (ExecutionDetailsModal.tsx:168-186); "Impressoras" honesto (PackagingDashboard.tsx:226); manifesto gera CSV real (PackagingDashboard.tsx:282-322); sync logística checa erro (useLogistics.ts:93-95,139-140).

#### D. Dívida estrutural
| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| BALANCO:226-228,276-277; PENDENCIAS:58; ESTADO:201-234 | ~30 painéis com dados fabricados | 🟨 | Removidos: CyberResilienceScore, AICyberAdvisor, HolographicReliabilityWidget; SPC sem random; balança de embalagem sem random. Persistem: HyperInsights (array literal), BIAIInsights (52 pç/h, 85 pç/pedido), TechnicalTelemetryPanel (8× Math.random), FactoryFloorMap (3×), VirtualSensorPanel (6×, rotulado "Simulação"), BlockchainIntegrityCard (hashes literais), MasterAPIPage (0 refs supabase), AIWorkforceAdvisor ("Ricardo Silva"), useKPIs "confiança" `0.9 - i*0.05`, inventory-intelligence `accuracy: 98.5`; botão "Relatório SPC" do assistente é toast falso (novo) | HyperInsights.tsx:16+; BIAIInsights.tsx:57-58; AIWorkforceAdvisor.tsx:23; BlockchainIntegrityCard.tsx:23-25; useKPIs.ts:338; calculate-inventory-intelligence/index.ts:98; TechnicalAssistantPage.tsx:174-177 |
| BALANCO:229-231; PENDENCIAS:59 | ~50 itens de código morto | ⬛ | Removidos: NotificationCenter, SidebarNavData, Bitrix24FieldMapping, OfflineProvider. Persistem providers montados sem nenhum consumidor (`WebSocketProvider`, `SearchProvider`, `ThemeContextProvider`, `FeedbackProvider`), useSessionManager vazio, image-optimizer | src/providers/AppProviders.tsx:74-95 (grep `useWebSocket`/`useSearch()` fora de contexts = 0) |
| BALANCO:233; PENDENCIAS:59-60 | ~21 providers aninhados | ❌ | 21 providers no array + ThemeProvider | AppProviders.tsx:74-95 |
| BALANCO:233-234 | 10+ páginas >300 linhas | ❌ | 22 páginas >300 linhas | `wc -l src/pages/*.tsx` |
| BALANCO:234; PENDENCIAS:60 | State machine de jobs só no client | ❌ | Nenhum trigger valida transição de `status` (só cancel_reason/rework_depth/overlap) | tables/public/jobs.md (lista de triggers) |
| BALANCO:235 | Idempotency-Key genérico | ❌ | Zero ocorrências em src/ e functions | grep `Idempotency-Key` |
| BALANCO:236; PENDENCIAS:61 | Tabelas escalas/treinamentos, suppliers, curva ABC de estoque | ❌ | Nenhuma tabela em prod (só shift_handovers etc.) | tables.md |
| BALANCO:237-239 | `production_lots.produced_quantity` nunca escrito | ❌ | Lido em 4 telas; nenhum writer/trigger | LotDetailsModal.tsx:47; tables/public/production_lots.md (só trigger updated_at) |
| BALANCO:239-240; PENDENCIAS:61 | archived_jobs inexistente | 🟨 | Tabela + RPC `archive_finished_jobs` existem em prod; mas `cron-cleanup` não tem agendamento → arquivamento nunca roda | cron-cleanup/index.ts:38-44; cron.md (sem cron-cleanup) |
| BALANCO:245-246 | backup_logs / system_metrics sem tabela | 🟨 | Tabelas existem em prod (migration 20261029001000). Mas `backup-scheduler` e `metrics-collector` não têm cron; backup faz upload para bucket `backups` e lê `quality_checks`/`maintenance_logs` — **0 buckets e essas 2 tabelas não existem em prod** | backup-scheduler/index.ts:62,76-79; storage.md (`_nenhum_`); cron.md |
| BALANCO:247; PENDENCIAS:63 | pdf-generator real | 🟨 | Function devolve text/plain; PDF montado no cliente com jsPDF (texto puro, sem layout) | pdf-generator/index.ts:7-10 |
| BALANCO:247; PENDENCIAS:63; ESTADO:181 | image-optimizer real | ⬛ | Stub 501, zero chamadores no front, **deployado em prod (v85)** | supabase/functions/image-optimizer/index.ts:1-25; edge-functions.md |
| BALANCO:247 | Resgate de recompensa sem aprovação | ❌ | `reward_redemptions` só tem INSERT/SELECT do próprio usuário; nenhum fluxo/policy de aprovação | policies.md (reward_redemptions); src/hooks/useGamification.ts |
| BALANCO:248 | Google OAuth bypassa lockout/device-check | ❌ | `handleGoogleLogin` vai direto ao provider; nenhum check-login-lockout | src/pages/AuthPage.tsx:119 |
| BALANCO:249; PENDENCIAS:63; RELATORIO_CI:9,80-83 | E2E advisory no Quality Gate | ❌ | Ainda advisory | .github/workflows/ci.yml:550-556 |
| BALANCO:249-250; PENDENCIAS:63; ANALISE §3.2; AUD_EXAUSTIVA:121,176 | Cobertura (meta 60%) | 🟨 | Thresholds 34/27/26 (era ~21%); meta 60% não atingida | vitest.config.ts:50-56 |
| BALANCO:250 | Matriz RLS das ~137 tabelas | 🟨 | Job `rls-regression` existe; matriz completa não | ci.yml:521 |
| BALANCO:250 | pgTAP | ❌ | Ausente | grep pgtap .github = 0 |
| BALANCO:251 | SBOM / dependabot / license-scan | 🟨 | dependabot.yml e dependency-review.yml existem; SBOM e license-scan não | .github/dependabot.yml; .github/workflows/dependency-review.yml (sem `license`) |
| BALANCO:251 | db reset/rebuild em CI | ❌ | Ausente | workflows |
| BALANCO:252 | Drift `db diff` só manual | ❌ | Só no `migration-repair` (dispatch) | migration-repair.yml:185 |
| BALANCO:252-253 | CSP estrita só Report-Only | 🟨 | CSP enforced existe, mas com `script-src 'unsafe-eval'` | vercel.json:47-52 |
| BALANCO:253 | tsconfig noUnusedLocals off | ❌ | Continua `false` | tsconfig.app.json:18-19 |
| BALANCO:254-255; ESTADO:288-292 | i18n es-ES faltando chaves / poucos arquivos | ❌ | pt-BR 390, en-US 389, es-ES 331 chaves (59 faltando); 32/643 .tsx usam `useTranslation` | src/i18n/locales/*.json |
| BALANCO:255 | ESLint sem boundaries | ❌ | Nenhuma regra boundaries/no-restricted-imports/no-cycle | eslint.config.js |
| BALANCO:255-259; AUD_EXAUSTIVA:126,177; ESTADO:418-419 | Deploy não gateado pelo CI | 🟨 | Branch protection exige `Quality Gate ✅` no PR (mitiga), mas `deploy.yml` roda em todo push na main com gates próprios | deploy.yml:3-6,74,109,152-153,177 |

✅ D: autociclos de barrel (nenhuma feature importa o próprio barrel); ciclo logger↔client quebrado por import dinâmico (logger.ts:63; client.ts:36); webhook-handler `logged_only` por design com mapeamento real em bitrix24-sync (webhook-handler/index.ts:175-199; bitrix24-sync/index.ts:718,871); vite-plugin-pwa removido do package.json.
N/A E: Twilio/Maps/GA (zero código: grep twilio/GOOGLE_MAPS/gtag em src+functions = 0; .env.example:31-32); itens SUPERADA.

### 2.2 PENDENCIAS.md

| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| PENDENCIAS:32-39 | Rate-limit ghcr.io | 🟨 | Retry 5×60s só no `functions deploy`; `migration-repair` (`db dump`) segue sem retry | .github/workflows/deploy.yml:223-235; migration-repair.yml:146-150 |

✅ §0 conta E2E, §1 secrets E2E (ci.yml:411-425 fail-closed), §2 `verify_jwt=false` (config.toml:34; snapshot `verify_jwt=não`). §4 = resumo do balanço (dups, ver 2.1).

### 2.3 RELATORIO_CI.md

| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| RELATORIO_CI:9,80-83 | E2E sair da quarentena | ❌ | dup BALANCO D (E2E advisory) | ci.yml:550-556 |
| RELATORIO_CI:59 | Migração tailwindcss v4 | ❌ | Ainda `^3.4.17`; cadeia braces/micromatch/fast-glob/chokidar/tailwindcss/picomatch isenta no gate | package.json:181; scripts/audit-gate.mjs:33-102 |
| RELATORIO_CI:71-78,85-86 | "Todos os workflows verdes" | ⚠️ | Runs atuais não consultados (sem execução local; só leitura de código) | — |

✅ advisories (dompurify/undici/vite 7.3.7, package.json:184,194); exceção do zod removida — zod `^4.6.7` (package.json:147; audit-gate sem `zod`); migration hardening (índice `geo_blocking_settings_singleton` em prod: tables/public/geo_blocking_settings.md); `isSoundEnabled` global (src/lib/soundFeedback.ts:56-60); zod v4 (gap §6) feito; bitrix `verify_jwt` (dup).

### 2.4 CODE_REVIEW_FINDINGS.md

| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| CODE_REVIEW:12-17,40-47 | Lint 0 erros / tsc 0 erros | ⚠️ | Sem node_modules aqui; não executado | — |

✅ xlsx→exceljs (package.json:110, sem `xlsx`); vite path traversal (vite `^7.3.7`); 0 segredos/XSS (os 2 `dangerouslySetInnerHTML` são chart.tsx:70 e mermaid com `securityLevel:'strict'` TechnicalArtifacts.tsx:21,66); npm audit (gate passa com exceções documentadas); audit.json/lint.txt no .gitignore:20-21.

### 2.5 AUDITORIA_CORRECOES_2026-05-29.md

| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| AUD_CORRECOES:94-97; BALANCO:50; ANALISE §2.3 (roadmap 14) | Race do hash do audit log corrigida com advisory lock + FOR UPDATE | ❌ | **Em produção não há lock**: `audit_trigger_func` e `process_audit_log_hashing` pegam o último hash com `ORDER BY … LIMIT 1` sem `pg_advisory_xact_lock`/`FOR UPDATE`. Só csp/rate-limit usam advisory lock | origin/contexto:…/functions/public/audit_trigger_func__12ae32cb1ec02d01.sql:43-47; process_audit_log_hashing__12ae32cb1ec02d01.sql:9-15 |
| AUD_CORRECOES:134-140 | Validação Zod nas demais functions | 🟨 | Só 8 de 33 `index.ts` usam Zod/`_shared/validation` | grep `safeParse\|z.object\|validation.ts` em supabase/functions/*/index.ts = 8 |
| AUD_CORRECOES:141-147 | Agregação server-side (rankings, inventory-intelligence, metrics, daily-summary) | ❌ | Continuam `select` + agregação em JS | calculate-rankings/index.ts:207; send-email-report/index.ts:164-185 |

✅ vitest ^4.1.12; regras React Compiler em warn (eslint.config.js:36-38); poolOptions removido (vitest.config.ts:43); jobsService.getAll lança (jobsService.ts:40); telemetria não instrumenta error_logs (client.ts:27-36); logger em lote (logger.ts:44-77); ProtectedRoute `import.meta.env.DEV` (ProtectedRoute.tsx:70); useMemo nos 9 contexts; use-device listener nomeado (use-device.tsx:138,159); xlsx→exceljs; vite 7; erp-api único index.ts com key_hash (erp-api/index.ts:49); 0 CORS `*`; webhook via `VITE_ALERT_WEBHOOK_URL` (logger.ts:341); .env fora do git (só .env.example/.production/.staging, templates vazios); sessionStorage (client.ts:13); RLS de jobs/operator_skills/production_losses/machine_predictions restrita (policies.md); índices de jobs (tables/public/jobs.md: 13 idx); removeChannel (10 channel / 12 remove); AuthProvider boot timeout+unsubscribe (AuthProvider.tsx:245-252); cron functions com auth (`_shared/cronAuth.ts`); webhook Bitrix mapeado (bitrix24-sync/index.ts:718).
N/A: §3.3 "banco não alcançável via MCP" — config.toml:1 já aponta `uoujzvpecohinketylud`.

### 2.6 AUDITORIA_EXAUSTIVA_2026-07-18.md

| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| AUD_EXAUSTIVA:48 | C1 search_path em SECURITY DEFINER | 🟨 | As 3 functions citadas estão ok (`search_path=public`), mas o lint de prod tem **5 achados ALTA** de SECDEF sem search_path: `app_private.runtime_config_get`, `auto_reassign_stale_packaging_tasks`, `notify_loss_risk`, `trigger_auto_promotion`, `trigger_send_tpm_email` | origin/contexto:…/lints.md (5× `secdef_mutable_search_path`) |
| AUD_EXAUSTIVA:64; ESTADO:184,197 | validate-login-ip corrigida | ⬛ | Correção feita, mas função segue sem chamador no login (deployada) | supabase/functions/validate-login-ip; grep `validate-login-ip` em src = 0 |
| AUD_EXAUSTIVA:83 | `produced_quantity ?? quantity` → `?? 0` em "todos os pontos" | 🟨 | Os 14 pontos `??` foram corrigidos; a mesma inflação persiste via `\|\|` em 7 pontos + Bitrix | dup BALANCO C |
| AUD_EXAUSTIVA:117,172; ESTADO:416-417 | RLS exigindo AAL2 | 🟨 | Só `user_roles` tem policies RESTRICTIVE AAL2; demais tabelas sensíveis não (decisão de produto) | policies.md (user_roles "AAL2 required…") |
| AUD_EXAUSTIVA:118,158,173; ESTADO:363 | Consolidar 3 subsistemas offline/rede | 🟨 | OfflineProvider removido; `OfflineSyncProvider` + `NetworkStatusProvider` coexistem | AppProviders.tsx:12,16-17,88-89 |
| AUD_EXAUSTIVA:120,175; ESTADO:358,400 | `npm ci` / lockfile com registro privado Lovable | 🟨 | CI usa `npm ci` (ci.yml:58,98), mas o lock ainda tem **22** `resolved` em `europe-west1-npm.pkg.dev/lovable-core-prod` | package-lock.json:6625,7937 (…) |
| AUD_EXAUSTIVA:125,156,174 | CORS centralizado / origens de preview Lovable | 🟨 | Centralizado em `_shared/cors.ts`, mas `DEFAULT_ORIGINS` ainda libera `https://xxroejpvloldkmqdydar.lovableproject.com` (ref legado/proibido pelo AGENTS) | supabase/functions/_shared/cors.ts:20-24 |
| AUD_EXAUSTIVA:126,157,177 | deploy.yml ordenado e gateado | 🟨 | Ordem migration→functions ok (deploy.yml:177); gate pelo ci.yml não (dup D) | deploy.yml:74,109,152,177 |
| AUD_EXAUSTIVA:127 | Timeouts HTTP externos nas functions | 🟨 | 13 `AbortSignal.timeout` para 15 `fetch(` em index.ts | grep em supabase/functions |
| AUD_EXAUSTIVA:121,161,176 | Cobertura de testes | 🟨 | dup BALANCO D (thresholds 34/27/26, meta 60%) | vitest.config.ts:50-56 |
| AUD_EXAUSTIVA:106 | Migrar `onFID` → `onINP` | 🟨 | `onFID` ainda importado e usado (web-vitals ^4.2.4) | src/main.tsx:4,42 |

✅ H2 analytics writes (operator_rankings/achievements/prediction_history só coordinator — policies.md); bitrix24-sync 3 modos de auth com fail-closed (bitrix24-sync/index.ts:871-872); cleanup-security-logs/send-tpm-email/send-loss-risk-alert com auth + `_shared/htmlEscape.ts`; check-login-lockout; technical-assistant JWT; erp-api exige role (erp-api/index.ts:38); M1–M7 cronAuth; excel-export anti-fórmula; MFA AAL (ProtectedRoute); `JOBS_RECENT` (queryConfig.ts:23); machines/techniques lançam erro; useOEE/PredictiveHealthCard sem fallback fabricado + VirtualSensorPanel rotulado; produtividade por operator_id; TPM duplo clique/approveBatch/requires_photo (BatchApprovalPreviewModal.tsx:49); offline sync (useOfflineSync.ts:45,61); OfflineProvider removido; logger redige (logger.ts:102-105); csvSafety nos 3 exportadores; CI usa `VITE_SUPABASE_PUBLISHABLE_KEY` (ci.yml:284-287); husky/lint-staged (package.json:11,175-187); npm audit via gate; mermaid lazy; E2E roda no CI; BatchApprovalPreview foto.
N/A: H1 policy de `notifications` — tabela não existe mais em produção (tables.md).

### 2.7 ANALISE_TECNICA_SISTEMA.md (2026-05-20)

| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| ANALISE:88-131,752 (roadmap 2); ESTADO:370-375 | RLS `USING (true)` em escrita | 🟨 | Nenhuma policy de escrita com `true` em prod. Resíduo: 19 policies de escrita liberadas para **qualquer papel ativo** (`has_any_active_role()`), incl. `ALL` em `tpm_severity_configs`, `tpm_notification_queue`, `energy_alerts`, `machine_downtime` — operador pode alterar configuração de severidade TPM | policies.md (filtro cmd≠SELECT com `has_any_active_role`) |
| ANALISE:228-245,754 (roadmap 3) | Remover `.env` do **histórico** git | ⚠️ | `.env` não está mais versionado; purge do histórico não é verificável sem varrer o histórico remoto | `git ls-files` (só .env.example/.production/.staging) |
| ANALISE:251-266,780 (roadmap 16) | Consolidar migrations em baseline / nomes legíveis | ❌ | 246 migrations em prod, sem baseline; nomes UUID antigos permanecem (novos já são legíveis) | supabase/README.md do snapshot (migrations 246) |
| ANALISE:298-347,778 (roadmap 14) | Race no hash do audit log | ❌ | dup AUD_CORRECOES (sem lock em prod) | functions/public/audit_trigger_func…sql:43-47 |
| ANALISE:371-422,777 (roadmap 13) | Provider hell / Zustand | ❌ | dup BALANCO D (21 providers) | AppProviders.tsx:74-95 |
| ANALISE:424-467,766 (roadmap 11); top-5 #5 | Cobertura ≥60% no core | 🟨 | dup BALANCO D | vitest.config.ts:50-56 |
| ANALISE:505-528,790 (roadmap 20) | Import map / lock de Deno | 🟨 | `import_map.json` existe (std 0.224.0), mas **sem `deno.lock`** e os specifiers `npm:@supabase/supabase-js` (36×), `npm:zod` (5×), `npm:resend` estão **sem versão** — cada deploy resolve a última major | supabase/functions/import_map.json; ex.: approve-password-reset/index.ts:1 |
| ANALISE:533-553,779 (roadmap 15) | Paginação server-side nas listagens | 🟨 | Só 14 usos de `.range`/`useInfiniteQuery`; maioria das listagens carrega tudo (PostgREST corta em 1000 linhas — project-config `max_rows 1000`) | grep `.range(\|useInfiniteQuery` em src |
| ANALISE:592-617,788 (roadmap 18) | Bundle: visualizer, mermaid lazy, exports server-side | 🟨 | Visualizer e mermaid lazy ok; exports PDF/Excel/ZIP continuam no cliente (excel-export function sem chamador) | vite.config.ts:5,33; ESTADO lista excel-export órfã |
| ANALISE:664-681,763,791 (roadmaps 9, 21) | Sentry obrigatório + alertas + SLOs | 🟨 | Sentry opcional (só com DSN e PROD); sem SLO definido; health-monitor interno agendado | src/main.tsx:18-22; cron.md id 6 |
| ANALISE:729-744 | Tokens OAuth Bitrix só no banco, refresh por cron | 🟨 | Refresh on-demand via `bitrix24_oauth_tokens` ok; seed ainda por env, sem cron de refresh; **secrets `BITRIX24_*` ausentes em prod** | bitrix24-sync/index.ts:10,35-84 |

✅ erp-api unificado (só `index.ts`), API key por hash e PATCH validado por `ERPJobPatchSchema` (erp-api/index.ts:49,200-205) — fecha §1.1, §3.3, roadmap 1 e 4; CORS restrito (§1.3, roadmap 5); webhook em env (§1.4, roadmap 6); sessionStorage (§1.5); `.env` fora do repo (§1.6); índices de jobs (§2.2, roadmap 10); `start_time/end_time` agora `time` com CHECK (tables/public/jobs.md col 9-10; roadmap 17); xlsx→exceljs e deno std 0.224.0 (§3.4, roadmap 7); logger em lote (§4.2); pipeline CI/deploy/migrations/security scan (§5.1, roadmap 8); conflito de SW resolvido — plugin removido, só `public/sw.js` registrado (main.tsx:72) (§5.3; roadmap 19 vira N/A de fato); webhook Bitrix→jobs (§6.1, roadmap 12).

### 2.8 ESTADO_ATUAL.md (2026-08-16)

| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| ESTADO:131-138 (complemento) | Storage: buckets usados pelo código | ⚠️ | Snapshot de prod mostra **0 buckets** e nenhuma policy em `storage.objects`; o código usa `production-photos`, `technical-documents`, `tpm-evidences`, `execution-evidence` e `backups`. Se o snapshot estiver certo, todo upload falha em prod; não dá para confirmar se o coletor enxerga o schema storage | origin/contexto:…/storage.md (`_nenhum_`), README.md (buckets 0); grep `storage.from(` em src |
| ESTADO:150-173 | Gates vermelhos (lint 9 erros, any, 8 testes, audit) | ⚠️ | Não executável aqui; `.any-baseline.json` = 2 (ratchet); RELATORIO_CI declara tudo verde depois | .any-baseline.json |
| ESTADO:175-199,409-411 | 18 edge functions órfãs | 🟨 | Agendadas agora: health-monitor, cron-alert-email, auto-promote-jobs; send-tpm-email/send-loss-risk-alert disparadas por trigger. Seguem sem chamador nem cron: backup-scheduler, cleanup-security-logs, cron-cleanup, erp-api*, excel-export, external-db-bridge, health-check, image-optimizer, metrics-collector, rate-limit-check, security-alert, send-email-report, tpm-notifications, validate-login-ip, calculate-rankings (só invocação manual em src/hooks/useGamification.ts:133) | cron.md; grep invoke/functions/v1 em src |
| ESTADO:194 | /admin/telemetria sem fonte | ❌ | `query_telemetry` só é escrita pela órfã external-db-bridge | grep query_telemetry |
| ESTADO:199 | `login_audit` sem produtor | ❌ | Único INSERT na órfã validate-login-ip | supabase/functions/validate-login-ip |
| ESTADO:201-234 | Dado fabricado como medição | 🟨 | dup BALANCO D (painéis) | — |
| ESTADO:238-243 | Testes-espelho | 🟨 | Agora importam `_shared/contracts` real, mas `webhookSimulation.test.ts` ainda reimplementa a lógica do handler | src/test/webhookSimulation.test.ts:3,14,35 |
| ESTADO:253-255 | Cobertura | 🟨 | dup | — |
| ESTADO:259-262,414-415 | Twilio/WhatsApp prometido na UI | ❌ | dup BALANCO C (canais TPM falsos) | TPMNotificationSettings.tsx:167-168 |
| ESTADO:268 | Três chaves VAPID divergentes | ❌ | 2 chaves públicas hardcoded diferentes no client (uma é a demo do Google) | useWebPushNotifications.ts:15; usePushSubscription.ts:21,41 |
| ESTADO:273-276 | Gamificação inerte (calculate-rankings sem cron) | ❌ | Sem cron; resgate sem aprovação (dup) | cron.md |
| ESTADO:288-292 | i18n fachada | ❌ | dup BALANCO D | — |
| ESTADO:294-300,420 | 17 tabelas nunca consultadas | 🟨 | 12 foram removidas de prod; seguem sem consumidor `kpi_alerts`, `technical_sheet_audit_logs`, `technical_sheet_versions`, `tpm_execution_audit_logs`, `rls_test_results` | tables.md; grep `from('<tabela>')` = 0 |
| ESTADO:313 | Resend: funções órfãs | ⚠️ | send-tpm-email/loss-risk via trigger; `RESEND_API_KEY` não aparece nos secrets de prod | edge-functions.md (secrets) |
| ESTADO:314 | erp-api sem consumidor no app | ⚠️ | API para ERP externo; tráfego real não verificável aqui | — |
| ESTADO:315; README:24-27 | external-db-bridge sem chamador | ⬛ | Documentada no README/ARCHITECTURE, deployada, zero chamadores | grep external-db-bridge em src = 0 |
| ESTADO:364 | packagingService sem tipos gerados | ❌ | Comentário falso mantido; cliente "untyped" | src/features/packaging/services/packagingService.ts:10,31 |
| ESTADO:393-394 | 8 falhas de teste / 9 erros ESLint | ⚠️ | Não executável aqui | — |

✅ 7 tabelas fantasma versionadas e existentes em prod (migrations 20261029001000, 20261001143000; tables.md); config.toml alinhado a `uoujzvpecohinketylud`; /status com health-monitor agendado; balança sem `Math.random` (PackagingRegisterForm.tsx:74-81); 21 Deno.test com runner (job `deno-tests`, ci.yml:521); `/kpis` + login no a11y spec (accessibility.spec.ts:5,13); asserção vácua removida; baselines PNG versionados; gate e2e fail-closed (ci.yml:411-425); tpm-notifications não finge envio (tpm-notifications/index.ts:90-94); Web Push criptografado; FK de `tpm_execution_*` → `maintenance_records` (tables/public/tpm_execution_parts.md); UI de mapeamento Bitrix órfã removida; PWA: plugin removido, manifest + sw.js manual; CLAUDE.md agora só `@AGENTS.md`; any-baseline destravado; links do CommandPalette (grep `/pending-queue`/`/knowledge-base` em rotas = 0); reconciliação schema×prod (snapshot `contexto`).
N/A: Google Maps/GA; webauthn (tabelas removidas de prod, zero código).

### 2.9 README.md

| Fonte(s) doc:linha | Item | Status atual | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| README:52 | "Monitoramento: telemetria customizada" | 🟨 | `query_telemetry` sem produtor ativo (dup ESTADO); audit_log ok | — |

✅ docs/ARCHITECTURE.md existe; `validate_contract.ts` existe (supabase/functions/external-db-bridge/validate_contract.ts); scripts graph:install/build/query/html (package.json:28-37). N/A: "Bun ou Node.js" — AGENTS.md manda npm, não bun (divergência de doc, não de código).

---

## 3. Alegações de "corrigido" que não resistiram

| Alegação (fonte) | Realidade no código/banco atual | Evidência |
|---|---|---|
| "audit chain com advisory lock" — BALANCO:50 (lista "100% fechado e provado"); "race condition do hash do audit log (advisory lock + FOR UPDATE)" — AUD_CORRECOES:94-97 | As duas funções de hash vigentes em produção não têm lock nenhum: leem o último hash com `ORDER BY … LIMIT 1`. Inserções concorrentes podem gerar o mesmo `previous_hash` (cadeia bifurcada) | origin/contexto:docs/contexto/supabase/functions/public/audit_trigger_func__12ae32cb1ec02d01.sql:43-47; process_audit_log_hashing__12ae32cb1ec02d01.sql:9-15; grep `advisory` nas functions de prod → só csp/rate-limit |
| "Inflação sistêmica de produção … corrigido para `?? 0` em todos os pontos" — AUD_EXAUSTIVA:83; "Quase todos os achados ALTA/CRÍTICA … corrigidos" — BALANCO:26-31,54-57 | 14 pontos `??` corrigidos, mas o mesmo efeito persiste via `\|\|` em 7 telas/relatórios e no push para o Bitrix (deal recebe a quantidade planejada) | bitrix24-sync/index.ts:699; FuturisticBI.tsx:93; LossesTable.tsx:87; KPIDashboard.tsx:87; MachineComparisonPage.tsx:67; ShiftSummaryCard.tsx:24; shiftReportPdf.ts:53; OperatorQuickHistory.tsx:43 |
| "C1 search_path mutável … corrigido" (migration `fix_search_path_all_functions`) — AUD_EXAUSTIVA:48 | As 3 citadas estão ok, mas **5 SECURITY DEFINER** em prod continuam sem `search_path` (lint ALTA) | origin/contexto:…/lints.md |
| "CORS centralizado / origens de preview Lovable removidas" — AUD_EXAUSTIVA:156; "CORS wildcard não existe mais" — ESTADO:118-119 | Sem wildcard, ok; mas a allowlist default ainda inclui o domínio Lovable do ref legado `xxroejpvloldkmqdydar` | supabase/functions/_shared/cors.ts:20-24 |
| "Web Push sem criptografia" listado como bug (BALANCO:92-95) — corrigido com RFC 8291 | A criptografia foi feita, mas o Web Push continua não funcional: client com 2 chaves VAPID públicas diferentes (uma é a demo do Google) e prod sem `VAPID_*` | usePushSubscription.ts:21,41; useWebPushNotifications.ts:15; edge-functions.md (secrets) |
| "NotificationsList marca m-/p- como lidas" (fix do PR pós-balanço) | Funciona só para coordinator/manager/admin: policies de UPDATE em `maintenance_alerts`/`machine_predictions` barram operador; e o "lido" é global, não por usuário | useNotifications.ts:114-120,130; policies.md |
| "useMFA.unenroll sem challenge" — corrigido | Challenge feito; `user_mfa_settings` continua não atualizado no unenroll por `useMFA` | useMFA.ts:129-145 |
| "Checklist: pular registra como concluído" — corrigido | `onSkip` sumiu, mas "Salvar Parcial" ainda dispara `onComplete` e inicia produção | PreProductionChecklist.tsx:72-75,155; OperatorView.tsx:72-76 |
| "Botões inertes: Aplicar Sequenciamento" — corrigido no KanbanAIAdvisor | O mesmo rótulo continua inerte na aba de Eficiência (Button sem onClick) | src/features/analytics/components/efficiency/SequencingTab.tsx:54-56 (montado em EfficiencyDashboard.tsx:15) |
| "validate-login-ip … falha estrutural corrigida" — AUD_EXAUSTIVA:64 | Correção em função sem nenhum chamador: allowlist e `login_audit` continuam sem efeito | grep `validate-login-ip` em src = 0 |
| "archived_jobs inexistente" resolvido pela migration 20261029001000 | Tabela e RPC existem, mas `cron-cleanup` não tem agendamento; idem `backup-scheduler`/`metrics-collector` (backup ainda depende de bucket `backups` e tabelas `quality_checks`/`maintenance_logs` que não existem em prod) | cron.md; backup-scheduler/index.ts:62,76-79; tables.md |
| "Bitrix24 sync implementado e autenticado" — ESTADO:309; webhook Bitrix "JÁ mapeia e grava" — BALANCO:241-244 | Código pronto, mas prod não tem nenhum secret `BITRIX24_*` (domain, client id/secret, webhook secret/token): webhook falha fechado e OAuth/push não funcionam | edge-functions.md (secrets); bitrix24-sync/index.ts:17-22,871-872 |

## 4. Achados novos (não estavam em nenhum doc)

1. **Secrets de produção ausentes**: o snapshot lista só `CRON_SECRET`, `CSP_REPORT_ALLOWED_HOSTS` e os `SUPABASE_*`. Sem `LOVABLE_API_KEY` (assistente técnico), `RESEND_API_KEY` (e-mails), `VAPID_*` (push), `BITRIX24_*` (CRM), `CRON_API_KEY`/`WEBHOOK_API_KEY`/`BACKUP_API_KEY`. ⚠️ confirmar no painel; se confirmado, 4 integrações estão desligadas em prod.
2. **0 buckets de Storage** em prod (storage.md `_nenhum_`) com 5 buckets usados pelo código. ⚠️ confirmar se o coletor enxerga `storage`.
3. Botão "Relatório SPC" do assistente é toast falso de download (TechnicalAssistantPage.tsx:174-177).
4. Specifiers `npm:` sem versão em 42 imports das functions + sem `deno.lock` (deploy não reproduzível).
5. `PredictiveHealthCard` usa `.maybeSingle()` sem `.limit(1)` sobre predições ativas ordenadas → erro quando há >1 ativa (PredictiveHealthCard.tsx:20-26).
6. 19 policies de escrita liberam INSERT/ALL para qualquer papel ativo, incl. `tpm_severity_configs` (configuração) — operador altera severidade TPM.

## B.8 — Arquitetura, operações (ADRs, RUNBOOK, LGPD, retenção, OpenAPI), 34 Edge Functions e regras de negócio manuais

Repo `/home/user/Fast_Gravacoes_V2` @ `a3d0c08` (= `main`). Banco real: `origin/contexto` (snapshot 2026-11-20 01:42 UTC, HEAD `a3d0c082c8`). Somente leitura.

Legenda: ✅ implementado · 🟨 parcial · ❌ não implementado · ⬛ órfão/código morto · ⚠️ não verificável aqui · N/A.

## 1. Contagem por documento

| Documento | ✅ | 🟨 | ❌ | ⬛ | ⚠️ | N/A | Itens auditados |
|---|---|---|---|---|---|---|---|
| `docs/ARCHITECTURE.md` | 9 | 3 | 3 | 0 | 1 | 0 | 16 |
| `docs/agentes/arquitetura.md` | 16 | 5 | 1 | 0 | 0 | 0 | 22 |
| `docs/agentes/mapa-repo.md` | 18 | 3 | 0 | 0 | 0 | 0 | 21 |
| `docs/agentes/banco.md` | 15 | 2 | 2 | 0 | 2 | 1 | 22 |
| `docs/agentes/github-ci.md` | 14 | 2 | 2 | 0 | 3 | 0 | 21 |
| `docs/agentes/vercel-deploy.md` | 9 | 2 | 1 | 0 | 2 | 0 | 14 |
| `docs/agentes/contexto.md` | 10 | 0 | 1 | 0 | 0 | 0 | 11 |
| `docs/prod-readiness.md` | 13 | 7 | 2 | 0 | 4 | 0 | 26 |
| `docs/QA_AUDIT_2026-06-14.md` | 17 | 2 | 0 | 0 | 1 | 2 | 22 |
| `docs/QA_SIMULACAO_CENARIOS_2026-06-14.md` | 14 | 3 | 1 | 0 | 1 | 1 | 20 |
| `docs/adr/0001` | 0 | 0 | 0 | 0 | 0 | 1 | 1 |
| `docs/adr/0002` | 7 | 0 | 1 | 0 | 0 | 0 | 8 |
| `docs/adr/0003` | 1 | 1 | 0 | 0 | 0 | 0 | 2 |
| `docs/adr/0004` | 1 | 1 | 1 | 0 | 0 | 0 | 3 |
| `docs/adr/0005` | 4 | 0 | 1 | 0 | 0 | 0 | 5 |
| `docs/operacoes/RUNBOOK.md` | 7 | 2 | 2 | 0 | 1 | 0 | 12 |
| `docs/operacoes/LGPD.md` | 6 | 1 | 3 | 0 | 0 | 0 | 10 |
| `docs/operacoes/RETENCAO-DE-LOGS.md` | 5 | 1 | 1 | 0 | 0 | 0 | 7 |
| `docs/operacoes/openapi-edge-functions.yaml` | 28 | 7 | 2 | 0 | 1 | 0 | 38 |
| `docs/ci/README.md` | 8 | 0 | 1 | 0 | 0 | 0 | 9 |
| `docs/post-mortems/2026-09-10-migrate-helper.md` | 5 | 0 | 0 | 0 | 4 | 1 | 10 |
| `inventario/estado/README.md` | 7 | 0 | 1 | 0 | 1 | 0 | 9 |
| `docs/AUTOMACAO_LOCAL.md` (sem graphify) | 8 | 2 | 1 | 0 | 1 | 2 | 14 |
| `docs/contexto/regras/manual/regras-implementadas-2026-11.md` | 12 | 3 | 0 | 0 | 1 | 3 | 19 |
| `docs/contexto/regras/manual/README.md` | 1 | 0 | 0 | 0 | 0 | 0 | 1 |
| Edge functions (34 pastas × README/snapshot/chamador) | 21 | 34 | 0 | 12 | 1 | 0 | 68 |
| **Total** | **256** | **81** | **27** | **12** | **25** | **12** | **413** |

Bases do ✅ (evidência resumida, não repetida na tabela): 58 `<Route` em `src/routes/AppRoutes.tsx:188-273` (6 públicas incl. `*`, 2 redirects l.221/233, 50 protegidas) = `inventario/estado/rotas.json` (`problemas: []`); 34 pastas em `supabase/functions/` = 34 `[functions.*]` em `supabase/config.toml` = 34 linhas em `origin/contexto:docs/contexto/supabase/edge-functions.md`; 12 workflows em `.github/workflows/`; provider tree em `src/providers/AppProviders.tsx:74-96` (21 providers + Theme/Helmet/QueryClient/DirtyGuard) e gate `Boolean(user?.id)` em `:60,114`; `USER_DATA_TIMEOUT_MS = 6000` (`src/features/auth/components/AuthProvider.tsx:19`); vitest thresholds 34/32/27/26 (`vitest.config.ts:54-57`); porta 8090 (`vite.config.ts:10,21`, `playwright.config.ts:11`); husky/commitlint (`.husky/pre-commit`, `.husky/commit-msg`, `commitlint.config.js`); `deploy.yml` guard `SUPABASE_PROJECT_ID`×`config.toml` (`:128-132`), `db push --yes` (`:171`), delete `migrate-helper` (`:187-206`), `functions deploy` (`:228`); `purge_old_logs` em produção com as 11 janelas da tabela de retenção (`origin/contexto:…/functions/public/purge_old_logs__12ae32cb1ec02d01.sql:10-54`) e cron `purge-old-logs-daily 15 3 * * *` (`cron.md`); `exec_sql` só `service_role` (`functions.md:46`); correções QA confirmadas em `erp-api/index.ts:166-167,271-272,306-307`, `calculate-rankings/index.ts:159,191,296,327`, `webhook-handler/index.ts:171-187`, `send-tpm-email/index.ts:70-71`, `tpm-notifications/index.ts:37,47,68`, `send-push-notification/index.ts:134-136,311-313`, `send-loss-risk-alert/index.ts:110-119`, `excel-export/index.ts:47,76-79`, `external-db-bridge/index.ts:100-125,162,205,226-230`, `rate-limit-check/index.ts:101-102`, `useRealtimeConnection.ts:21-36`, `useThrottle.ts:16-17`, `FactoryFloorMap.tsx:56`; regras R1.1 (`JobDetailsModal.tsx:118,211`), R1.3 (`jobStateMachine.ts:18`), R1.5 (0 ocorrências de `onSkip|Pular` em `PreProductionChecklistModal.tsx`), R2.4 (`PackagingSlaOverridesManager.tsx:55,244,310`), R4.2-R4.4 (`DefectTriageForm.tsx:57-59,110-121`, `packaging.schema.ts:69-85`), R1.4/R2.3/R3.3/R5.1/R5.2/R5.4 no banco real (`triggers.md`: `trg_job_cancelled_hold_packaging`, `trg_validate_job_rework_depth`; `cron.md`: `auto-reassign-packaging-30min`; `tables/public/packaging_tasks.md:48,55`; migration `20261108000001_business_rules_ddl.sql` + `20261109000001_fix_r3_3_revoke_public.sql`).

## 2. Tabela exaustiva — itens 🟨 / ❌ / ⬛ / ⚠️

| Fonte doc:linha | Item | Status | O que falta exatamente | Evidência (arquivo:linha) |
|---|---|---|---|---|
| ARCHITECTURE.md:9-16 | Hook `useDataBridge` chamando `external-db-bridge` | ❌ | Não existe hook nem nenhum chamador de `external-db-bridge` em `src/`; o diagrama descreve um fluxo que o front não usa | `grep -rn "useDataBridge\|external-db-bridge" src/` → 0 resultados; `inventario/estado/edges.json` → `sem_chamador_no_repo` inclui `external-db-bridge` |
| ARCHITECTURE.md:51 | Pasta `src/services/` (camada de APIs externas) | 🟨 | Pasta não existe; serviços vivem em `src/features/<dom>/services/` | `ls src` → sem `services` |
| ARCHITECTURE.md:132-137 | "Tabelas permitidas": `job_status_audit`, `machine_event_audit`, `query_telemetry`, `production_losses` | ❌ | Allowlist real tem 17 tabelas; `machine_event_audit` e `production_losses` **não** estão nela; doc omite `ALLOWED_RPCS`, gate `admin/manager` e rejeição de `match` vazio | `supabase/functions/external-db-bridge/index.ts:100-117` (ALLOWED_TABLES), `:119-125` (ALLOWED_RPCS), `:205` (requireRole admin/manager), `:226-230` |
| ARCHITECTURE.md:175-185 | Exemplo `rpc: 'calculate_efficiency_metrics'` | ❌ | RPC não existe no banco nem na `ALLOWED_RPCS` → o exemplo falha com 4xx | `origin/contexto:docs/contexto/supabase/functions.md` → 0 ocorrências; `external-db-bridge/index.ts:119-125` |
| ARCHITECTURE.md:102-111 | Erro retorna `{ error, telemetry }` | 🟨 | Só erro de execução segue o formato; 400/403 de validação retornam `{ error }` sem `telemetry` | `external-db-bridge/index.ts:230,255,328` |
| ARCHITECTURE.md:190-191 | "326 policies / canônico" | ⚠️ | Número datado (2026-09-24); banco real hoje tem 309 policies / 131 tabelas | `origin/contexto:docs/contexto/supabase/README.md` (resumo) |
| ARCHITECTURE.md:204-205 | Referência `docs/estado/rls-inventario.md` para `packaging_defects` | 🟨 | Arquivo existe mas é "referência datada" (mapa-repo.md:101); não foi reconferido contra o snapshot | `docs/estado/rls-inventario.md` existe |
| arquitetura.md:27 | `npm run ci` = "build + e2e" | 🟨 | Script real é `quality:any && build && test:e2e` | `package.json:40` |
| arquitetura.md:54 | `main.tsx` monta `OfflineProvider` | 🟨 | `OfflineProvider` foi removido ("redundant"); existe só `OfflineSyncProvider` em `AppProviders` | `src/providers/AppProviders.tsx:17,88`; `grep OfflineProvider src/main.tsx` → 0 |
| arquitetura.md:60 | Páginas via `React.lazy` | 🟨 | Usa `lazyWithRetry` (wrapper próprio) | `src/routes/AppRoutes.tsx:2,24-…` |
| arquitetura.md:65 | Domínios: `auth, jobs, inventory, production, maintenance, analytics, notifications, admin` (8) | 🟨 | Falta `packaging` (9 domínios) | `ls src/features` |
| arquitetura.md:84 | TS "`noUnusedLocals/Parameters` on" | ❌ | Ambos `false` | `tsconfig.app.json:18-19` |
| arquitetura.md:93 | `.env.example` documenta `VITE_BITRIX_WEBHOOK_URL` | 🟨 | Variável não existe em nenhum `.env*`; integrações Bitrix são server-side (`BITRIX24_*`) | `grep -oE "^VITE_[A-Z_]+" .env.example` (10 nomes, sem BITRIX) |
| mapa-repo.md:45 | "243 `.sql`" em migrations | 🟨 | 246 arquivos | `ls supabase/migrations \| wc -l` = 246 |
| mapa-repo.md:47,52 | "65 arquivos `*.test.ts*`", "977 arquivos em `src/`" | 🟨 | 69 testes; 981 arquivos | `find src -name '*.test.ts*' \| wc -l` = 69; `find src -type f \| wc -l` = 981 |
| mapa-repo.md:58-72 | Tabela "Automações (`scripts/`)" | 🟨 | Não lista: `scripts/inventario/`, `scripts/ci/{github-settings-guard,render-workflow-docs,branch-podaveis,actions-kpi}.mjs`, `scripts/automation.mjs`, `scripts/maintenance/`, `scripts/autofix/`, `scripts/audit/`, `scripts/rotina/`, `scripts/sync/` (existem e não estão descritos) | `ls scripts scripts/ci scripts/inventario` |
| banco.md:36 | "243 arquivos em `supabase/migrations/`" | 🟨 | 246 | idem |
| banco.md:52 | contexto "a cada 10 min" | ❌ | Cron real é `3,33 * * * *` (30 min) | `.github/workflows/contexto.yml:46` |
| banco.md:58-60 | "326 policies ativas / 137 tabelas" | ⚠️ | Snapshot atual: 309 policies / 131 tabelas (doc já manda reconferir) | `origin/contexto:…/supabase/README.md` |
| banco.md:81-82 | `deploy.yml:170` (db push) e `:221` (functions deploy) | 🟨 | Linhas reais 171 e 228 (drift de citação, comportamento igual) | `.github/workflows/deploy.yml:171,228` |
| banco.md:16-24 | Refs proibidos | ⚠️ | Lista bate com `ENVIRONMENTS.md:11-13`; não há guard automático que impeça escrita neles além do `deploy.yml:128-132` | `supabase/ENVIRONMENTS.md:11-13` |
| banco.md:112-116 | Backup/restore: drill trimestral em `docs/operacoes/drills/` | ❌ | Pasta não existe → nenhum drill registrado | `ls docs/operacoes` → sem `drills` |
| banco.md:113-114 | `backup-scheduler` "sem agendamento ativo" | ✅(dívida) | Confirmado: nenhum cron chama; `backup_logs` com 0 linhas | `origin/contexto:…/cron.md` (7 jobs, nenhum backup); `stats.md`: `backup_logs 0` |
| github-ci.md:18-34 | Branch protection / settings do repo (confirmados por MCP) | ⚠️ | Não verificável a partir do código; baseline versionado bate em `strict`, check único e merges; `required_conversation_resolution` **não** está no baseline | `scripts/ci/github-settings-baseline.json` (`required_status_checks: ["Quality Gate ✅"]`, `strict: true`) |
| github-ci.md:49 | job `lint`: `npm run lint -- --max-warnings 9999` | ❌ | CI roda `--max-warnings 0` (warning reprova); 9999 é só no `lint-staged` | `.github/workflows/ci.yml:61`; `package.json:189` |
| github-ci.md:67-76 | Tabela "Demais workflows" (6) | 🟨 | Omite 5 workflows existentes: `automation-local`, `branch-hygiene-audit`, `dependency-review`, `inventario-estado-semanal`, `settings-guard` | `ls .github/workflows` (12) |
| github-ci.md:72 | contexto cron "`3-59/10`" | ❌ | É `3,33 * * * *` | `.github/workflows/contexto.yml:46` |
| github-ci.md:78-81 | Lista de secrets | ⚠️ | Nomes plausíveis (vistos em `deploy.yml:120-122`), lista completa não reconferida em todos os workflows | `.github/workflows/deploy.yml:120-122` |
| github-ci.md:52 | `deno-tests`: `deno check` em `_shared/auth.ts` + `functions/*/index.ts` | ⚠️ | Passo existe (`ci.yml:213,220`); lista exata de arquivos montada em runtime (`$FILES`) | `.github/workflows/ci.yml:213,220` |
| vercel-deploy.md:8,13-16 | Team `juca1`/projeto Vercel, checks do bot | ⚠️ | Não verificável no repo (dado de MCP/dashboard) | — |
| vercel-deploy.md:76 | `connect-src` libera `https://supabase.atomicabr.com.br` | ❌ | `vercel.json` não contém `atomicabr` (já corrigido por ADR 0005); doc ficou para trás | `vercel.json` CSP: `connect-src 'self' https://*.supabase.co https://*.supabase.in …` |
| vercel-deploy.md:65-66 | `VITE_VAPID_PUBLIC_KEY` com fallback hardcoded, sem env/secret | 🟨 | Dívida persiste: chave VAPID pública fixa no código; nenhum template a declara | `src/features/notifications/hooks/usePushSubscription.ts:21,41`; `.env.example` sem `VITE_VAPID_PUBLIC_KEY` |
| vercel-deploy.md:81-82 | `index.html` com canonical/og/twitter da Lovable | 🟨 | Lixo ainda presente | `index.html:53,57,60,65,68` |
| vercel-deploy.md:10 | `fastgravacoes.com.br` fallback de CORS e CSP hosts | ⚠️ | Domínio aparece em código, mas não há evidência no repo de que é o alias de produção (doc também diz NÃO VERIFICADO) | `supabase/functions/_shared/cors.ts:21`; `db-admin.yml:533` |
| contexto.md:38 | "a cada 10 min (minuto 3)" | ❌ | `3,33 * * * *` | `.github/workflows/contexto.yml:46` |
| prod-readiness.md:14,147,182 | `image-optimizer` stub 501 — decisão pendente | 🟨 | Continua stub 501, sem chamador, publicado ACTIVE v85 | `supabase/functions/image-optimizer/index.ts:15,20`; `edge-functions.md` |
| prod-readiness.md:148 | `pdf-generator` "funcional (via jsPDF)" | 🟨 | O PDF funcional é client-side (`src/lib/pdfExport.ts`); a edge `pdf-generator` continua retornando `text/plain` (stub) e tem 1 chamador no front | `supabase/functions/pdf-generator/index.ts:7-9,90-91` |
| prod-readiness.md:15,157,183 | Advisors e migrations×banco "BLOQUEADO (sem token)" | 🟨 | Hoje verificável sem token via `origin/contexto` (`lints.md`: 5 ALTA/86 total; `migrations.md`: 246 aplicadas); doc não atualizado | `origin/contexto:docs/contexto/supabase/README.md` (resumo) |
| prod-readiness.md:16,163,184 | Logs de produção pós-deploy | ⚠️ | Exige telemetria/token; não verificável aqui | — |
| prod-readiness.md:17,166-167,178 | PR #184/#189 "aguardando dono" | 🟨 | Já integradas: `.github/dependabot.yml` e `dependency-review.yml` estão na `main`; lista "BLOQUEADO" item 1 está obsoleta | `.github/dependabot.yml:1-12`; `.github/workflows/dependency-review.yml` |
| prod-readiness.md:132 | "Workflows ativos (na main)": 11 nomes | 🟨 | Há 12 (falta `dependency-review`) | `ls .github/workflows` |
| prod-readiness.md:162,180 | `queue:tpm_notifications` confirmar `pass` ao vivo | ⚠️ | Check existe no código; resultado ao vivo não verificável aqui. Observação: `tpm_notification_queue` tem 0 linhas e a consumidora `tpm-notifications` não tem cron | `supabase/functions/health-check/index.ts:92-103`; `stats.md: tpm_notification_queue 0` |
| prod-readiness.md:160-161 | Produção restaurada / bundle com envs | ⚠️ | Estado da Vercel não verificável no repo | — |
| prod-readiness.md:175 | Lição: "monitorar `allowed_actions` por fora do Actions" | ❌ | Nada implementado fora do Actions; `settings-guard.yml` segue rodando dentro do Actions | `.github/workflows/settings-guard.yml:11-13` |
| prod-readiness.md:185 | Item 8: "versionar a conferência" das envs `VITE_*` obrigatórias | 🟨 | Só existe o guard em runtime (`envGuard.ts`); nenhuma conferência versionada contra o projeto Vercel | `src/lib/envGuard.ts:11-16` |
| prod-readiness.md:124 | 14 functions "sem chamador no repositório" | 🟨 | Lista bate com `edges.json`, mas o doc não cruza com o cron real: 7 delas também não têm cron em produção (ver ⬛ abaixo) | `inventario/estado/edges.json` (`sem_chamador_no_repo`); `origin/contexto:…/cron.md` |
| prod-readiness.md:187 | `branch-hygiene-audit.yml`/`graphify.yml` sem run em main | ⚠️ | Histórico de runs não verificável no repo | — |
| QA_AUDIT:46-53 | `cron-cleanup` arquiva em `archived_jobs` com checagem de erro | 🟨 | Reescrito para RPC `archive_finished_jobs` + `purge_old_logs` (tabela e RPC existem no banco), **mas** a function não tem cron → nunca roda; `archived_jobs` tem 0 linhas | `supabase/functions/cron-cleanup/index.ts:11-29`; `cron.md` (sem job); `stats.md: archived_jobs 0` |
| QA_AUDIT:124-129 | Fórmulas de métrica discutíveis (`useExecutiveDashboard`, `useEnergy`, `useMTBFMTTR`, `useKPIs`) | ⚠️ | "Requer revisão de domínio" — sem decisão registrada; não reauditado aqui | — |
| QA_AUDIT:109-115 | Endpoints sem auth `check-login-lockout`/`validate-login-ip` | 🟨 | Continuam `rate-limit-only` por design documentado; `validate-login-ip` nem é chamado pelo login (órfã) | `supabase/functions/README.md` (classificação); `edges.json` |
| QA_SIM:259-261 | `bitrix24-sync` estado global de módulo (`needsReauthorization`, `mappingCache`) | 🟨 | Ainda em escopo de módulo | `supabase/functions/bitrix24-sync/index.ts:94,104,124,135,159,166,281` |
| QA_SIM:265-266 | `image-optimizer` / `pdf-generator` stubs "requerem implementação real" | 🟨 | Ambos continuam stubs (501 / text/plain) | `image-optimizer/index.ts:15-20`; `pdf-generator/index.ts:90-91` |
| QA_SIM:270-273 | Configurar `CRON_SECRET` e enviar `x-cron-secret` nos agendamentos de `metrics-collector`, `cron-cleanup`, `backup-scheduler`, `security-alert` | ❌ | `CRON_SECRET` existe como secret, mas **não existe agendamento** para nenhuma das 4 functions em produção | `edge-functions.md` (secrets: CRON_SECRET); `cron.md` (7 jobs: nenhum chama essas 4) |
| QA_SIM:240-250 | `useOperatorPresence` → `removeChannel` | 🟨 | Hook foi reescrito sobre `usePresenceChannel` (singleton) com cleanup próprio; não usa `removeChannel` nem `unsubscribe` diretamente — comportamento equivalente, implementação diferente da descrita | `src/features/production/hooks/useOperatorPresence.ts:63-90` |
| QA_SIM:262-264 | `webhook-handler` fail-open sem `WEBHOOK_SECRET_*` | ⚠️→✅ | Já fail-closed (401 sem segredo); `ENFORCE_WEBHOOK_SIGNATURES` não existe mais — o "item deixado como decisão" foi resolvido sem registro no doc | `supabase/functions/webhook-handler/index.ts:69-73,101` |
| ADR 0002:1,7-8 | `csp-report` é a **única** function com `verify_jwt = false` | ❌ | `bitrix24-sync` também está `verify_jwt = false` (confirmado em produção) | `supabase/config.toml` (`[functions.bitrix24-sync] verify_jwt = false`); `origin/contexto:…/edge-functions.md` (bitrix24-sync: não) |
| ADR 0003:9-13 | `fetchAllRows` em toda query de tabela que cresce (`jobs`, `maintenance_records`, `audit_log`, `inventory_items`, `profiles` em export) | 🟨 | Adotado em só 6 arquivos. `.from('jobs')` sem `fetchAllRows` em 29 arquivos; `maintenance_records` 5; `audit_log` 2; `inventory_items` 1; `profiles` 14 (parte legítima por `.single()`/`.limit()`; não há lint/guard que force a regra) | `grep -rl fetchAllRows src` = 6 (`useGamification.ts:284`, `useDataExport.ts:173`, `useInventory.ts:57`, `useExecutiveDashboard.ts:207,212`, `SettingsPage.tsx:87-88`); lista dos 29 em §3 |
| ADR 0004:9-10 | `en-US`/`es-ES` como "stubs mínimos" | ❌ | São cópias quase completas: pt-BR 390 chaves, en-US 389, es-ES 331 (15 KB/14 KB) — dívida que a ADR queria eliminar continua sendo mantida | `src/i18n/locales/*.json` (16328/15448/13989 bytes) |
| ADR 0004:8-9 | i18next como infra das strings de UI | 🟨 | Só 33 arquivos usam `useTranslation` (7 das 58 páginas); a maioria das strings está hardcoded em PT (coerente com "pt-BR oficial", mas a infra i18n cobre pouco) | `grep -rl useTranslation src \| wc -l` = 33; `src/pages` = 7/58 |
| ADR 0005:29-37 | Pendência: `db-admin.yml:371` grava `BASE_URL='https://supabase.atomicabr.com.br/functions/v1'` | ❌ | Continua exatamente assim; quem rodar `mode: apply` aponta triggers `trigger_send_tpm_email`/`notify_loss_risk`/`trigger_auto_promotion` e o cron de fallback para o host errado | `.github/workflows/db-admin.yml:371` |
| RUNBOOK:13 | Crons: "3 versionados + ~11 no painel" | ❌ | Produção tem 7 jobs pg_cron (`snapshot-cron-health-15min`, `cron-alert-email-every-30min`, `health-monitor-every-5min`, `purge-old-logs-daily`, `rollup-cron-p95-daily`, `auto-reassign-packaging-30min`, `auto-promote-jobs-fallback`); 0 webhooks; não há "~11 no painel" | `origin/contexto:…/cron.md`; `webhooks.md` (`_nenhum_`) |
| RUNBOOK:13,88 | "Cron só existe no painel → Dashboard → Edge Functions → Cron" | 🟨 | Todos os crons são pg_cron; `cron-alert-email-every-30min` e `health-monitor-every-5min` não estão em nenhuma migration (criados fora do versionamento) | `grep -n cron.schedule supabase/migrations/*.sql` (7 chamadas, nenhuma para esses dois) |
| RUNBOOK:60-62 | `backup-scheduler` sem agendamento nem restore testado | ✅(dívida) | Confirmado; sem evolução | `cron.md`; `stats.md: backup_logs 0` |
| RUNBOOK:72-77 | Drill trimestral registrado em `docs/operacoes/drills/` | ❌ | Pasta inexistente; nenhum drill feito | `ls docs/operacoes` |
| RUNBOOK:20-30 | Deploy manual via CLI (`supabase link`, `db push`, `functions deploy`) | 🟨 | Procedimento real é automático pelo `deploy.yml`; o passo manual duplica e pode divergir (ex.: não roda o delete do `migrate-helper`) | `.github/workflows/deploy.yml:171,187-206,228` |
| RUNBOOK:31 | Verificar `health-check` no painel | ⚠️ | Não verificável aqui | — |
| LGPD:14 | `login_audit`/`security_events` 30 dias via `cleanup-security-logs` "quando agendado" | 🟨 | Nunca agendada; retenção efetiva é a do `purge_old_logs`: 90 d (`login_audit`) e 180 d (`security_events`) | `cron.md`; `purge_old_logs…sql:14,18` |
| LGPD:29-35 | Export escopado por titular na UI | ❌ | Não existe; `SettingsBackupTab` exporta a base inteira (como o doc já admite) | `src/components/settings/SettingsBackupTab.tsx`; `src/pages/SettingsPage.tsx:87-88` |
| LGPD:37-44 | Procedimento de eliminação (ban, revogar sessões, anonimizar) | ❌ | Nenhuma função/edge/RPC implementa; `update-operator` só edita `full_name`/`phone` (confirmado) | `supabase/functions/update-operator/index.ts:56-79` |
| LGPD:56 | Encarregado "[PREENCHER]" | ❌ | Não preenchido | `docs/operacoes/LGPD.md:56` |
| RETENCAO:30-35 | `cleanup-security-logs` "convive" com o purge versionado | ❌ | Function nunca é invocada (sem cron, sem chamador) → `unblocked_at` em `blocked_ips` nunca é marcado por rotina | `cron.md`; `edges.json`; `cleanup-security-logs/index.ts:69-71` |
| RETENCAO:37-44 | Pendências: `audit_log`, `job_status_audit`, `machine_health_metrics`, `webhook_deliveries` sem retenção | 🟨 | Continuam fora do `purge_old_logs` (pendente, como documentado) | `purge_old_logs…sql:10-54` |
| OpenAPI:21-23 | "`verify_jwt=true` em todas, exceto csp-report" | ❌ | `bitrix24-sync` é `false` | `supabase/config.toml`; `edge-functions.md` |
| OpenAPI:196-201,214-218 | `bitrix24-sync` GET/POST: "verify_jwt=true no gateway: precisa de JWT" | ❌ | Gateway **não** exige JWT para `bitrix24-sync` | `supabase/config.toml` (`[functions.bitrix24-sync] verify_jwt = false`) |
| OpenAPI:245-248 | `external-db-bridge` sem `security` e sem 400/403 | 🟨 | Exige JWT com papel `admin`/`manager`, allowlist de tabela/RPC, `match` não vazio (400), `columns` validado (400) | `external-db-bridge/index.ts:162,205,226-230,255` |
| OpenAPI:256-267 | `tpm-notifications`, `send-tpm-email`, `send-loss-risk-alert` sem `cronSecret` | 🟨 | Todas exigem `requireCronSecret({ failClosed: true })` | `tpm-notifications/index.ts:13`; `send-tpm-email/index.ts:18`; `send-loss-risk-alert/index.ts` (README: cron) |
| OpenAPI:279-286 | `send-email-report` e `security-alert` sem `cronSecret` | 🟨 | `security-alert` exige cron secret (fail-closed); `send-email-report` aceita cron **ou** usuário | `security-alert/index.ts:15`; `send-email-report/index.ts:39` |
| OpenAPI:270-273 | `send-push-notification` sem `security` | 🟨 | Exige `auth.getUser` (+ validação de provider) | `supabase/functions/README.md` (user + hmac) |
| OpenAPI:100-107 | `calculate-rankings` / `ml-predictions` sem `security` | 🟨 | `calculate-rankings` exige cron secret **ou** JWT coordinator/admin; `ml-predictions` exige user | `calculate-rankings/index.ts:36-43,99` |
| OpenAPI:316-319 | `health-check` como `get` | 🟨 | Function não checa método (aceita GET/POST) — contrato mais restrito que o código | `health-check/index.ts:40-52` |
| OpenAPI:307-313 | `calculate-inventory-intelligence` "acurácia simulada" | ⚠️→✅ | Confere: `accuracy: 98.5 // Simulated` | `calculate-inventory-intelligence/index.ts:83,98` |
| docs/ci/README.md:3-5 | "o CI roda `--check` e falha se este arquivo divergir" | ❌ | Nenhum workflow executa `render-workflow-docs.mjs --check`/`npm run ci:docs:check`; o dispatcher registra o script como `legacy`/manual | `grep -rn render-workflow-docs .github/` → 0; `scripts/automation.config.json:846-867` ("nao executado pelo dispatcher") |
| post-mortem:46-52 | Rotacionar `SERVICE_ROLE_KEY`, senha do banco, auditar logs, ACCESS_KEY comprometida | ⚠️ | Ações de painel; nenhuma evidência de conclusão versionada (nem `docs/operacoes/`) | — |
| post-mortem:58 | "Helper de migração precisa de issue com data de remoção e dono" | N/A | Sem helper atual; nenhum processo versionado | — |
| inventario/README.md:65 | branch `contexto` "gerada a cada 10 min" | ❌ | 30 min | `.github/workflows/contexto.yml:46` |
| inventario/README.md:72 | `banco.json` "edge functions publicadas × pastas (só com token; sem token `publicadas: null`)" | ⚠️ | Não verificado qual ramo rodou no último JSON | `inventario/estado/banco.json` (gerado 2026-11-14) |
| AUTOMACAO_LOCAL.md:33-38 | "Suites efetivamente executadas": 4 | 🟨 | Perfil registra 5 (inclui `scripts/audit/audit.unit.mjs`) | `scripts/automation.config.json:5-11` |
| AUTOMACAO_LOCAL.md:73 | `scripts/graphify/tests/test_integration.py` | ❌ | Pasta `scripts/graphify/tests/` está vazia | `ls scripts/graphify/tests` → vazio |
| AUTOMACAO_LOCAL.md:96-104 | "Workflows anteriores preservados: 7" | 🟨 | Há 12 workflows; lista omite `automation-local`, `branch-hygiene-audit`, `dependency-review`, `inventario-estado-semanal`, `settings-guard` | `ls .github/workflows` |
| AUTOMACAO_LOCAL.md:29-31 | Timer noturno `repo-maintenance.service` 04:30 | ⚠️ | Fora do repositório (doc já avisa); `.tools/repo-automation/` não existe neste clone | `ls .tools` → inexistente |
| AUTOMACAO_LOCAL.md:26-28 | Hooks `pre-commit`/`pre-push`/`post-*` via ponte privada | N/A | Instalação por clone (`automation:install-hooks`); não instalada aqui | `.husky/` só `pre-commit`, `commit-msg` |
| regras-2026-11:13-15 | **R1.2** cancelamento exige `cancel_reason` — "aguardando dono (DDL)" | 🟨 | DDL **já aplicado em produção** (coluna + trigger `trg_validate_job_cancel_reason` que lança exceção sem motivo), mas o front **não tem nenhum campo nem envia `cancel_reason`** → qualquer cancelamento de job pela UI é rejeitado pelo banco. Doc desatualizado nos dois sentidos | `origin/contexto:…/tables/public/jobs.md:50`; `triggers.md` (`trg_validate_job_cancel_reason BEFORE INSERT OR UPDATE`); migration `20261108000001_business_rules_ddl.sql:14-32`; `grep -rn cancel_reason src/` (fora de `types.ts`) → 0 |
| regras-2026-11:17-19 | R1.3 impl. em `src/features/jobs/utils/stateMachine.ts` | 🟨 | Regra implementada, mas o caminho citado não existe (`src/features/jobs/services/jobStateMachine.ts:18`) | `find src -iname '*stateMachine*'` |
| regras-2026-11:21-23 | R1.4 packaging → `on_hold` ao cancelar — "aguardando dono (DDL)" | ✅(doc stale) | Trigger existe em produção; doc não atualizado | `triggers.md`: `trg_job_cancelled_hold_packaging`; `functions.md:70` |
| regras-2026-11:33-36 | R2.1–R2.3 defaults de SLA (4h/8h/24h/75%) | ⚠️ | Valores não reconferidos em código; auto-reatribuição **existe** (cron `*/5` + função) mas com 12,3 % de falhas/7 d (startup timeout) | `cron.md` (`auto-reassign-packaging-30min`); `inventario/estado/banco.json` (`taxa_falha_7d_pct: 12.3`) |
| regras-2026-11:49-51 | **R3.2** página pública oculta cliente | 🟨 | Bloco removido, mas (a) o tipo ainda declara `client` (l.30) e (b) a página pública lê `jobs` direto via PostgREST e a única policy de SELECT em `jobs` exige `authenticated` + `has_any_active_role()` → para visitante anônimo `/track` não retorna nada (NÃO VERIFICADO em runtime) | `src/pages/PublicTrackingPage.tsx:30,69,90-112`; `origin/contexto:…/tables/public/jobs.md` (policy `Authenticated users can view jobs`, roles `authenticated`) |
| regras-2026-11:53-55 | R3.3 REVOKE anon — "aguardando dono (DDL)" | ✅(doc stale) | Aplicado (`20261108…` + `20261109000001_fix_r3_3_revoke_public.sql:5-18`); doc não atualizado | migrations citadas |
| regras-2026-11:80-86 | R5.1/R5.2 CHECKs — "aguardando dono (DDL)" | ✅(doc stale) | Constraints existem em produção | `tables/public/packaging_tasks.md:48,55` |
| regras-2026-11:88-90 | **R5.3** `loss_reason` quando rejeição >5 % — "aguardando dono (DDL)" | 🟨 | DDL aplicado (coluna + trigger `trg_validate_packaging_loss_reason` que lança exceção), mas o front **nunca envia `loss_reason`**: a triagem só incrementa `rejected_quantity` → defeito que ultrapassa 5 % falha com erro de banco sem campo para o usuário preencher | `packaging_tasks.md:37`; `triggers.md`; migration `…business_rules_ddl.sql:116-139`; `src/features/packaging/services/packagingService.ts:185-192`; `grep -rl loss_reason src` → só `pdfExport.ts` |
| regras-2026-11:92-94 | R5.4 rework ≤ 2 níveis — "aguardando dono (DDL)" | ✅(doc stale) | Trigger existe em produção | `triggers.md`: `trg_validate_job_rework_depth`; `functions.md:91` |
| Edge functions (34) | README em `origin/contexto:docs/contexto/supabase/edge-functions/<nome>/README.md` "descrevendo comportamento" | 🟨 ×34 | Os 34 READMEs existem, mas têm 12 linhas de metadados (nome, status, versão, verify_jwt, entrypoint, URL, pasta) — **nenhum descreve comportamento**, auth ou chamadores | `git show origin/contexto:docs/contexto/supabase/edge-functions/image-optimizer/README.md` (12 linhas, só tabela) |
| Edge `backup-scheduler` | sem chamador em src/migrations/cron/trigger | ⬛ | Deployada ACTIVE v92, nunca invocada; `backup_logs` 0 linhas | `edges.json`; `cron.md`; `stats.md` |
| Edge `cleanup-security-logs` | idem | ⬛ | Nunca invocada (ver RETENCAO) | idem |
| Edge `cron-cleanup` | idem | ⬛ | Nunca invocada; `archived_jobs` 0 linhas | idem |
| Edge `metrics-collector` | idem | ⬛ | Nunca invocada; `system_metrics` 0 linhas | idem |
| Edge `security-alert` | idem | ⬛ | Nunca invocada | idem |
| Edge `send-email-report` | idem | ⬛ | Nunca invocada | idem |
| Edge `tpm-notifications` | idem | ⬛ | Nunca invocada; `tpm_notification_queue` 0 linhas (fila que `health-check` monitora nunca é consumida) | idem; `health-check/index.ts:92-103` |
| Edge `excel-export` | sem chamador (front usa `src/lib/excelExport.ts`) | ⬛ | Órfã documentada em `REGISTRY.md`; sem decisão | `REGISTRY.md` (tabela "Órfãs") |
| Edge `external-db-bridge` | sem chamador | ⬛ | Órfã documentada; `ARCHITECTURE.md` a descreve como fluxo central | `edges.json`; `REGISTRY.md` |
| Edge `image-optimizer` | stub 501, sem chamador | ⬛ | Decisão de negócio pendente desde QA 06/2026 | `image-optimizer/index.ts:15-20` |
| Edge `rate-limit-check` | nunca ligada ao login | ⬛ | `authService` chama só `check-login-lockout` | `REGISTRY.md`; `edges.json` |
| Edge `validate-login-ip` | nunca ligada ao login | ⬛ | idem | idem |
| Edge `erp-api` | chamador externo (ERP) | ⚠️ | Sem evidência no repo de consumidor real; só contrato em `src/test/erpApiContracts.test.ts` | `REGISTRY.md` |

## 3. Divergências doc × código

### 3.1 Descrito e não existe (ou não funciona como descrito)

1. **Frequência da branch `contexto`**: `AGENTS.md`, `docs/agentes/contexto.md:38`, `banco.md:52`, `github-ci.md:72` (`3-59/10`), `inventario/estado/README.md:65` dizem 10 min; o workflow roda `3,33 * * * *` (30 min) — `contexto.yml:46`. Só `docs/ci/README.md` (gerado) está certo.
2. **"csp-report é a única function sem JWT"** (ADR 0002, `supabase/functions/README.md:3-6`, `config.toml` comentário "33 functions", OpenAPI:22,196-218): `bitrix24-sync` está `verify_jwt = false` em `config.toml` e em produção (`edge-functions.md`).
3. **Crons**: RUNBOOK:13 ("3 versionados + ~11 no painel") e `REGISTRY.md` ("todos os demais crons … vivem só no painel") × realidade: 7 jobs pg_cron; `backup-scheduler`, `cleanup-security-logs`, `cron-cleanup`, `metrics-collector`, `security-alert`, `send-email-report`, `tpm-notifications`, `daily-maintenance-summary`(cron), `calculate-rankings`(cron), `calculate-inventory-intelligence`(cron) **não têm agendamento algum**. `cron-alert-email-every-30min` e `health-monitor-every-5min` existem mas não estão versionados em migration.
4. **`docs/ci/README.md` "o CI roda `--check`"**: nenhum workflow chama `render-workflow-docs.mjs`.
5. **`useDataBridge` / `external-db-bridge` como fluxo central** (`ARCHITECTURE.md` §1-5): sem chamador no front; allowlist e RPC de exemplo não batem.
6. **`docs/operacoes/drills/`** (RUNBOOK:77, banco.md:115): pasta não existe.
7. **`scripts/graphify/tests/test_integration.py`** (AUTOMACAO_LOCAL:73): pasta vazia.
8. **`lint --max-warnings 9999` no CI** (github-ci.md:49): CI usa `--max-warnings 0`.
9. **`noUnusedLocals/Parameters` ligados** (arquitetura.md:84): desligados.
10. **`connect-src` com `supabase.atomicabr.com.br`** (vercel-deploy.md:76): já removido do `vercel.json`.
11. **Regras manuais "aguardando dono (DDL)"** (R1.2, R1.4, R2.3, R3.3, R5.1–R5.4): DDL já em produção via `20261108000001_business_rules_ddl.sql`; o doc não foi atualizado. Efeito colateral: R1.2 e R5.3 têm trigger que **rejeita** gravações, e o front não envia `cancel_reason`/`loss_reason`.
12. **Caminho `src/features/jobs/utils/stateMachine.ts`** (R1.3): real é `src/features/jobs/services/jobStateMachine.ts`.
13. **`main.tsx` monta `OfflineProvider`** (arquitetura.md:54): removido.
14. **`src/services/`** (ARCHITECTURE.md:51, arquitetura.md:67): não existe.
15. **PR #184 "aguardando dono"** (prod-readiness:178): `.github/dependabot.yml` já está na `main`.
16. **ADR 0004 "stubs mínimos"**: en-US/es-ES têm 389/331 chaves (pt-BR 390).

### 3.2 Existe e não está descrito

1. Workflows `automation-local.yml`, `branch-hygiene-audit.yml`, `dependency-review.yml`, `inventario-estado-semanal.yml`, `settings-guard.yml` — ausentes em `github-ci.md:67-76` e em `AUTOMACAO_LOCAL.md:96-104`.
2. Scripts `scripts/inventario/*`, `scripts/ci/{github-settings-guard,render-workflow-docs,branch-podaveis,actions-kpi}.mjs`, `scripts/automation.mjs`, `scripts/maintenance/`, `scripts/autofix/`, `scripts/audit/`, `scripts/rotina/`, `scripts/sync/` — fora da tabela de automações de `mapa-repo.md:58-72`.
3. Domínio `src/features/packaging` — fora de `arquitetura.md:65`.
4. `external-db-bridge`: gate `admin/manager`, `ALLOWED_RPCS`, rejeição de `match` vazio e validação de `columns` — fora de `ARCHITECTURE.md` §3-4 e da OpenAPI.
5. `webhook-handler` já fail-closed (401 sem `WEBHOOK_SECRET_*`) — QA_SIM:262-264 ainda o lista como decisão pendente.
6. Crons `snapshot-cron-health-15min`, `auto-reassign-packaging-30min`, `cron-alert-email-every-30min`, `health-monitor-every-5min` — não aparecem em RUNBOOK:13 nem em `REGISTRY.md` "Crons versionados".
7. Função `validate_job_cancel_reason`/trigger em `jobs` — não citada em nenhum doc vigente (só na migration).
8. `csp-report` filtra por `CSP_REPORT_ALLOWED_HOSTS` (`csp-report/index.ts:233`) — não consta na ADR 0002.
9. Suite `scripts/audit/audit.unit.mjs` registrada no perfil de automação — fora de `AUTOMACAO_LOCAL.md:33-38`.

### 3.3 OpenAPI × `supabase/functions/*/index.ts`

| Function | OpenAPI | Código | Veredito |
|---|---|---|---|
| cobertura | 34 paths | 34 pastas | ✅ 1:1, sem function faltando nem sobrando |
| bitrix24-sync | "verify_jwt=true no gateway" (GET e POST) | `config.toml`: `verify_jwt = false` | ❌ |
| descrição global (l.22) | "verify_jwt=true em todas, exceto csp-report" | bitrix24-sync também `false` | ❌ |
| erp-api | rotas `/jobs`, `/jobs/{id}`, `/machines`, `/operators`, `/production/summary`, `/lots`, `/lots/{id}`, `/kpis`; bearer ou `x-api-key` | `erp-api/index.ts:71-80,23,30` | ✅ |
| external-db-bridge | sem security, só 200 | JWT + papel admin/manager, allowlist, 400/403 | 🟨 subdocumentado |
| tpm-notifications, send-tpm-email, send-loss-risk-alert, security-alert | sem `cronSecret` | `requireCronSecret({failClosed:true})` | 🟨 |
| send-email-report | sem security | cron **ou** usuário | 🟨 |
| send-push-notification, ml-predictions, calculate-rankings | sem security | user / user+role / cron-ou-role | 🟨 |
| health-check | `get` | aceita qualquer método (`:40-52`) | 🟨 (contrato mais estrito) |
| pdf-generator | `text/plain`, `X-Report-Format: text` | `:90-91` | ✅ |
| excel-export | `text/csv` | `:116,143` | ✅ |
| image-optimizer | 501 | `:15-20` | ✅ |
| webhook-handler | `logged_only` para bitrix24/stripe | `:171-199` | ✅ |
| csp-report | 204/413/429, `security: []` | `:169,186,266`; `config.toml` false | ✅ |
| cleanup-security-logs / backup-scheduler | cron + `x-api-key` | `:13-24` / `:37-49` | ✅ |
| calculate-inventory-intelligence | "acurácia simulada" | `:98 // Simulated` | ✅ |
| technical-assistant | SSE | `:539 text/event-stream` | ✅ |
| servers | `uoujzvpecohinketylud.supabase.co` | `config.toml:1` | ✅ |

### 3.4 Snapshot `edge-functions.md` × `supabase/functions/`

34 = 34, mesmos slugs, todas ACTIVE; `verify_jwt` bate com `config.toml` (32 sim, `bitrix24-sync` e `csp-report` não). Sem function publicada sem código nem código sem publicação. Os 34 READMEs por function no snapshot são metadados (12 linhas) — não descrevem comportamento.

### 3.5 Lista dos 29 arquivos com `.from('jobs')` sem `fetchAllRows` (ADR 0003)

`src/components/planning/LoadBalancingPanel.tsx`, `src/components/operator/ProductionRegistrationModal.tsx`, `src/components/qrcode/QRScanner.tsx`, `src/components/dashboard/RecentJobsTable.tsx`, `src/components/dashboard/AlertScheduleModal.tsx`, `src/components/digital-twin/FactoryFloorMap.tsx`, `src/components/calendar/QuickJobDrawer.tsx`, `src/hooks/useOfflineSync.ts`, `src/hooks/abc/useABCData.ts`, `src/hooks/useSmartDelayAlerts.ts`, `src/features/jobs/hooks/useSmartSequencingWithActions.ts`, `useWeeklyDragDrop.ts`, `useDuplicateJob.ts`, `useDailyDragDrop.ts`, `usePaginatedJobs.ts`, `usePriorityEscalation.ts`, `useKanbanDragDrop.ts`, `src/features/jobs/services/jobsService.ts`, `src/features/inventory/hooks/useLogistics.ts`, `src/features/production/hooks/useOperatorEvolution.ts`, `useMachineStatusHub.ts`, `useProductionLosses.ts`, `src/features/analytics/hooks/useLoadBalancingWithActions.ts`, `src/lib/retryWithBackoff.ts`, `src/lib/offline/replayPendingAction.ts`, `src/pages/NewJobPage.tsx`, `src/pages/KanbanBoard.tsx`, `src/pages/PendingQueue.tsx`, `src/pages/PublicTrackingPage.tsx`. (Parte é acesso por id/`.single()` ou paginado — a ADR não é violada em todos; o que falta é um guard/lint que diferencie.)


---

# O que não foi possível concluir nesta sessão

Por honestidade (regra 2 do `AGENTS.md`): o volume desta auditoria — 33 trechos de documentos novos, cada um com 2 verificadores adversariais e um desempatador, mais 1.384 achados herdados da Parte B, cada um revalidado contra a `main` de hoje e depois com contraprova — excedeu o limite semanal de uso de IA da conta a meio da execução (`agents_done: 18, agents_error: 335` na última rodada). O que ficou de fora:

**Documentos novos nunca auditados contra o código de hoje** (15 de 33 trechos):

- `qa-plano-241-270` — docs/qa/04-PLANO.md, etapas 241–270
- `qa-plano-271-300` — docs/qa/04-PLANO.md, etapas 271–300
- `qa-achados-causas-1-9` — docs/qa/03-ACHADOS.md, Causas raiz 1–9
- `qa-achados-itens-a` — docs/qa/03-ACHADOS.md, achados por item (parte 1)
- `qa-achados-itens-b` — docs/qa/03-ACHADOS.md, achados por item (parte 2)
- `qa-achados-itens-c` — docs/qa/03-ACHADOS.md, achados por item (parte 3) e Causa raiz 10
- `qa-resumo-inventario-cenarios-lovable` — docs/qa/00-RESUMO.md, 01-INVENTARIO.md, 02-CENARIOS.md e .lovable/plan.md
- `plano190-001-032` — docs/plano-190-etapas-261122.md, etapas 1–32
- `plano190-033-064` — docs/plano-190-etapas-261122.md, etapas 33–64
- `plano190-065-096` — docs/plano-190-etapas-261122.md, etapas 65–96
- `plano190-097-128` — docs/plano-190-etapas-261122.md, etapas 97–128
- `plano190-129-160` — docs/plano-190-etapas-261122.md, etapas 129–160
- `analise-prs-relatorio` — analise-prs/RELATORIO_PRS.md, decisoes.md, baseline/, dossies/PR-119/120/121
- `analise-prs-auditorias-regras` — analise-prs/auditorias-anteriores.md e regras-de-negocio.md
- `docs-operacionais` — supabase/functions/REGISTRY.md, README.md, ENVIRONMENTS.md, tests/e2e/README.md, scripts/*/README.md, .hermes.md, docs/ARCHITECTURE.md/graphify/agentes (diff desde a3d0c08)

**Os 1.384 achados da Parte B nunca foram revalidados contra a `main` de hoje** (só os quatro achados sistêmicos do Resumo executivo foram reconferidos manualmente nesta sessão). Boa parte deles pode já estar corrigida pelos 107 commits recentes ou pode ter sido redescrita pelos próprios documentos novos da Parte A (`docs/qa/*`, planos de 190/200 etapas, `docs/pendencias/F-*`) com evidência mais atual — nesse caso, a versão da Parte A é a que vale.

**Recomendação**: antes de agir sobre qualquer item da Parte B isoladamente, confira se ele não aparece (resolvido ou reaberto) na Parte A ou em `docs/qa/05-PROGRESSO.md`, `docs/pendencias/`.

