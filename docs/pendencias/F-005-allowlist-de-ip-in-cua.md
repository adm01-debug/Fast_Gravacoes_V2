---
tipo: pendencia
id: F-005
titulo: Allowlist de IP inócua
prioridade: P1
status: parcial (codigo pronto, aplicacao em producao pendente)
revisado_em: 2026-12-14
fonte: BALANCO-DOCS-2026-10-28.md (secao C)
resolvida_em: 2026-11-21
pr: "https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/238"
merge_commit: ecaa43916cad5775f06bc8d209f49a1aaf639dbe
evidencia: "Deploy Vercel success; gate check-login-lockout validado em producao: com entrada global ativa, chamada sem o IP na lista retornou blocked_by_ip:true e, apos adicionar o IP real a lista, passou (locked:false); sem entradas, fail-open. Tabela ip_allowlist limpa apos validacao."
---

# F-005 - Allowlist de IP inócua

## Situação real em 02/12/2026 (revisão desta pendência)

**O que funciona hoje:** a decisão de bloqueio é tomada **no servidor**, dentro da função
`supabase/functions/check-login-lockout/index.ts` — IP bloqueado na linha 123, lista de IPs
permitidos na linha 178, país na linha 246. Não é verificação de navegador: quem adultera o
front não escapa dela.

**O que ainda falta, e é por isso que esta pendência volta a `parcial`:** nada **obriga** quem
entra a passar por essa função. Ela é chamada pelo aplicativo antes do login; um programa que
chame o endereço de autenticação do Supabase direto (`POST /auth/v1/token`) com e-mail e senha
válidos **recebe a sessão** mesmo de um IP bloqueado, de um IP fora da lista ou de um país
barrado.

Prova, colhida em 02/12/2026 na configuração de autenticação do projeto
`uoujzvpecohinketylud` (`GET /v1/projects/{ref}/config/auth`): **todos** os ganchos de
autenticação do Supabase estão desligados —
`hook_password_verification_attempt_enabled: false`, `hook_before_user_created_enabled: false`,
e o mesmo para os demais. Ou seja: o servidor de autenticação não consulta nenhuma dessas
regras.

**Mitigação que já existe:** se uma sessão for obtida por fora, o aplicativo a derruba na
próxima vez que for aberto com ela — `src/features/auth/components/AuthProvider.tsx:298-330`
reavalia IP e país da sessão restaurada e faz logout local quando o bloqueio se aplica. Isso
protege o uso pelo aplicativo, não o acesso por outro programa.

**O que fecha de verdade:** ligar o gancho `hook_password_verification_attempt` do Supabase
apontando para essa função, para o próprio servidor de autenticação recusar antes de emitir a
sessão. É a **etapa 231** do plano, e muda configuração de autenticação em produção — depende
do dono.

**Divergência com o plano:** a etapa 248 de `docs/qa/04-PLANO.md` diz que estas três proteções
estão "somente no cliente (`AuthProvider.tsx:355`)". Isso está errado: a decisão é no servidor,
numa função de borda. O que é verdade é o contorno descrito acima.


## Impacto no negocio
Lista branca não protege nada

## Causa raiz
ip_allowlist só lida pela function órfã validate-login-ip

## Resolucao
Enforcement no gate real `check-login-lockout` (PR #238, merge ecaa4391):
- Ordem: hard block `blocked_ips` -> rate limit (30/min) -> allowlist -> validacao de email.
- Entrada global (`is_global=true`) restringe todos; entrada com `user_id` restringe so o usuario do e-mail.
- IP fora da lista -> `blocked_by_ip:true` com motivo. 429 do rate limit tratado como bloqueio no AuthProvider (fail-closed).
- Sem entradas aplicaveis -> fail-open (lista desligada), consistente com o design documentado.

## Validacao em producao (2026-11-21)
As chamadas ao gate usam o IP real do cliente (o runtime do Supabase descarta X-Forwarded-For forjado), entao os 3 cenarios abaixo exercitam o enforcement com o mesmo IP de saida (186.207.138.55):

1. Inserida entrada global ativa `10.99.99.99` -> chamada com IP real 186.207.138.55 retornou `{"blocked_by_ip":true,"block_reason":"IP não está na lista de IPs permitidos"}` (IP fora da lista bloqueado).
2. Adicionada entrada global ativa com o IP real 186.207.138.55 -> a mesma chamada retornou `{"locked":false}` (IP na lista passa).
3. Removidas as entradas de teste (tabela com 0 linhas) -> qualquer chamada retorna `{"locked":false}` (fail-open default, lista desligada).

## Ordem
5 de 16 por impacto x custo.

## Resolvido no codigo (2026-12-05)

O gancho de verificacao de senha do Supabase foi implementado e passa a ser o ponto
obrigatorio por onde toda autenticacao por senha atravessa — inclusive quem chama
`POST /auth/v1/token` direto, sem passar pelo aplicativo.

- `supabase/functions/auth-hooks-password-verification/index.ts`: valida a assinatura do
  Supabase (Standard Webhooks: HMAC-SHA256 sobre `id.timestamp.corpo`, janela de 5 min
  contra replay, fail-closed sem segredo) e **delega a decisao ao gate `check-login-lockout`**,
  para nao existir duas copias da regra. Recusa com 403 `{"error":{"http_code":403,...}}`
  quando o gate barra; libera apenas em falha de infraestrutura do proprio gate.
- `supabase/functions/_shared/authHookSignature.ts` (+ 9 testes): verificacao da assinatura.
- `supabase/config.toml`: entrada da function com `verify_jwt = false` e justificativa
  (a protecao e o HMAC, nao o JWT do usuario).

## Estado medido em 14/12/2026 (banco do projeto de volta ao ar)

- **Deploy da function**: feito (`auth-hooks-password-verification` ACTIVE, `verify_jwt = false`).
- **Segredo**: `AUTH_HOOK_SECRET` gravado (`updated_at = 2026-12-14T17:39:41Z`).
- **Ligar o gancho**: **bloqueado pelo plano do Supabase**. `PATCH /v1/projects/{ref}/config/auth`
  com `hook_password_verification_attempt_enabled=true` responde **HTTP 402**
  `entitlement_required` / `feature: "auth.hooks"` — auth hooks sao recurso pago. A
  configuracao nao foi alterada; o gancho segue desligado.

## O que falta para fechar de verdade
1. **Upgrade de plano** do Supabase (feature `auth.hooks`) — depois disso, um unico
   `PATCH /config/auth` liga o gancho; nenhum codigo novo.
2. Verificacao final: `POST /auth/v1/token` de um IP bloqueado tem de responder 403.

Detalhe completo e resposta crua do 402 em `F-004-bloqueio-de-ip-in-cuo.md`.
