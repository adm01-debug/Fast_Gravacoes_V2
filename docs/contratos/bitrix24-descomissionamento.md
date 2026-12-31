# Descomissionamento do Bitrix24 ? contrato

O Bitrix24 saiu do Fast_Gravacoes_V2 em tres etapas. Este documento e o mapa que prova,
dependencia por dependencia, que nada ficou para tras e que nada foi desligado antes do
substituto existir.

## Principio

Nenhuma integracao foi desligada antes de o substituto estar implementado, testado e
funcionando ? e nenhuma funcionalidade nova nasceu dependendo do Bitrix.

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
`legado_bitrix_deal_id` preenchido. **Esse campo fica** ? e rastreabilidade de dado real.

## Etapas

| Etapa | O que faz | Arquivo |
| --- | --- | --- |
| BX-01 | Tira o Bitrix da agenda de sync, desagenda o cron e apaga os agendamentos `bitrix24` | `20261229120000_bx01_agenda_sem_bitrix24.sql` |
| CRM nativo | Cria `crm_negocios`, o funil que substitui os deals, e faz o backfill das OS `BTX-*` | `20261230140000_crm_negocios_substituto_bitrix24.sql` |
| BX-02 | Fecha o acesso de tela das quatro tabelas legadas e as marca como historico, sem uso | `20261231270000_bx02_historico_bitrix24_sem_drop.sql` |

## Inventario da BX-02 ? o que sobrou no banco depois da BX-01

Conferido **em producao** (projeto `uoujzvpecohinketylud`):

| Tabela | Linhas | Conteudo real | Veredito |
| --- | --- | --- | --- |
| `bitrix24_field_mappings` | 0 | vazia | historico |
| `bitrix24_oauth_tokens` | 0 | vazia | historico |
| `bitrix24_oauth_states` | 2 | nonces OAuth de 23/12/2026, ja expirados | historico |
| `bitrix24_sync_history` | 500 | **todas** de 2026-07-22, **todas** com status diferente de `success` e a mesma mensagem `logged_only: Bitrix24 -> jobs mapping not yet implemented` | historico |

Corroboracao no codigo e no banco:

- `src/` e `supabase/functions`: **0** leituras de `bitrix24_*`
- **0** chaves estrangeiras apontando para essas tabelas
- **0** jobs de `cron` citando `bitrix`
- `src/`: **0** usos de `bitrix:read` ou `bitrix:sync`

### Regra do dono (recado 11116): tabela nao se derruba, nem vazia

As quatro tabelas ficam, com todas as linhas. A BX-02 nao faz `DROP` nem `DELETE`:

- `REVOKE ALL` de `anon`, `authenticated` e `PUBLIC` nas quatro tabelas ? o historico deixa de
  aparecer pela API (sem acesso de tela);
- `COMMENT ON TABLE ... IS 'historico, sem uso'` nas quatro;
- `bitrix:read` e `bitrix:sync` saem do uso (o codigo nao as consulta); as linhas de
  `role_permissions` **nao** sao apagadas (historico).

O desfazer `supabase/rollbacks/20261231270000_bx02_historico_bitrix24_sem_drop.sql` devolve
os grants para `authenticated` exatamente como a producao os tem (SELECT/INSERT/UPDATE/DELETE +
REFERENCES/TRIGGER/MAINTAIN), mas **nao devolve o acesso de visitante**: de proposito, `anon` fica
sem privilegio (nem SELECT) e `PUBLIC` nao recebe nada. A producao hoje tem leitura de `anon` nas 4
tabelas (uma delas guarda tokens/estado OAuth); reabrir isso fica como decisao explicita do dono em
migration propria. Limpa o comentario, sem tocar em linha nenhuma.

## Prova

Testado em Postgres 17 descartavel (`pg-descartavel`, dados em memoria) com as quatro
tabelas recriadas como estao em producao (500 linhas de historico, 2 nonces, grants para
`anon` e `authenticated`):

```
=== ANTES ===
has_anon=true | has_auth=true | linhas=500
=== APLICANDO A MIGRATION BX-02 ===
DO / DO  (rc=0)
=== DEPOIS ===
has_anon_sync=false | has_auth_fm=false | has_anon_tok=false | has_auth_st=false
tabelas=4
linhas_sync=500
comentario='historico, sem uso (Bitrix24 descomissionado; ver 20261231270000_bx02_historico_bitrix24_sem_drop)'
=== SEGUNDA APLICACAO (idempotencia) ===
DO / DO  (rc=0)
=== ROLLBACK ===
anon_sync=true | auth_tok=true | comentario_limpo=true | linhas=500
```

Regressao: `src/test/bx02HistoricoBitrix24SemDrop.test.ts` ? 6 testes. Falha se alguem
reintroduzir `DROP TABLE`, `DELETE FROM`, apagar as permissoes, reabrir o acesso de tela,
tirar o comentario "historico, sem uso" ou encostar na rastreabilidade de `crm_negocios`.

## O que sobrou de proposito

- As quatro tabelas `bitrix24_*` e suas linhas (historico, sem uso, sem acesso de tela)
- `bitrix:read` e `bitrix:sync` em `role_permissions` (sem uso no codigo)
- `crm_negocios.origem`, `crm_negocios.legado_bitrix_deal_id` ? rastreabilidade das OS `BTX-*`
- Comentarios em migrations antigas e em `docs/` citando o Bitrix ? sao registro
