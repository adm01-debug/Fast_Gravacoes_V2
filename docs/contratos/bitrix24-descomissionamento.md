# Descomissionamento do Bitrix24 — contrato

O Bitrix24 saiu do Fast_Gravacoes_V2 em tres etapas. Este documento e o mapa que prova,
dependencia por dependencia, que nada ficou para tras e que nada foi desligado antes do
substituto existir.

## Principio

Nenhuma integracao foi desligada antes de o substituto estar implementado, testado e
funcionando — e nenhuma funcionalidade nova nasceu dependendo do Bitrix.

## O que o Bitrix fazia e quem assumiu

| O que o Bitrix fazia | Substituto no nosso ecossistema | Onde |
| --- | --- | --- |
| CRM: os negocios nasciam como *deals* e viravam OS | CRM nativo `crm_negocios` | `/crm`, `src/features/crm/services/crmService.ts` |
| Automacao de estagio: mover o deal conforme o status da OS | Historico do proprio negocio (sem robo de estagio) | `20261230140000_crm_negocios_substituto_bitrix24.sql` |
| Sync de OS (pull/push) e upload de arte | Removido junto com a edge `bitrix24-sync` | BX-01, `20261229120000_bx01_agenda_sem_bitrix24.sql` |
| Agenda da sincronizacao (`integracao='bitrix24'`) | `erp` e `cadastros` apontando para `/erp-api/cadastros/snapshot` | BX-01 |
| Espelho de contatos e empresas | Espelho de cadastros (Singu, eventos) | `20261207190000_g20_cadastros_espelho.sql` |

As OS legadas que nasceram no Bitrix (`order_number` no formato `BTX-<dealId>`) foram
reaproveitadas: viraram negocios em `crm_negocios` com `origem = 'importado_bitrix'` e
`legado_bitrix_deal_id` preenchido. **Esse campo fica** — e rastreabilidade de dado real.

## Etapas

| Etapa | O que faz | Arquivo |
| --- | --- | --- |
| BX-01 | Tira o Bitrix da agenda de sync, desagenda o cron e apaga os agendamentos `bitrix24` | `20261229120000_bx01_agenda_sem_bitrix24.sql` |
| CRM nativo | Cria `crm_negocios`, o funil que substitui os deals, e faz o backfill das OS `BTX-*` | `20261230140000_crm_negocios_substituto_bitrix24.sql` |
| BX-02 | Derruba as quatro tabelas legadas e as duas permissoes orfas | `20261231220000_bx02_derruba_estrutura_do_bitrix24.sql` |

## Inventario da BX-02 — por que cada tabela pode cair

Conferido **em producao** (projeto `uoujzvpecohinketylud`) antes de escrever a migration:

| Tabela | Linhas | Conteudo real | Veredito |
| --- | --- | --- | --- |
| `bitrix24_field_mappings` | 0 | vazia | sem dado |
| `bitrix24_oauth_tokens` | 0 | vazia | sem credencial de terceiro |
| `bitrix24_oauth_states` | 2 | nonces OAuth de 23/12/2026, ja expirados | sem valor |
| `bitrix24_sync_history` | 500 | **todas** de 2026-07-22, **todas** com status diferente de `success` e a mesma mensagem `logged_only: Bitrix24 -> jobs mapping not yet implemented` | retry em laco de uma sync que nunca funcionou |

Corroboracao no codigo e no banco:

- `src/`: **0** leituras de `from('bitrix24_*')`
- **0** chaves estrangeiras apontando para essas tabelas
- **0** jobs de `cron` citando `bitrix`
- `src/`: **0** usos de `bitrix:read` ou `bitrix:sync`

Ou seja: nenhuma linha descrevia uma sincronizacao bem-sucedida nem um mapeamento em uso.
Nao havia dado de negocio a migrar.

## Prova

Testado em Postgres 17 descartavel com as quatro tabelas recriadas como estao em producao
(500 linhas de historico, 2 nonces, permissoes `bitrix:read` x3):

```
=== ANTES ===
4 tabelas - bitrix:read=2 - bitrix:sync=1 - sync_history=500 linhas

=== APLICANDO A MIGRATION BX-02 ===
RC=0 OK

=== DEPOIS ===
tabelas bitrix restantes: 0
permissoes bitrix restantes: 0
permissoes preservadas (jobs:read): 1

=== SEGUNDA APLICACAO (idempotencia) ===
RC=0 idempotente OK   (NOTICE: table ... does not exist, skipping)
```

Regressao: `src/test/bx02DerrubaBitrix24Migration.test.ts` — 5 testes verdes. Falha se
alguem reintroduzir a derrubada sumida, se um `DROP` perder o `IF EXISTS` ou se a migration
encostar na rastreabilidade de `crm_negocios`.

## O que sobrou de proposito

- `crm_negocios.origem` e `crm_negocios.legado_bitrix_deal_id` — rastreabilidade das OS
  que vieram do legado. Nome citando o Bitrix e historico, nao dependencia.
- Comentarios em migrations antigas e em `docs/` citando o Bitrix — sao registro
  historico, nao codigo vivo.