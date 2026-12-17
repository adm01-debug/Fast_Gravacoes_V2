# Porta de leitura: capacidade da gravação por técnica

Dono do tempo da etapa **Gravação** na política de prazo de entrega do ecossistema (TAREFA 180 do
coordenador). O Promo Gifts monta as etapas do orçamento e chama esta porta para saber **quantos dias de
fila** a gravação tem hoje em cada técnica. Enquanto uma técnica não tiver histórico, a etapa usa o tempo
padrão cadastrado e aparece marcada como **estimativa** — a porta devolve `estimativa: true` e `dias: null`.

## Endpoints

| Método | Caminho | Para quê |
|---|---|---|
| `GET` | `/functions/v1/erp-api/capacidade` | Visão completa (fila, histórico, capacidade, dias por técnica) |
| `GET` | `/functions/v1/erp-api/porta/prazo-gravacao` | Formato da porta de prazo (mesmos números, campos `dias` + `estimativa`) |

Parâmetros opcionais: `?dias=90` (janela do histórico, 1 a 730; padrão 90) e `?technique_id=<uuid>`
(recorta uma técnica).

## Autenticação

Igual ao resto da `erp-api`: `x-api-key` de uma chave criada em **Admin → API** (`erp_api_keys`, a chave é
guardada por hash) **ou** JWT de usuário com papel `coordinator`, `manager` ou `admin`.

## Como as contas são feitas

- **Fila**: jobs com status diferente de `finished` e `cancelled`. Unidades pendentes de cada job =
  `quantity - produced_quantity` (nunca negativo).
- **Capacidade**: jobs `finished` com `actual_end_time` dentro da janela.
  `capacidade_unidades_dia = unidades concluídas / dias distintos com produção` (dias contados no fuso
  `America/Sao_Paulo`).
- **Dias de fila**: `ceil(unidades_em_fila / capacidade_unidades_dia)`; `0` quando não há fila; `null`
  quando não há histórico (aí `estimativa` é `true`).
- Jobs sem `technique_id` aparecem no fim da lista como `Sem tecnica`, para o volume descoberto não
  desaparecer da conta.

## Exemplo de resposta (`/porta/prazo-gravacao`)

```json
{
  "porta": "prazo-gravacao",
  "dono": "fast",
  "gerado_em": "2026-12-16T15:00:00.000Z",
  "janela_dias": 90,
  "tecnicas": [
    {
      "technique_id": "6f1c...",
      "nome": "Serigrafia",
      "dias": 3,
      "unidades_em_fila": 4200,
      "capacidade_unidades_dia": 1400,
      "estimativa": false
    },
    {
      "technique_id": "8a2d...",
      "nome": "Laser",
      "dias": null,
      "unidades_em_fila": 0,
      "capacidade_unidades_dia": null,
      "estimativa": true
    }
  ],
  "total": {
    "jobs_em_fila": 12,
    "unidades_em_fila": 4200,
    "capacidade_unidades_dia": 1400,
    "dias_de_fila": 3,
    "estimativa": false
  }
}
```

## Contrato com o motor de prazo

1. O consumidor lê `tecnicas[].dias` para a técnica do item do orçamento.
2. `dias === null` **ou** `estimativa === true` → a etapa não entra com número desta porta; o motor usa o
   tempo padrão cadastrado e marca a etapa como estimativa.
3. `dias` é contagem de dias de fila (dias com produção histórica), não dias úteis de calendário: o
   calendário de dias úteis e feriados é do Departamento Pessoal e é aplicado pelo motor de prazo.
4. Nada aqui é valor fixo em código: todo número sai de jobs reais do Fast.

## Testes

`supabase/functions/_shared/capacidadeProducao.test.ts` (8 casos): fila nunca negativa, capacidade pelo
histórico, `ceil` dos dias de fila, janela curta deixando em estimativa, `cancelled` fora da fila,
`rework`/`delayed` na fila, job sem técnica no fim da lista e totais.
