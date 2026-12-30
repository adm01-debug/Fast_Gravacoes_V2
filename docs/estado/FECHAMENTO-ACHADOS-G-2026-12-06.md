# Fechamento dos achados G — 2026-12-06

Registro do que foi **verificado no codigo** achado a achado depois da PR #500.
Serve para o proximo agente nao reabrir o que ja esta fechado e para deixar
explicito o que depende do dono.

## Fechados nesta rodada (PR #510)

| # | O que estava quebrado | O que foi feito |
|---|---|---|
| G11 | Aprovacao de manutencao sem checagem de papel; quem executa aprova a propria | `20261206181000`: exige coordinator/manager/admin e recusa autoaprovacao. 5/5 cenarios em Postgres 17 |
| G13 | Desfazer movimentacao dizia sucesso sem apagar nada | `useInventory.ts` confere `select('id')` vazio e avisa; teste novo |
| G18 | Aceitar o aviso de push nao registrava assinatura (a UI usava o hook sem `pushManager.subscribe`) | `usePushNotifications.ts` registra em `push_subscriptions` e so devolve sucesso com a linha gravada |
| G19 | Log de "eventos autonomos" inventado com `Math.random` | `AutonomousEventLog.tsx` le `maintenance_alerts` e `error_logs` reais |
| G22 (RLS) | 16 tabelas com RLS ligada e **nenhuma policy** — ninguem lia nem gravava, nem admin; 9 delas ja tinham consumidor no front | `20261206190000`: policies de staff, de operador em embalagem e de relato de CSP. 9/9 cenarios validados |
| G24 | Botao Voltar sempre caia no painel inicial | `navHierarchy.ts` + `BackButton` volta para o grupo da tela |
| N37, N40, N41, N43, N46, N57 | Ver commits da #510 | Exportacao OEE, fila TPM, erros engolidos, titulos de aba |

## Ja estavam fechados no codigo (nao precisam de acao)

G1 (fotos usam `StoredEvidenceImage` com URL assinada, tem teste) · G3 (`rpc('deactivate_user')`) ·
G4 (`functions.invoke('create-operator')`) · G5 (migration `r3_audit_profile_change_colunas_reais`) ·
G6 (checklist etapa 057) · G7 (`validar_transicao_status_os` + trigger) · G8 (`produced_quantity ?? 0` nos 7 pontos) ·
G9 (`resgatar_recompensa` com saldo travado) · G10 (fila TPM alimentada) · G12 (`20261209030000_g12_publica_template_tpm_de_verdade`, renomeada na #606 por colisao de timestamp) ·
G14 (`full_name`/`started_at`/`completed_at`) · G15 (grants e policies da f033/f086/f236/f287) ·
G16 (f031 da #500) · G20 (`logger.ts` grava `user_id`) · G23 (etapa 023) · G25 (chaves nos 3 locales) ·
G2 (funciona com `ALLOWED_ORIGINS`, usa `APP_URL` quando existir)

## Depende do dono

| # | Motivo |
|---|---|
| G2 (resto) | SMTP padrao limita a 2 e-mails/hora — exige SMTP proprio no Supabase (plano/config) |
| G17 | Gancho de Auth (`before_user_created`) exige plano pago no Supabase — D6 |
| G21, G22 (workflow) | `.github/workflows/` e regra 8: PR aberta esperando `APROVADO` |
| N54 | `security_update_password_require_current_password` e `..._require_reauthentication` seguem `false` no projeto (`auth.md:255-256` do snapshot, 09/12) e `/reset-password` aceita sessao ja aberta (`ResetPasswordPage.tsx:60`). A troca pela tela de seguranca ja exige reautenticacao (`ChangePasswordCard.tsx:70`). Ligar as flags e config de Auth (painel) |
| G23 (decisao) | O balde `technical-documents` aceita Word de novo (etapa 023), mas a tela `DocumentUploadModal` so oferece PDF/imagem (teste N1). Decidir se Word volta para a tela; hoje nao ha erro, so Word indisponivel |

## Como reconferir

Rodar `scripts/rls-regression.mjs` contra o banco (hoje cobre so `technical_conversations`;
ha ~130 tabelas). Um gate de cobertura de RLS por parsing de migration foi tentado e
descartado: o SQL tem nome de policy com a palavra "ON" dentro
(`Operators can update jobs on assigned machines`), `CREATE POLICY` montada por `format()`
dentro de `DO` e espacos irregulares — o parser errava mais do que acertava. O caminho
certo e conferir no banco (`pg_class` x `pg_policy`), nao no texto da migration.
---

## Rodada 2 — varredura N completa (2026-12-06)

A lista da auditoria vai de N1 a N66. Todos os itens foram conferidos no código;
os que já estavam fechados ficaram registrados sem alteração.

### Corrigidos nesta rodada

| # | Defeito | Correção |
|---|---|---|
| N45 | Tabela de credenciais `erp_api_keys` com `TRUNCATE`, `REFERENCES` e `TRIGGER` para `authenticated` | Migration revoga os três (medido em Postgres 17: sobram SELECT/INSERT/UPDATE/DELETE; `anon` sem nada) |
| N33 | Só `manager` gravava a meta de OEE; admin não tinha o botão e o UPDATE voltava vazio | Policies aceitam coordinator/manager/admin; UI acompanha |
| N48 | `VITE_MASTER_API_DISPLAY_KEY` sem leitor desde a #431, ainda no `.env.example` e no guia de deploy | Removida |
| N49 | OpenAPI descrevia `x-api-key` como `ERP_API_KEY`, variável que nunca existiu | Descrição corrigida para o hash em `erp_api_keys` |
| N62 | `zustand` em `dependencies` sem nenhum import | Removido do manifesto e do lockfile |

### Conferidos e já fechados

N25 (limite de 1 na previsão ativa), N26 (segundo lock morto removido),
N27 (update exige `select('id')` e encerra alertas), N29 (`StoredEvidenceImage`),
N30, N32 (erro do painel com retry), N35, N42 (resposta da function lida),
N43, N44 (buffer de SSE), N47 (Lovable Cloud virou health-check real),
N50 (índice único na `20261203230000_f089`), N51, N56, N58
(`AccessibleIconButton` e `FocusTrap` restaurados), N59 (`updateStatus`),
N60, N63, N66 (`permissions: contents: read` no topo é o mais restritivo).

### Evidência da rodada

- `vitest run` completo: **227 arquivos, 1922 testes, 0 falhas** (2 skipped).
- `tsc --noEmit`: sem erro novo.
- 5 migrations validadas em Postgres 17, todas idempotentes.

---

## Auditoria das branches remotas (2026-12-06)

Varredura de **todas as 1.111 branches** contra `origin/main`, com critério de
conteúdo (diff de arquivos, não contagem de commits — squash e rebase fazem o
histórico mentir).

| Situação | Quantidade |
|---|---|
| Já incorporadas à `main` (diff de conteúdo = 0) | 1.028 |
| À frente da `main`, mas cobertas pela #500 | 78 |
| Conteúdo exclusivo, fora da #500 | 5 |

### As 5 com conteúdo exclusivo

| Branch | Achado | Ação |
|---|---|---|
| `copilot/feat-ranking-operador-cron-261206-1800` | Migration N36 sem PR, e com `created_at`/`updated_at` em vez de `calculated_at` | Incorporada e corrigida (`850e732eb`), validada em Postgres 17 |
| `copilot/etapas-4-mais-493-261205` | 0 commits ausentes da #500 | Coberta |
| `copilot/etapas-4-261204` | 0 commits ausentes da #500 | Coberta |
| `copilot/fix-recupera-22-branches-261204-2120` | 0 commits ausentes da #500 | Coberta |
| `copilot/fix-489-bundle-261205` | 2 commits de orçamento de bundle por rota | Já presente com extensão (`chunkBudgetKey`) |

### Migrations

`main` 285 · #500 364 · esta branch **367**. Nenhum nome colide. O único arquivo
comum (`20261122010000_seed_role_permissions.sql`) tem conteúdo idêntico.

### Pendência registrada na #500

A #500 leva a N36 na versão quebrada. É preciso mergear a #510 **antes** da #500.

### Branches que podem ser apagadas

Nenhuma foi apagada nesta sessão. As 1.028 sem conteúdo exclusivo são candidatas,
mas a remoção exige marcar cada uma antes (`arquivo/<data>/<nome>`) e o dono não
pediu essa limpeza — fica registrado para quando pedir.
