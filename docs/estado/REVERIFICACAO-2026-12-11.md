# Reverificação 2026-12-11 — terceira passada sobre `docs/estado/_lote-*.md`

Base: `main` em `a9ef9ad29` (merge da #694).

Motivo: os 14 arquivos `_lote-*.md` classificam 233 itens como
`🟨 IMPLEMENTADO_PARCIAL` ou `🟦 SUGERIDO_OU_INICIADO`. Duas passadas anteriores
(2026-12-10 e esta) mostram que **a maior parte do documento está desatualizada**:
o item foi implementado depois da varredura original. O risco concreto é outro
agente "consertar" o que já funciona — ou pior, regravar dado fictício onde hoje
há consulta real.

Este arquivo é o registro de **o que foi conferido no código**, com `arquivo:linha`.

## 1. Verificados como JÁ IMPLEMENTADOS (não mexer)

| Item do `_lote` | Evidência atual |
|---|---|
| `_lote-05` — "IA Workforce Advisor" | `src/components/operators/AIWorkforceAdvisor.tsx` usa `buildWorkforceInsights(operators, goals)`; sem nomes/percentuais literais. Comentário "Etapa 073 (achado UI-15)" |
| `_lote-05` — `lastSeen` do operador | `src/features/production/hooks/useOperatorPresence.ts` persiste em `localStorage` |
| `_lote-05` — janela de turno do resumo | `src/components/.../AutoShiftSummary.tsx` alinhado para 06/14/22 (achado A.8.71) |
| Crachá QR de operador (`operator_badge`) | `src/components/qrcode/qrPayload.ts:35-36` reconhece; `QRScanner.tsx:160` trata; `OperatorQRBadgeDialog.tsx:34` gera |
| `_lote-03` — métricas falsas do Kiosk | `src/components/kiosk/KioskMode.tsx` — energia vem de consulta real |
| `_lote-04` — CRUD de item de estoque | `src/pages/InventoryPage.tsx:52` (`createItem`/`updateItem`), `:239` botão, `:467-468` grava |
| `_lote-04` — filtro por período em rastreabilidade | `src/pages/TraceabilityPage.tsx:412-430` — dois `<Input type="date">` + "Limpar" |
| `_lote-04` — "Blockchain Integrity Monitor" | `src/components/traceability/BlockchainIntegrityCard.tsx:5,16` chama `verify_audit_chain` via `useAuditChainVerification` |
| `_lote-04` — Assinatura eletrônica (21 CFR Part 11) | `src/components/traceability/ElectronicSignatureDialog.tsx:59-84` valida a senha em `/auth/v1/token?grant_type=password`; falha dispara `security-alert` |
| `_lote-04` — Aba "Auditoria" da logística | `src/pages/LogisticsPage.tsx:491` "Trilha de Auditoria Logística" + estado de erro `:503` |
| `_lote-04` — KPI "Eficiência Logística" | `src/pages/LogisticsPage.tsx:101` — comentário A.5.38: saiu do literal `94.2%` para envios reais |
| `_lote-02` — "Plano de Ação IA" do SPC | `src/pages/SPCDashboard.tsx:143-165` deriva o plano de Cp/Cpk/violações reais; `Math.random` removido |
| `_lote-02` — Consumíveis/desgaste por estúdio | `src/features/production/hooks/useOEE.ts:206-221,405-431` — de `technical_sheets.consumables` |
| `_lote-02` — "Histórico"/"Otimizar" do Efficiency | `src/pages/EfficiencyDashboard.tsx:125` (`onClick`) e `:134` com handler real |
| `_lote-01` — RPC `auto_reassign_stale_packaging_tasks` | Função + agendamento `pg_cron` em `supabase/migrations/20261108000001_business_rules_ddl.sql:75`; revoke de `anon` em `20261204040200...:48` |
| `_lote-08` — RPCs `mark_notification_read` | **Obsoletas**: tabela e funções dropadas em `20261001150000_drop_dead_tables_and_functions.sql:35-36`. Não há o que religar |
| `_lote-06` — `verify_jwt` por edge function | 37/37 funções têm seção em `supabase/config.toml`; só 4 usam `verify_jwt = false` (`bitrix24-sync` justificado em `:59-65`, `auth-hooks-password-verification` fail-closed, `csp-report`) |
| `_lote-03` — "Telemetria / Sensores Virtuais" | `src/features/maintenance/components/VirtualSensorPanel.tsx:102,125` — formulário com `useSensorReadings` e gravação |
| `_lote-03` — "Holographic Reliability 13/10" | Arquivo **removido** — era 100% literal, sem consumidor |
| `_lote-03` — `AutonomousEventLog` | `src/components/autonomous/AutonomousEventLog.tsx:11,53,59` — consulta o Supabase e tem timer |
| `_lote-03` — Digital Twin "What-If" | `src/pages/DigitalTwin.tsx:33,89,100` — baseline real e handlers |
| `image-optimizer` | Implementação real em `supabase/functions/image-optimizer/index.ts`; chamada como plano B em `src/lib/imageCompression.ts:57-58` |
| `_lote-09` — "FileAnalyzer" / anexo do assistente | `src/components/technical-assistant/lerDocumento.ts` lê txt/md/csv/log/json/PDF textual; `FileAnalyzer.tsx:15-28` (achado A.11.29) passa `DocumentoAnalisado` e `ChatArea.tsx:430-434,459` envia junto da mensagem |
| `_lote-09` — botões do chat (mic, "Copiar Tudo", "Gerar PDF", "Gerar JSON", "Aplicar Parâmetros", "Compartilhar") | Todos com handler: `ChatArea.tsx:443` (`toggleDictation`), `:494` (`handleCopyAll`), `:501` (`handleExportPdf`); `ChatMessage.tsx:276` (`handleShare`), `:297` (`handleExportJson`), `:316` (`handleApplyParameters`) |
| `_lote-09` — "Exportar SPC" | `src/pages/TechnicalAssistantPage.tsx:203-216` chama `exportConversationPdf` e baixa o arquivo; o toast só informa o nome gerado por `nomeDoArquivoRelatorioSPC` |
| `_lote-09` — "Painel de Telemetria Industrial" | `src/components/technical-assistant/TechnicalTelemetryPanel.tsx:10,220` consome `useSensorReadings({ limit: 20 })`; o `Math.random` foi removido (comentário no topo do arquivo) |
| `_lote-07` — "Master API Hub" / chaves `erp_api_keys` | `src/pages/MasterAPIPage.tsx:91,240` — `ErpApiKeysPanel` emite/revoga chaves reais e a página relê ao abrir a aba de uso. O `sk_live_fast_XXXX` literal saiu |
| `_lote-06`/`_lote-07` — `CyberResilienceScore`, `AICyberAdvisor`, `AuditAIAdvisor` | Arquivos **removidos** do repositório (eram valor/array literal sem fonte de dados) |
| `_lote-07` — "Feature flags" | `src/features/admin/hooks/useFeatureFlags.ts` + `FeatureFlagsPanel.tsx` persistem no banco; o `FeatureFlagsContext.tsx` em memória tem apenas o teste como consumidor de `isEnabled()` |
| `_lote-09` — respostas de voz com números fixos ("92% de eficiência", "8 jobs") | `src/components/voice/VoiceCommands.tsx` — achado A.18b.138: `respostaDeEficienciaDeMaquina(machine)` monta a frase a partir de dado real e a contagem de OS sai de `supabase.from('jobs').count` com `status = 'production'` na hora do comando (`contagemEmProducao`, `enabled: false` + `refetch()`), com mensagem própria quando a consulta falha |
| `_lote-09` — "Visualizar Logs Completos" da telemetria | `src/components/technical-assistant/TechnicalTelemetryPanel.tsx:399` é `<Link to="/admin/telemetria">`, não texto morto; `TechnicalTelemetryPanel.test.tsx:125` asserta o destino |
| `_lote-07` — `CodeQualityDashboard` / `useCodeQualityMetrics.ts` com `TEST_FILES` e `HOOKS` literais | Os dois arquivos **não existem** no repositório; o painel real é coberto por `src/test/codeQualityPanel.test.ts`. Item desatualizado |
| `_lote-07` — `backup-scheduler`, `cleanup-security-logs`, `cron-cleanup` sem `cron.schedule` versionado | Existem: `supabase/migrations/20261203270000_f116_agendar_backup.sql` agenda o backup e `20261205125000_f063_agendar_cron_cleanup.sql` agenda as rotinas de limpeza |
| Design system — link "Documentação completa" para `/docs/HOOKS_API.md` | O arquivo existe: `public/docs/HOOKS_API.md`, 174 linhas, atualizado em 08/12/2026 e extraído do código real dos hooks. O relatório de 29/11 que o dava como ausente está vencido |
| Varredura transversal de órfãos (além dos `_lote`) | 0 `TODO`/`FIXME`/`WIP` reais em `src/`; 0 `mock` fora de teste; 0 `onClick` vazio fora de teste; 58 rotas declaradas × links/navegações do `src/` → 0 destino inexistente (os 2 achados eram falso positivo: um texto `/...` e um arquivo estático em `public/docs/`) |

## 2. Achado real corrigido nesta passada

| Item | Estado anterior | Correção |
|---|---|---|
| `_lote-01` — "Detecção de jobs travados dentro da edge function" | `supabase/functions/auto-promote-jobs/index.ts` detectava OS em `ready` há +4h e terminava em `console.warn`, com o comentário *"In a real scenario, we might want to alert someone"* | PR #695: `notifyStuckJobs()` grava em `push_notifications` (`data->>type = 'stuck_jobs'`) para `user_roles` ativo `coordinator`/`manager`, dedupe 6h; `dispatch_pending_push()` despacha como Web Push |
| `_lote-09` — alerta de segurança do chat ("Assumir a alteração") | `ChatMessage.tsx` tinha `onConfirm={() => toast.success('Alteracao anotada - confirme na maquina antes de salvar')}`: nada era gravado e o alerta voltava a cada render, mesmo depois de "Ignorar" | PR #699: `handleAssumeRisk()` grava o aceite em `jobs.notes` (`Risco assumido: <parâmetro> = <valor> (referência citada: <ref>).`) via `useUpdateJob`; `riscoResolvido` esconde o alerta depois de assumir **ou** ignorar. Sem OS aberta o aceite fica só na conversa e o toast diz isso |
| `_lote-09` — toggle "Diagnostic Mode" do chat | `ChatArea.tsx` só trocava o `className` do rótulo: `onSend` não recebia o estado, a página não repassava nada e a função não sabia do modo | PR #700: `onSend(text?, documento?, diagnostico?)` nos três pontos de envio; a página manda `modo: "diagnostico"` e `technical-assistant/index.ts` anexa ao prompt um roteiro de diagnóstico (sintoma → causas prováveis → como verificar → correção → se persistir) |

## 3. Continuam REAIS — funcionalidade nunca existiu

Nenhum é "trabalho parcial de outro agente": são features citadas no documento que
**nunca foram construídas**. Implementar cada uma é escopo novo, não recuperação.

| Pedido | Situação no código |
|---|---|
| Agendamento de relatório por e-mail ("Agendamento SLA") | Zero ocorrência de `scheduled_report`/`report_schedule` em `src/` e em `supabase/migrations/`. O `<Select disabled>` que existia foi removido. Existe a peça de envio (`send-email-report`) mas não a configuração |
| RLS exigindo AAL2 | Zero ocorrência de `aal2`/`assurance` em `supabase/migrations/` |
| Turnos / escalas | Não existe tabela de turno; faixa horária é constante TS em `src/hooks/shift-handover/shiftHandoverTypes.ts` |
| Treinamento / certificação de operador | Nenhuma tabela `training_*`, nenhum hook, nenhuma UI |
| SMS (Twilio) e WhatsApp | Nenhum segredo, nenhuma edge, nenhum canal |
| Cadastro público (`signUp`) | Desabilitado **de propósito**: `src/features/auth/components/AuthProvider.tsx:510` devolve "Cadastro público desabilitado. Solicite acesso ao gestor." Correto para sistema interno |

## 4. Como usar este arquivo

Antes de "corrigir" qualquer item de `_lote-*.md`, confira aqui e confira o código.
O documento `_lote-*` é **histórico da varredura**, não o estado vigente.
Quando um item desta lista for alterado no futuro, atualize a linha correspondente
em vez de reabrir o item no `_lote`.