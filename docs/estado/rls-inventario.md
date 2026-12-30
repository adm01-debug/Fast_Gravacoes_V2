# Inventário de policies RLS permissivas

**Fonte:** snapshot do catálogo de produção (`origin/contexto`, `docs/contexto/supabase/policies.md`),
coletado em 2026-12-24T16:57:36Z · banco `uoujzvpecohinketylud`. Para o estado de hoje, releia o snapshot:

```bash
git fetch origin contexto
git show origin/contexto:docs/contexto/supabase/policies.md | grep -c '`true`'
```

## Contagem

419 policies, **nenhuma** com `USING` ou `WITH CHECK` igual a `true`. Isso não prova que toda policy é
restrita o bastante: uma condição só de papel também libera todas as linhas para aquele papel.

## Efeito do `OR` (caso vivo)

Policies `PERMISSIVE` do mesmo comando são somadas por `OR`. Em `packaging_defects`, "Operador le os
defeitos que registrou" (SELECT) exige só o papel `operator`, sem filtrar pelo autor; então a policy mais
restrita "Operators view defects of accessible tasks" não limita a leitura de um operador. Mudar isso é
DDL em produção (decisão do dono).

## Histórico (consulta de 2026-09-24)

Havia 4 policies `true`. Três eram de tabelas de embalagem (equipamento e refugo) que depois foram
removidas pela migration `20261001150000_drop_dead_tables_and_functions.sql`; a quarta, "Anyone can see
defects" em `packaging_defects`, não existe mais no snapshot. O texto original está no histórico do git.
