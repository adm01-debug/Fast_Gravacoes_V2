# Contrato `indicadores-360` ? fonte `fast`

Implementa o modelo de `Promo_360_V1/docs/contratos/indicadores-360/_modelo.md` para o
**Fast_Gravacoes_V2** (sistema dono do fluxo de gravacao: fila, producao, prazo).

Porta: funcao de banco `public.indicadores_360_fast(p_chave text) returns jsonb`
(`supabase/migrations/20261230161000_porta_indicadores_360_fast.sql`).

## Transporte

Funcao de banco no Supabase do Fast ? o gateway ja usa `Authorization` para a chave publica do
projeto. Portanto:

- `apikey` + `Authorization: Bearer <chave publica do projeto>`;
- a chave do Promo 360 vai no cabecalho **`X-Indicadores-Chave`**;
- no `ingestao.fonte` do Promo 360: `cabecalho_da_chave = X-Indicadores-Chave`,
  `prefixo_da_chave = ''` (sem prefixo), `cabecalhos_publicos` = a chave publica do projeto Fast.
- chave invalida, ausente, inativa ou vencida -> erro `42501` (o gateway devolve `401`).

A chave em claro fica no Vault do Promo 360. No Fast so entra o `sha256`, em
`public.indicadores_360_chaves` (tabela fechada: RLS ligada, `REVOKE` de `anon` e `authenticated`,
ninguem le por PostgREST ? a funcao `SECURITY DEFINER` e a unica porta).

## Regras respeitadas

- Devolve indicador **ja calculado** pelo Fast. O Promo 360 nao refaz conta.
- **Sem dado, o item nao vai na resposta.** Nunca zero no lugar de "sem dado".
- So vale o que acontecer a partir de `data_de_estreia` (hoje `2027-01-05`, em `c_estreia` da
  funcao). Antes disso o Promo 360 mostra "aguardando implantacao".
- Sem dado pessoal: `jobs.operator_id` **nao** vira recorte nominal. O recorte `pessoa` so e
  preenchido quando o setor de origem mandar `dp_colaborador_id`.
- Resposta em segundos: todas as consultas usam `jobs`, `production_losses` e
  `machine_downtime` com filtro de data, e o resultado e montado em memoria.

## Indicadores servidos (13 dos 41 do catalogo P07)

Os 28 restantes dependem de dado que o Fast ainda nao coleta (qualidade por maquina, custo real
contra orcado, volume terceirizado, aprovacao de arte por rodada). Quando a coleta existir, cada um
entra como um bloco novo na mesma funcao.

| Codigo | Indicador | Como o Fast calcula | Unidade |
|---|---|---|---|
| `P07.F1.I01` | Ordens em risco de atraso | OS viva com `scheduled_date` antes de hoje | ordens |
| `P07.F1.I02` | Saida no prazo | concluidas no periodo com `end_time::date <= scheduled_date` / total concluido | % |
| `P07.F1.I03` | Fila por tecnica e maquina | OS em `queue` agrupadas por `technique_id` (um item por tecnica) | ordens |
| `P07.F1.I04` | Idade da fila | `hoje - created_at::date` da OS **mais antiga** em `queue` | dias |
| `P07.F1.I05` | Tempo de ciclo da ordem | media de `end_time - start_time` das concluidas no periodo | horas |
| `P07.F1.I06` | Vai caber? carga contra capacidade | soma de `estimated_duration` das OS vivas agendadas no mes | minutos_agendados |
| `P07.F1.I07` | Pedidos urgentes encaixados | OS vivas com prioridade alta criadas no periodo | ordens |
| `P07.F2.I02` | Retrabalho | OS em `rework` com `updated_at` no periodo | ordens |
| `P07.F2.I03` | Perda de pecas | soma de `production_losses.quantity` no periodo | pecas |
| `P07.F3.I04` | Tempo de preparo | media de `actual_start_time - start_time` (semana corrente) | minutos |
| `P07.F3.I06` | Paradas de maquina | soma de `machine_downtime` (sem `end_time` conta ate agora) | minutos |
| `P07.F4.I03` | Ordens paradas aguardando arte | OS em `waiting_art` agora | ordens |
| `P07.F4.I04` | Ordens paradas aguardando material | OS em `waiting_material` agora | ordens |

Periodo: `dia` para os acumulados do mes corrente, `semana` para o tempo de preparo, e `agora`
para os de estado atual ? sempre com `inicio = GREATEST(<inicio natural>, data_de_estreia)`.

## Como foi provado

Banco descartavel `postgres:17` com `pgcrypto`, roles `anon`/`authenticated` e o schema de
`jobs`/`production_losses`/`machine_downtime` do Fast. Massa de teste cobrindo os 13:

```
P07.F1.I01 | 1 ordens                 P07.F2.I02 | 1 ordens
P07.F1.I02 | 50.0 %   (1 de 2)        P07.F2.I03 | 7 pecas
P07.F1.I03 | 2 ordens (tecnica t1)    P07.F3.I04 | 60.0 minutos
P07.F1.I03 | 1 ordens (tecnica t2)    P07.F3.I06 | 30.0 minutos
P07.F1.I04 | 20 dias                  P07.F4.I03 | 1 ordens
P07.F1.I05 | 11.00 horas              P07.F4.I04 | 1 ordens
P07.F1.I06 | 180 minutos_agendados
P07.F1.I07 | 1 ordens
```

- chave invalida -> `42501` (`OK recusou`).
- topo conferido: `contrato_versao=1`, `fonte=fast`, `data_de_estreia=2027-01-05`.
- I02 conferido a mao: 1 das 2 concluidas saiu no prazo = 50%. I05 conferido: media 11h.
- Com a estreia ainda no futuro, so os indicadores de estado atual saem (7 itens) ? o filtro de
  data funciona como o contrato pede.

## O que falta para o criterio da E321 fechar

O criterio e "o painel 360 le a porta por 1 dia sem falha". Isso exige: chave cadastrada em
`indicadores_360_chaves` no projeto de producao (hash), a migration aplicada e a fonte `fast`
cadastrada no `ingestao.fonte` do Promo 360 com `X-Indicadores-Chave`. Migration e DDL em producao
? regra 8: PR aberta para o dono liberar.


## Indicadores herdados da PR #1381 (fundidos em 31/12)

A #1381 e a #1398 foram escritas na mesma sessao e cobriam campos diferentes do mesmo contrato.
Nenhuma das duas foi descartada: as 8 leituras de chao de fabrica/expedicao da #1381 entraram
no mesmo arquivo, com os mesmos campos de recorte e periodo.

| Codigo | Nome | Como e calculado |
|---|---|---|
| P03.F3.I01 | Producao concluida no mes | soma de `produced_quantity` das OS `finished` no mes |
| P03.F3.I02 | Perda no mes | soma de `production_losses.quantity` no mes |
| P03.F3.I03 | Percentual de perda | perda / (produzido + `lost_pieces`) x 100 |
| P03.F4.I01 | Tempo medio de producao | media de `actual_end_time - actual_start_time` em horas |
| P04.F2.I01 | Entregas por etapa | contagem de OS agrupada por `shipping_status` (uma linha por etapa) |
| P04.F3.I01 | Manuseio concluido | soma de `approved_quantity` das tarefas concluidas no mes |
| P04.F3.I02 | Manuseio fora do prazo | % de tarefas com `was_overdue_on_complete` |
| P03.F2.I01 | Fila agora | OS em `queue`/`ready`/`scheduled` |

## Dois bugs de fuso corrigidos na fusao

1. `P07.F1.I04` (dias de espera na fila) usava `j.created_at::date`, que converte para UTC: uma OS
   criada 22h no Brasil virava "amanha" e o indicador vinha **negativo**. Passou a usar
   `(created_at AT TIME ZONE 'America/Sao_Paulo')::date`.
2. O mesmo cast cru existia no filtro de `production_losses` (linha 268). Corrigido igual.

## Prova (31/12, postgres:17 descartavel)

- `contrato_versao=1`, `fonte=fast`, `data_de_estreia=2027-01-05`.
- Chave errada -> erro `42501` (401).
- Estreia real (2027) com dados de 2026: **3 itens** (so o que e de "agora"), sem inventar zero.
- Estreia simulada em 2026 com dado de teste: **14 itens** com valor conferido a mao —
  P03.F3.I01=1000 pecas, P03.F3.I02=10, P03.F3.I03=0,98%, P03.F4.I01=12h, P04.F3.I02=100%,
  P07.F1.I04=5 dias.
- 21 codigos no arquivo; nem todos saem no mesmo mes porque cada um depende do proprio evento.
