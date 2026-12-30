---
tipo: analise
assunto: substituição do Bitrix24
medido_em: 2026-12-27
base: origin/main
---

# O que ainda depende do Bitrix24 no Fast_Gravacoes_V2

O dono pediu para mapear exaustivamente o que hoje depende do Bitrix24 e só desligar depois
que o substituto estiver funcionando. Este documento responde a pergunta central — **o que
ainda depende do Bitrix hoje neste sistema** — e não se repete no mapa de migração
(`docs/substituicao-bitrix24.md`, que lista etapas e o que veio do Bitrix para o banco).

## As três contagens não medem a mesma coisa

| Medição | Valor | O que conta |
|---|---|---|
| `gh api search/code?q=bitrix+repo:adm01-debug/Fast_Gravacoes_V2` (`.total_count`) | **110** | arquivos indexados pelo GitHub que contêm a palavra |
| `git grep -il bitrix origin/main \| wc -l` | **118** | arquivos do repositório que contêm a palavra (inclui arquivos não indexados pela busca e docs) |
| código de aplicação (`src/` + `supabase/functions/`) | **10** | arquivos que rodam em produção e citam o nome |

A matriz do coordenador cita "110" para este sistema e o mapa de 23/12 cita outro número
porque **conta portas** (Edge Functions), não arquivos. Nenhum dos três números mede
dependência: o sistema pode ter um arquivo citando Bitrix em comentário e nenhuma chamada.

## Resposta: nenhuma chamada à API do Bitrix sai do código de aplicação

- `git ls-tree -r --name-only origin/main supabase/functions/` → **41 funções**; a lista não
  contém nenhuma com "bitrix" no nome, e nenhuma faz requisição a `bitrix24.com`.
- Existe teste de regressão que impede a migração de agenda de voltar a chamar o Bitrix:
  `src/test/syncAgendaSemBitrix24Migration.test.ts`.
- Os **10 arquivos de aplicação** que citam o nome o fazem por um destes motivos, todos
  legítimos:

| Arquivo | Por que ainda existe a palavra | Precisa mudar? |
|---|---|---|
| `src/components/integrations/IntegrationHub.tsx:126` | comentário: o hub aponta para a tela do CRM, sem duplicar pipeline | não |
| `src/features/crm/services/crmService.ts:8` | comentário: "CRM nativo — substitui o funil que vivia no Bitrix24" | não |
| `src/features/crm/services/crmService.ts:80` | comentário: o mapa de estágios que era do Bitrix | não |
| `src/pages/CrmPipelinePage.tsx:354` | rótulo de procedência: `origem === 'importado_bitrix'` → "Importado do Bitrix24" | não — sem ele não se distingue dado legado de dado novo |
| `src/pages/CrmPipelinePage.tsx:464` | comentário citando o script de migração do CRM | não |
| `src/integrations/supabase/types.ts` | tipo **gerado** das tabelas `bitrix24_*` | só some quando as tabelas saírem |
| `supabase/functions/_shared/promo-tarefas/contratos.gerado.ts:1232,1242` | contrato de evento do Singu: `bitrix_contact_id` / `importacao_bitrix` como marcador de **carga em massa** | não — é o Singu dizendo "não emitir evento para carga", não uma chamada ao Bitrix |
| `src/features/crm/services/crmService.test.ts` | teste do mapa de estágios | não |
| `src/test/agendarSyncCadastrosMigration.test.ts` | teste da migração de agenda | não |
| `src/test/syncAgendaSemBitrix24Migration.test.ts` | **guarda**: impede a agenda de voltar a chamar o Bitrix | manter |
| `src/test/routePathMaps.test.ts` | teste que cita a rota antiga para garantir que ela redireciona | manter |

**Conclusão:** do lado do Fast, a substituição **já está feita na camada que executa**. O que
restou é (a) rótulo de procedência do dado, que precisa existir para não confundir registro
antigo com novo, e (b) tabelas de espelho no banco.

## Tabelas `bitrix24_*` que continuam no banco

Não têm leitor no código de aplicação (zero resultados em `src/` e `supabase/functions/`).
São espelho de dado histórico e servem de auditoria.

| Tabela | Observação |
|---|---|
| `bitrix24_deals` | espelho de negócios trazidos do Bitrix |
| `bitrix24_contacts` | espelho de contatos |
| `bitrix24_companies` | espelho de empresas |
| `bitrix24_tasks` / correlatas | espelho de tarefas |

Remover essas tabelas é **deleção de dado** e exige conferência com o dono: se algum relatório
histórico ainda consultar, a remoção apaga o histórico. Ficam como estão até essa conferência.

## Dívida registrada, não resolvida aqui

1. **Tela de parâmetros de negócio.** O painel que editava os parâmetros veio junto com
   `IntegracaoBitrix.tsx`, que foi removido. `bitrix_spa_ocorrencias_id` **não** é lido pelo
   Fast — a meta de OTIF/SLA do Fast vem de `computeSla` + `packaging_sla_overrides`
   (`src/pages/PackagingDashboard.tsx:56-61`). A tela que falta é do produto **promo-tarefas**,
   não deste sistema.
2. **Regra "nenhuma funcionalidade nova depende do Bitrix"** — **resolvida em 27/12** pela PR
   [#1328](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/1328): `scripts/automacao/trava-bitrix.mjs`
   roda no job `Tests` do `ci.yml` e falha quando aparece URL/API `bitrix24.com|.ru` fora dos 10 arquivos
   legados acima. Menção em comentário ou rótulo de procedência não dispara — a trava distingue dependência
   de menção. Prova negativa: arquivo com `fetch("https://api.bitrix24.com/...")` derruba o script com
   exit 1.

## Como reconferir

```bash
git grep -il bitrix origin/main | wc -l                       # total citando a palavra
git grep -il bitrix origin/main -- src supabase/functions     # código que executa
git ls-tree -r --name-only origin/main supabase/functions/ | grep -i bitrix   # deve ser vazio
```
