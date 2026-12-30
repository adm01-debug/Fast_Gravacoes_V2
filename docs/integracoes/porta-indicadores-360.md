# Porta de leitura: indicadores para o Promo 360 (`indicadores-360`)

O Promo 360 (painel da diretoria) lê aqui os indicadores da **Gravação** (painel 07) **já calculados pelo
Fast**. Decisão do dono Q70 (23/12/2026); pedido da etapa 110 do Promo 360. O formato é o do contrato
`indicadores-360` (modelo em `Promo_360_V1/docs/contratos/indicadores-360/_modelo.md`).

A porta só lê. Não devolve linha crua nem dado pessoal: só número agregado do setor.

## Endpoint

| Método | Caminho |
|---|---|
| `GET` | `/functions/v1/erp-api/porta/indicadores-360` |

Qualquer outro método responde `405`.

## Autenticação

- `x-api-key`: a chave **só de leitura do consumidor Promo 360**. O valor fica no segredo
  `INDICADORES_360_CHAVE_PROMO_360` das Edge Functions do Fast e no Vault do Promo 360 — nunca em código,
  commit, PR ou mural. Precisa ter 32 caracteres ou mais; sem o segredo configurado ninguém entra por ela.
- Essa chave **só abre esta porta**. Em `/jobs`, `/lots` e nos demais endpoints da `erp-api` ela responde
  `401` (`supabase/functions/erp-api/index.ts`, bloco de autorização).
- `Authorization: Bearer <chave pública do projeto>`: exigido pela borda do Supabase, porque a `erp-api`
  tem `verify_jwt = true` (`supabase/config.toml`).
- Chave de `erp_api_keys` e usuário `coordinator`/`manager`/`admin` continuam entrando, como no resto da
  `erp-api`.

## Configuração (do dono)

| Nome | O que é | Sem ela |
|---|---|---|
| `INDICADORES_360_CHAVE_PROMO_360` | Segredo com a chave do Promo 360 | `401` para o Promo 360 |
| `INDICADORES_360_DATA_DE_ESTREIA` | Dia (`AAAA-MM-DD`) a partir do qual o dado é real | `503` `PORTA_NAO_CONFIGURADA` |

Nada anterior à data de estreia entra em conta alguma (sem carga do passado). Antes dela a porta responde
`200` com `itens: []`.

## Resposta

```json
{
  "contrato_versao": "1",
  "fonte": "fast",
  "gerado_em": "2027-01-20T12:00:00-03:00",
  "sinal_de_vida": "2027-01-20T12:00:01-03:00",
  "data_de_estreia": "2027-01-05",
  "itens": [
    {
      "codigo": "P07.E.04",
      "recorte": { "empresa": null, "setor": "gravacao", "pessoa": null, "cliente": null, "ramo": null, "produto": null },
      "periodo": { "tipo": "mes", "inicio": "2027-01-05", "fim": "2027-01-31" },
      "valor": 97,
      "unidade": "%",
      "n_amostra": 100,
      "referencia_abrir": "https://fast-gravacoes-v2.vercel.app/packaging"
    }
  ]
}
```

- Cada indicador sai em **dois itens**: o total, com `"setor": null` (como o contrato pede: "mande sempre também o
  total sem detalhe"), e o do setor, com `"setor": "gravacao"`. O exemplo acima mostra só o do setor. O Promo 360 só
  aplica o item com setor depois que o cadastro de setores do DP chega a ele; até lá vale o total.
- `sinal_de_vida`: hora da leitura da base feita nesta chamada. Anda mesmo sem ordem nova; se a leitura
  falhar, a resposta é `503` `FONTE_INDISPONIVEL` (nunca `200` vazio escondendo erro).
- Item sem dado é **omitido**. Zero só sai quando foi medido (ex.: 0% aprovado em 50 peças gravadas).
- `periodo.inicio` é o dia 1 do mês ou a data de estreia, o que for mais tarde.

## Os seis números de entrada da Gravação

| Código | Nome do indicador | De onde sai no Fast | Já entrega? | Observação |
|---|---|---|---|---|
| `P07.E.01` | Ordens em risco de atraso | — | não | **Falta campo**: data-limite de despacho na ordem (`jobs` só tem `scheduled_date`, a data programada da gravação) e o valor da ordem |
| `P07.E.02` | Vai caber? Carga contra capacidade dos próximos 5 dias úteis | — | não | **Falta campo**: horas disponíveis por máquina e dia (`machines` não tem jornada nem capacidade) e tempo padrão por técnica (`jobs.estimated_duration` nasce 60 min fixo). `/porta/prazo-gravacao` mede outra coisa (dias de fila por unidades/dia) |
| `P07.E.03` | Ordens paradas aguardando arte ou material | — | não | **Falta campo**: estados "aguardando arte" e "aguardando material" com data (`jobs.status` não tem nenhum dos dois) |
| `P07.E.04` | Aprovação na primeira vez no mês | `packaging_tasks` (conferência do manuseio) + `jobs.lost_pieces` e `jobs.parent_job_id` | **sim** | Cálculo novo, feito na porta — ver abaixo |
| `P07.E.05` | Ordens em gravadora externa atrasadas | — | não | **Falta campo**: marcação de ordem em gravadora externa e data combinada de retorno (o Fast não registra gravação fora de casa) |
| `P07.E.06` | Custo de retrabalho e perdas no mês | — | não | **Falta campo**: valor em reais da peça reposta, da hora refeita e do frete de urgência. `production_losses` guarda só a quantidade de peças |

O que não é enviado aparece no Promo 360 como "aguardando implantação". Cada "falta campo" é item do
pedido da etapa 110 e entra em PR própria (mexe em banco).

### Como `P07.E.04` é calculado

Peças aprovadas na conferência sem retoque, sobre as peças gravadas, no mês corrente (fuso de São Paulo):

- entram as conferências do manuseio concluídas no período (`packaging_tasks.completed_at`);
- só ordens originais: ordem de retrabalho (`jobs.parent_job_id` preenchido) fica fora, porque peça
  retocada não é "de primeira";
- **aprovadas** = soma de `approved_quantity`;
- **gravadas** = soma de `received_quantity` + peças perdidas na gravação da mesma ordem
  (`jobs.lost_pieces`);
- `valor` = aprovadas ÷ gravadas, em %, com uma casa; `n_amostra` = peças gravadas.

Limites conhecidos: retoque feito na bancada sem registro de defeito não aparece; ordem arquivada
(concluída há mais de 180 dias) sai da tabela, o que não afeta o mês corrente.

## Erros

| Situação | Resposta |
|---|---|
| Chave ausente ou inválida | `401` |
| Data de estreia não configurada | `503` `PORTA_NAO_CONFIGURADA` |
| Base não respondeu | `503` `FONTE_INDISPONIVEL` |
| Método diferente de `GET` | `405` |
| Mais de 600 chamadas por minuto do mesmo IP | `429` |

Código: `supabase/functions/_shared/indicadores360.ts` (contas e formato, com testes em
`indicadores360.test.ts`) e `handleIndicadores360` em `supabase/functions/erp-api/index.ts`.
