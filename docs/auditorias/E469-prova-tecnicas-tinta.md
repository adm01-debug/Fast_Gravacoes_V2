# E469 — prova: três técnicas de tinta na ficha e fórmula protegida no desfazer

Medido em 01/01/2027, na worktree do lote #1443 (`~/projetos/_worktrees/Fast_Gravacoes_V2/lote26`),
com banco descartável `pg-descartavel` (`postgres:17`, nome `e469-fix`, já apagado).

## O que a entrega faz

- `supabase/migrations/20270101090000_e469_tecnicas_e_formula_de_tinta.sql`: insere com `ON CONFLICT DO NOTHING`
  as técnicas `uv-digital` (UV Digital, `#A78BFA`), `adesivo-resinado` (Adesivo Resinado, `#FB923C`) e
  `filme-de-recorte` (Filme de Recorte, `#2DD4BF`), e cria a coluna opcional `technical_sheets.ink_formula`.
- `supabase/rollbacks/20270101090000_e469_tecnicas_e_formula_de_tinta.sql`: desfazer que **para** quando existe
  fórmula gravada e só remove a coluna quando todas as fichas estão com a fórmula vazia; técnica usada em
  alguma tabela fica.

## Casos de teste (saída do psql, banco descartável)

| Caso | Comando | Resultado observado |
|---|---|---|
| Aplicar | `psql -f supabase/migrations/20270101090000_e469_tecnicas_e_formula_de_tinta.sql` | `APLICAR_OK`; as três técnicas com id, nome e cor |
| Repetido | mesma migration de novo | `REAPLICAR_OK`, `NOTICE: column "ink_formula" ... already exists, skipping`; 3 técnicas (sem duplicata) |
| Desfazer com fórmula vazia | `update technical_sheets set ink_formula='   '` e roda o desfazer | `DO`, rc=0; coluna removida (0) e 3 técnicas removidas (sem uso) |
| Desfazer com fórmula preenchida | `insert ... ('ficha 1','Tinta X 30ml')` e roda o desfazer | `ERROR: E469: ha formulas de tinta gravadas ...` rc=3 (transaction abort); coluna ainda existe e a fórmula continua na ficha |
| Reaplicar depois do desfazer | migration de novo | `REAPLICAR_OK`; 3 técnicas e coluna de volta |
| Técnica em uso | `insert into jobs(technique_id) values ('uv-digital')` e roda o desfazer | `NOTICE: tecnica uv-digital mantida: usada em 1 registro(s)`; sobra `uv-digital` |

## Ficha no código

- `src/hooks/technical-sheets/productionParams.test.ts` e
  `src/components/knowledge/editor/EditorBasicInfo.catalogo.test.tsx` (testes do ramo do lote #1443):
  `npx vitest run` desses dois arquivos mais `src/components/settings` e `src/components/monitoring`:
  **12 arquivos, 57/57 testes verdes**.
- `npx tsc --noEmit -p tsconfig.app.json` → rc=0; `npx eslint` dos arquivos tocados → rc=0.
