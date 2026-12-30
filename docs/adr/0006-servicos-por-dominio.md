# ADR 0006 — Serviço por domínio, não `src/services/`

- **Status:** aceito — 2026-12-07
- **Contexto:** a documentação de arquitetura (`docs/ARCHITECTURE.md`) ainda
  listava `src/services/` como "camada de comunicação com APIs externas", mas
  a pasta não existe no repositório. Cada domínio (`jobs`, `packaging`,
  `inventory`, `abc`, `shipments`, `traceability`) mantém o próprio
  `services/` em `src/features/<domínio>/services/`. Além disso, os tipos de
  status de OS estavam definidos em quatro arquivos ao mesmo tempo — a mesma
  divergência de "onde mora a verdade" que a pasta global `src/services/`
  criava para a leitura de dados.
- **Decisão:**
  1. Serviço pertence ao domínio que o consome: `src/features/<domínio>/services/`.
     Não existe mais `src/services/`; a fonte de leitura compartilhada que
     precisa de paginação fica em `src/lib/fetchAllRows.ts` (ADR 0003).
  2. Tipo transversal tem uma casa só: `JobStatus` vive em
     `src/constants/index.ts` (`JOB_STATUSES`) e os demais arquivos
     reexportam — `src/types/scheduling.ts`, `src/types/job.ts` e
     `src/features/jobs/types/job.schema.ts`.
- **Consequências:** corrigir a lista de status (por exemplo somar um valor que
  o enum do banco já tem, como `packaging`) é uma edição só, e o formulário
  Zod (`jobStatusSchema`) deriva da mesma lista. `src/features/admin/services/`
  e afins continuam válidos; import de `@/services/...` não compila.
