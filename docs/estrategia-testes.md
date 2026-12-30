# Estratégia de testes por camada

O que cada camada protege, onde roda hoje (`.github/workflows/`, sobretudo `ci.yml`) e a meta. "Hoje" foi conferido em
2026-12-25; "meta" é proposta e só vale como portão quando estiver no CI.

| Camada | Onde ficam | Roda no CI | Bloqueia merge | Meta |
|---|---|---|---|---|
| Unit e integração (Vitest, jsdom) | `src/**/*.test.ts(x)` | job `unit-tests`, com cobertura | sim | cobertura só sobe (piso em `vitest.config.ts`: linhas 34, statements 32, funções 27, branches 26); alvo 70% global e 80% em lógica crítica (`docs/plano-mestre-10-10.md`) |
| Simulação e contratos | `src/test/webhookSimulation`, `webhookFuzz`, `erpApiContracts`, `loadStress` | job `simulation-tests` | sim | toda rota nova de ERP/webhook com caso de sucesso e de recusa |
| Edge Functions (Deno) | `supabase/functions/_shared/*.test.ts`, `supabase/functions/*/index.test.ts` | job `deno-tests` (`check` + `test`, `--frozen`) | sim | toda function com `index.test.ts` cobrindo autenticação/recusa e payload inválido |
| RLS | `scripts/rls-regression.mjs` (contra o banco real) | job `rls-regression` | sim | hoje é um único caso negativo (INSERT em nome de outro); ampliar para um negativo por tabela sensível (papéis, custos, auditoria) |
| E2E (Playwright) | `tests/e2e/*.spec.ts` (`chromium` e `mobile-chrome`) | job `e2e`, só em push na `main`, `chromium` | **não** (fora do `Quality Gate`) | fluxos críticos (login/MFA, OS, produção, manutenção, offline) verdes; então voltar ao portão |
| Ferramentas do repo | `scripts/**/*.test.mjs`, `*.unit.mjs` | `scripts/ci/*.unit.mjs` no job `lint` (`ci:test`); as suítes de `testSuites` em `scripts/automation.config.json` no check `Contratos da automação local`; os demais `*.test.mjs` só no `deploy.yml`, depois do merge | sim para o que roda na PR | todo gate novo nasce com teste |
| Graphify (Python) | `scripts/graphify/tests` | workflow `graphify.yml` | não é check obrigatório | `npm run graph:test` verde |

## Regras

1. Correção de bug entra com o teste que falharia sem ela.
2. Nunca desabilitar, pular ou afrouxar teste para ficar verde (`AGENTS.md`).
3. Preferir a camada mais baixa que reproduz o problema; E2E só para fluxo que depende de navegador real.
4. Teste que escreve em banco usa Postgres descartável, nunca produção.
5. Timer, listener e promise abertos no componente são limpos no teardown: um erro não tratado reprova a
   suíte mesmo com todos os testes verdes.

## Lacunas conhecidas

- E2E não roda em PR: regressão de tela só aparece depois do merge.
- RLS tem um único caso automatizado.
- `npm run test:scripts` (`scripts/*.test.mjs` e `scripts/ci/*.test.mjs`) não roda em PR, só no
  `deploy.yml`; a exceção é `autofix.test.mjs`, listado em `testSuites`.
