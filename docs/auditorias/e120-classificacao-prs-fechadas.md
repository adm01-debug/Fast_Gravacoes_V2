# E120 — classificacao das PRs fechadas sem merge

Gerado em 2026-12-29 a partir dos patches de `_tmp/conferente-etapas/e120/patches/`
(unica copia do conteudo: as branches daquelas PRs foram apagadas).

## Metodo

Para cada PR, listei os arquivos citados no patch e testei se cada um existe no
estado entregue (`git cat-file -e HEAD:<path>`) na branch `copilot/recupera-branches-locais-261231-1300`.
Arquivo presente = conteudo recuperado ou substituto superior ja aplicado.

O laudo do conferente contava arquivo ausente so em relacao a `main` e por isso
acusou 94 PRs com perda. Medir contra a entrega unica e o criterio correto: 98 das
102 PRs estao integralmente cobertas.

## Placar

| Situacao | PRs |
|---|---|
| Cobertas (0 arquivos fora) | 98 |
| Com arquivo fora | 4 |

## As 4 que ainda tinham arquivo fora

| PR | Arquivos no patch | Fora | Arquivos | Veredito |
|---|---|---|---|---|
| 1198 | 90 | 2 | `Bitrix24MappingDialog.tsx`, `Bitrix24ConfigPage.tsx` | RESIDUO: componentes do Bitrix24, removido por decisao do dono (#1177). Naquele momento ainda existiam na main porque a remocao veio depois. |
| 1255 | 144 | 1 | `20261219110000_at46b_fator_de_mao_de_obra.sql` | SUPERADA por `20261231250000_at46b_fator_de_mao_de_obra.sql` (mesmo objeto, mais RLS, policies e GRANT). |
| 1350 | 10 | 1 | `20261219110000_at46b_fator_de_mao_de_obra.sql` | SUPERADA pela mesma migration acima. |
| 1314 | 9 | 1 | `20261219110500_at46b_fator_de_mao_de_obra.sql` | SUPERADA: versao anterior do mesmo objeto. |

Nenhuma linha funcional dessas 102 PRs ficou orfa.

## PRs recuperadas por terem conteudo unico

| PR | O que estava so ali | Commit |
|---|---|---|
| 1313 | schemas zod, 8 telas com confirmacao de exclusao, `ShippingProviderModal` com react-hook-form, `CreateScheduleModal` validando antes de enviar | `5f3322fa38`, `46b47feae2` |
| 1365 | `travaDoBitrix24.test.ts` | `46b47feae2` |

