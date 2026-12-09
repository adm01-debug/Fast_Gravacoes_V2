# Templates de e-mail de autenticação

Os e-mails de autenticação do projeto são disparados pelo **Supabase Auth**, não
pela aplicação. Por isso o conteúdo deles não pode ficar em `src/`: o texto, o
assunto e o HTML vivem na configuração do projeto e precisam ser aplicados pelo
painel (Authentication > Emails) ou pela Management API.

Estes arquivos são a **fonte versionada** desse conteúdo — é o que entra na
revisão, e é contra eles que o teste `src/test/emailTemplates.test.ts` verifica
que nada foi esquecido.

## Arquivos

| Arquivo | Evento do Supabase | Assunto sugerido |
| --- | --- | --- |
| `confirmacao.html` | Confirm signup | `assunto-confirmacao.txt` |
| `convite.html` | Invite user | `assunto-convite.txt` |
| `recuperacao.html` | Reset password | `assunto-recuperacao.txt` |
| `redefinicao.html` | Password changed (notificação) | `assunto-redefinicao.txt` |
| `troca-email.html` | Confirm email change | `assunto-troca-email.txt` |

Variáveis usadas: `{{ .ConfirmationURL }}` (todos) e `{{ .NewEmail }}` (troca de
e-mail). A documentação do Supabase também expõe `{{ .SiteURL }}`, `{{ .Token }}`
e `{{ .Email }}` caso o texto precise delas.

## Como aplicar

1. Painel do projeto `uoujzvpecohinketylud` > **Authentication** > **Emails**.
2. Para cada evento da tabela, apague o conteúdo padrão em inglês, cole o
   **assunto** de `assunto-<evento>.txt` e o **corpo HTML** do arquivo
   correspondente.
3. Salve. O remetente (SMTP) é configurado separadamente — é a etapa 013
   (`RESEND_API_KEY`) e a etapa 127 (remetente do domínio da empresa); enquanto
   isso não acontecer o Supabase envia com o remetente padrão dele, mas o texto
   já sai em português e identificado.

Aplicar pelo painel ou pela Management API é o único caminho: o
`supabase/config.toml` só descreve o ambiente local, e um `template` de e-mail
não tem equivalente em migration SQL.

### Pré-requisito verificado

O projeto está no plano free e sem SMTP próprio (`smtp_host` nulo). Nesse estado
a Management API recusa qualquer alteração de assunto ou corpo com **HTTP 400
`entitlement_required`** — `"Email template modification is not available for
free tier projects using the default email provider"`. Os arquivos deste
diretório ficam prontos, mas só podem ser aplicados depois da etapa 013
(`RESEND_API_KEY`, SMTP customizado) ou de um upgrade de plano.

### Mapeamento na Management API

`PATCH /v1/projects/<ref>/config/auth` recebe um par assunto + conteúdo por
evento. O `ref` do projeto Fast é `uoujzvpecohinketylud`:

| Arquivo | Campo do assunto | Campo do conteúdo |
| --- | --- | --- |
| `confirmacao.html` | `mailer_subjects_confirmation` | `mailer_templates_confirmation_content` |
| `convite.html` | `mailer_subjects_invite` | `mailer_templates_invite_content` |
| `recuperacao.html` | `mailer_subjects_recovery` | `mailer_templates_recovery_content` |
| `redefinicao.html` | `mailer_subjects_password_changed_notification` | `mailer_templates_password_changed_notification_content` |
| `troca-email.html` | `mailer_subjects_email_change` | `mailer_templates_email_change_content` |

A notificação de senha alterada também precisa de
`mailer_notifications_password_changed_enabled = true`: com isso em `false` o
Supabase não dispara o evento, e o template fica sem uso.

## Por que não há `config.toml` para isso

O bloco `[auth.email.template.*]` do `config.toml` só vale para a instância
local do `supabase start`. Ele não afeta o projeto hospedado, então declarar o
caminho lá daria a falsa impressão de que a troca já subiu em produção. O teste
guarda a consistência dos arquivos; a aplicação no projeto é passo de operação.