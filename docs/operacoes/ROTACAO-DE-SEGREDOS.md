# Rotação de segredos

Só com autorização do dono (`AGENTS.md`). Nunca colar valor em chat, issue, PR, log ou commit. MFA
travado não é rotação: ver `RUNBOOK.md`, seção do break-glass.

Rotacionar quando houver suspeita de vazamento ou saída de alguém com acesso. **Proposta** de rotina:
anual. Não há registro de rotação periódica hoje.

## Ordem geral

1. Gerar o valor novo na origem.
2. Atualizar **todos** os lugares da linha abaixo, na mesma janela.
3. Verificar o consumidor (coluna "Conferir") e só então revogar o antigo, quando a origem permitir os
   dois em paralelo.

Secrets de Edge Function: painel do Supabase ou `supabase secrets set NOME=...`. Secrets de CI: GitHub →
Settings → Secrets and variables → Actions. Front: variáveis do projeto na Vercel (exige novo deploy).

| Segredo | Onde atualizar | Conferir |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` (chave do servidor) | Supabase (origem); GitHub secret de mesmo nome; `app_private.runtime_config` chave `service_role_key` | crons que chamam functions em `cron-runs.md` e no painel `/admin/monitoring` |
| Chave publishable/anon | Supabase (origem); Vercel `VITE_SUPABASE_PUBLISHABLE_KEY`; GitHub `VITE_SUPABASE_PUBLISHABLE_KEY` | login no front após o deploy |
| Senha do banco | Supabase (origem); GitHub `SUPABASE_DB_PASSWORD` e `SUPABASE_DB_URL` | disparar `db-backup.yml` (usa a senha) e `contexto.yml` (usa a URL; o log diz `conectado: secret SUPABASE_DB_URL`) |
| `SUPABASE_ACCESS_TOKEN` | conta Supabase (origem); GitHub secret | `db-backup.yml` |
| `CRON_SECRET` | edge secret **e** `runtime_config` chave `cron_secret`; o `db-admin.yml` (`mode: apply`, só `main`) gera e grava os dois | nenhuma resposta 401 nos crons |
| `RESEND_API_KEY` | Resend (origem); edge secret | disparar um relatório por e-mail |
| `VAPID_PRIVATE_KEY` / `VAPID_PUBLIC_KEY` | edge secrets; Vercel `VITE_VAPID_PUBLIC_KEY` (mesma chave pública) | **invalida as inscrições de push**: cada aparelho precisa aceitar de novo |
| `AUTH_HOOK_SECRET` | configuração do Auth Hook no painel **e** edge secret | tentativa de login |
| `LOVABLE_API_KEY` | origem; edge secret | uma pergunta ao assistente técnico |
| `WEBHOOK_API_KEY` / `CRON_API_KEY` (lidas por `validate-login-ip`) | edge secret e quem chama a função | chamada do integrador |
| `PROMO_EVENTOS_WEBHOOK_SECRETS`, `PROMO_EVENTOS_CRON_SECRET` | edge secrets **e** o outro sistema que assina | evento entregue nos dois sentidos |
| Chaves da API ERP | tela de chaves (revogar e emitir outra) | integrador com a chave nova |
| `SETTINGS_GUARD_TOKEN` | GitHub (origem e secret) | `settings-guard.yml` |
| Contas de teste E2E (`E2E_*`) | usuário no Supabase Auth; GitHub secrets | job `e2e` |

Atenção com o `db-admin.yml` em `mode: apply`: além do `CRON_SECRET`, ele grava GUCs, a allowlist do CSP
e os papéis e o fator MFA do usuário de E2E. Leia o workflow antes de disparar.

## Depois

Registrar data, segredo (só o nome), motivo e quem fez no PR ou issue do incidente. Se houve vazamento,
revisar `audit_log`, `security_events` e os logs do Supabase no período.
