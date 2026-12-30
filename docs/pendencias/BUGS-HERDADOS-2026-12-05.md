## Bugs herdados encontrados na auditoria (2026-12-05)

### 1. `cors.test.ts` usava `includes` em vez de comparacao exata — RESOLVIDO
O teste ja compara com `assertEquals` exato (nenhum `includes(` sobrou em
`supabase/functions/_shared/cors.test.ts`). Os alertas CodeQL #34/#35 foram
fechados na propria fonte: a assercao agora exige a origem inteira.

### 2. Budget `lib-mermaid` estourava por hash volatil — RESOLVIDO
O merge da #493/#497 removeu `lib-mermaid` do `manualChunks`; `bundle-budget.json`
hoje nao declara mais esse chunk e a rota `/` tem teto de 850KB (fechamento
transitivo, etapa 182).

### 3. `E2E Tests (Playwright)` nao conclui — BLOQUEIO EXTERNO
Job depende de cota de minutos do Actions e de login real contra o Postgres do
projeto, que responde `57P03 the database system is not accepting connections`.
Volta a rodar quando o banco sair da recuperacao.

### 4. Budgets orfaos declarados em `bundle-budget.json` — RESOLVIDO
`lib-carousel`, `lib-confetti`, `vendor-forms` e `vendor-i18n` nao existem mais
no arquivo. `collectStaleBudgets` continua reportando qualquer budget que volte
a ficar sem chunk correspondente.
