---
tipo: pendencia
id: F-004
titulo: Bloqueio de IP inócuo
prioridade: P1
status: bloqueado por plano do supabase (codigo deployado, gancho nao ativavel sem upgrade)
revisado_em: 2026-12-14
fonte: BALANCO-DOCS-2026-10-28.md (secao C)
---

# F-004 - Bloqueio de IP inócuo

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
Controle de segurança falso — IPs bloqueados continuavam acessando

## Causa raiz
blocked_ips só lido pela function órfã rate-limit-check; login usa check-login-lockout

## Onde
supabase/functions/check-login-lockout/index.ts (gate pre-login, action check)

## Resolucao (PR #236 - merged 46e22198)
- check-login-lockout agora consulta blocked_ips no topo do serve, ANTES do
  checkRateLimit (ip permanente ou expires_at futuro -> { blocked_by_ip: true }).
- AuthProvider.abort signIn com LockoutError quando blocked_by_ip.
- AuthPage mostra toast dedicado "Acesso Bloqueado / rede/IP bloqueada" para IP
  bloqueado (diferente do lockout por tentativas).

## Verificacao (producao, pos-deploy)
- IP real de saida inserido como bloqueio permanente em blocked_ips:
  POST /functions/v1/check-login-lockout -> {"blocked_by_ip":true,"block_reason":"teste F-004 validacao"}
- Apos remover o IP de teste: {"locked":false} (fluxo normal preservado).
- CI verde no SHA 7873f2f5 (Quality Gate + Lint + E2E + Edge Deno); deploy.yml success.

## Criterio de aceite
Comportamento verificado em producao, sem regressao.

## Ordem
4 de 16 por impacto x custo.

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

- **Deploy da function**: feito. `auth-hooks-password-verification` esta ACTIVE e o
  `verify_jwt = false` do `supabase/config.toml` foi respeitado.
- **Segredo**: `AUTH_HOOK_SECRET` gravado em `POST /v1/projects/{ref}/secrets`
  (`GET /secrets` confirma `updated_at = 2026-12-14T17:39:41Z`).
- **Ligar o gancho**: **bloqueado pelo plano do Supabase**, nao por codigo nem por
  configuracao esquecida. `PATCH /v1/projects/{ref}/config/auth` com
  `hook_password_verification_attempt_enabled=true` responde **HTTP 402**:

  ```
  {"message":"The following auth hooks cannot be configured for this organization:
   HOOK_PASSWORD_VERIFICATION_ATTEMPT",
   "error":{"code":"entitlement_required","feature":"auth.hooks",
            "upgrade_url":"https://supabase.com/dashboard/org/xrrhvlfxuodojrxnebjr/billing"}}
  ```

  Ou seja: auth hooks sao recurso pago do Supabase. A configuracao **nao** foi alterada
  (o gancho segue desligado); o segredo gravado e inofensivo, so seria lido se o gancho
  existisse.

## O que falta para fechar de verdade

1. **Upgrade de plano** do Supabase para a organizacao `xrrhvlfxuodojrxnebjr`
   (feature `auth.hooks`). Depois disso, um unico `PATCH /config/auth` liga o gancho —
   nada de codigo novo.
2. Verificacao final: `POST /auth/v1/token` a partir de um IP bloqueado tem de responder 403.

Ate la, a protecao efetiva e a descrita acima: decisao no servidor para quem usa o
aplicativo + `AuthProvider` derrubando sessao obtida por fora.
