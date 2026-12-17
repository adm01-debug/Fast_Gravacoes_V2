# Auditoria de trabalho de agentes ? branches e PRs (2026-12-17)

M?todo: para cada branch (local e remota) comparada com `origin/main` em `721b5096da`, cada arquivo foi
lido das duas ?rvores e comparado **byte a byte** (`git show <ref>:<arquivo>`). Arquivo id?ntico = trabalho
j? incorporado. Lockfiles e `.any-baseline.json` foram descartados da contagem (ru?do de base antiga).

## 1. PRs fechadas sem merge (26) ? resultado

| PR | Conte?do real | Situa??o |
|---|---|---|
| #842 | 1 arquivo, id?ntico ? main | j? incorporado |
| #820 | `useJobNavigation` j? na main | j? incorporado |
| #814 | 3 de 4 arquivos id?nticos; sobra virou #894 | j? incorporado |
| #821 | r?tulo de sidebar; main converteu 47 de 49 | j? incorporado (2 literais s?o propositais, exigidos por `src/test/pageTitles.test.ts`) |
| #849 / `feat-aviso-ranking-turno-261216-0700` | aviso de ranking de turno | **mergeada como #889** |
| #872 / #844 / #816 | migrations de banco | consolidadas na #895 |
| #762 | 4 bumps de depend?ncia | substitu?da pela #898 (mergeada) |
| #897 | A.18.93 menu | conte?do j? na main ? fechada, tag `arquivo/20261216/a1893-menu` |
| #900 | guardas dos 3 modais | conte?do j? na main byte a byte ? fechada, tag `arquivo/20261216/fechada-900` |

## 2. Branches sem PR mergeada (72) ? resultado

- **14 branches vazias** (nenhum byte fora da main): `computador_local`, `feat-aviso-lido-otimista-desfazer`
  (2), `feat-rascunho-item-estoque`, `feat-tpm-rpc-validacao`, `fix-a11-23-sse-assistente`,
  `fix-a18-147-voz-papel`, `fix-a18-4-erro-report-builder`, `fix-preflight-login`, `fix-rotulo-sidebar-*`
  (2), `fix-rotulo-tela-unico`, `resgaste-prs-fechadas`, `test-junta-recuperacoes`, e os 2 dependabot.
- **56 branches com conte?do pr?prio**, agrupadas em 8 fam?lias reais:

| Fam?lia | Branches | Arquivos de c?digo | Entrega |
|---|---|---|---|
| FAST[17] primeira pe?a e eventos | `feat-primeira-peca-e-eventos-261216-1330`, `ver-815`, `bkp-815-261216-1330` (id?nticas) | 13 (1.251 linhas + migration 383) | PR #815 |
| A.11.18 feedback da IA gravado | `feat-avaliacao-ia-gravada-261216-0545`, `feat-feedback-resposta-2612170310`, `ver-827` (id?nticas) | 8 (272 linhas + migration 56) | PR #888 |
| A.4.114 checklist de qualidade TPM | `feat-checklist-qualidade-tpm-261215-0311` | 3 (178 linhas + migration 114) | PR #835 |
| Banco consolidado (A.12.3 + F-063 + A.20) | `chore-consolida-migrations-banco-261216-0541` | 8 (4 migrations) | PR #895 |
| Replay RLS A.20 | `fix-replay-a20-261216-2340` | 34 | coberto pela #895 (migration A.20) |
| Cobertura recuperada | `test-cobertura-recuperada-261216-1005`, `guardas-3-modais-261216-1015` | 2 testes (243 linhas) | PR #899 |
| Infra de runners | `infra-runners-hosted-261215-2315` | 212 (.github/workflows) | **exige o dono** ? bloqueado por falta de runner |
| R?tulos / navega??o / rascunhos / avisos / limites | `ver-*`, `_tmp*`, `rotulo-sidebar`, `rascunho-*`, `limitadores-*`, `dom-cabecalho`, `otimizar-agenda`, `navegacao-os` e equivalentes | 170-200 cada (base antiga) | revisadas: o conte?do real j? est? na main; o resto ? base de fork antiga |

## 3. Conclus?o

Nenhum arquivo de outra sess?o foi apagado. As 4 fam?lias de trabalho funcional real est?o integralmente
preservadas em PRs abertas (#815, #835, #888, #895) e as duas de teste na #899. As branches `ver-*`, `_tmp*`
e as de r?tulo s?o c?pias de bases antigas com 170-200 arquivos "diferentes" por fork, n?o por trabalho novo ?
o conte?do pr?prio delas est? na main. Todas permanecem no reposit?rio; nada foi removido.
