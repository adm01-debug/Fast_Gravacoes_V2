# LGPD — inventário de dados pessoais e procedimentos

Sistema MES interno da FAST GRAVAÇÕES. Controladora: a própria empresa.
Dados pessoais são quase todos de **funcionários** (operadores/coordenadores)
— base legal predominante: execução de contrato de trabalho + legítimo
interesse (segurança e auditoria).

## Inventário

| Onde | Dado pessoal | Finalidade | Retenção |
|---|---|---|---|
| `profiles` | nome, cargo/role, avatar, telefone (`profiles.phone`, coletado no cadastro de operador) | identificação e contato operacional | vínculo empregatício + arquivamento |
| `auth.users` | e-mail, hash de senha, fatores MFA | autenticação | vínculo + segurança |
| `login_audit` / `security_events` | IP, user-agent, horários, **e-mail** (`user_email`) | segurança, detecção de acesso indevido | **`login_audit`: 90 dias · `security_events`: 180 dias** — apagados pela rotina `purge-old-logs-daily`, que roda todo dia às 03:15 UTC (conferido em produção em 02/12/2026). A função `cleanup-security-logs`, que este documento citava com 30 dias, **não tem agendamento nenhum**: dos 10 agendamentos do banco, nenhum a chama. Ver RETENCAO-DE-LOGS.md |
| `blocked_ips` | IP bloqueado | proteção anti-brute-force | até expirar/unblock |
| `audit_log` | quem fez o quê e quando | trilha de auditoria | 12 meses sugerido (ver RETENCAO-DE-LOGS.md) |
| `production_lots`, `jobs`, `tpm_*` | operador responsável (id/nome) | rastreabilidade de produção | permanente (dado de negócio) |
| `push_subscriptions` / tokens | endpoint de push do dispositivo + chaves | notificações operacionais | até **desinscrição explícita** do dispositivo (logout comum NÃO remove a subscription — revogar também no painel em desligamento) |
| `production_photos` (jobs) | fotos de produção — pode conter pessoas | evidência de qualidade | seguir `jobs` |

Não há coleta de dados de clientes finais nem marketing. Processadores de
infraestrutura que recebem dados pessoais: Vercel (frontend), Supabase
(banco/auth — projeto `uoujzvpecohinketylud`), **Resend** (quando o envio de
e-mail está configurado: recebe destinatário, assunto e corpo dos relatórios)
e **Sentry** (telemetria/erros, quando `VITE_SENTRY_DSN` está configurado).

## Direitos do titular — como atender

- **Acesso/confirmação**: Configurações → Usuários → botão "Exportar dados do
  titular" (só admin, exige MFA/AAL2). Chama `export_user_data` (migration
  `20261209172000_n60_exportar_dados_do_titular.sql`) e baixa um JSON só com a
  pessoa: perfil, papéis, auditoria de negócio (`audit_log.actor_id`), tentativas
  de login e eventos de segurança. ATENÇÃO: o export JSON de Settings → Backup NÃO
  serve para titular — ele exporta a base inteira.
- **Correção**: edição normal em Configurações → Usuários.
- **Eliminação**: Configurações → Usuários. "Desativar acesso" (`deactivate_user`,
  #165) corta todos os vínculos (`user_roles.is_active = false`; sem papel ativo
  nenhuma policy libera nada). "Anonimizar dados pessoais" (`anonymize_user`,
  A.17.42, só admin + MFA, confirmação escrita) troca nome/telefone/foto de
  `profiles` por marcador neutro e também corta o acesso. A conta em `auth.users` (e-mail de login) também é neutralizada: a edge
  function `delete-user-account` (service role no servidor, A.17.42/LGPD.3)
  chama `anonymize_user` com o JWT do gestor e depois troca o e-mail de login
  por `anonimizado+<id>@anonimizado.lgpd.invalid`, substitui `user_metadata`
  por marcador neutro e bane a conta por 100 anos. A linha de Auth NÃO é
  apagada porque `jobs`/`production_lots`/`audit_log` referenciam o id com
  `ON DELETE CASCADE` — apagar levaria o histórico de produção junto (art. 16).
  Com e-mail neutro + banimento o titular não entra mais e não é identificado. `update-operator`
  NÃO revoga acesso, só edita nome/telefone.
  NÃO apagar `jobs`/`production_lots` — rastreabilidade de produto é
  obrigação legal e sobreleva a eliminação (art. 16, LGPD).
- **Portabilidade**: usar o mesmo export escopado por usuário (acima) — o JSON de Settings é backup operacional, não portabilidade.

## Incidente de segurança

Em suspeita de vazamento: 1) `security_events` + `login_audit` para
escopo; 2) revogar sessões (`auth.admin.signOut` global ou por usuário);
3) rotacionar `SERVICE_ROLE_KEY` e segredos afetados; 4) avaliar
comunicação à ANPD (art. 48) se houver risco aos titulares.

## Contato / encarregado

Responsável interno pela privacidade: **[PREENCHER — nome + e-mail]**.
Atualizar também a política de privacidade exibida aos usuários, se houver.
