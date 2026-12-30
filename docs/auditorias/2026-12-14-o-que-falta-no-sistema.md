# O que falta no sistema — Fast Gravações V2 (14/12)

**Base auditada:** `main` em `6d3e73e5` (durante a auditoria a `main` avançou para `1a489cd4`).
**Medição:** 2026-12-14, 00:30–03:10 UTC. **Lista completa:** [`2026-12-14-itens.csv`](./2026-12-14-itens.csv).

**177 itens abertos. 9 dependem de decisão, credencial ou aprovação sua.**

Este número é pequeno de propósito: só entra aqui o que foi **medido nesta sessão com evidência**
(`arquivo:linha`, comando + saída, ou resposta de API). Nada foi estimado, projetado ou herdado de
relatório antigo sem reconferência no código de hoje. O que não pôde ser conferido está na seção
[Não verificado](#não-verificado), não inflando a conta.

---

## Por tipo

| Situação | Itens |
|---|---|
| Existe, mas falta ligar de ponta a ponta | 83 |
| Não verificável daqui | 78 |
| Parado ou bloqueado | 6 |
| Iniciado e abandonado | 5 |
| Implementado com falha | 3 |
| Regressão: quebrou nas últimas horas | 1 |
| Regra de negócio indefinida (decisão sua) | 1 |

## Por área

| Área | Itens |
|---|---|
| Módulos sem uso | 88 |
| Design System | 75 |
| Qualidade (lint, testes, tipos) | 4 |
| Segurança e acesso | 3 |
| Infra e deploy | 2 |
| Edge Functions | 2 |
| Produção e TPM | 2 |
| Dados e banco | 1 |

---

## O que mais pesa no negócio

### 1. Deploy de produção travado agora — depende de você

Desde cerca de **14/12 01:07 UTC**, **todo** deploy do projeto sai `BLOCKED` na Vercel: previews de
todas as branches, de todos os agentes, **e também a produção**.

- O deploy de produção do merge da #752 (`main` @ `6be4270e`) é o `dpl_3mUzu4or9xtT6iLuUNNh4tYsjxkm`
  e está `state: BLOCKED`.
- O último deploy de produção `READY` é o `dpl_7oDRWdDCTfQP4W7aEEFwZDKrjc38`, de `acafe1cc`, às 00:52 UTC.
- O projeto responde `"live": false` em `get_project`.

**O site não caiu**: `fast-gravacoes-v2-git-main-promo-brindes-2027.vercel.app` devolve HTTP 200 —
mas servindo o bundle `index-DYAzPWKY.js`, que é o de `acafe1cc`. Ou seja: **tudo que for mergeado
agora fica só no GitHub e não chega ao usuário final.**

Mexer nisso é infra e custo, então é decisão sua. A causa exata (limite de gasto, pausa manual ou
proteção de deploy) a API de equipe não expõe — ver [Não verificado](#não-verificado).

### 2. PR pequena não consegue mergear: a esteira de branches

A `main` tem `strict` ligado (branch precisa estar em dia para mergear) e vários agentes mergeando em
paralelo. O CI completo leva ~25 min. Resultado medido: a PR #753 voltou para `mergeable_state: behind`
**quatro vezes** — cada vez que o CI terminava, a `main` já tinha andado. Entre `acafe1cc` e `1a489cd4`
foram 4 merges em ~2 horas.

Efeito no negócio: trabalho pronto e aprovado fica parado no portão, não por qualidade, mas por
disputa de fila. Ou se abre uma janela sem merges concorrentes, ou se afrouxa o `strict`. As duas
saídas são decisão sua (a segunda mexe em branch protection, item 8 do Fluxo Git).

### 3. A ponte com o ERP pode apagar dado e ninguém no sistema a chama

`supabase/functions/external-db-bridge` aceita `select`, `insert`, `update`, `delete`, `upsert` e `rpc`
sobre **13 tabelas** com credencial de serviço — isto é, **ignorando o RLS**. `policy.ts:61` registra que
"o chamador é o ERP". Nenhuma tela do sistema a invoca.

Não é código morto: a trilha de uso dela já aparece no painel admin (`useMonitoringData.ts:50,64`) e a
política já é testada (`src/test/externalDbBridgePolicy.test.ts:24`). Mas é uma porta aberta com poder
de exclusão cujo uso ninguém acompanha pela UI. Ou ganha tela de administração, ou é desligada —
decisão sua, porque é arquitetura e risco.

### 4. Três proteções de acesso prontas e desligadas em produção

`F-004` (bloqueio de IP), `F-005` (allowlist de IP) e `F-006` (geo-blocking) estão todas com
`status: parcial (codigo pronto, aplicacao em producao pendente)` e prioridade **P1**. O código existe;
o que falta é aplicar em produção. São três travas de segurança que hoje não travam nada.

### 5. Uma regressão nova, de hoje

`src/hooks/usePagination.ts` **estava em uso** em `acafe1cc` (`src/pages/PendingQueue.tsx:43`) e deixou
de ter qualquer consumidor de produção na `main` `6d3e73e5`, após o merge da paginação da fila, que o
substituiu por `usePaginatedJobs`. Não quebra nada hoje, mas é código vivo virando morto sem registro —
exatamente o padrão que esta auditoria existe para pegar.

---

## Inventário detalhado

### Módulos de `src/` sem uso (88 itens)

Medição com scan de alcançabilidade estrita a partir de `src/main.tsx`, resolvendo alias `@/`, barrels,
`import()`/lazy e import só por efeito colateral. **Re-export em `index.ts` não conta como uso.**

```
node scan-orfaos.mjs
```

| Métrica | Valor |
|---|---|
| Arquivos em `src/` | 1568 |
| De produção (fora de teste/story) | 1075 |
| Alcançáveis, regra permissiva (barrel conta) | 1071 |
| Alcançáveis, regra estrita (barrel não conta) | 989 |
| **Órfãos** | **6** |
| Alcançados **só** via re-export de barrel | 82 |
| Alcançados **só** pela vitrine do Design System | 75 |

Confirmação independente: `npx -y madge@8 --orphans src` → exit 0, 1581 arquivos, **concorda**.
(`npx knip@5` não roda neste container: exit 2, `Cannot find module '@eslint/js'` — registry inacessível.)

**Os 6 órfãos:**

| Arquivo | Situação | Evidência |
|---|---|---|
| `src/hooks/useMediaQuery.ts` | Duplicata | só `useMediaQuery.test.tsx` importa; o vivo é `use-mobile.tsx` |
| `src/hooks/usePagination.ts` | **Regressão** | era usado em `PendingQueue.tsx:43` até `acafe1cc` |
| `src/test/assertNonNull.ts` | Intencional | utilitário de teste, 4 consumidores de teste |
| `src/test/realtimeMock.ts` | Intencional | mock, 6 consumidores de teste |
| `src/test/deno-modules.d.ts` | Intencional | declaração de tipos, sem import por natureza |
| `src/types/recharts-lib.d.ts` | Intencional | declaração de tipos, sem import por natureza |

**Os 82 só-via-barrel, por pasta** — são o maior bolso de "existe e pode não estar ligado":

| Pasta | Módulos |
|---|---|
| `src/features/production` | 18 |
| `src/features/jobs` | 14 |
| `src/features/analytics` | 10 |
| `src/features/inventory` | 10 |
| `src/components/design-system` | 6 |
| `src/features/admin` | 5 |
| `src/features/auth` | 5 |
| `src/features/notifications` | 5 |
| `src/components/loading` | 3 |
| `src/hooks/abc` | 3 |
| `src/components/inventory` | 1 |
| `src/hooks/utils` | 1 |
| `src/hooks/useDeviceDetection.ts` | 1 |

### Design System (75 itens)

Alcançáveis apenas pela página de vitrine. Triagem feita: **70 são seções da própria vitrine** e **5 são
primitivos shadcn** (`breadcrumb`, `code-block`, `hover-card`, `navigation-menu`, `pagination`).
**Zero componentes de feature.** Entram no inventário por transparência, não como dívida.

### Exports sem consumidor

1645 exports analisados; **223 sem nenhum consumidor** em `src/`. Amostra lida e classificada: 104 de
teste, 32 UI, 25 constantes, 23 schemas Zod, 11 falsos positivos, 26 conferidos um a um (24 intencionais,
2 duplicatas). Não viram itens individuais no CSV para não inflar a conta — o recorte acionável já está
nos 82 só-via-barrel.

### Edge Functions (37 funções)

| Item | Situação |
|---|---|
| `validate-login-ip` | Sem chamador. `REGISTRY.md:125` decide "Manter". O bloqueio real roda em `check-login-lockout/index.ts:271,280` e `AuthProvider.tsx:416` |
| `external-db-bridge` | Sem chamador em `src/` por desenho (`policy.ts:61`) — ver item 3 acima |

Corrigido nesta sessão: o gerador de contexto marcava `backup-scheduler`, `cleanup-security-logs` e
`cron-cleanup` como órfãs. **Estão agendadas**, por `cron.schedule` com URL montada por concatenação nas
migrations — o gerador só reconhecia URL literal. Ver PR #752.

### Rotas e navegação

59 rotas registradas. **Nenhuma sem caminho de chegada.** O scanner apontou 3, todas falso positivo
comprovado por grep: `/reset-password` (`PasswordResetRequests.tsx:76`), `/track`
(`LogisticsPage.tsx:195`, `window.open`) e `ROUTE_PATHS.newJob` (`sidebarNavConfig.ts:38` +
`AppSidebar.tsx:225,236`).

### Qualidade

| Métrica | Valor | Comando |
|---|---|---|
| Supressões de lint em produção | 122 | `grep -rn eslint-disable src --include=*.ts --include=*.tsx \| grep -v '.test.'` |
| `@ts-ignore` / `@ts-expect-error` em produção | **0** | idem |
| TODO/FIXME/XXX/HACK em produção | 7 | `grep -rn 'TODO\|FIXME\|XXX\|HACK' src supabase` |
| Testes pulados | 1 | `grep -rn 'it.skip\|describe.skip\|test.skip\|xit(\|.todo('` |
| Baseline de `any` | 2 no cliente, 70 nas edge functions | `.any-baseline.json` (`baseline: 2`, `functions: 70`) |

### Pendências já documentadas (16 fichas `F-*`)

**11 resolvidas, 5 em aberto** — todas as 5 são P1 e 4 das 5 dependem de você:

| Ficha | Título | Status |
|---|---|---|
| F-004 | Bloqueio de IP inócuo | parcial — código pronto, aplicação em produção pendente |
| F-005 | Allowlist de IP inócua | parcial — código pronto, aplicação em produção pendente |
| F-006 | Geo-blocking sem enforcement | parcial — código pronto, aplicação em produção pendente |
| F-009 | `useAutoBufferPromotion` promove todas as técnicas | parcial |
| F-011 | Canais TPM de WhatsApp/Email | parcial — só falta credencial do provedor |

---

## Reconciliação com os documentos anteriores

**`docs/estado/ORFAOS-2026-12-12.md`** contou **31 módulos sem importador**; este relatório conta **6
órfãos + 82 só-via-barrel**. Não é contradição: são réguas diferentes. Aquele documento usou "nenhum
outro módulo importa, fora de testes"; este usa alcançabilidade a partir da entrada, em que
**re-export de barrel não conta como uso** — régua mais dura, que separa o que o barrel esconde.
Nenhum veredito daquele documento foi refutado aqui.

**`F-001` (tracking `/track` sem acesso)** está `status: resolvida` e confere com o código de hoje:
`LogisticsPage.tsx:195` abre a rota. O scanner que a apontou como sem-link é que erra, não o doc.

---

## O que foi entregue nesta sessão

| PR | O que muda | Estado |
|---|---|---|
| [#752](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/752) | Gerador de contexto deixa de marcar edge function agendada por URL concatenada, ou com query string, como órfã. 3 falsos positivos a menos | **Mergeada** em `6be4270e` |
| [#753](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/753) | Formulários de máquina, operador e execução de manutenção passam a validar pelos 3 schemas Zod que existiam sem nenhum chamador | Aberta, CI verde, auto-merge armado, presa na esteira do item 2 |

Verificações reais da #753: `tsc --noEmit -p tsconfig.app.json` exit 0 · `eslint` nos 7 arquivos exit 0 ·
`vitest` 8/8 e 7/7 · `npm run build` ✓ em 1m34s · prova de regressão: revertendo `machine.schema.ts`,
2 testes falham com `expected ['Técnica é obrigatória']`.

Uma correção de classificação própria, registrada: `machines.technique_id` e `techniques.id` são
**TEXT**, não uuid (`supabase/migrations/20251212212803_*.sql:1-20`). O schema exigia uuid e teria
reprovado toda máquina real — por isso a mensagem do campo mudou junto.

---

## Não verificado

1. **Causa exata do bloqueio da Vercel.** `get_team` não expõe billing nem motivo de pausa. O que está
   medido é o efeito (`BLOCKED` em todos os deploys, `"live": false`), não a causa.
2. **`cron.job` no banco de produção.** `mcp Supabase execute_sql` em `uoujzvpecohinketylud` retorna
   `MCP error -32600: You do not have permission to perform this action`. O agendamento das 3 edge
   functions foi confirmado pelas **migrations versionadas**, não pelo banco.
3. **Comportamento das telas em produção.** A rede desta sessão não alcança o domínio do site (403 no
   proxy) e a produção exige SSO (`ssoProtection: all_except_custom_domains`). A única rota que
   funciona é o fetch autenticado da Vercel, e mesmo por ela só dá para ler o HTML/bundle servido —
   não exercitar a tela.
4. **E2E Playwright** não foi rodado localmente nesta sessão. O job é advisory dentro do `Quality Gate ✅`.
5. **Varredura completa dos 82 só-via-barrel.** Estão listados e agrupados; a triagem individual
   (feature parada × duplicata × intencional) ainda não foi feita módulo a módulo.

---

## Como reproduzir

```sh
node scan-orfaos.mjs        # órfãos, barris, vitrine do design system
npx -y madge@8 --orphans src
git grep -n "hooks/usePagination'" acafe1cc -- src   # prova da regressão
gh api repos/adm01-debug/fast_gravacoes_v2/commits/<sha>/status
```

Os scanners desta sessão são efêmeros (ficaram no scratchpad do container, fora do git). O inventário
bruto está em `.orfaos/inventario.json`, também fora do git por `.git/info/exclude`.
