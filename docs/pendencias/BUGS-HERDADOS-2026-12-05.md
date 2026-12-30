## Bugs herdados encontrados na auditoria (2026-12-05)

Não corrigidos aqui (fora do escopo desta PR), registrados para não se perderem:

### 1. `cors.test.ts` usa `includes` em vez de comparacao exata — SEV-ALTA
`supabase/functions/_shared/cors.test.ts:40` e `:46` fazem `assertion.includes('https://fastgravacoes.com.br')` sobre uma URL. CodeQL `js/incomplete-url-substring-sanitization` (severity **high**), alertas **#34** e **#35** da #493.

A implementação real está correta (`cors.ts:48` usa `ALLOWED_ORIGINS.includes(origin)`, comparação exata). O problema é só a asserção do teste, que passa mesmo quando a origem devolvida é `https://evil.com/?x=https://fastgravacoes.com.br`. Correção = comparar `assertEquals(picked, 'https://fastgravacoes.com.br')`.

### 2. Budget `lib-mermaid` estoura por hash volátil — SEV-MÉDIA
`Production Build` da #489 falha com `Chunk "lib-mermaid" 1420.5KB gzip > limite 1400KB`. O `#498` já resolve (mermaid sai do `manualChunks`): depois dele a rota `/` cai de 2660KB para 659KB.

### 3. `E2E Tests (Playwright)` não conclui
Job fica `in_progress` por >2h em `Run E2E tests` (contrato `timeout-minutes: 60` não é aplicado pelo runner) ou é cancelado com `steps=0`. Causa externa: cota de minutos do Actions + banco `UNHEALTHY`, contra o qual a suíte faz login real com MFA.

### 4. Budgets órfãos declarados em `bundle-budget.json`
`lib-carousel`, `lib-confetti`, `vendor-forms`, `vendor-i18n` não casam com nenhum chunk do build — não protegem nada. O `collectStaleBudgets` já os reporta como aviso.
