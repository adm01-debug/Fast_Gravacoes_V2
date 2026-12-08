# Ecossistema Promo Brindes — papel de cada sistema e os handoffs entre eles

> Levantado em 06/12/2026 lendo o **código e os docs de cada repositório** (não de memória).
> Toda afirmação abaixo tem a evidência arquivo:linha do repositório citado. Onde não há
> evidência, está escrito **NÃO VERIFICADO** e o motivo.
>
> Este documento existe porque o Fast_Gravacoes_V2 é **um** dos sistemas do ecossistema e
> várias decisões dele (o que é cadastro próprio, o que é espelho, o que entra por webhook)
> só fazem sentido olhando o desenho inteiro.

## 1. A cadeia comercial (o desenho que o dono descreveu)

```
                          ┌─────────────────────────────────┐
                          │  PROMO GIFTS V4                 │
                          │  catálogo + orçamento/proposta   │  1. orçamento gerado
                          └───────────────┬─────────────────┘
                                          │ quote.sent (HMAC)
                                          ▼
                          ┌─────────────────────────────────┐
                          │  PROMO CHAMPIONS V2.1           │  2. o orçamento vira
                          │  CRM do vendedor + aprovação     │     oportunidade e,
                          └───┬───────────┬─────────────┬───┘     aprovado, PEDIDO
                              │           │             │
     aprovação feita          │           │             │  order aprovado
     (design.created/updated) │           │             │
                              ▼           ▼             ▼
        ┌────────────────┐  ┌──────────────┐  ┌──────────────┐
        │ PROMO FINANCE  │  │ PROMO SUPPLY │  │ PROMO DESIGN │
        │ V2             │  │ V2           │  │ V2           │
        │ crédito 1ª     │  │ compra de    │  │ ordem de     │
        │ venda          │  │ material     │  │ serviço      │
        └────────┬───────┘  └──────────────┘  └──────┬───────┘
                 │ receive-credit-decision            │ os.closed / os.completed
                 │ (volta p/ Champions)               ▼  (HMAC + x-api-key)
                 │                    ┌──────────────────────────────┐
                 └───────────────────▶│ FAST GRAVACOES V2            │  3. personaliza e
                                      │ produção/gravação + logística │     entrega
                                      └──────────────────────────────┘
```

Resumo em uma frase, do lado de cada sistema:

| Sistema | Papel no ecossistema | Dono de qual dado (fonte da verdade) |
|---|---|---|
| **Promo Gifts V4** | Catálogo de produtos e editor de **orçamento/proposta**; botão "enviar ao Champions" | **Produtos, SKUs e técnicas de personalização** |
| **Promo Champions V2.1** | **CRM do vendedor**: o orçamento recebido vira oportunidade; aprovação vira **pedido** | Pipeline comercial, cliente negociado, pedido |
| **Promo Finance V2** | **Financeiro**: análise de **crédito da 1ª venda**; devolve decisão ao Champions | Crédito, títulos, contas a pagar/receber |
| **Promo Supply V2** | **Compras**: pedido aprovado vira solicitação de compra de material | Fornecedor de compra, cotação, pedido de compra |
| **Promo Design V2** | **Criação/arte**: abre a **ordem de serviço (OS)** e fecha o design (mockup) | Design, mockup, OS, técnica aplicada |
| **Fast Gravacoes V2** | **Produção**: recebe a OS fechada como *job*, personaliza, embala, expede | Execução de produção, máquina, qualidade, expedição |
| **Singu V2** | Cadastro mestre de **empresas e contatos** (cliente/fornecedor/transportadora) | Empresas, contatos, papéis (cliente/fornecedor/transportadora) |
| **Departamento Pessoal V3** | **Colaboradores da Promo Brindes** e cargos | Colaborador, cargo, departamento |

O Fast Gravacoes **não é** dono de cliente, fornecedor, transportadora, produto nem
colaborador — ele espelha essas quatro origens (§4 do laudo
`docs/estado/AUDITORIA-PLANEJADO-X-IMPLEMENTADO-2026-12-05.md`, seção 13).

## 2. Handoff por handoff, com a evidência

### 2.1 Promo Gifts V4 → Promo Champions V2.1 (orçamento)

| Item | Valor | Evidência |
|---|---|---|
| Evento | `quote.sent` (e afins) | `Promo_Gifts_V4/docs/promo-champions/README.md` §Contratos |
| Transporte | `POST /functions/v1/receive-quote-sync` | `Promo_Gifts_V4/supabase/functions/quote-sync-promo-champions/index.ts:15-16` |
| Autenticação | HMAC-SHA256 hex do corpo cru em `x-webhook-signature` | `quote-sync-promo-champions/index.ts:61` (`PROMO_CHAMPIONS_WEBHOOK_SECRET`) |
| Envelope | `{ event, correlation_key, payload }` | `docs/promo-champions/README.md` |
| Dedupe | `correlation_key` = `quote:<uuid>:sent:<updated_at>` | idem |
| No Champions | upsert em `public.quotes` por `external_quote_id` | `Promo_Champions_V2.1/supabase/functions/receive-quote-sync/index.ts:7,258-276` |
| Espelho bruto | `quotes_inbound` + `webhook_inbound_log` | `Promo_Gifts_V4/docs/promo-champions/README.md` §2 |
| Gatilho na UI | botão de envio na tela do orçamento | `Promo_Gifts_V4/src/pages/quotes/quote-view/QuotePromoChampionsSync.ts:45` |

**Achado bloqueante — ref do Champions desatualizado no código do Gifts.** A URL do
destino está **fixa** com o ref antigo `rapjswienfhkobhlamxb`
(`quote-sync-promo-champions/index.ts:16`). O projeto vigente do Champions é
`usyxfpqlsspldubptrdl` (citado em `Promo_Finance_V2/supabase/functions/credito-analise/index.ts:33`
e em `Promo_Design_V2/docs/pendencias/PND-10-webhooks-erp.md:183,261`). O próprio laudo do
Gifts registra a dúvida: `Promo_Gifts_V4/docs/prod-readiness.md:950` marca essa integração
como **BLOQUEADO** justamente por causa do ref. Efeito prático: **todo orçamento enviado
pelo Gifts pode estar indo para um projeto morto** — a primeira perna da cadeia. A URL
também não vem do Vault (`resolveCredential` só é usado para o segredo, linha 61), então
trocar de projeto exige deploy.

### 2.2 Promo Champions V2.1 → Promo Supply V2 (pedido aprovado)

| Item | Valor | Evidência |
|---|---|---|
| Gatilho | pedido nasce de orçamento **aprovado**; cada item → linha em `supply_outbox` | `Promo_Champions_V2.1/supabase/functions/supply-dispatch/index.ts:1-9` |
| Transporte | `POST /functions/v1/receive-os-sync` | `supply-dispatch/index.ts:26-27` (default) `:87` (env `PROMO_SUPPLY_WEBHOOK_URL`) |
| Autenticação | HMAC-SHA256 hex, `PROMO_SUPPLY_WEBHOOK_SECRET` | `supply-dispatch/index.ts:80` |
| Idempotência | `correlation_key` + `external_ref` (índice único parcial) | `Promo_Supply_V2/supabase/functions/receive-os-sync/index.ts:11-16` |
| Receptor | `receive-os-sync`, `verify_jwt=false`, fail-closed 503 sem segredo | idem |
| Projeto de destino | `lmypcdfsrgfftzhxawao` | `Promo_Supply_V2/docs/prod-readiness.md:4` |

### 2.3 Promo Champions V2.1 → Promo Finance V2 (crédito da 1ª venda)

| Item | Valor | Evidência |
|---|---|---|
| Gatilho | 1º pedido do cliente nasce `aguardando_credito` → linha em `credit_outbox` | `Promo_Champions_V2.1/supabase/functions/credit-dispatch/index.ts:1-9` |
| Transporte | `POST /functions/v1/credito-solicitacao` | `credit-dispatch/index.ts:92` (`PROMO_FINANCE_CREDITO_WEBHOOK_URL`, com default) |
| Autenticação | HMAC-SHA256, `PROMO_FINANCE_CREDITO_WEBHOOK_SECRET` | `credit-dispatch/index.ts:85` |
| Volta | Finance → Champions: `receive-credit-decision` | `Promo_Finance_V2/supabase/functions/credito-analise/index.ts:7,33` |
| Observação | o envelope é o mesmo do `supply-dispatch` (o Finance reusa o contrato) | `credit-dispatch/index.ts:24-29` |

### 2.4 Promo Champions V2.1 ↔ Promo Design V2 (arte/mockup)

| Item | Valor | Evidência |
|---|---|---|
| Design → Champions | `design.created` / `design.updated` → `receive-design-sync` | `Promo_Design_V2/docs/pendencias/PND-10-webhooks-erp.md:18` |
| Payload | `design_id`, `name`, `product_name`, `product_sku`, `thumbnail_url`, `seller_email` | `Promo_Design_V2/supabase/functions/integration-dispatcher/adapters/champions.ts:34-46` |
| Assinatura | `x-webhook-signature: sha256=<hex>` | idem `:59` (envelope PromoGifts) |
| No Champions | `designs_inbound`, RLS SELECT admin/manager/vendedor, tela `/admin/design-inbound` | `PND-10-webhooks-erp.md` §Destinos |
| Contrato cruzado | o body real do adapter é testado contra o schema do receptor | `Promo_Champions_V2.1/supabase/functions/receive-design-sync/contract_test.ts:6` |

**Lacuna de desenho registrada:** o Champions **recebe** design, mas nenhum código dele
**pede** o design. A busca por `os-dispatch`/`design-dispatch` nas edges do Champions
(`supabase/functions/`) não retorna nada. Ou seja, o passo "pedido aprovado → abre OS no
Design" **não existe em nenhum dos dois lados** — o Design hoje só enfileira
`design.created` quando alguém cria o mockup por lá. **NÃO VERIFICADO** se isso é
intencional (o vendedor abre a OS à mão) ou se é trabalho de agente que ficou pela metade.

### 2.5 Promo Design V2 → Fast Gravacoes V2 (OS fechada = job de produção)

| Item | Valor | Evidência |
|---|---|---|
| Gatilho | status da OS `pronta` → `os.closed`; `entregue` → `os.completed` | `PND-10-webhooks-erp.md` §Triggers (migrations `20261125120000`, `20261124111500`) |
| Transporte | `POST /functions/v1/erp-api/jobs` | `Promo_Design_V2/supabase/functions/integration-dispatcher/adapters/fast_gravacoes.ts:3-31` |
| Autenticação | `x-api-key` (`erp_api_keys.key_hash`) **e** `Authorization: Bearer <anon do FG>` | idem `:14-21`; `PND-10-webhooks-erp.md` §Gateway |
| Idempotência | `external_ref` = `entity_id` da OS, índice único parcial no FG | `Fast_Gravacoes_V2/supabase/migrations/20261125130000_jobs_external_ref.sql`; `erp-api/index.ts:220,232-269` |
| Técnica | `fg_technique_id` normalizado por `integration_technique_map` + `integration_norm_technique()` no Design; `techniques.id` é TEXT no FG | `adapters/fast_gravacoes.ts:8-26`; `Fast_Gravacoes_V2/supabase/migrations/20261124111000_add_techniques_personalizacao.sql:18` |
| Sem técnica mapeada | `skipped` com motivo (não queima tentativa) | `adapters/fast_gravacoes.ts:36-44` |
| Projeto de destino | `uoujzvpecohinketylud` | `PND-10-webhooks-erp.md:263` |

**O Fast Gravacoes já recebe OS.** `erp-api` `case 'jobs'` existe, grava `external_ref`,
é idempotente por ele e responde 400 (não 500) em dado inválido. O que o **Design** emite
para o FG é a OS *fechada* — ou seja, neste sistema o job nasce no status de fila de
produção, sem passar por orçamento.

### 2.6 Promo Supply V2 ← também do Design

O `receive-os-sync` do Supply aceita **duas origens**: o `supply-dispatch` do Champions
(pedido aprovado) e o `integration-dispatcher` do Design (fechamento de OS), com um segredo
por origem (`PROMO_CHAMPIONS_WEBHOOK_SECRET` / `PROMO_DESIGN_WEBHOOK_SECRET`). Evidência:
`Promo_Supply_V2/supabase/functions/receive-os-sync/index.ts:1-10`. Isso corrige a leitura
antiga do PND-10 ("o Supply não recebe nada do Design") — o código atual aceita os dois.

## 3. Quem manda em qual cadastro (regra de sincronização)

O dono definiu a fonte da verdade por tema. O Fast Gravacoes **espelha**, não cadastra:

| Tema | Fonte da verdade | Como o FG lê |
|---|---|---|
| Produto e como pode ser personalizado | **Promo Gifts V4** (`doufsxqlfjyuvxuezpln`) | `cadastros_espelho` origem `promo_produtos` |
| Empresas (cliente/fornecedor/transportadora) e contatos | **Singu V2** (`pgxfvjmuubtbowutlide`, `companies`/`contacts`) | origens `singu_empresas` / `singu_contatos` |
| Colaboradores da Promo Brindes e cargos | **Departamento Pessoal V3** | origem `dp_colaboradores` |
| Papel de acesso aqui, ativa/inativa da transportadora, qual transportadora atende qual envio | **Fast Gravacoes V2 (próprio)** | `user_roles`, `shipping_providers.is_active`, vínculo no envio |

Mecânica: `supabase/migrations/20261207190000_g20_cadastros_espelho.sql` (tabelas, RPC de
leitura, RPC de gravação) + `20261207200000_g21_transportadora_ligada_ao_singu.sql` (trigger
que puxa o nome da transportadora do espelho) + `POST /erp-api/cadastros/snapshot`.

## 4. O que isso muda nas decisões deste repositório

1. **Não criar cadastro de produto/cliente/fornecedor no Fast Gravacoes.** Qualquer tela que
   precisasse de "novo produto" é espelho + link para a origem.
2. **Nenhum orçamento nasce no Fast Gravacoes.** O job entra por `erp-api POST /jobs` vindo do
   Design, ou é criado internamente pela produção. Criar um módulo de orçamento aqui seria a
   segunda verdade que o dono quer evitar.
3. **A transportadora** usada na expedição é escolhida do espelho do Singu (papel
   `transportadora`); o FG só guarda a nota operacional de contato e o vínculo com o envio.
4. **O colaborador** que aparece em operadores, turnos e gamificação vem do espelho do DP V3;
   o FG guarda só papel de acesso e vínculo temporário com máquina/turno.

## 5. Pontas soltas encontradas ao mapear (não corrigidas aqui)

| # | Achado | Onde | Impacto |
|---|---|---|---|
| E1 | URL do Champions **fixa** no ref antigo `rapjswienfhkobhlamxb` | `Promo_Gifts_V4/supabase/functions/quote-sync-promo-champions/index.ts:16` | Primeira perna da cadeia pode estar morta (orçamento não chega ao CRM) |
| E2 | Ref do Champions divergente entre repositórios (`rapjswienfhkobhlamxb` no Gifts × `usyxfpqlsspldubptrdl` no Finance/Design) | idem + `credito-analise/index.ts:33` + `PND-10:183` | Duas verdades sobre o mesmo sistema |
| E3 | Nenhum "pedido aprovado → abre OS no Design" | busca em `Promo_Champions_V2.1/supabase/functions` e em `Promo_Design_V2/supabase/functions` | Passo 2.4 da cadeia só existe no sentido Design → Champions |
| E4 | `supply_outbox`/`credit_outbox` acumulam quando o cron 125/126 está bloqueado | `Promo_Champions_V2.1/docs/auditoria/auditoria-consolidada-2026-12-05/por-modulo.md:2775,2777` (N085, N072) | Pedido aprovado não chega ao Supply; crédito não chega ao Finance |
| E5 | `quote-sync` do Gifts em `webhook_dispatcher_log` com 200 em 04/09/2026, mas `dispatcher-log-sync` inativo | `Promo_Gifts_V4/docs/pendencias/_p1-revalidado-2026-12-02.md:1833` | Não há mais como medir se a entrega continua funcionando |

Nada disto foi alterado: são outros repositórios e cada um exige a sua própria branch/PR
(regra 2 das `REGRAS-DOS-AGENTES.md`). Estão registrados aqui para não se perderem.