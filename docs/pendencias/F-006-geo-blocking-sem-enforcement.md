---
tipo: pendencia
id: F-006
titulo: Geo-blocking sem enforcement
prioridade: P1
status: parcial (codigo pronto, aplicacao em producao pendente)
revisado_em: 2026-12-14
fonte: BALANCO-DOCS-2026-10-28.md (secao C)
resolvida_em: 2026-11-21
pr: adm01-debug/Fast_Gravacoes_V2#240
---

# F-006 - Geo-blocking sem enforcement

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
Restrição geográfica não aplicada no login — agora aplicada.

## Causa raiz
`geo_blocking_*` só lida/escrita no painel admin; o gate `check-login-lockout` não avaliava as regras em runtime.

## Correção (PR #240, mergeada 2026-11-21, squash `3c05e4ee`)
- `supabase/functions/check-login-lockout/index.ts` — bloco F-006 (~linhas 245-310, só `action=check`): lê `geo_blocking_settings` (is_enabled, mode blocklist|allowlist, block_unknown_countries, log_blocked_attempts), resolve país via ipwho.is (fallback ipapi.co, teto 8s/5s por provider), avalia regra em `geo_blocking_rules` (sem regra = bloqueado; is_blocked=true = bloqueado), grava `geo_blocking_logs` quando log_blocked_attempts, retorna `geo_blocked:true`.
- UI admin `GeoBlockingSettings.tsx` — usa mode blocklist/allowlist (o CHECK constraint não aceita `whitelist`).

## Validação em produção (2026-11-21 16:26 UTC, edge v114)
1. `blocked_ips` com IPv4 real de saída (`186.207.138.55`) → `{"blocked_by_ip":true,"block_reason":"..."}` — F-004 confirmado.
2. Regra BR `is_blocked:true` + settings allowlist → `{"geo_blocked":true,"country_code":"BR","block_reason":"Acesso bloqueado para BR"}` — F-006 confirmado.
3. `geo_blocking_logs` registrou `{ip_address:"186.207.138.55", country_code:"BR", action:"blocked"}`.
4. Observação: o gateway Supabase ignora/sobrescreve `x-forwarded-for` do cliente (anti-spoofing); testes com IP spoofado via header são inválidos — o gate lê o IP real do caller. IPs de teste spoofados (`5.45.207.55`, IPv6 real) retornaram `locked:false` por essa razão, não por bug.

## Criterio de aceite
Comportamento verificado em produção, sem regressão. CI 100% verde (22 checks), deploy Vercel READY (`fast-gravacoes-v2.vercel.app` HTTP 200).

## Ordem
6 de 16 por impacto x custo.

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
