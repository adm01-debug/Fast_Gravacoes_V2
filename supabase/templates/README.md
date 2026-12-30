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
| `redefinicao.html` | Change email address (notificação) | `assunto-redefinicao.txt` |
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

Aplicar pelo painel é o único caminho: o `supabase/config.toml` só descreve o
ambiente local, e um `template` de e-mail não tem equivalente em migration SQL.

## Por que não há `config.toml` para isso

O bloco `[auth.email.template.*]` do `config.toml` só vale para a instância
local do `supabase start`. Ele não afeta o projeto hospedado, então declarar o
caminho lá daria a falsa impressão de que a troca já subiu em produção. O teste
guarda a consistência dos arquivos; a aplicação no projeto é passo de operação.