# PLANO-150 — Refinamento de Design — Fast Gravações V2

**TOTAL REAL: 89 etapas.**

Por quê menos que 150: as 51 rotas protegidas por login não puderam ser renderizadas nesta sessão (sem credencial de teste no ambiente — regra do briefing). O inventário de código (Fase 1 da `AUDITORIA.md`) é exaustivo sobre `src/**/*.tsx` (1731 arquivos) nas 14 dimensões pedidas, e as 89 etapas abaixo cobrem 100% dos padrões medidos com evidência real (arquivo:linha, contagem) nessas dimensões, incluindo os arquivos que concentram cada problema nas telas das tarefas mais frequentes (Fase 0). O que falta para chegar a 150 são passes **tela a tela** de "espaço vazio" e "quebra de design" nas 51 rotas autenticadas — que exigem ver a tela renderizada (não dá para inventar um achado de proporção visual sem ver a tela, e a regra do briefing proíbe inventar achado para fechar número). Esses passes ficam no "Backlog além das 150" como tarefa, não como etapa fantasma.

Nenhuma etapa desta lista é genérica: cada uma cita arquivo:linha ou um padrão de busca verificável, e cada uma pode ser mergeada sozinha (dependências são explícitas).

## Índice por onda

| Onda | Etapas | Qtd |
|---|---|---|
| 1 — Quebras de design | — | 0 (nenhuma quebra confirmada visualmente nas 4 rotas públicas vistas; as protegidas estão no backlog) |
| 2 — Fundação (escala e tokens no código) | E001–E014 | 14 |
| 3 — Fontes e proporções globais | E015–E020 | 6 |
| 4 — Componentes base | E021–E028 | 8 |
| 5 — Telas das tarefas frequentes | E029–E048 | 20 |
| 6 — Demais telas | E049–E063 | 15 |
| 7 — Estados e retorno | E064–E071 | 8 |
| 8 — Navegação e acessibilidade | E072–E076 | 5 |
| 9 — Responsivo, textos e formatos | E077–E084 | 8 |
| 10 — Blindagem | E085–E089 | 5 |
| **Total** | | **89** |

## Se só der para fazer 15 (as primeiras, por impacto)

E001, E004, E005, E006, E007, E012, E009, E013, E014, E017, E029, E030, E031, E032, E072.

---

## Onda 2 — Fundação (escala e tokens no código)

### E001 — Banir texto abaixo de 12px do token de tamanho
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 1.277 textos em `text-[10px]`/`text-[11px]`, abaixo do piso de legibilidade de 12px.
* Usuário percebe: texto de painel de trabalho (Kanban, manutenção, rastreabilidade) deixa de ficar espremido e ilegível.
* Evidência: `grep -roE "text-\[(10|11)px\]" src --include="*.tsx" | wc -l` → 1.277; top arquivos em `AUDITORIA.md` Fase 1, item 1.
* Mudança: `text-[10px]` e `text-[11px]` → `text-xs` (12px), conforme PADRAO-ALVO.
* Arquivos: padrão de busca `text-\[(10|11)px\]` em `src/**/*.tsx` (257 arquivos).
* Aceite: `grep -rE "text-\[(10|11)px\]" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: A · Esforço: G · Risco: B
* Depende de: —
* Status: [ ]

### E002 — Confirmar e tratar o uso real da fonte Inter
* Onda: 2 Fundação
* Tipo: Correção
* Problema: `Inter` (7 pesos) é carregada no `index.html` mas não está em `fontFamily` de `tailwind.config.ts` (só `Outfit`/`JetBrains Mono`).
* Usuário percebe: carregamento de página mais leve se a fonte for órfã (menos uma requisição e 7 variações de peso).
* Evidência: `index.html:63` (link do Google Fonts) × `tailwind.config.ts:33-37` (fontFamily sem `Inter`).
* Mudança: se não houver uso real (buscar `font-\['?Inter` e `fontFamily:.*Inter` em todo `src`), remover `Inter` do link do `index.html`; se houver uso, declarar `inter` em `tailwind.config.ts` como família nomeada.
* Arquivos: `index.html`, `tailwind.config.ts`; busca `grep -rn "Inter" src`.
* Aceite: `grep -rn "Inter" index.html tailwind.config.ts src` mostra uso consistente (ou a família declarada, ou removida do link).
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E003 — Reduzir pesos de fonte em uso de 5 para 4
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: `font-medium`, `font-semibold`, `font-bold`, `font-extrabold`, `font-black` convivem — 5 pesos ativos, meta é 4.
* Usuário percebe: hierarquia de peso mais previsível entre telas.
* Evidência: `grep -roE "font-(medium|semibold|bold|extrabold|black)" src --include="*.tsx" | sort | uniq -c`.
* Mudança: `font-extrabold` → `font-bold` (títulos de página) ou `font-black` (números de destaque), conforme o papel do texto.
* Arquivos: padrão de busca `font-extrabold`.
* Aceite: `grep -rE "font-extrabold" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E004 — Consolidar cor de sucesso em token semântico
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: tons de verde cru (`bg-green-*`, `text-green-*`, `border-green-*`) usados em vez do token `success`.
* Usuário percebe: nada muda visualmente se o token `success` já tiver o mesmo tom; ganha consistência entre tema claro/escuro.
* Evidência: `text-green-500`(82) `bg-green-500`(75) `text-green-400`(66) `border-green-500`(46) `bg-green-600`? (ver `AUDITORIA.md` Fase 1, item 6) — soma > 250 ocorrências.
* Mudança: `bg-green-500`→`bg-success`, `text-green-500`→`text-success`, `border-green-500`→`border-success` (e tons -400/-600 para a variante `/90`, `/10` etc. do token).
* Arquivos: padrão de busca `(bg|text|border)-green-[0-9]{2,3}`.
* Aceite: `grep -rE "(bg|text|border)-green-[0-9]{2,3}" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E005 — Consolidar cor de erro/destrutivo em token semântico
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: tons de vermelho cru (`bg-red-*`, `text-red-*`, `border-red-*`) usados em vez de `destructive`.
* Usuário percebe: mensagens de erro e indicadores de falha com uma única cor de vermelho em todo o sistema.
* Evidência: `bg-red-500`(65) `text-red-500`(62) `text-red-400`(55) `border-red-500`(48).
* Mudança: `*-red-*` → `*-destructive` (ou `/opacity` do token conforme tom).
* Arquivos: padrão de busca `(bg|text|border)-red-[0-9]{2,3}`.
* Aceite: `grep -rE "(bg|text|border)-red-[0-9]{2,3}" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E006 — Consolidar cor de alerta em token `warning`
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: `bg-yellow-*`/`bg-amber-*`, `text-yellow-*`/`text-amber-*` usados em vez de `warning`.
* Usuário percebe: alertas (manutenção vencendo, estoque baixo) com uma cor âmbar única e reconhecível.
* Evidência: `bg-yellow-500`(32) `text-yellow-500`(31) `text-orange-400`(37, avaliar se é alerta ou ação) `text-yellow-400`(22) `border-yellow-500`(20) `border-amber-500`(12).
* Mudança: `*-yellow-*`/`*-amber-*` → `*-warning`.
* Arquivos: padrão de busca `(bg|text|border)-(yellow|amber)-[0-9]{2,3}`.
* Aceite: `grep -rE "(bg|text|border)-(yellow|amber)-[0-9]{2,3}" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: M · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E007 — Consolidar cor informativa em token `info`
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: `bg-blue-*`, `text-blue-*`, `border-blue-*` usados em vez de `info`.
* Usuário percebe: indicadores informativos (status "em andamento", dica) com uma cor azul única.
* Evidência: `bg-blue-500`(78) `text-blue-500`(61) `text-blue-400`(40) `border-blue-500`(44).
* Mudança: `*-blue-*` → `*-info` (quando não for cor de gráfico categórico — ver E019).
* Arquivos: padrão de busca `(bg|text|border)-blue-[0-9]{2,3}`, excluindo arquivos de gráfico listados em E019.
* Aceite: `grep -rE "(bg|text|border)-blue-[0-9]{2,3}" src --include="*.tsx" | grep -v -f backlog-graficos.txt | wc -l` retorna 0.
* Impacto: M · Esforço: M · Risco: B
* Depende de: E019
* Status: [ ]

### E008 — Remover hex/rgb cru dentro de `.tsx` (fora de etiquetas de impressão)
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 227 cores hexadecimais cruas em `.tsx`, deveriam ser 0 — tudo via token/CSS var.
* Usuário percebe: cores consistentes entre tema claro e escuro (hex cru não respeita o tema).
* Evidência: top arquivos `AuthPage.tsx`(14) `SPCControlChart.tsx`(9) `ExecutiveChartsRow1.tsx`(9) `OperatorPerformanceTab.tsx`(9) `KPIOverviewTab.tsx`(7) `JobCostsTab.tsx`(7) `VirtualSensorPanel.tsx`(6) `celebration.tsx`(6).
* Mudança: hex → `hsl(var(--token))` ou classe Tailwind semântica equivalente.
* Arquivos: padrão de busca `#[0-9a-fA-F]{3,8}` em `src/**/*.tsx`, excluindo `LotLabelPrint.tsx` e `PackagingThermalLabel.tsx` (ver E009).
* Aceite: `grep -rE "#[0-9a-fA-F]{3,8}" src --include="*.tsx" | grep -v "LotLabelPrint\|PackagingThermalLabel" | wc -l` retorna 0.
* Impacto: M · Esforço: G · Risco: B
* Depende de: —
* Status: [ ]

### E009 — Confirmar necessidade de hex cru em etiquetas de impressão
* Onda: 2 Fundação
* Tipo: Correção
* Problema: `LotLabelPrint.tsx`(7) e `PackagingThermalLabel.tsx`(7) usam hex cru — pode ser exigência de impressão térmica/PDF que não resolve `hsl(var(--x))`.
* Usuário percebe: nenhum, se a impressão já funciona; evita quebrar etiqueta ao tentar "corrigir" sem necessidade.
* Evidência: `grep -n "#[0-9a-fA-F]" src/components/traceability/LotLabelPrint.tsx src/features/packaging/components/PackagingThermalLabel.tsx`.
* Mudança: documentar no próprio arquivo (comentário) por que o hex é necessário ali, ou migrar se o motor de impressão aceitar `hsl()`.
* Arquivos: `src/components/traceability/LotLabelPrint.tsx`, `src/features/packaging/components/PackagingThermalLabel.tsx`.
* Aceite: comentário presente explicando a exceção, ou hex removido com etiqueta testada visualmente.
* Impacto: B · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

### E010 — Criar paleta de gráfico nomeada (cores categóricas de chart)
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: ~80 combinações de cor crua (`cyan`, `purple`, `rose`, `teal` etc.) usadas como séries de gráfico, sem nome/papel.
* Usuário percebe: gráficos continuam coloridos, mas a paleta fica previsível e documentada (mesma cor = mesma categoria em todo o sistema).
* Evidência: 89 combinações cor+tom distintas no total (`AUDITORIA.md` item 6); subconjunto usado em componentes de gráfico (`features/analytics/components/**`).
* Mudança: declarar `--chart-1`…`--chart-6` (ou quantas séries forem necessárias) em `src/index.css` e mapear em `tailwind.config.ts`; migrar os componentes de gráfico para usar os tokens nomeados.
* Arquivos: `src/index.css`, `tailwind.config.ts`, `src/features/analytics/components/**/*.tsx`.
* Aceite: `--chart-*` declarado em `src/index.css`; ao menos 1 componente de gráfico migrado como prova de conceito.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

### E011 — Reduzir raio de borda para 4 papéis
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 9 valores de `rounded-*` + 2 arbitrários em uso; meta é 4.
* Usuário percebe: cantos de card/modal/botão mais consistentes entre telas.
* Evidência: `rounded-sm`(31) `rounded-none`(9) `rounded-2xl`(56) `rounded-3xl`(7) `rounded-[2px]`(2) `rounded-[11px]`(1) — candidatos a migrar.
* Mudança: `rounded-sm`→`rounded-md`; `rounded-2xl`→`rounded-xl`; `rounded-3xl`→`rounded-2xl` só se for elemento de destaque de vitrine, senão `rounded-xl`; arbitrários → papel mais próximo.
* Arquivos: padrão de busca `rounded-(sm|2xl|3xl)\b|rounded-\[`.
* Aceite: `grep -rE "rounded-(sm|3xl)\b|rounded-\[" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: B · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E012 — Reduzir sombra para 3 papéis + 1 exceção de marca documentada
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 17 valores de `shadow-*`, 6 com cor crua embutida.
* Usuário percebe: elevação visual mais previsível; hover de card não "pisca" cores diferentes tela a tela.
* Evidência: `shadow-amber-500/5` (`PendingJobsView.tsx:213`), `shadow-blue-500/10` (`TechnicalTelemetryPanel.tsx:132,147`), `shadow-red-500/20` (`SafetyAlert.tsx:37`), `shadow-black/5` (`ThemeToggle.tsx:105`, `LanguageSwitcher.tsx:28`), `shadow-emerald-500/10`/`shadow-amber-500/10`/`shadow-rose-500/10` (`BIAIInsights.tsx:236-238`).
* Mudança: remover cor da sombra, manter só `shadow-{sm,md,lg}`; a distinção de "tipo" (alerta/sucesso/erro) fica na cor da borda/fundo do elemento, já tokenizada.
* Arquivos: os 7 listados acima.
* Aceite: `grep -rE "shadow-(black|amber|rose|red|orange|emerald|blue)" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E013 — Criar escala nomeada de z-index e migrar os 15+ valores soltos
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 8 componentes distintos reinventam `z-[100]`/`z-[9999]` para sobreposições diferentes, sem escala documentada — risco real de um overlay tampar outro.
* Usuário percebe: toasts, barra de progresso, menu de atalhos e indicador de swipe param de competir por camada.
* Evidência: `TopProgressBar.tsx:66` (`z-[9999]`), `ThemeToggle.tsx:27` (`z-[9999]`), `KeyboardShortcuts.tsx:262`, `SwipeIndicator.tsx:82`, `CelebrationMoment.tsx:147`, `FeedbackProvider.tsx:59`, `OnboardingTour.tsx:101`, `DraggableWidget.tsx:43,49` (todos `z-[100]`/`z-[110]`), `Breadcrumbs.tsx:170` (`z-[70]`), `KioskIdleOverlay.tsx:12` (`z-[80]`), `AppSidebar.tsx:127` (`z-[45]`), `accessibility/index.tsx:24` (`z-[200]`).
* Mudança: aplicar a escala nomeada do PADRAO-ALVO (`z-dropdown`=10 … `z-progressbar`=60) via classe utilitária ou `z-[var(--z-x)]`.
* Arquivos: os 12 listados acima.
* Aceite: `grep -rE "z-\[[0-9]+\]" src --include="*.tsx" | wc -l` retorna 0 (todos migrados para token nomeado).
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E014 — Forçar duração de transição entre 150–250ms nas interações comuns
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: `duration-500`(47), `duration-700`(1) e `duration-1000`(14) usados em hover/abrir-fechar, acima da meta de 150–250ms.
* Usuário percebe: hover e transições de UI respondem mais rápido, sem parecer "pesado".
* Evidência: `grep -roE "duration-(500|700|1000)" src --include="*.tsx" | sort | uniq -c`.
* Mudança: `duration-500`/`duration-700` → `duration-300`; `duration-1000` revisar um a um — manter só se for animação de destaque deliberada (documentar a exceção no arquivo).
* Arquivos: padrão de busca `duration-(500|700|1000)`.
* Aceite: `grep -rE "duration-(500|700)\b" src --include="*.tsx" | wc -l` retorna 0; ocorrências restantes de `duration-1000` têm comentário de exceção.
* Impacto: B · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

---

## Onda 3 — Fontes e proporções globais

### E015 — Padronizar alturas de controle para 3 papéis
* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: 7 alturas de controle em uso (`h-7` a `h-14`, 28–56px), sem hierarquia declarada.
* Usuário percebe: campo e botão na mesma linha sempre com a mesma altura; menos "degrau" visual entre controles próximos.
* Evidência: `h-7`(120) `h-9`(103) `h-14`(26) — candidatos a migrar; `h-8`(320) `h-10`(163) `h-11`(34)/`h-12`(206) ficam como os 3 papéis (pequeno/padrão/grande).
* Mudança: `h-7`→`h-8`; `h-9`→`h-10`; `h-14`→`h-12`.
* Arquivos: padrão de busca `\bh-(7|9|14)\b` em componentes de controle (botão, input, select — excluir onde `h-N` é altura de ícone/avatar, não de controle).
* Aceite: revisão manual por amostra de 10 arquivos confirma migração sem quebra visual; `grep` do padrão em componentes de formulário/botão retorna 0.
* Impacto: M · Esforço: G · Risco: M
* Depende de: E021
* Status: [ ]

### E016 — Padronizar padding de card para 3 papéis
* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: 7 valores de padding de card/bloco em uso (`p-2` a `p-10`).
* Usuário percebe: respiro interno de card mais previsível entre telas.
* Evidência: `p-5`(11) `p-10`(2) — migração direta; `p-2`(275)/`p-3`(427) avaliados caso a caso para fusão com `p-4`.
* Mudança: `p-5`→`p-4` ou `p-6` (o mais próximo visualmente); `p-10`→`p-8`.
* Arquivos: padrão de busca `\bp-(5|10)\b`.
* Aceite: `grep -rE "\bp-(5|10)\b" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E017 — Padronizar largura de container de página para 2 papéis
* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: 10 valores de `max-w-*` distintos em containers de página, sem padrão único.
* Usuário percebe: formulários e telas de detalhe com a mesma largura máxima em todo o sistema — nem "engolido" na tela grande, nem apertado.
* Evidência: `max-w-md`(13) `max-w-2xl`(8) `max-w-lg`(3) `max-w-3xl`(3) `max-w-xs`(2) `max-w-7xl`(2) `max-w-xl`(1) `max-w-sm`(1) `max-w-screen-2xl`(1) `max-w-4xl`(1), todos em `src/pages/*.tsx`.
* Mudança: telas de formulário/leitura única → `max-w-2xl`; telas de lista/painel → `max-w-7xl`, conforme PADRAO-ALVO.
* Arquivos: `src/pages/*.tsx` — padrão de busca `max-w-(md|lg|3xl|xs|xl|sm|screen-2xl|4xl)` nesse diretório.
* Aceite: confirmação visual por amostra de 5 páginas (NÃO VERIFICADO até haver acesso autenticado — ver backlog) antes do merge final; `grep` confirma só 2 valores em `src/pages/*.tsx`.
* Impacto: M · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E018 — Cortar o teto de número de destaque em telas de trabalho para 32px
* Onda: 3 Fontes e proporções globais
* Tipo: Ajuste
* Problema: número de destaque em painel de trabalho usando `text-6xl` (60px), acima do teto de 32px do PADRAO-ALVO.
* Usuário percebe: o número mais importante da tela continua sendo o maior elemento, mas sem desproporção em relação ao resto do painel.
* Evidência: `src/features/analytics/components/oee/OEESimulatorPanel.tsx:58`.
* Mudança: `text-6xl` → `text-3xl` (30px) nesse valor de destaque.
* Arquivos: `src/features/analytics/components/oee/OEESimulatorPanel.tsx`.
* Aceite: `grep -n "text-6xl" src/features/analytics/components/oee/OEESimulatorPanel.tsx` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E019 — Confirmar e isolar `text-6xl` decorativo (watermark) como exceção de marca
* Onda: 3 Fontes e proporções globais
* Tipo: Correção
* Problema: `text-6xl` também aparece como marca d'água decorativa ("FAST", opacidade 10%) em `OEEStudiosTab.tsx:138` — não é o mesmo caso de E018, mas precisa ficar documentado para não ser "corrigido" por engano numa varredura futura.
* Usuário percebe: nenhuma mudança visual; evita regressão futura.
* Evidência: `src/features/analytics/components/oee/OEEStudiosTab.tsx:138` (`text-6xl opacity-10 select-none`).
* Mudança: adicionar comentário no arquivo marcando como exceção de marca (decorativo, não é número de destaque real).
* Arquivos: `src/features/analytics/components/oee/OEEStudiosTab.tsx`.
* Aceite: comentário presente na linha.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E020 — Confirmar cobertura de `tabular-nums` em colunas numéricas de tabela
* Onda: 3 Fontes e proporções globais
* Tipo: Correção
* Problema: regra do PADRAO-ALVO exige `tabular-nums` + alinhamento à direita em toda coluna numérica; cobertura real não verificada.
* Usuário percebe: números de tabela (quantidade, custo) alinham e não "dançam" entre linhas.
* Evidência: `grep -rl "tabular-nums" src/components/ui/table.tsx src/features/**/*.tsx src/components/**/*.tsx | wc -l` (a rodar — não medido nesta rodada).
* Mudança: aplicar `tabular-nums text-right` nas células numéricas que não tiverem.
* Arquivos: padrão de busca em arquivos que renderizam `<TableCell>` com valor numérico sem `tabular-nums`.
* Aceite: amostra de 10 tabelas confirma `tabular-nums` em toda coluna numérica.
* Impacto: B · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

---

## Onda 4 — Componentes base

### E021 — Remover as 7 variantes órfãs do `Button`
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: `Button` declara 17 variantes; 7 (`gradient-subtle`, `gradient-intense`, `gradient-secondary`, `gradient-success`, `glow`, `premium`, `subtle`) têm zero uso real fora do próprio arquivo e da vitrine do design system.
* Usuário percebe: nenhuma mudança visual (as variantes não são usadas); ganha-se manutenção e clareza de qual botão usar.
* Evidência: `src/components/ui/button.tsx:44-113`; `grep -rl 'variant="(gradient-subtle|gradient-intense|gradient-secondary|gradient-success|glow|premium|subtle)"' src --include="*.tsx" | grep -v "components/ui/button.tsx\|design-system"` retorna 0 arquivos.
* Mudança: remover as 7 variantes do objeto `variants.variant` em `button.tsx`; remover as seções correspondentes do catálogo (`ButtonsSection.tsx`) ou marcá-las como "descontinuado".
* Arquivos: `src/components/ui/button.tsx`, `src/components/design-system/sections/ButtonsSection.tsx`.
* Aceite: `grep -c "gradient-subtle\|gradient-intense\|gradient-secondary\|gradient-success\|premium:" src/components/ui/button.tsx` retorna 0; `npm run typecheck` e `npm run build` passam.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E022 — Documentar `gradient` e `glass` como exceção única de marca (ou migrar)
* Onda: 4 Componentes base
* Tipo: Correção
* Problema: variantes `gradient` (2 usos reais) e `glass` (1 uso real) sobrevivem à limpeza de E021, mas competem com `default` como "ação primária" se não forem documentadas.
* Usuário percebe: nenhuma mudança visual nos 3 lugares reais; evita que alguém crie um 4º uso "porque já existe a variante".
* Evidência: `grep -rln 'variant="gradient"' src --include="*.tsx" | grep -v "components/ui/button.tsx\|design-system"` (2 arquivos); `variant="glass"` (1 arquivo).
* Mudança: comentário em `button.tsx` explicando que `gradient`/`glass` são exceções de marca para os 3 usos existentes, não uma opção geral de "ação primária".
* Arquivos: `src/components/ui/button.tsx`.
* Aceite: comentário presente acima da declaração de cada variante.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E021
* Status: [ ]

### E023 — Unificar `outline` e `secondary` como único "botão secundário"
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: `outline` e `secondary` são visualmente parecidos e ambos competem pelo papel de "ação secundária" — hierarquia do PADRAO-ALVO pede 1 papel por nível.
* Usuário percebe: menos ambiguidade entre dois botões "quase iguais" na mesma tela.
* Evidência: `src/components/ui/button.tsx` — `outline`("border-2 border-border bg-transparent...") e `secondary`("bg-muted text-foreground border border-border...") declarados lado a lado.
* Mudança: escolher `secondary` como canônico (mais usado em formulário), redirecionar os usos de `outline` que forem "ação secundária" (manter `outline` só onde for literalmente um botão de contorno sem fundo, ex. filtro).
* Arquivos: `src/components/ui/button.tsx`; levantar usos de `variant="outline"` para decidir caso a caso.
* Aceite: decisão registrada em comentário no arquivo; nenhuma tela com os dois lado a lado para a mesma hierarquia (amostra manual).
* Impacto: M · Esforço: M · Risco: M
* Depende de: E021
* Status: [ ]

### E024 — Aplicar escala de raio (E011) aos componentes `ui/`
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: primitivas compartilhadas (`card.tsx`, `dialog.tsx`, `input.tsx`, `popover.tsx` etc.) podem usar os valores de raio fora dos 4 papéis definidos em E011.
* Usuário percebe: cantos consistentes em todo modal/campo/card do sistema de uma vez (efeito cascata).
* Evidência: `grep -n "rounded-" src/components/ui/{card,dialog,input,popover,select}.tsx`.
* Mudança: migrar os valores encontrados para os 4 papéis do PADRAO-ALVO.
* Arquivos: `src/components/ui/card.tsx`, `dialog.tsx`, `input.tsx`, `popover.tsx`, `select.tsx`.
* Aceite: `grep -rE "rounded-(sm|3xl)\b" src/components/ui/*.tsx | wc -l` retorna 0.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E011
* Status: [ ]

### E025 — Aplicar escala de sombra (E012) aos componentes `ui/`
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: `dialog.tsx`, `popover.tsx`, `dropdown-menu.tsx` podem ter sombras fora dos 3 papéis definidos em E012.
* Usuário percebe: elevação de modal/menu consistente em todo o sistema (efeito cascata).
* Evidência: `grep -n "shadow-" src/components/ui/{dialog,popover,dropdown-menu,card}.tsx`.
* Mudança: migrar para `shadow-{sm,md,lg}` conforme o papel do componente (popover=sm, card=md, modal=lg).
* Arquivos: `src/components/ui/dialog.tsx`, `popover.tsx`, `dropdown-menu.tsx`, `card.tsx`.
* Aceite: `grep -rE "shadow-(black|amber|rose|red|orange|emerald|blue)" src/components/ui/*.tsx | wc -l` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E012
* Status: [ ]

### E026 — Padronizar alturas de `Button`/`Input`/`Select` nos 3 papéis (E015)
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: `button.tsx` declara tamanhos (`size: { default: h-10, sm: h-9, lg: h-11 ... }`) que não batem 1:1 com os 3 papéis do PADRAO-ALVO (32/40/44-48px).
* Usuário percebe: campo e botão lado a lado sempre com a mesma altura.
* Evidência: `src/components/ui/button.tsx` (bloco `size:`).
* Mudança: `sm`→`h-8`(32px), `default`→`h-10`(40px), `lg`→`h-12`(48px); conferir `input.tsx`/`select.tsx` usam as mesmas 3 alturas.
* Arquivos: `src/components/ui/button.tsx`, `input.tsx`, `select.tsx`.
* Aceite: as 3 alturas (`h-8`, `h-10`, `h-12`) idênticas entre `Button`, `Input` e `Select` (comparação manual).
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E027 — Confirmar `aria-label` em todo botão só-ícone das primitivas `ui/`
* Onda: 4 Componentes base
* Tipo: Correção
* Problema: fechar de `Dialog` e outros botões de ícone internos às primitivas `ui/` precisam de nome acessível garantido (base para todas as telas que os usam).
* Usuário percebe: leitor de tela anuncia "fechar", não só "botão", em todo modal do sistema de uma vez.
* Evidência: `src/components/ui/dialog.tsx:66` (`DialogPrimitive.Close`) — Radix já injeta `sr-only` padrão em alguns casos; confirmar.
* Mudança: adicionar `<span className="sr-only">Fechar</span>` ou `aria-label="Fechar"` onde faltar.
* Arquivos: `src/components/ui/dialog.tsx`, `sheet.tsx`, `drawer.tsx` (se existir padrão semelhante).
* Aceite: inspeção manual confirma nome acessível no botão de fechar de `Dialog`/`Sheet`/`Drawer`.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E028 — Criar util central de formatação pt-BR (data/número) para reuso
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: formatação de data/número está espalhada (24 chamadas já fixam `'pt-BR'`, 19 não fixam) em vez de um util único — base para as correções pontuais da Onda 9.
* Usuário percebe: nenhuma mudança imediata; garante que a correção pontual (E077-E080) não precise ser refeita arquivo a arquivo no futuro.
* Evidência: `AUDITORIA.md` Fase 1, item 14 (24 com `pt-BR` explícito, 19 sem).
* Mudança: criar/consolidar `src/lib/formatters.ts` (ou local já existente) com `formatDateBR`, `formatNumberBR`, `formatCurrencyBR`.
* Arquivos: `src/lib/` (criar ou localizar util existente — verificar antes de duplicar).
* Aceite: util exportado e com teste unitário cobrindo os 3 formatos.
* Impacto: M · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

---

## Onda 5 — Telas das tarefas frequentes (uma tela por etapa)

### E029 — `/kanban` — remover texto abaixo de 12px do painel de IA do Kanban
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 28 ocorrências de `text-[10px]`/`text-[11px]` no painel de sugestões de IA do Kanban (tarefa frequente de coordenador e operador).
* Usuário percebe: texto de sugestão/alerta no Kanban fica legível sem precisar aproximar a tela.
* Evidência: `src/components/kanban/KanbanAIAdvisor.tsx` (28 ocorrências).
* Mudança: `text-[10px]`/`text-[11px]` → `text-xs`, conforme E001.
* Arquivos: `src/components/kanban/KanbanAIAdvisor.tsx`.
* Aceite: `grep -c "text-\[1[01]px\]" src/components/kanban/KanbanAIAdvisor.tsx` retorna 0.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

### E030 — `/kanban` — consolidar cor crua do card arrastável
* Onda: 5 Telas das tarefas frequentes
* Tipo: Padronização
* Problema: 29 ocorrências de cor crua no card de job arrastável do Kanban.
* Usuário percebe: cor do card (prioridade/status) sempre no mesmo tom do resto do sistema.
* Evidência: `src/components/kanban/DraggableJobCard.tsx` (29 ocorrências de cor crua).
* Mudança: migrar para tokens `success`/`destructive`/`warning`/`info` conforme E004-E007.
* Arquivos: `src/components/kanban/DraggableJobCard.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/components/kanban/DraggableJobCard.tsx` retorna 0.
* Impacto: A · Esforço: M · Risco: B
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E031 — `/kanban` — mesma limpeza de cor na coluna solta (`DroppableColumn`)
* Onda: 5 Telas das tarefas frequentes
* Tipo: Padronização
* Problema: 23 ocorrências de cor crua na coluna de destino do Kanban.
* Usuário percebe: feedback visual de "soltar aqui" consistente com o resto do sistema.
* Evidência: `src/components/kanban/DroppableColumn.tsx` (23 ocorrências de cor crua).
* Mudança: migrar para tokens semânticos, igual E030.
* Arquivos: `src/components/kanban/DroppableColumn.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/components/kanban/DroppableColumn.tsx` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E032 — `/pending` — remover texto abaixo de 12px da fila de pendentes
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: `PendingJobsView.tsx` usa `text-[10px]` para rótulo de quantidade e sombra com cor crua (`shadow-amber-500/5`).
* Usuário percebe: fila de pendentes (tarefa diária do coordenador) com texto legível e sem sombra colorida solta.
* Evidência: `src/components/planning/pending-queue/PendingJobsView.tsx:228` (`text-[10px]`), `:213` (`shadow-amber-500/5`), `:165/228` (`toLocaleString()` sem `pt-BR`).
* Mudança: `text-[10px]`→`text-xs`; `shadow-amber-500/5`→`shadow-sm` + borda `border-warning/50` (já presente) carrega a semântica de alerta.
* Arquivos: `src/components/planning/pending-queue/PendingJobsView.tsx`.
* Aceite: `grep -n "text-\[10px\]\|shadow-amber" src/components/planning/pending-queue/PendingJobsView.tsx` retorna 0.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E001, E012
* Status: [ ]

### E033 — `/machines` — remover texto abaixo de 12px do painel de status ao vivo
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 16 ocorrências de `text-[10px]` no painel de status de máquina em tempo real.
* Usuário percebe: status de máquina (parada/alerta/rodando) legível sem precisar aproximar.
* Evidência: `src/components/dashboard/LiveMachineStatusPanel.tsx` (16 ocorrências).
* Mudança: `text-[10px]`→`text-xs`, conforme E001.
* Arquivos: `src/components/dashboard/LiveMachineStatusPanel.tsx`.
* Aceite: `grep -c "text-\[10px\]" src/components/dashboard/LiveMachineStatusPanel.tsx` retorna 0.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

### E034 — `/digital-twin` — remover texto abaixo de 12px do mapa da fábrica
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 24 ocorrências de `text-[11px]` no mapa de planta (digital twin).
* Usuário percebe: rótulos de máquina no mapa legíveis.
* Evidência: `src/components/digital-twin/FactoryFloorMap.tsx` (24 ocorrências).
* Mudança: `text-[11px]`→`text-xs`, conforme E001.
* Arquivos: `src/components/digital-twin/FactoryFloorMap.tsx`.
* Aceite: `grep -c "text-\[11px\]" src/components/digital-twin/FactoryFloorMap.tsx` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

### E035 — `/digital-twin` — remover texto abaixo de 12px do sensor virtual
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 17 ocorrências de `text-[10px]`/`text-[11px]` no painel de sensor virtual.
* Usuário percebe: leitura de sensor (temperatura, vibração) legível.
* Evidência: `src/features/maintenance/components/VirtualSensorPanel.tsx` (17 ocorrências).
* Mudança: migrar para `text-xs`, conforme E001.
* Arquivos: `src/features/maintenance/components/VirtualSensorPanel.tsx`.
* Aceite: `grep -cE "text-\[1[01]px\]" src/features/maintenance/components/VirtualSensorPanel.tsx` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

### E036 — `/manutencao-autonoma` — remover texto abaixo de 12px do registro de execução
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 17 ocorrências de `text-[10px]` na visualização de registro de execução de manutenção (tarefa do operador/admin).
* Usuário percebe: checklist de manutenção autônoma legível no tablet do chão de fábrica.
* Evidência: `src/features/maintenance/components/ExecutionRecordView.tsx` (17 ocorrências).
* Mudança: `text-[10px]`→`text-xs`, conforme E001.
* Arquivos: `src/features/maintenance/components/ExecutionRecordView.tsx`.
* Aceite: `grep -c "text-\[10px\]" src/features/maintenance/components/ExecutionRecordView.tsx` retorna 0.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

### E037 — `/report-builder` — remover texto abaixo de 12px do painel de fontes
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 25 ocorrências de `text-[10px]` no painel de seleção de fonte de dados do construtor de relatório.
* Usuário percebe: lista de fontes de dados legível ao montar um relatório.
* Evidência: `src/components/reports/ReportSourcePanel.tsx` (25 ocorrências).
* Mudança: `text-[10px]`→`text-xs`, conforme E001.
* Arquivos: `src/components/reports/ReportSourcePanel.tsx`.
* Aceite: `grep -c "text-\[10px\]" src/components/reports/ReportSourcePanel.tsx` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

### E038 — `/assistant` — remover texto abaixo de 12px da telemetria técnica
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 24 ocorrências de `text-[11px]` e sombra com cor crua (`shadow-blue-500/10`, `shadow-orange-500/10`) no painel de telemetria do assistente técnico.
* Usuário percebe: dados de telemetria legíveis; cards de métrica sem sombra colorida solta.
* Evidência: `src/components/technical-assistant/TechnicalTelemetryPanel.tsx` (24 ocorrências de texto; linhas 132 e 147 de sombra crua).
* Mudança: `text-[11px]`→`text-xs`; `shadow-blue-500/10`/`shadow-orange-500/10`→`shadow-sm`.
* Arquivos: `src/components/technical-assistant/TechnicalTelemetryPanel.tsx`.
* Aceite: `grep -cE "text-\[11px\]|shadow-(blue|orange)-500" src/components/technical-assistant/TechnicalTelemetryPanel.tsx` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E001, E012
* Status: [ ]

### E039 — `/assistant` — adicionar `shadow-lg` sem cor crua ao alerta de segurança
* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: botão de alerta de segurança usa `shadow-lg shadow-red-500/20` (sombra com cor crua) e `text-[10px]`.
* Usuário percebe: alerta de segurança continua chamando atenção (cor vem do token `destructive` no fundo/borda), sem sombra vermelha "vazando".
* Evidência: `src/components/technical-assistant/SafetyAlert.tsx:37`.
* Mudança: `shadow-lg shadow-red-500/20`→`shadow-lg` (a urgência fica no fundo/borda `destructive`, já semântico); `text-[10px]`→`text-xs`.
* Arquivos: `src/components/technical-assistant/SafetyAlert.tsx`.
* Aceite: `grep -n "shadow-red\|text-\[10px\]" src/components/technical-assistant/SafetyAlert.tsx` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E001, E012
* Status: [ ]

### E040 — `/efficiency` (planejamento) — remover texto abaixo de 12px do painel de eficiência
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 23 ocorrências de `text-[10px]` e 29 de cor crua no painel de eficiência de planejamento.
* Usuário percebe: painel de eficiência (usado por coordenador/gestor diariamente) legível e com cor consistente.
* Evidência: `src/components/planning/PlanningEfficiencyDashboard.tsx` (23 texto + 29 cor crua).
* Mudança: `text-[10px]`→`text-xs`; cor crua → tokens semânticos.
* Arquivos: `src/components/planning/PlanningEfficiencyDashboard.tsx`.
* Aceite: `grep -cE "text-\[10px\]|(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/components/planning/PlanningEfficiencyDashboard.tsx` retorna 0.
* Impacto: A · Esforço: M · Risco: B
* Depende de: E001, E004, E005, E006, E007
* Status: [ ]

### E041 — `/efficiency` — mesma limpeza no sequenciamento inteligente
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 22 ocorrências de `text-[10px]` e 24 de cor crua no painel de sequenciamento inteligente.
* Usuário percebe: sugestão de sequenciamento legível e com cor consistente ao decidir prioridade.
* Evidência: `src/components/planning/SmartSequencingPanel.tsx` (22 texto + 24 cor crua); também tem `toLocaleString()` sem `pt-BR` na linha 261.
* Mudança: `text-[10px]`→`text-xs`; cor crua → tokens; `toLocaleString()`→`toLocaleString('pt-BR')`.
* Arquivos: `src/components/planning/SmartSequencingPanel.tsx`.
* Aceite: `grep -cE "text-\[10px\]|toLocaleString\(\)" src/components/planning/SmartSequencingPanel.tsx` retorna 0.
* Impacto: M · Esforço: M · Risco: B
* Depende de: E001, E028
* Status: [ ]

### E042 — `/efficiency` — mesma limpeza no balanceamento de carga
* Onda: 5 Telas das tarefas frequentes
* Tipo: Padronização
* Problema: `LoadBalancingPanel.tsx` é o arquivo com **mais cor crua do sistema inteiro** (52 ocorrências) e 16 ocorrências de `text-[10px]`.
* Usuário percebe: painel de balanceamento de carga de máquina com cor e texto consistentes com o resto do sistema.
* Evidência: `src/components/planning/LoadBalancingPanel.tsx` (52 cor crua + 16 texto pequeno).
* Mudança: migrar cor crua para tokens (E004-E007); `text-[10px]`→`text-xs`.
* Arquivos: `src/components/planning/LoadBalancingPanel.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}|text-\[10px\]" src/components/planning/LoadBalancingPanel.tsx` retorna 0.
* Impacto: A · Esforço: G · Risco: M
* Depende de: E001, E004, E005, E006, E007
* Status: [ ]

### E043 — `/traceability` — remover texto abaixo de 12px da genealogia do lote
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 18 ocorrências de `text-[10px]`/`text-[11px]` na visualização de genealogia do lote.
* Usuário percebe: árvore de rastreabilidade do lote legível ao investigar origem/destino.
* Evidência: `src/components/traceability/LotGenealogyView.tsx` (18 ocorrências).
* Mudança: migrar para `text-xs`, conforme E001.
* Arquivos: `src/components/traceability/LotGenealogyView.tsx`.
* Aceite: `grep -cE "text-\[1[01]px\]" src/components/traceability/LotGenealogyView.tsx` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

### E044 — `/knowledge` — remover texto abaixo de 12px da ficha técnica
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 16 ocorrências de `text-[10px]`/`text-[11px]` na aba de ficha técnica da base de conhecimento.
* Usuário percebe: ficha técnica consultada no chão de fábrica legível.
* Evidência: `src/components/knowledge/TechnicalSheetTab.tsx` (16 ocorrências).
* Mudança: migrar para `text-xs`, conforme E001.
* Arquivos: `src/components/knowledge/TechnicalSheetTab.tsx`.
* Aceite: `grep -cE "text-\[1[01]px\]" src/components/knowledge/TechnicalSheetTab.tsx` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

### E045 — `/bi` — remover texto abaixo de 12px e cor crua dos insights de IA
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 19 ocorrências de `text-[10px]` e sombras com cor crua (`shadow-emerald-500/10`, `shadow-amber-500/10`, `shadow-rose-500/10`) no painel de insights de IA do BI.
* Usuário percebe: painel de insights do BI (usado por gestor) legível e sem sombra colorida solta.
* Evidência: `src/features/analytics/components/bi/BIAIInsights.tsx` (19 ocorrências de texto; linhas 236-238 de sombra crua).
* Mudança: `text-[10px]`→`text-xs`; as 3 sombras cruas → `shadow-sm` (cor fica no fundo/texto do token `success`/`warning`/destrutivo, já presente na mesma linha).
* Arquivos: `src/features/analytics/components/bi/BIAIInsights.tsx`.
* Aceite: `grep -cE "text-\[10px\]|shadow-(emerald|amber|rose)-500" src/features/analytics/components/bi/BIAIInsights.tsx` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E001, E012
* Status: [ ]

### E046 — `/oee` — cortar número de destaque e padronizar cor do monitor de saúde do estúdio
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 22 ocorrências de cor crua no monitor de saúde (OEE/estúdios), tela de painel operacional frequente do gestor.
* Usuário percebe: indicador de saúde de máquina com cor consistente com o resto do sistema.
* Evidência: `src/features/analytics/components/oee/StudioHealthMonitor.tsx` (22 ocorrências de cor crua).
* Mudança: migrar cor crua para tokens semânticos.
* Arquivos: `src/features/analytics/components/oee/StudioHealthMonitor.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/features/analytics/components/oee/StudioHealthMonitor.tsx` retorna 0.
* Impacto: M · Esforço: M · Risco: B
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E047 — `/oee` — mesma limpeza no gráfico de eficiência de material
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 15 ocorrências de `text-[10px]` no gráfico de eficiência de material do OEE.
* Usuário percebe: rótulos do gráfico de eficiência de material legíveis.
* Evidência: `src/features/analytics/components/oee/MaterialEfficiencyChart.tsx` (15 ocorrências).
* Mudança: migrar para `text-xs`, conforme E001.
* Arquivos: `src/features/analytics/components/oee/MaterialEfficiencyChart.tsx`.
* Aceite: `grep -c "text-\[10px\]" src/features/analytics/components/oee/MaterialEfficiencyChart.tsx` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

### E048 — `/admin/telemetria` — remover texto abaixo de 12px do painel de telemetria admin
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: 15 ocorrências de `text-[10px]`/`text-[11px]` na própria página de telemetria administrativa.
* Usuário percebe: painel de telemetria administrativa legível.
* Evidência: `src/pages/AdminTelemetriaPage.tsx` (15 ocorrências).
* Mudança: migrar para `text-xs`, conforme E001.
* Arquivos: `src/pages/AdminTelemetriaPage.tsx`.
* Aceite: `grep -cE "text-\[1[01]px\]" src/pages/AdminTelemetriaPage.tsx` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E001
* Status: [ ]

---

## Onda 6 — Demais telas

### E049 — `/auth` — unificar hex cru de marca em variável CSS
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 14 ocorrências de hex cru na tela de login (vitrine), a maior concentração de hex do sistema.
* Usuário percebe: nenhuma mudança visual (mesma cor), ganha consistência de manutenção na tela mais vista do sistema.
* Evidência: `src/pages/AuthPage.tsx` (14 ocorrências de hex).
* Mudança: migrar hex para `hsl(var(--token))` ou classe Tailwind equivalente.
* Arquivos: `src/pages/AuthPage.tsx`.
* Aceite: `grep -cE "#[0-9a-fA-F]{3,8}" src/pages/AuthPage.tsx` retorna 0.
* Impacto: M · Esforço: M · Risco: M
* Depende de: E008
* Status: [ ]

### E050 — `/auth` — igualar peso visual entre "Entrar" e "Entrar com Google"
* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: botão "Entrar com Google" tem contorno comparável ao botão "Entrar" (ação primária), gerando dois caminhos com destaque parecido (observado na captura de tela — não é um dos 3 defeitos de tolerância zero, mas reduz clareza de hierarquia).
* Usuário percebe: fica mais óbvio qual é o caminho principal de entrada.
* Evidência: captura `/auth` 1920×1080 (ver `AUDITORIA.md`, Fase 2); `src/pages/AuthPage.tsx` (botões de login).
* Mudança: usar `variant="secondary"` (mais discreto) para "Entrar com Google", mantendo `default` só no botão "Entrar".
* Arquivos: `src/pages/AuthPage.tsx`.
* Aceite: confirmação visual na captura de `/auth` após a mudança (screenshot comparativo).
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E051 — `/gamification` — consolidar cor crua
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 37 ocorrências de cor crua, a 2ª maior concentração do sistema.
* Usuário percebe: página de gamificação com cor consistente com o resto do sistema (badges, medalhas).
* Evidência: `src/pages/GamificationPage.tsx` (37 ocorrências).
* Mudança: migrar para tokens semânticos (E004-E007) ou paleta de gráfico (E010) conforme o caso.
* Arquivos: `src/pages/GamificationPage.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/pages/GamificationPage.tsx` retorna 0.
* Impacto: M · Esforço: M · Risco: B
* Depende de: E004, E005, E006, E007, E010
* Status: [ ]

### E052 — `/alerts` — consolidar cor crua dos cards especiais
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 35 ocorrências de cor crua nos cards especiais de alerta.
* Usuário percebe: nível de severidade do alerta sempre na mesma cor do resto do sistema.
* Evidência: `src/components/alerts/AlertSpecialCards.tsx` (35 ocorrências).
* Mudança: migrar para tokens `destructive`/`warning`/`info`/`success`.
* Arquivos: `src/components/alerts/AlertSpecialCards.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/components/alerts/AlertSpecialCards.tsx` retorna 0.
* Impacto: M · Esforço: M · Risco: B
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E053 — `/alerts` — consolidar cor crua da grade de estatísticas
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 22 ocorrências de cor crua na grade de estatísticas de alerta.
* Usuário percebe: estatísticas de alerta com cor consistente.
* Evidência: `src/components/alerts/AlertStatsGrid.tsx` (22 ocorrências).
* Mudança: migrar para tokens semânticos.
* Arquivos: `src/components/alerts/AlertStatsGrid.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/components/alerts/AlertStatsGrid.tsx` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E054 — `/integrations/bitrix24` — consolidar cor crua da página de configuração
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 29 ocorrências de cor crua na página de configuração do Bitrix24.
* Usuário percebe: status de sincronização (sucesso/erro) com cor consistente.
* Evidência: `src/pages/Bitrix24ConfigPage.tsx` (29 ocorrências).
* Mudança: migrar para tokens semânticos.
* Arquivos: `src/pages/Bitrix24ConfigPage.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/pages/Bitrix24ConfigPage.tsx` retorna 0.
* Impacto: B · Esforço: M · Risco: B
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E055 — `/integrations/bitrix24` — mesma limpeza no histórico de sincronização
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 29 ocorrências de cor crua no histórico de sincronização Bitrix24.
* Usuário percebe: linha de histórico (sucesso/falha) com cor consistente.
* Evidência: `src/components/integrations/Bitrix24SyncHistory.tsx` (29 ocorrências).
* Mudança: migrar para tokens semânticos.
* Arquivos: `src/components/integrations/Bitrix24SyncHistory.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/components/integrations/Bitrix24SyncHistory.tsx` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E056 — `/integrations/bitrix24` — mesma limpeza no painel de sincronização
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 27 ocorrências de cor crua no painel de sincronização Bitrix24.
* Usuário percebe: indicadores de status de sincronização com cor consistente.
* Evidência: `src/components/integrations/Bitrix24SyncPanel.tsx` (27 ocorrências).
* Mudança: migrar para tokens semânticos.
* Arquivos: `src/components/integrations/Bitrix24SyncPanel.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/components/integrations/Bitrix24SyncPanel.tsx` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E057 — `/track` (rastreio público) — consolidar cor crua
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 24 ocorrências de cor crua na página pública de rastreio de pedido.
* Usuário percebe: status do pedido (vitrine voltada ao cliente final) com cor consistente com a identidade do sistema.
* Evidência: `src/pages/PublicTrackingPage.tsx` (24 ocorrências).
* Mudança: migrar para tokens semânticos.
* Arquivos: `src/pages/PublicTrackingPage.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/pages/PublicTrackingPage.tsx` retorna 0.
* Impacto: M · Esforço: M · Risco: M
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E058 — `/logistics` — consolidar cor crua
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 24 ocorrências de cor crua na página de logística.
* Usuário percebe: status de entrega/transporte com cor consistente.
* Evidência: `src/pages/LogisticsPage.tsx` (24 ocorrências).
* Mudança: migrar para tokens semânticos.
* Arquivos: `src/pages/LogisticsPage.tsx`.
* Aceite: `grep -cE "(bg|text|border)-(red|green|blue|yellow|orange|purple|cyan)-[0-9]{2,3}" src/pages/LogisticsPage.tsx` retorna 0.
* Impacto: B · Esforço: M · Risco: B
* Depende de: E004, E005, E006, E007
* Status: [ ]

### E059 — 404 — trocar CTA em gradiente por botão primário padrão
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: a tela 404 usa um botão "Ir para Dashboard" em gradiente laranja→roxo (`variant="gradient"`), diferente do botão de ação primária usado em todo o resto do sistema (`default`, laranja sólido) — confirmado na captura de tela.
* Usuário percebe: a tela de erro usa o mesmo botão de ação primária do resto do sistema, não um estilo à parte.
* Evidência: captura `/rota-inexistente-xyz` 1366×768 (ver `AUDITORIA.md`); `src/pages/NotFound.tsx` (botão "Ir para Dashboard").
* Mudança: `variant="gradient"` → `variant="default"` no CTA de "Ir para Dashboard".
* Arquivos: `src/pages/NotFound.tsx`.
* Aceite: captura de tela pós-mudança mostra botão laranja sólido, igual ao "Entrar" de `/auth`.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E021
* Status: [ ]

### E060 — Catálogo do design system — remover/sinalizar exemplos das 7 variantes de `Button` removidas
* Onda: 6 Demais telas
* Tipo: Correção
* Problema: `src/components/design-system/sections/ButtonsSection.tsx` exibe as 7 variantes órfãs como se fossem opções válidas de uso (`ButtonsSection.tsx:153,167`), o que foi a origem do levantamento em E021.
* Usuário percebe: quem consulta o catálogo do design system para escolher um botão não vê mais opções inexistentes/descontinuadas.
* Evidência: `src/components/design-system/sections/ButtonsSection.tsx:153,167` e outras linhas com as 7 variantes.
* Mudança: remover os exemplos das variantes removidas em E021 (ou substituir por nota "descontinuado").
* Arquivos: `src/components/design-system/sections/ButtonsSection.tsx`.
* Aceite: `grep -cE "gradient-subtle|gradient-intense|gradient-secondary|gradient-success|\"premium\"|\"glow\"|\"subtle\"" src/components/design-system/sections/ButtonsSection.tsx` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E021
* Status: [ ]

### E061 — Catálogo do design system — corrigir `text-8xl` nas telas de erro de exemplo
* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: `HttpErrorStates.tsx` usa `text-8xl` (96px) em 6 lugares como exemplo de tela de erro (404/500/403/503) — maior tamanho de texto do catálogo, sem necessidade (é decorativo, igual ao 404 real que já usa `text-[100px]/text-[160px]` com opacidade baixa).
* Usuário percebe: nenhuma mudança real de uso (é só o catálogo); documentação do design system deixa de sugerir um tamanho fora de qualquer papel nomeado.
* Evidência: `src/components/design-system/sections/error-states/HttpErrorStates.tsx:21,37,53,69,85,90`.
* Mudança: alinhar ao padrão real usado em `NotFound.tsx` (`text-[100px] md:text-[160px]` com opacidade baixa) ou documentar como exceção de ilustração de erro.
* Arquivos: `src/components/design-system/sections/error-states/HttpErrorStates.tsx`.
* Aceite: tamanho do catálogo bate com o padrão real de `NotFound.tsx`.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E062 — `/operators` (tabs de performance) — remover hex cru
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 9 ocorrências de hex cru na aba de performance de operador.
* Usuário percebe: gráfico/indicador de performance do operador com cor consistente com o tema.
* Evidência: `src/components/operators/OperatorPerformanceTab.tsx` (9 ocorrências de hex).
* Mudança: migrar hex para token/CSS var.
* Arquivos: `src/components/operators/OperatorPerformanceTab.tsx`.
* Aceite: `grep -cE "#[0-9a-fA-F]{3,8}" src/components/operators/OperatorPerformanceTab.tsx` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E008
* Status: [ ]

### E063 — `/spc` e `/executive` — remover hex cru dos gráficos
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 9 ocorrências de hex cru em cada um dos dois componentes de gráfico (controle SPC e executivo).
* Usuário percebe: gráficos de controle estatístico e executivos com paleta consistente com o tema claro/escuro.
* Evidência: `src/features/analytics/components/spc/SPCControlChart.tsx` (9) e `src/features/analytics/components/executive/ExecutiveChartsRow1.tsx` (9).
* Mudança: migrar hex para a paleta de gráfico nomeada (E010).
* Arquivos: `src/features/analytics/components/spc/SPCControlChart.tsx`, `src/features/analytics/components/executive/ExecutiveChartsRow1.tsx`.
* Aceite: `grep -cE "#[0-9a-fA-F]{3,8}" <cada arquivo>` retorna 0.
* Impacto: B · Esforço: M · Risco: B
* Depende de: E010
* Status: [ ]

---

## Onda 7 — Estados e retorno

### E064 — Adicionar `aria-label` ao botão de remover item do formulário de checklist
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: botão só-ícone de remover item (lixeira) sem `aria-label`.
* Usuário percebe: leitor de tela anuncia "remover item do checklist", não só "botão".
* Evidência: `src/components/shift/checklist-templates/TemplateForm.tsx:86`.
* Mudança: adicionar `aria-label="Remover item"` ao `<Button>`.
* Arquivos: `src/components/shift/checklist-templates/TemplateForm.tsx`.
* Aceite: `grep -A1 "handleRemoveItem(index)" src/components/shift/checklist-templates/TemplateForm.tsx` mostra `aria-label` na mesma tag.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E065 — Levantar e corrigir os demais botões só-ícone sem `aria-label` fora da vitrine
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: heurística aponta 41 de 88 `<Button size="icon">` sem `aria-label` na própria tag; ao menos 1 confirmado real (E064), os demais precisam de triagem (parte é vitrine do design system, que não afeta usuário real).
* Usuário percebe: navegação por leitor de tela funcional em toda ação de ícone sozinho do sistema real (fora do catálogo).
* Evidência: `grep -rnE '<Button[^>]*size="icon"[^>]*>' src --include="*.tsx" | grep -v "aria-label"` (41 ocorrências) — excluir as que estão em `src/components/design-system/`.
* Mudança: adicionar `aria-label` descrevendo a ação em cada botão real encontrado.
* Arquivos: resultado do grep acima, fora de `src/components/design-system/`.
* Aceite: `grep -rnE '<Button[^>]*size="icon"[^>]*>' src --include="*.tsx" | grep -v "design-system" | grep -vc "aria-label"` retorna 0.
* Impacto: A · Esforço: G · Risco: B
* Depende de: E064
* Status: [ ]

### E066 — Adicionar `alt` à imagem sem texto alternativo
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: 1 das 7 ocorrências de `<img>` no sistema não tem `alt`.
* Usuário percebe: leitor de tela descreve a imagem em vez de pular/anunciar "imagem sem nome".
* Evidência: `grep -roE "<img[^>]*>" src --include="*.tsx" | grep -v "alt="` (a rodar para obter o arquivo exato).
* Mudança: adicionar `alt` descritivo (ou `alt=""` se for puramente decorativa).
* Arquivos: resultado do grep acima.
* Aceite: `grep -roE "<img[^>]*>" src --include="*.tsx" | grep -vc "alt="` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E067 — Ampliar cobertura de `EmptyState` nas telas de lista sem tratamento de vazio
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: 34 de ~98 arquivos de página não têm referência a `EmptyState`/texto de "nenhum resultado" (heurística textual) — lista vazia pode não orientar o próximo passo.
* Usuário percebe: ao abrir uma lista vazia (ex. nenhum job pendente, nenhum alerta), a tela diz o que fazer em seguida em vez de ficar em branco.
* Evidência: `for f in src/pages/*.tsx; do grep -qiE "EmptyState|nenhum|sem resultados|não há|vazio" "$f" || echo "$f"; done` (34 arquivos).
* Mudança: aplicar `src/components/ui/empty-state.tsx` nas telas de lista/tabela da lista acima que de fato carregam dados (filtrar as que não são lista — formulários e detalhes não precisam de `EmptyState`).
* Arquivos: saída do comando acima, filtrada manualmente para telas de tipo lista/tabela (ver Fase 0 da auditoria).
* Aceite: as telas de lista/tabela identificadas (coordenador/gestor) mostram chamada a `EmptyState` ou equivalente.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

### E068 — Confirmar estado de carregando em toda tela de painel (KPI/OEE/BI)
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: skeletons existem por tipo (`KPIPageSkeleton`, `EfficiencyPageSkeleton` etc.), mas cobertura de "carregando" dentro de cada gráfico/widget (não só a página inteira) não foi verificada item a item.
* Usuário percebe: ao trocar filtro/período num painel, cada gráfico mostra seu próprio estado de carregando, não trava a tela inteira.
* Evidência: `src/components/loading/SkeletonLibrary.tsx` (biblioteca existe); uso por widget individual não auditado nesta rodada.
* Mudança: levantar os widgets de gráfico que buscam dado próprio (via `useQuery`) e confirmar/aplicar skeleton local.
* Arquivos: `src/features/analytics/components/**/*.tsx` (levantamento).
* Aceite: amostra de 5 widgets de gráfico confirma skeleton local durante `isLoading`.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

### E069 — Confirmar texto de erro específico (não genérico) nos formulários de cadastro
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: regra do PADRAO-ALVO exige erro que "ensina a corrigir"; cobertura real de mensagens específicas (vs. "Erro ao salvar") não verificada em todos os formulários.
* Usuário percebe: ao errar um campo, a mensagem diz o que corrigir, não só que "deu erro".
* Evidência: NÃO VERIFICADO (necessitaria varrer `zodResolver`/`FormMessage` de cada formulário — fora do tempo desta rodada; indicado como item de verificação).
* Mudança: levantar formulários com mensagem genérica via `grep -rn "Erro ao salvar\|algo deu errado\|erro desconhecido" src --include="*.tsx" -i` e substituir por mensagem específica do campo/causa.
* Arquivos: resultado do grep acima.
* Aceite: lista de ocorrências revisada e cada uma com mensagem específica ou justificativa documentada.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

### E070 — Confirmar que toda ação destrutiva cita o item no `AlertDialog`
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: regra do PADRAO-ALVO exige que a confirmação destrutiva cite o item (ex. "excluir job #1234?"), não só "tem certeza?"; cobertura real não verificada nos 36 usos de `AlertDialog`.
* Usuário percebe: confirmação de exclusão/cancelamento sempre nomeia o que está sendo afetado, reduzindo erro por clique duplo/apressado.
* Evidência: `grep -rl "AlertDialog" src --include="*.tsx" | wc -l` → 36 arquivos (lista completa a revisar).
* Mudança: nos `AlertDialogDescription` que usarem texto genérico, incluir o identificador/nome do item via interpolação.
* Arquivos: os 36 arquivos com `AlertDialog`.
* Aceite: amostra de 10 confirma citação do item na descrição.
* Impacto: M · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E071 — Ampliar `prefers-reduced-motion` nas animações de duração maior (≥500ms)
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: `prefers-reduced-motion`/`useReducedMotion` só é referenciado em 19 arquivos; as animações de `duration-500`/`duration-1000` (celebração, onboarding) identificadas em E014 podem não respeitar a preferência de movimento reduzido.
* Usuário percebe: quem configurou "reduzir movimento" no sistema operacional não vê animações longas de celebração/onboarding.
* Evidência: `grep -rL "prefers-reduced-motion\|useReducedMotion" $(grep -rl "duration-(500|1000)" src --include="*.tsx")` (a rodar).
* Mudança: envolver as animações de duração alta com checagem de `useReducedMotion` (padrão já usado em 19 arquivos — reaproveitar o mesmo hook).
* Arquivos: resultado do grep acima.
* Aceite: `grep -L "useReducedMotion" $(grep -rl "duration-1000" src --include="*.tsx")` retorna lista vazia.
* Impacto: B · Esforço: M · Risco: B
* Depende de: E014
* Status: [ ]

---

## Onda 8 — Navegação e acessibilidade

### E072 — Confirmar foco visível após fechar modal (retorno de foco)
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: regra do PADRAO-ALVO exige que modal feche no Esc e devolva o foco a quem abriu; `Dialog`/`AlertDialog` do Radix fazem isso por padrão, mas não foi confirmado se algum uso customizado quebra esse comportamento (ex. `onOpenChange` sem repassar foco).
* Usuário percebe: ao fechar um modal com Esc ou no botão "Fechar", o teclado continua de onde parou, sem precisar re-navegar pela página.
* Evidência: Radix `Dialog`/`AlertDialog` fazem isso nativamente (comportamento padrão da biblioteca, não audita-se por grep); risco está só em overrides manuais de foco.
* Mudança: buscar `document.activeElement`/`.focus()` manual perto de `Dialog`/`AlertDialog` que possa estar sobrescrevendo o comportamento padrão, e confirmar que não quebra o retorno de foco.
* Arquivos: `grep -rn "\.focus()" src --include="*.tsx" | grep -i "dialog\|modal"`.
* Aceite: nenhuma ocorrência encontrada quebra o retorno padrão de foco (confirmação manual).
* Impacto: M · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E073 — Confirmar que URL reflete aba/filtro ativo nas telas com abas
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: regra do PADRAO-ALVO pede URL refletindo aba/filtro; cobertura real não medida (telas com `Tabs` podem não sincronizar com `useSearchParams`).
* Usuário percebe: ao recarregar a página ou compartilhar o link, a aba/filtro que a pessoa estava vendo continua selecionado.
* Evidência: `grep -rl "TabsContent" src --include="*.tsx" | wc -l` (levantar quantos usam `useSearchParams` ao lado).
* Mudança: nas telas de tarefa frequente (Fase 0) que usam abas, sincronizar `Tabs value` com `useSearchParams`.
* Arquivos: telas de tarefa frequente com `Tabs` (ex. `OperatorPerformanceTab.tsx` e afins) — levantamento.
* Aceite: amostra de 3 telas de tarefa frequente com aba refletida na URL.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

### E074 — Confirmar que "voltar" preserva filtro e rolagem nas listas
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: regra do PADRAO-ALVO exige que voltar de um detalhe para a lista preserve filtro/rolagem; `ScrollRestoration` existe (`src/components/navigation/ScrollRestoration.tsx`), cobertura de filtro não verificada.
* Usuário percebe: ao abrir um job e voltar, a lista continua filtrada e na mesma posição de rolagem, sem precisar refiltrar.
* Evidência: `src/components/navigation/ScrollRestoration.tsx` existe e está no `AppRoutes.tsx`; persistência de filtro (state vs. URL) não auditada.
* Mudança: nas listas de tarefa frequente (`/pending`, `/machines`, `/operators`), mover filtro de `useState` local para `useSearchParams` onde ainda não estiver.
* Arquivos: `src/pages/PendingQueue.tsx`, `src/pages/MachinesPage.tsx`, `src/pages/OperatorsPage.tsx` (confirmar implementação atual antes de migrar).
* Aceite: filtro sobrevive a voltar do navegador nas 3 telas.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

### E075 — Confirmar ordem de títulos (`h1`→`h2`→`h3`) nas telas de painel
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: regra de acessibilidade exige títulos em ordem; telas com muitos widgets (KPI/OEE/BI) podem pular nível (`h1`→`h3` direto) ao compor vários cards.
* Usuário percebe: navegação por leitor de tela usando atalho de título funciona em ordem lógica.
* Evidência: NÃO VERIFICADO (exigiria renderizar e inspecionar a árvore de acessibilidade — fora do alcance desta rodada sem autenticação).
* Mudança: após acesso autenticado (ver backlog), rodar auditoria de heading em `/kpis`, `/oee`, `/bi`, `/executive` e corrigir saltos de nível.
* Arquivos: a definir após verificação visual.
* Aceite: `axe-core`/Lighthouse sem erro de heading order nas 4 telas.
* Impacto: M · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E076 — Confirmar alvo de toque ≥44×44px nas telas de operador/kiosk
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: telas usadas por toque (chão de fábrica — `/kiosk`, `/operator`, `/packaging/kiosk`, `/scanner`) exigem alvo ≥44×44px; alturas de controle hoje vão de 28 a 56px (ver E015), algumas abaixo do mínimo de toque.
* Usuário percebe: botões de kiosk/operador tocáveis com luva/dedo sem errar o alvo ao lado.
* Evidência: `h-7`(28px) e `h-8`(32px) usados possivelmente em telas de toque — levantar com `grep -n "h-[78]\b" src/pages/{KioskPage,OperatorView,PackagingKioskPage,QRScannerPage}.tsx` e componentes relacionados.
* Mudança: nas telas de toque, nenhum controle interativo abaixo de 44px (classe `h-11`/`h-12` conforme E015/E026).
* Arquivos: `src/pages/KioskPage.tsx`, `OperatorView.tsx`, `PackagingKioskPage.tsx`, `QRScannerPage.tsx`, `src/components/kiosk/**`, `src/components/operator/**`.
* Aceite: `grep -rnE "\bh-[78]\b" src/pages/{KioskPage,OperatorView,PackagingKioskPage,QRScannerPage}.tsx src/components/{kiosk,operator}/*.tsx` retorna 0 em elementos interativos (confirmação manual para excluir ícones/avatares).
* Impacto: A · Esforço: M · Risco: M
* Depende de: E015
* Status: [ ]

---

## Onda 9 — Responsivo, textos e formatos

### E077 — Forçar `pt-BR` nas contagens de peças do operador
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: `toLocaleString()` sem locale explícito em 6 componentes do fluxo do operador — pode exibir separador de milhar incorreto se o navegador não estiver em pt-BR.
* Usuário percebe: contagem de peças produzidas sempre com separador de milhar brasileiro (`1.234`), nunca `1,234`.
* Evidência: `src/components/operator/OperatorReadyJobCard.tsx:45`, `OperatorQuickHistory.tsx:43`, `OperatorProductionCard.tsx:56`, `ProductionRegistrationModal.tsx:237,420`, `ShiftSummaryCard.tsx:76`.
* Mudança: `toLocaleString()` → `toLocaleString('pt-BR')` (ou usar o util de E028, se já pronto).
* Arquivos: os 5 listados acima.
* Aceite: `grep -L "pt-BR" $(grep -l "toLocaleString()" src/components/operator/*.tsx)` retorna vazio.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E028
* Status: [ ]

### E078 — Forçar `pt-BR` nas métricas de operadores (produtividade/metas)
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: `toLocaleString()` sem locale em 5 componentes de métricas de operador.
* Usuário percebe: números de produtividade/metas sempre em formato brasileiro.
* Evidência: `src/components/operators/GoalsHistoryCard.tsx:170`, `OperatorGoalsCard.tsx:44`, `GoalAlertsWidget.tsx:38`, `OperatorProductivityCard.tsx:149`, `OperatorCardDetailed.tsx:94`.
* Mudança: `toLocaleString()` → `toLocaleString('pt-BR')`.
* Arquivos: os 5 listados acima.
* Aceite: `grep -L "pt-BR" $(grep -l "toLocaleString()" src/components/operators/*.tsx)` retorna vazio.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E028
* Status: [ ]

### E079 — Forçar `pt-BR` nas quantidades de job (planejamento/kanban)
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: `toLocaleString()` sem locale em 4 componentes de quantidade de job.
* Usuário percebe: quantidade de peças de um job sempre em formato brasileiro, inclusive no card arrastável do Kanban.
* Evidência: `src/components/planning/pending-queue/PendingJobsView.tsx:165,228`, `src/components/kanban/DragOverlayCard.tsx:45`, `src/components/kanban/DraggableJobCard.tsx:279`.
* Mudança: `toLocaleString()` → `toLocaleString('pt-BR')`.
* Arquivos: os 3 listados acima.
* Aceite: `grep -L "pt-BR" $(grep -l "toLocaleString()" src/components/planning/pending-queue/PendingJobsView.tsx src/components/kanban/DragOverlayCard.tsx src/components/kanban/DraggableJobCard.tsx)` retorna vazio.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E028, E032, E030
* Status: [ ]

### E080 — Forçar `pt-BR` nos demais pontos (ABC costing, chart genérico)
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: `toLocaleString()` sem locale em `ABCTechniqueChart.tsx`, `ABCJobCostsTable.tsx`, `AutoShiftSummary.tsx` e `components/ui/chart.tsx`.
* Usuário percebe: custos e totais de ABC costing e do resumo automático de turno em formato brasileiro.
* Evidência: `src/components/abc/ABCTechniqueChart.tsx:75`, `ABCJobCostsTable.tsx:70`, `src/components/shift/AutoShiftSummary.tsx:148`, `src/components/ui/chart.tsx:212`.
* Mudança: `toLocaleString()` → `toLocaleString('pt-BR')` (no `chart.tsx`, confirmar que a mudança não afeta tooltip de gráfico com dado não-numérico antes de aplicar).
* Arquivos: os 4 listados acima.
* Aceite: `grep -L "pt-BR" $(grep -l "toLocaleString()" src/components/abc/ABCTechniqueChart.tsx src/components/abc/ABCJobCostsTable.tsx src/components/shift/AutoShiftSummary.tsx src/components/ui/chart.tsx)` retorna vazio.
* Impacto: B · Esforço: P · Risco: M
* Depende de: E028
* Status: [ ]

### E081 — Confirmar que os 3 usos de `Intl.NumberFormat` fixam `'pt-BR'`
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: 9 ocorrências de `Intl.NumberFormat` em 3 arquivos; não confirmado se todas fixam `'pt-BR'` como locale.
* Usuário percebe: moeda/percentual formatados sempre em padrão brasileiro.
* Evidência: `grep -rn "Intl.NumberFormat" src --include="*.tsx" --include="*.ts"` (listar os 3 arquivos e conferir o argumento de locale).
* Mudança: adicionar `'pt-BR'` onde faltar.
* Arquivos: resultado do grep acima.
* Aceite: as 9 ocorrências citam `'pt-BR'` como primeiro argumento.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E082 — Confirmar máscara de CNPJ/CPF/CEP/telefone nos formulários que capturam esses dados
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: regra do PADRAO-ALVO exige máscara pt-BR nesses campos; cobertura real não verificada em todos os formulários (cadastro de operador, configurações de empresa, se existirem).
* Usuário percebe: CPF/CNPJ/telefone digitado já formatado, sem precisar digitar pontuação manualmente.
* Evidência: `grep -rln "cpf\|cnpj\|telefone\|cep" src --include="*.tsx" -i | grep -i "form\|input"` (levantamento).
* Mudança: aplicar máscara (lib já usada no projeto, se houver, ou `react-input-mask`/Zod transform) nos campos encontrados sem máscara.
* Arquivos: resultado do grep acima.
* Aceite: amostra confirma máscara aplicada nos campos de CPF/CNPJ/CEP/telefone encontrados.
* Impacto: B · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E083 — Levantar e unificar capitalização divergente de termos-chave (Job/Ordem, OS)
* Onda: 9 Responsivo, textos e formatos
* Tipo: Padronização
* Problema: regra de textos pede um termo por conceito; o sistema usa "job" (código) e termos em português na UI — não verificado se "Ordem de Produção"/"OS"/"Job" convivem como sinônimos visíveis ao usuário.
* Usuário percebe: um único nome para a mesma coisa em toda tela, menu e mensagem.
* Evidência: NÃO VERIFICADO (precisa de glossário comparativo; `grep -rin "ordem de produção\|\bOS\b\|\bjob\b" src/pages --include="*.tsx" -l` como ponto de partida).
* Mudança: levantar as strings visíveis ao usuário com os termos candidatos e decidir um único nome canônico.
* Arquivos: a definir pelo levantamento.
* Aceite: glossário de 1 termo por conceito registrado em `docs/auditoria-design/` como anexo, aplicado nas strings visíveis.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

### E084 — Confirmar `R$`/formato de moeda em todos os valores monetários exibidos
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: regra pede `R$ 1.234,56` em 100% dos valores monetários; `ABCCostingDashboard`/`ABCJobCostsTable` e relatórios lidam com custo — cobertura não verificada em todos os pontos.
* Usuário percebe: todo valor de custo/preço no mesmo formato, em todas as telas financeiras do sistema.
* Evidência: `grep -rln "R\$" src --include="*.tsx" | wc -l` (levantamento inicial).
* Mudança: usar o util de E028 (`formatCurrencyBR`) em todo ponto que hoje formata moeda manualmente (concatenação de string).
* Arquivos: resultado do grep acima, filtrado para concatenação manual (não usando o util).
* Aceite: `grep -rn "'R\$ ' +\|\`R\$ \${" src --include="*.tsx"` retorna 0 (nenhuma concatenação manual restante).
* Impacto: B · Esforço: M · Risco: B
* Depende de: E028
* Status: [ ]

---

## Onda 10 — Blindagem

### E085 — Regra de lint/CI barrando `text-[Npx]` abaixo de 12px
* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: sem a regra de E001 aplicada, nada impede que um novo `text-[10px]` volte a ser adicionado amanhã.
* Usuário percebe: nenhuma mudança direta; garante que o ganho de E001/E029-E048 não regrida.
* Evidência: `eslint.config.js`/`.eslintrc` atual não tem regra customizada para isso (confirmar).
* Mudança: adicionar regra ESLint (via `eslint-plugin-tailwindcss` ou regex customizada em `scripts/check-*-baseline.mjs`, no mesmo padrão de `scripts/check-any-baseline.mjs`) que falha o build se `text-\[(\d{1,2})px\]` com valor < 12 for adicionado.
* Arquivos: `eslint.config.js` ou novo `scripts/check-text-size-baseline.mjs` + hook em `npm run quality:gate`.
* Aceite: `npm run lint` (ou o novo script) falha ao introduzir `text-[9px]` de teste; passa limpo no estado atual (pós E001).
* Impacto: A · Esforço: M · Risco: B
* Depende de: E001
* Status: [ ]

### E086 — Regra de lint/CI barrando cor crua do Tailwind fora de arquivos de gráfico
* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: sem blindagem, as migrações de E004-E009 podem regredir arquivo a arquivo com o tempo.
* Usuário percebe: nenhuma mudança direta; mantém a consistência de cor conquistada.
* Evidência: mesmo padrão de `scripts/check-any-baseline.mjs` (baseline + ratchet) já existe no projeto para `any`/não-usado — reaproveitável para cor.
* Mudança: script `scripts/check-color-baseline.mjs` com lista de exceção (arquivos de gráfico/etiqueta de impressão) e baseline zero para o resto; adicionar a `npm run quality:gate`.
* Arquivos: novo `scripts/check-color-baseline.mjs`, `package.json` (script `quality:gate`).
* Aceite: `node scripts/check-color-baseline.mjs` roda limpo no estado pós-migração e falha se uma cor crua nova for introduzida fora da lista de exceção.
* Impacto: A · Esforço: G · Risco: M
* Depende de: E004, E005, E006, E007, E008, E009
* Status: [ ]

### E087 — Documentar a escala de z-index nomeada no catálogo do design system
* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: a escala criada em E013 precisa de um lugar visível para quem for criar o próximo overlay não reinventar um número mágico.
* Usuário percebe: nenhuma mudança direta; evita que o problema de E013 volte em 6 meses.
* Evidência: `src/components/design-system/` já é o catálogo vivo do sistema (71 arquivos) — não tem seção de z-index hoje.
* Mudança: criar seção "Camadas (z-index)" no catálogo listando os 7 papéis nomeados de E013/PADRAO-ALVO.
* Arquivos: novo `src/components/design-system/sections/ZIndexSection.tsx` (ou equivalente), registrado no índice do catálogo.
* Aceite: seção visível em `/design-system` listando os 7 papéis.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E013
* Status: [ ]

### E088 — Atualizar catálogo do design system com a escala de texto/cor/sombra/raio final
* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: o catálogo (`/design-system`) hoje mostra alguns dos valores "antigos" (ex. as 7 variantes de botão removidas em E021, `text-8xl` em exemplos de erro) — precisa refletir o PADRAO-ALVO depois de todas as migrações.
* Usuário percebe: quem consulta o catálogo para construir uma tela nova vê só as opções válidas.
* Evidência: `src/components/design-system/sections/` (71 arquivos) — seções de tipografia, cor, sombra, raio, botão.
* Mudança: revisar cada seção afetada pelas ondas 2–6 e atualizar os exemplos para refletir só os tokens finais do PADRAO-ALVO.
* Arquivos: `src/components/design-system/sections/typography/**`, `.../colors/**` (ou equivalentes), `ButtonsSection.tsx` (já em E060).
* Aceite: nenhuma seção do catálogo exibe um valor removido pelas etapas anteriores (checagem manual, tela por tela do `/design-system`).
* Impacto: M · Esforço: G · Risco: B
* Depende de: E021, E060, E061, todas as etapas de consolidação de cor/sombra/raio
* Status: [ ]

### E089 — Rodar `npm run quality:gate` completo após as ondas 2–9 e registrar resultado
* Onda: 10 Blindagem
* Tipo: Correção
* Problema: migrações em massa (regex/grep aplicadas a dezenas de arquivos) têm risco real de quebrar `typecheck`/`lint`/testes existentes se algo for migrado errado.
* Usuário percebe: nenhuma mudança direta; é a garantia de que nada quebrou.
* Evidência: `package.json` → `quality:gate` = `lint && typecheck && quality:any && quality:unused && test && test:scripts`.
* Mudança: nenhuma mudança de código — só execução e registro.
* Arquivos: —.
* Aceite: `npm run quality:gate` sai com código 0; saída colada no corpo do PR final de cada onda.
* Impacto: A · Esforço: P · Risco: B
* Depende de: todas as etapas de código das ondas 2–9 aplicadas até o momento do gate
* Status: [ ]

---

## Backlog além das 150

* Passe visual de "espaço vazio" e "quebra de design" (Fase 1, itens 2 e 3 do briefing) nas 51 rotas autenticadas, em 375/1366/1920px e com conteúdo extremo (nome de 80 caracteres, valor de 9 dígitos, lista vazia/1 item/centenas) — precisa de acesso autenticado real (Playwright com sessão de teste, ou o dono anexando screenshots). Cobre especificamente: `/`, `/calendar/*`, `/new-job`, `/machines`, `/machines/compare`, `/inventory`, `/traceability`, `/documents`, `/settings`, `/security`, `/audit`, `/archived-jobs`, `/master-api`, `/admin/*`, `/kiosk`, `/packaging*`, `/operator*`, `/kpis`, `/oee`, `/efficiency`, `/executive`, `/bi`, `/spc`, `/abc-costing`, `/tpm`, `/ml-predictions`, `/digital-twin`, `/energy`, `/scanner`, `/shift-handover`, `/gamification`, `/notifications`, `/mfa-enrollment`, `/status`, `/simulation`, `/knowledge`, `/assistant`, `/alerts`, `/report-builder`, `/operator-productivity`, `/operator-history`, `/operators`.
* Cálculo de contraste WCAG par a par (texto/fundo) para cada combinação de token, tema claro e escuro, com script dedicado.
* Auditoria item a item de `hover/focus/active/disabled/loading` nos 697 componentes do sistema (feita por amostra nesta rodada, não exaustiva).
* Glossário comparativo completo de capitalização e nomenclatura (E083 é o levantamento inicial; a unificação completa é maior que uma etapa).
* Confirmação de breakpoint real em dispositivo físico de chão de fábrica (tablet industrial) — o `useDevice`/breakpoints do Tailwind foram conferidos só pelo código.
* As ~1.200 ocorrências restantes de cor crua fora dos 15 arquivos de maior concentração cobertos nas Ondas 5–6 (toda a base está coberta pelas etapas de E004-E009 como *padrão de busca*, mas uma segunda rodada de QA visual arquivo a arquivo fora dos top-offenders fica pendente).

## Propostas além do refinamento

* **Padronizar nomenclatura de negócio "Job" vs "Ordem de Produção" na UI** — depende de decisão de produto sobre qual termo o time já usa verbalmente; afeta textos em dezenas de telas (maior que ajuste de design, é decisão de vocabulário do negócio).
* **Modo "painel de TV" dedicado para monitor grande fixo na fábrica** (KPIs/OEE em loop automático, sem interação) — hoje as telas de KPI são pensadas para uso interativo; um modo somente-leitura em loop é uma tela nova, fora do escopo de "refinar, não refazer".
* **Reduzir para 1 única variante de "botão secundário"** entre `outline` e `secondary` em todo o código de telas (E023 documenta a decisão; a migração de centenas de usos de `variant="outline"` tela a tela é maior que uma etapa e foi deixada como proposta de acompanhamento pós-plano).
