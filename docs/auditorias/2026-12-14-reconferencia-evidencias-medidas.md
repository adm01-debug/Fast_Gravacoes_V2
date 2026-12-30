---
tipo: auditoria
data: 2026-12-14
escopo: docs/auditorias/2026-12-14-itens.csv (177 itens)
---

# Reconferencia de 14/12 — evidencias medidas

Este arquivo registra o que foi medido, comando por comando, para nao repetir a triagem
a cada sessao. Substitui os vereditos do CSV que nao se confirmaram.

## 1. "Modulos sem uso" (88 itens) — 83 sao falso positivo

Metodo: para cada item, procurar em `src` algum arquivo que importe o caminho do modulo
(`from '...<basename>'`), descontando o proprio arquivo.

- 83 de 88 **sao importados** em outro arquivo de `src`. O veredito "so barrel" do CSV
  nao se confirma.
- 5 sem import, todos legitimos:
  - `src/test/deno-modules.d.ts` e `src/types/recharts-lib.d.ts` — declaracoes globais de
    tipo, nao se importam.
  - `machine.schema.ts` — usado em `src/components/machines/MachineFormDialog.tsx`.
  - `operator.schema.ts` — usado em `src/components/operators/EditOperatorModal.tsx`.
  - `maintenance.schema.ts` — usado pelo barrel `src/features/production/index.ts` e pelos
    testes de schema.

Cluster OEE conferido a mao: `OEEStudiosTab.tsx:41,44` usa `StudioHealthMonitor` e
`StudioEfficiencyGrid`; os tres restantes (`MaterialEfficiencyChart`, `OEECalculationAudit`,
`OEEGaugeCard`) so aparecem no barrel `src/features/analytics/index.ts`.

## 2. "Design System" (75 itens) — 75 sao falso positivo

Mesmo metodo: **75 de 75** tem import em outro arquivo de `src`.

## 3. Itens restantes (14) — nenhum e trabalho perdido

| Item | Veredito medido |
| --- | --- |
| FG-0001 `useMediaQuery` | utilitario com teste, sem consumidor e sem `window.matchMedia` duplicado para religar |
| FG-0002 `assertNonNull` | utilitario de teste |
| FG-0004 `realtimeMock` | utilitario de teste |
| FG-0005 `recharts-lib.d.ts` | declaracao global |
| FG-0003 `deno-modules.d.ts` | declaracao global |
| FG-0165 `usePagination` | substituido por paginacao server-side (`usePaginatedJobs`) e corte manual em `ScanHistory` |
| FG-0163 branch protection | depende do dono (configuracao do repositorio) |
| FG-0169 Vercel bloqueado | resolvido: deploy `READY` em producao |
| FG-0172 F-011 canais TPM | falta credencial de provedor (dono) |
| FG-0173 banco ilegivel | resolvido: banco responde consultas |
| FG-0174 supressoes de lint | divida de qualidade, nao funcionalidade perdida |
| FG-0175 marcadores TODO | grep por `TODO&#124;FIXME&#124;XXX&#124;HACK` nao devolve marcador real |
| FG-0176 teste pulado | `describe.skipIf` sem credenciais de Supabase — correto manter |
| FG-0177 baseline de `any` | contadores no baseline declarado |

## 4. Pendencias parciais — estado medido

- **F-004/F-005/F-006**: codigo pronto (`supabase/functions/auth-hooks-password-verification`
  + `_shared/authHookSignature.ts` com testes). Falta apenas ligar
  `hook_password_verification_attempt` na configuracao de auth — mudanca de producao, dono.
- **F-009**: filtro por `techniqueId` na `main`. O cron promoveu em producao
  (`job_status_history`, queue -> ready em 08/12 as 16:00, 16:30 e 17:00). Falta uma
  promocao por tecnica feita por coordenacao; hoje nenhuma tecnica esta abaixo do alvo
  (BRD 3/3, DTF-A 3/3), entao nao ha o que promover sem mexer em configuracao.
- **F-011**: falta credencial do provedor de mensagem.

## 5. Infra — estado medido em 14/12

- Banco: responde consulta; 437 migrations aplicadas = 437 arquivos em `supabase/migrations`,
  ultima `20261214120000`.
- `security_events` com 9 colunas (contrato do #729).
- Funcoes `definer` com EXECUTE para `anon`: 2, ambas RPC publica intencional
  (`request_password_reset`, `get_public_tracking`) — #730 aplicado.
- Deploy de `main` (`49339000381`): `Apply DB Migrations` e `Deploy Edge Functions` success.
- Quality Gates de `main`: 7/7 success.
- Vercel: deployment de producao `READY`; `https://fast-gravacoes-v2.vercel.app` responde 200.
- Fila do GitHub Actions: havia runs de 05/12 presos no grupo de concorrencia mantendo todo
  o resto em `pending`. Runs mortos de branches ja mergeadas foram cancelados; a partir dai
  o gate de `main` rodou.

## 6. Como reconferir

```bash
# modulos sem uso: quais sao realmente orfaos
python3 - <<'PY'
import csv, os, re, subprocess
for area in ('Modulos sem uso', 'Design System'):
    rows = [r for r in csv.DictReader(open('docs/auditorias/2026-12-14-itens.csv')) if r['area'] == area]
    orf = []
    for r in rows:
        p = r['arquivo']
        if not os.path.exists(p):
            orf.append((r['id'], p, 'NAO_EXISTE')); continue
        sym = os.path.basename(p).split('.')[0]
        out = subprocess.run(['grep','-rn','--include=*.ts','--include=*.tsx','-E',
            f"from ['\\\"][^'\\\"]*{re.escape(sym)}['\\\"]", 'src'], capture_output=True, text=True).stdout
        if not [l for l in out.splitlines() if p not in l]:
            orf.append((r['id'], p, 'SEM_IMPORT'))
    print(area, len(rows), 'itens |', len(orf), 'sem import')
    for o in orf: print(' ', o[0], o[2], o[1])
PY
```

```sql
-- paridade de migrations
select count(*) as total, max(version) as ultima from supabase_migrations.schema_migrations;
```
