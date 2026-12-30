# Validação da integração Graphify

## Revalidação 22/12/2026 (Graphify 0.9.115)

> **Estado em 22/12/2026 (revalidado).** Este documento descreve duas execuções:
> a validação local de **05/10/2026** (Graphify 0.9.48) e a adoção da **0.9.115**
> em 23/11/2026. O que mudou desde então e foi reconferido agora:
>
> - O workflow `graphify.yml` continua **verde** no CI nos commits atuais da `main`
>   e dos PRs abertos (runs de 22/12/2026 sobre o HEAD `7853ba3c57`; conferido com
>   `gh run list --workflow graphify.yml`).
> - Os 15 comandos `graph:*` e os testes `graph:test` estão no `package.json`;
>   o ratchet segue em modo `report` (não bloqueia merge) — decisão pendente de
>   revisão da `graphify-baseline.json`, igual ao registrado em 23/11/2026.
> - **Hooks automáticos**: existem os comandos `npm run automation:install-hooks`
>   e `automation:uninstall-hooks` (`scripts/automation.mjs`), independentes do
>   Graphify. O Graphify **não** tem hook pós-commit ligado por padrão; a etapa 50 do
>   plano oferece "hook pós-commit **ou** watcher" como escolha, e a escolha feita é
>   o build no CI (`graphify.yml`), não um hook local.
> - O job `graph` **não** está exigido nas regras de branch protection — segue
>   rodando em regime advisory, como já registrado abaixo. Isso depende de
>   configuração do GitHub (fora do repositório).
>
> As medições numéricas abaixo (nós, relações, fontes) são da data de cada execução
> e envelhecem com o código; para o estado atual use `npm run graph:build` e
> `manifest.json`/`health.json`.


Execução local sobre `main`, HEAD `ab46d953c0` (worktree limpo,
`manifest.dirty=false`), com o venv do pin atual instalado via
`node scripts/graphify.mjs install` (Python 3.11.16, Graphify 0.9.115).
As seções seguintes preservam o histórico de 05/10/2026 (0.9.48) e da adoção
da 0.9.115 em 23/11/2026 (`main` `c43c1b21`).

| Comando | Resultado em 22/12/2026 |
|---|---|
| `graph:doctor` | Python 3.11.16, Graphify 0.9.115, perfis `all`, `security`, `frontend`, `backend`. |
| `graph:test` | **31/31 passaram** (3,8 s). |
| `graph:build` (perfil `all`, cache frio) | **2.395 fontes**, **11.817 nós**, **45.019 relações**, 572 comunidades, 24,29 s; 1 arquivo com erro de sintaxe (`supabase/functions/auto-promote-jobs/index.ts`, linha 38, 10 símbolos extraídos). |
| `graph:check` | Snapshot atual e consistente; 11.817 nós, 45.019 relações, 0 nós não verificados, 0 arquivos não representados. |
| `graph:audit` | Exit 0, sem achados (`{}`). |
| `graph:benchmark` | **20/20** perguntas estruturais com termos esperados presentes. |
| `graph:ratchet -- --mode report` | `would_fail=true` — ver abaixo. |

Métricas de extração (`health.json` / `overview.json`): **46.810 relações
brutas**, **41.542 válidas preservadas**, **5.268 endpoints não resolvidos**
(`unresolved_relations`), **1.564 grupos paralelos** (`parallel_relation_groups`),
874 arestas penduradas, 36 auto-laços, 8 duplicatas exatas.

Ratchet contra `graphify-baseline.json` (revisada em 05/10/2026 sobre `2d424182`):
`unresolved_relations` 5.268 vs baseline 3.415 (+1.853) e
`parallel_relation_groups` 1.564 vs baseline 490 (+1.074), ambos bloqueantes em
modo estrito. O modo `report` segue não bloqueante; revisar a baseline é decisão
à parte — o crescimento acompanha o corpus, que passou de 1.277 para 2.395
fontes.

Mapas estáticos em 22/12/2026: **58 rotas**, 4 providers, **38 edge functions**,
48 consumidores literais, 961 candidatos de acesso a dados, 2.103 de notificação,
73 de simulação; 453 migrations com 1.363 objetos, 1.696 policies e 137
agendamentos no histórico SQL; 659 arquivos de teste no mapa de contratos; 388
menções a `service_role`.

## Validação de 05/10/2026 (Graphify 0.9.48, histórica)

Data: 05/10/2026. Execução local sobre `main`, HEAD `2d424182` (pós-merge dos
PRs #78–#87 do pacote de auditoria), worktree limpo (`manifest.dirty=false`).
Validação anterior: 11/09/2026 sobre `chore/plano-10-10-bloco-a` `866d24a0`.
Desde então o workflow `graphify.yml` (job "Architecture graph") executou e
passou remotamente no GitHub sobre commits deste pacote — a certificação CI
remota pendente na revisão anterior agora existe.

## Entrega implementada

- Graphify 0.9.48 com parser SQL, ambiente Python 3.12 isolado e lock com hashes.
- Quinze comandos `graph:*` para instalação, geração, consulta, visualização, auditoria, benchmark, diff, ratchet e testes.
- Perfis `all`, `security`, `frontend` e `backend`, com saídas independentes.
- Extração local, cache AST, assinatura de conteúdo e reconstrução após exclusões.
- Lock entre builds, validação de artefatos e detecção de mudanças durante extração.
- Evidência bruta preservada por relação, mapas estáticos de arquitetura/segurança/SQL/testes, relatório de comunidades e diagnóstico de referências incompletas.
- Workflow dedicado rodando no CI remoto (job `graph` verde nos PRs do pacote).
- Plano com **50 etapas, 250 atividades e 50 checkpoints**. Após esta execução:
  **28 I**, **17 P**, **5 F**; I significa base local implementada, não aceite final.
  (42 e 47 promovidas nesta revisão: diff base×head no CI e ensaio de
  upgrade/rollback, respectivamente — ver seção acima.)

## Resultados executados

| Verificação | Resultado |
|---|---|
| Instalação com `--require-hashes` | Passou no ambiente isolado. |
| `graph:doctor` | Python 3.12.13, Graphify 0.9.48, parser SQL presente, 4 perfis. |
| `graph:test` | **15/15 passaram**, em repositórios temporários. |
| `graph:build` completo (perfil all) | **1.277 fontes**, **5.499 nós**, **18.737 relações** (~39 s, cache frio parcial). |
| Representação de fontes | **0 fontes elegíveis sem nó de origem**, incluindo as 232 migrations SQL. |
| `graph:check` | Snapshot atual e consistente; 0 nós não verificados, 0 arquivos não representados. |
| `graph:audit` | **8/8** controles locais aprovados. |
| `graph:benchmark` | **20/20** perguntas estruturais com termos esperados presentes. |
| `graph:ratchet -- --mode report` | Baseline revisada 05/10/2026 (ver `graphify-baseline.json`). |
| Workflow remoto `graphify.yml` | **Verde no GitHub** — runs 37356507967 a 37360559734 sobre o HEAD do PR #85. |

Os 15 testes cobrem: exclusões/symlinks; extração real e direção; SQL sem banco;
isolamento de perfis; no-op; edição/exclusão/configuração; extração vazia com
preservação; concorrência; corrupção; endpoint ausente; ID duplicado; alteração
durante a extração; mapas JSX/Edge/SQL/simulação; relações paralelas; e diff/ratchet.
Eles não substituem os testes do aplicativo.

## Ensaio de upgrade/rollback (02/10/2026)

Procedimento da etapa 47 exercitado de ponta a ponta sobre a mesma baseline:

1. **Baseline preservada**: `graph.json` + `manifest.json` do build 0.9.48 copiados antes do ensaio.
2. **Upgrade isolado**: `scripts/graphify/requirements.in` e `graphify.config.json`
   para `graphifyy[sql]==0.9.77`; lock regerado com `uv pip compile --generate-hashes`;
   `graph:install` + `graph:build`.
3. **Resultado 0.9.77**: 6.158 nós, 27.689 relações — `graph:diff` vs baseline
   0.9.48 reporta **+722/−63 nós e +9.027/−75 arestas** (extrator mais rico,
   mudança majoritariamente aditiva, sem perda relevante).
4. **Rollback**: `requirements.in`/`graphify.config.json` restaurados, lock
   regerado, `graph:install` + `graph:build` — `graph:diff` contra a baseline
   preservada retornou **0 nós adicionados/removidos e 0 arestas** (5.499 nós,
   18.737 relações). A igualdade é **estrutural**: o `graph:diff` compara IDs
   de nós e tuplas `(origem, destino, relação)` de arestas — não cobre
   metadados de nós, atributos de arestas nem o `manifest.json` (que leva um
   novo timestamp de build).

Conclusão: upgrade e retorno funcionam sem depender de grafo gerado por outra
versão. O projeto permanece pinado em **0.9.48** — adotar a 0.9.77 é decisão
separada, pois as +722 nós alteram as métricas do ratchet e exigem revisão da
`graphify-baseline.json`.

## Adoção da 0.9.115 (23/11/2026)

A decisão que o ensaio acima deixou pendente foi tomada pelo dono em 23/11/2026:
o pin passou de **0.9.48** para **0.9.115** (a 0.9.77 do ensaio nunca foi adotada).
O restante deste documento continua descrevendo a validação de 05/10/2026 com a
0.9.48 e não foi reescrito.

- Mudam juntos: `graphify.config.json`, `graphify.local.json`,
  `scripts/graphify/requirements.in`, `scripts/graphify/requirements.lock`,
  `GRAPHIFY_VERSION` em `.github/workflows/contexto.yml` e a config dos testes.
- A 0.9.115 exige Python `>=3.11.5,<3.15`: o lock passou a ser gerado com
  `--python-version 3.11.5` (com `3.11` a resolução falha). No lock, além do
  `graphifyy`, só entrou o `pyyaml==6.0.4` (dependência nova); os demais pacotes
  ficaram nas mesmas versões.
- Medido localmente sobre `main` `c43c1b21` (1.372 fontes, perfil `all`, 2 workers):

| Métrica | 0.9.48 | 0.9.115 |
|---|---|---|
| Nós / relações exportadas | 7.040 / 21.656 | 7.342 / 30.797 |
| Relações brutas preservadas | 22.217 | 28.441 |
| `unresolved_relations` (baseline 3.415) | 3.616 | 3.254 |
| `parallel_relation_groups` (baseline 490) | 526 | 747 |

- `graph:diff` 0.9.48 → 0.9.115: **+563/−261 nós e +9.480/−339 arestas**. Dos 261
  nós removidos, 254 não tinham `source_file` (por exemplo os `public_*` vindos
  de referências SQL).
- `graph:test` 31/31, `graph:check` com 0 fontes sem nó, `graph:audit` 8/8,
  `graph:benchmark` 20/20 e build repetido sem extração (no-op).
- **Pendente**: `graphify-baseline.json` não foi alterada. As duas métricas já
  estavam acima da baseline na `main` com a 0.9.48; com a 0.9.115 a de endpoints
  não resolvidos volta a ficar abaixo e a de grupos paralelos sobe para 747. O
  ratchet segue em modo `report` (não bloqueia); revisar a baseline é decisão à parte.

## Limitações medidas

Na extração atual do perfil `all` (HEAD `2d424182`):

- **22.674 relações brutas**;
- **3.415 relações com endpoints não resolvidos** pelo extrator;
- **490 relações paralelas potencialmente colapsadas** na projeção DiGraph;
- grafo exportado: **18.737 relações**;
- zero endpoint ausente no JSON final, porque o check verifica a projeção exportada,
  não porque todas as referências brutas tenham sido resolvidas.

Essas contagens mudam quando o código muda — a baseline em
`graphify-baseline.json` foi revisada nesta data para refletir o código novo do
pacote de auditoria (crescimento legítimo, não regressão de parser). Consulte
`manifest.json`, `health.json` e `relation-catalog.json` para o estado
atualizado. As 19.259 relações válidas são preservadas no catálogo mesmo quando a
projeção DiGraph combina endpoints; 3.415 relações permanecem explicitamente
inconclusivas. Ter um nó por fonte não comprova cobertura de todos os seus
símbolos ou relações.

Mapas estáticos atuais: 58 rotas, 4 providers, 34 handlers Edge, 20 consumidores
literais, 649 candidatos de acesso a dados, 788 de notificação, 86 de simulação;
232 migrations com 950 objetos, 1.137 policies e 27 agendamentos no histórico
SQL; 93 arquivos de teste no mapa de contratos; 147 menções a service_role.

O visualizador nativo depende de `vis-network@9.1.6` no CDN unpkg, protegido por SRI.
Extração e consulta funcionam sem LLM, mas o primeiro carregamento do HTML não é
totalmente offline. Isso está documentado no guia.

O benchmark nativo foi executado e reportou corpus ingênuo vs. trechos
recuperados: a razão **não é medição de economia real, qualidade de resposta ou
custo total**. O benchmark controlado de 20 perguntas está versionado; ele apenas
comprova presença de termos no snapshot. Ainda faltam revisão independente,
respostas citadas e comparação humana com/sem grafo para medir utilidade real.

## Ainda não certificado

- Exigência do job `graph` nas proteções de branch (ele roda e passa, mas não bloqueia merge por si só).
- Revisão independente do dataset de perguntas e homologação por outro desenvolvedor (etapas 26, 45, 48).
- Extração semântica de documentação e rastreamento completo dos requisitos do plano mestre.
- Resolução completa de aliases/calls dinâmicas, contratos UI/API/DB e estado final de RLS.
- Watcher, MCP e visualizações de jornada com navegação revisada. (Hooks automáticos não são
  lacuna: a automação local tem `npm run automation:install-hooks`, e o Graphify adota o CI em vez
  de hook pós-commit — ver nota no topo.)
- Suporte verificado fora de Linux (esta validação é Linux/Python 3.12; a anterior era Python 3.11).

Nenhuma alteração no banco, deployment, permissões de produção ou bundle React
foi necessária para esta integração. O Graphify fornece evidência para continuar
a auditoria; não certifica a meta 10/10 do sistema.
