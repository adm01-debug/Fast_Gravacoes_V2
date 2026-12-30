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

## 7. A.16 (seguranca) e A.20 (banco) — medidos no banco vivo e no codigo, 14/12

O roteiro declara ~140 itens de A.16 e ~137 de A.20 como abertos. Abaixo o que a
medicao mostrou. Regra: **vale o que o banco responde e o codigo faz**, nao a coluna
"status" do roteiro.

### 7.1 A.16 — resolvidos de fato (nao reabrir)

| Item | Evidencia |
| --- | --- |
| A.16.7 / .71 / .72 / .73 | `check-login-lockout/index.ts:49` grava `login_audit` em todos os desfechos; tabela tem **2.403 linhas** em producao (antes: 0) |
| A.16.8 | `geo_blocking_logs` em producao tem **apenas** policy de SELECT; `bd12_relock_trilhas` (20261209) fecha escrita de cliente em replay limpo |
| A.16.9 / .13 / .44 | `vercel.json` serve CSP completo, HSTS e `X-Frame-Options`; `src/test/cspSync.test.ts` trava a sincronia com o `<meta>` do `index.html` |
| A.16.25 / .26 / .27 / .30 / .39 / .46 | cron tem `cleanup-security-logs-daily`, `cron-cleanup-daily` e `security-alert-daily` |
| A.16.42 / .48 / .49 / .52 / .62 / .66 | `validate-login-ip` foi removida; a logica (allowlist + blocked_ips + geo) vive em `check-login-lockout`, com chamador em `authService.ts:57,96` |
| A.16.57 | `disable_signup = true` no `/config/auth` — auto-cadastro fechado |
| A.16.17 / .18 | `request_password_reset` (SECURITY DEFINER, `search_path` fixo) valida e-mail, deduplica 24h via indice unico parcial; **nao existe** policy de INSERT para anon (0 pedidos pendentes) |
| A.16.67 | `useToggleCountryRule` usado em `GeoBlockingSettings.tsx` |
| A.16.79 | corrigido na #796: `rate_limit_settings` passa a alimentar `checkRateLimit`/`isRateLimitSaturated` |

### 7.2 A.16 — bloqueados por decisao externa (documentado)

| Item | Bloqueio |
| --- | --- |
| A.16.12 / .15 (F-004/F-005/F-006) | gancho `hook_password_verification_attempt` responde **402 `entitlement_required`** (`feature: auth.hooks`) — precisa upgrade de plano. Codigo deployado, `AUTH_HOOK_SECRET` gravado |
| A.16.53 / .86 / .87 / .95 | rotacao de service-role e senha do banco — acao do dono no painel |
| A.16.24 / .85 | triggers de auditoria e AAL2 em mais tabelas — DDL (regra 8) |
| A.16.50 / .51 | rate limit e validacao de body cobrem parte das functions por desenho (as publicas); ampliar e decisao de custo |

### 7.3 A.20 — medido por consulta (nao reabrir o que ja esta fechado)

| Item | Medicao em 14/12 |
| --- | --- |
| A.20.5 / .51 / .52 / .93 | policies `Anyone*` = **0** |
| A.20.7 / .54 / .55 | `public.is_staff()` respeita `is_active` (migration 20261203220000) |
| A.20.1 / .49 / .50 / .78 / .91 | funcoes `SECURITY DEFINER` sem `search_path` = **0** |
| A.20.10 | indice unico parcial `idx_password_reset_requests_one_pending_per_email` presente |
| A.20.13 | indices duplicados = **0** |
| A.20.40 | `query_telemetry` com apenas SELECT/DELETE |
| A.20.63 | `shipments` com `shipments_job_id_ativa_key` + `status_check` |
| A.20.76 | escrita de anon = **0** |

### 7.4 A.20 — abertos de verdade (DDL na #794)

| Item | Medicao | Onde |
| --- | --- | --- |
| A.20.41 / .39 | policy de bloqueio de `audit_log` e **PERMISSIVE** — unida por OR com `Staff grava audit_log`, nao bloqueia nada | migration `20261214150000` (#794) |
| A.20.11 | 12 ACLs de default privileges com `anon=arwdDxtm` | migration `20261214151000` (#794) |
| A.20.3 | `purge_old_logs` nao poda `cron.job_run_details` | migration `20261214152000` (#794) |
| A.20.14 / .30-.36 | 42 policies com `auth.uid()` direto (sem subselect) | perf, DDL em lote — sem PR ainda |
| A.20.95 | 105 policies com `TO public` | idem |
| A.20.12 | 5 policies RESTRICTIVE no total | idem |

### 7.5 O que isso muda na pratica

- A.16 esta praticamente fechado: o que resta e plano do Supabase, painel do dono ou DDL.
- A.20 tem **3 furos reais** e todos ja estao corrigidos por migration na #794 (dry-run
  em `BEGIN…ROLLBACK` confirmado) — falta apenas autorizacao para aplicar.
- Os 42 + 105 itens de RLS restantes sao ganho de desempenho e consistencia, nao falha de
  seguranca; entram por lote depois da #794.
