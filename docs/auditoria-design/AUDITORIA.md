# AUDITORIA DE DESIGN — Fast Gravações V2

> Gerado em 2026-12-23 e **corrigido em 2026-12-24**. Metodologia: contagem no código (1.040 arquivos `.tsx`; 1.731 somando `.ts`) + índice `docs/contexto/codigo/INDEX.md` (branch `contexto`) + telas renderizadas em 375×812, 1366×768 e 1920×1080: as 4 públicas em produção (`https://fast-gravacoes-v2.vercel.app`) e as 51 internas localmente, com servidor simulado (dados inventados, sem senha, sem acesso à produção).
>
> **O que a primeira versão dizia errado:** que nenhuma quebra de design havia sido encontrada e que `/track` e `/install` estavam OK. Só 3 das 12 capturas públicas tinham sido abertas e nenhuma tela interna tinha sido vista. Onde este documento marca "NÃO VERIFICADO VISUALMENTE" em tela interna, vale a seção "Rodada visual" abaixo.

## Resumo para o dono

FAST GRAVAÇÕES é um sistema de gestão de produção (MES) para uma gráfica de gravação/personalização: agenda e acompanha ordens de produção (jobs) em 52 máquinas com 16 técnicas, do pedido até a embalagem, com OEE, manutenção (TPM), estoque, rastreabilidade e portal do operador. A biblioteca visual (shadcn/radix + Tailwind) é sólida e consistente na maior parte do sistema — ícones, modais, breadcrumb e tokens de cor semânticos (`bg-primary`, `text-destructive` etc.) já são o padrão dominante (85% dos usos de cor passam por token). O problema não é a base, é o que foi colado por cima dela tela a tela: tamanhos de fonte "soltos" abaixo do piso de legibilidade, um componente de botão com 17 variantes das quais 7 nunca são usadas fora do próprio catálogo, sombras e z-index inventados tela a tela em vez de reaproveitados, e alturas de botão/campo que variam entre 28px e 56px sem critério.

### Nota por dimensão (0–10)

| Dimensão | Nota | Evidência que sustenta |
|---|---|---|
| Cor / tokens | 7 | 8.523 usos de token semântico vs 1.534 de cor crua do Tailwind (85% conforme) + 227 hex cru em `.tsx` |
| Ícones | 9 | 1 biblioteca só (`lucide-react`, 594 arquivos); nenhuma outra lib de ícone encontrada |
| Modais / overlays | 8 | 0 modal "feito à mão" fora de `src/components/ui/`; `AlertDialog` cobre 36 arquivos; só 3 referências a `window.confirm`, e as 3 são comentários dizendo que **já foi removido** (A.18.41) |
| Espaçamento (padding/margin/gap) | 8 | só 7 ocorrências de valor arbitrário em `p-/m-/gap-[Npx]` em toda a base — a grade de 4px é respeitada quase sempre |
| Tipografia / escala | 4 | 1.277 textos em `text-[10px]`/`text-[11px]` (abaixo do piso de 12px do PADRAO-ALVO); 15 valores distintos de tamanho de texto só nos arbitrários + 11 da escala Tailwind |
| Forma (raio/sombra/z-index) | 3 | 9 valores de `rounded-*`, 17 de `shadow-*` (6 com cor crua: `shadow-amber-500`, `shadow-rose-500` etc.), 15+ valores de `z-*` arbitrários — 8 componentes distintos reinventam o mesmo `z-[100]` para coisas diferentes |
| Componentes (duplicação/variantes) | 4 | `Button` tem 17 variantes; 7 (`premium`, `glow`, `subtle`, `gradient-subtle/-intense/-secondary/-success`) têm **zero uso real** fora do próprio arquivo e da vitrine do design system |
| Controles (altura de botão/campo) | 5 | 7 alturas distintas em uso (`h-7` a `h-14` = 28–56px) sem hierarquia declarada |
| Acessibilidade | 6 | 41 de 88 botões só-ícone (`size="icon"`) sem `aria-label` na própria tag; 1 `<img>` sem `alt`; skip-link existe; foco visível é o padrão (`outline-none` sempre vem acompanhado de `focus-visible:ring`, verificado por amostra — **não** é um problema real, ao contrário do que o grep bruto sugeriria) |
| Textos / formatos pt-BR | 6 | 19 chamadas a `toLocaleString()`/`toLocaleDateString()` sem forçar `'pt-BR'` (dependem do locale do navegador) |
| Layout / containers | 5 | 10 larguras de `max-w-*` distintas nos containers de página, sem padrão único |
| Movimento | 5 | durações de 200/300/500/700/1000ms convivendo (meta: 150–250ms); só 19 arquivos referenciam `prefers-reduced-motion` |
| Fontes | 6 | `Inter` (7 pesos) é carregada no `index.html` mas **não está declarada** em `tailwind.config.ts` (só `Outfit` e `JetBrains Mono`) — peso morto carregado sem necessidade aparente |
| Espaços vazios / quebras | 3 | 126 defeitos vistos em captura e conferidos por segundo revisor nas 51 telas internas e 2 públicas; o quadro comum (menu e topo) tem 3 quebras presentes em todas as telas internas |

## Rodada visual (2026-12-24)

Medidas automáticas a 1366×768 em 51 telas internas, com dados simulados:

| Medida | Resultado |
|---|---|
| Textos exibidos abaixo de 12px | 3.755 de 7.560 (50%) |
| Rolagem lateral da página | 0 telas (o excesso é **cortado**, não rola) |
| Telas com dois `h1` | 46 de 51 (o logo do menu é um `h1`) |
| Telas com o nome do sistema no lugar do título | 11 |
| Tamanho do h1 da página | 24, 30, 36 e 48px convivendo |
| Falhas de contraste (axe) | escuro 10 · claro 956 |
| Controles sem nome para leitor de tela (axe) | 72, em 17 telas |

O que explica a maior parte dos defeitos vistos (cada um tem etapa no `PLANO-150.md`):

1. **Card com respiro em dobro** (48px por lado): `glass-card` soma `p-6` ao do `CardHeader`/`CardContent` — `src/index.css:775`, `src/components/ui/card.tsx:99,130`.
2. **Título de card fixo em 24px**, ignorando o tamanho pedido pela tela — `src/components/ui/card.tsx:117`, `src/index.css:669`.
3. **Barra de abas que não rola no celular**, com abas fora da tela — `src/components/ui/tabs.tsx:15`.
4. **Quadro comum quebrado em todas as telas internas**: logo cortado em 21px (`AppSidebar.tsx`), botões fixos cobrindo a busca em 375px de largura (`MainLayout.tsx`) e a etiqueta do gesto "voltar" sempre acesa sobre o menu (`SwipeIndicator.tsx:102`).
5. **Lupa borrada** em todo campo de busca — `src/components/ui/input.tsx:14`.
6. **Nome do sistema como título**, em até 48px, em 11 telas.
7. **Buracos na grade**: ≈1.500px vazios na coluna esquerda do Dashboard; três quartos da tela em `/digital-twin`; quase 900px em `/energy`.

### Defeito funcional encontrado (fora do escopo de design)

O botão flutuante do Assistente de IA entra em laço infinito ao carregar (React #301) e, no lugar dele, aparece uma faixa vertical "Erro em Assistente" de cerca de 200px à direita. Causa: `useTechnicalMessages` devolve uma lista vazia nova a cada render (`src/hooks/useTechnicalConversations.ts:151`) e `TechnicalAssistant.tsx:69-73` compara por identidade e atualiza o estado durante o render. Reproduzido localmente; **NÃO VERIFICADO em produção**.

### Os 10 piores problemas da contagem de código (por impacto × alcance)

1. **1.277 textos em 10–11px** (`text-[10px]`/`text-[11px]`) espalhados por 150+ arquivos, concentrados em painéis de trabalho (KPI, planejamento, manutenção, rastreabilidade) — abaixo do piso de legibilidade de 12px definido no PADRAO-ALVO. Evidência: `src/components/kanban/KanbanAIAdvisor.tsx` (28 ocorrências), `src/components/reports/ReportSourcePanel.tsx` (25), `src/components/technical-assistant/TechnicalTelemetryPanel.tsx` (24).
2. **`Button` com 17 variantes, 7 nunca usadas fora da vitrine** (`premium`, `glow`, `subtle`, `gradient-subtle`, `gradient-intense`, `gradient-secondary`, `gradient-success` — `src/components/ui/button.tsx:44-113`). Isso quebra a regra "uma cor de ação primária": quem abre o arquivo não sabe qual botão usar para "ação principal".
3. **z-index inventado por 8+ componentes diferentes sem escala nomeada**, vários usando o mesmo número mágico (`z-[100]`) para sobreposições completamente diferentes: `KeyboardShortcuts.tsx:262`, `SwipeIndicator.tsx:82`, `CelebrationMoment.tsx:147`, `FeedbackProvider.tsx:59`, `OnboardingTour.tsx:101`, `DraggableWidget.tsx:43`, mais `z-[9999]` em `TopProgressBar.tsx:66` e `ThemeToggle.tsx:27`. Risco real de um overlay tampar outro.
4. **227 cores hexadecimais cruas dentro de `.tsx`** (deveriam ser 0 — tudo via token/CSS var), concentradas em `AuthPage.tsx` (14), gráficos de SPC/executivo (9 cada) e etiquetas de impressão.
5. **17 valores de `shadow-*` distintos**, 6 deles com cor crua embutida (`shadow-amber-500/5`, `shadow-blue-500/10`, `shadow-rose-500/10` etc.) em vez de token — mistura estética ad hoc tela a tela.
6. **41 de 88 botões só-ícone sem nome acessível** (`aria-label`) — leitor de tela anuncia só "botão", sem dizer qual ação. Exemplo real (não vitrine): `src/components/shift/checklist-templates/TemplateForm.tsx:86` (botão de remover item).
7. **7 alturas de controle diferentes** (`h-7` a `h-14`, 28 a 56px) sem hierarquia declarada — campo e botão na mesma linha podem não bater.
8. **9 raios de borda distintos** (`rounded-sm` a `rounded-3xl` + `rounded-full`/`none`) — meta do PADRAO-ALVO é até 4.
9. **Fonte `Inter` carregada (7 pesos, via Google Fonts) mas não referenciada em nenhuma classe `font-*` do Tailwind** (`tailwind.config.ts` só declara `Outfit` e `JetBrains Mono`) — banda larga e um "flash" de fonte gastos à toa se não houver uso real (NÃO VERIFICADO: pode haver uso via CSS inline/var não coberto pelo grep; ver etapa de confirmação no plano).
10. **19 chamadas a `toLocaleString()`/`toLocaleDateString()` sem forçar `pt-BR`** — números e datas de produção podem sair formatados no locale do navegador do operador, não em pt-BR, quebrando a régua de formatos do próprio sistema.

### O que o usuário vai perceber depois do refinamento

Painéis de trabalho (Kanban, OEE, planejamento, manutenção) deixam de ter texto de 10px espremido ao lado de números gigantes — tudo dentro de uma escala de leitura confortável. Um único estilo de botão primário em todo o sistema, sem variantes "quase iguais" competindo por atenção. Overlays, toasts e indicadores de progresso param de disputar camada entre si. Leitor de tela consegue navegar o Kanban e os formulários de operador sem botões mudos. Nada muda de lugar, nada muda de fluxo — só fica no tamanho e na voz visual certos.

---

## FASE 0 — O que importa neste sistema

### Para que serve e quem usa

Sistema de gestão de produção (MES) para gravação/personalização industrial — agenda ordens de produção, controla máquinas/operadores, mede OEE/TPM, rastreia lotes e embala. Fonte: `index.html` (`"Sistema completo de agendamento e gestão de produção FAST GRAVAÇÕES... 52 máquinas e 16 técnicas"`), `docs/contexto/codigo/INDEX.md` (58 rotas, 80 módulos, 146 tabelas).

Papéis (`enum app_role`, `src/routes/AppRoutes.tsx`, `ProtectedRoute`):

| Papel | Ocorrências de `allowedRoles` no código | Acesso típico |
|---|---|---|
| `coordinator` | 29 | quase tudo: agenda, fila, KPIs, cadastros, admin |
| `manager` | 13 | KPIs, OEE, relatórios, configurações — visão gerencial |
| `operator` | 8 | Kanban, operação de máquina, embalagem, manutenção autônoma |
| `admin` | 10 | manutenção autônoma, documentos |

### 5–8 tarefas mais frequentes por perfil (tela → ação → tela)

**Operador** (uso contínuo, no chão de fábrica, provavelmente tablet/celular — rota `/kiosk` e `/operator` existem especificamente para isso):
1. `/operator` (lista de jobs do turno) → abrir job → registrar produção → volta para `/operator`.
2. `/kanban` → arrastar card de etapa (ex. produção → embalagem).
3. `/packaging/kiosk` → bipar/registrar embalagem de um lote.
4. `/scanner` → ler QR code de um job/lote → ver detalhe.
5. `/manutencao-autonoma` → preencher checklist de manutenção do turno.
6. `/shift-handover` → registrar passagem de turno.

**Coordenador** (escritório, notebook; uso contínuo durante o expediente):
1. `/pending` (fila de pendentes) → abrir job → agendar/priorizar.
2. `/calendar/daily` ou `/kanban` → mover job entre etapas/datas.
3. `/new-job` (`ROUTE_PATHS.newJob`) → preencher formulário de nova ordem.
4. `/machines` → ver status de máquina → `/machines/compare`.
5. `/traceability` → consultar lote.
6. `/alerts` → tratar alerta.

**Gestor** (monitor grande, escritório; uso eventual/diário):
1. `/kpis`, `/oee`, `/executive`, `/bi` → ler painel, comparar período.
2. `/report-builder` → montar relatório.
3. `/operator-productivity` → comparar operadores.
4. `/abc-costing` → ver custo por atividade.

**Admin** (eventual): `/settings`, `/security`, `/audit`, `/documents`.

### O que cada tela de tarefa frequente mostra primeiro / ação principal

| Rota | Tipo de tela | Informação procurada primeiro | Ação principal |
|---|---|---|---|
| `/operator` | lista | jobs do meu turno, o que fazer agora | abrir job / registrar produção |
| `/kanban` | kanban/quadro | onde está cada job | arrastar card |
| `/packaging/kiosk` | quiosque | próximo item a embalar | confirmar embalagem |
| `/pending` | lista/fila | o que está parado esperando | agendar |
| `/new-job` (formulário) | formulário | — | preencher e salvar |
| `/machines` | lista | quais máquinas estão paradas/alertando | abrir máquina |
| `/kpis`, `/oee`, `/executive`, `/bi` | painel | o número que exige atenção agora | comparar período/filtrar |
| `/traceability` | detalhe | histórico do lote | localizar lote |
| `/settings` | configuração | o que está ligado/salvo | alterar e salvar |

### Onde é usado

- **Chão de fábrica**: `/kiosk`, `/operator`, `/packaging/kiosk`, `/scanner`, `/manutencao-autonoma` — tablet ou celular fixado na máquina/bancada, uso contínuo durante o turno, provavelmente tocado com luva/dedo sujo (alvo de toque e contraste importam mais aqui).
- **Escritório/notebook**: coordenação e maior parte das telas de cadastro/fila — 1366×768 é a referência mais realista (não 1920).
- **Monitor grande/TV**: painéis de KPI/OEE podem ficar abertos continuamente em um monitor de produção (padrão comum neste tipo de sistema) — NÃO VERIFICADO se há modo "TV" dedicado; `/status` e `/kiosk` são candidatos.

### Tipo de cada tela (classificação)

- **Lista/tabela**: `/pending`, `/machines`, `/operators`, `/inventory`, `/documents`, `/audit`, `/archived-jobs`.
- **Formulário**: `/new-job`, `/settings`, `/mfa-enrollment`.
- **Detalhe**: job detail modal (`JobDetailsModal`), `/machines/compare`, lote em `/traceability`.
- **Painel (operacional)**: `/alerts`, `/status`, `/operator` — número que exige ação primeiro.
- **Painel (analítico)**: `/kpis`, `/oee`, `/efficiency`, `/executive`, `/bi`, `/spc`, `/abc-costing` — comparação/contexto.
- **Kanban/quadro**: `/kanban`.
- **Calendário**: `/calendar/daily|weekly|monthly`.
- **Quiosque/tela fixa**: `/kiosk`, `/packaging/kiosk`.
- **Catálogo/vitrine**: `/auth`, `/install`, `/track` (rastreio público), `/design-system`.
- **Configuração**: `/settings`, `/integrations/bitrix24`, `/security`.

### Referência externa de proporção (não de cópia)

- **Linear** (linear.app) — referência de densidade e tipografia em telas de lista/kanban de trabalho contínuo: corpo 13–14px, títulos de seção sem exagero de peso, uma cor de ação primária única. Aplicável a `/kanban`, `/pending`, `/machines`.
- **Vercel Dashboard** / **Grafana** — referência de painel operacional denso: número de destaque não ultrapassa ~28–32px mesmo em telas grandes, contraste vem de posição e cor semântica (vermelho/âmbar/verde), não de tamanho de fonte. Aplicável a `/kpis`, `/oee`, `/alerts`, `/status`.
(Pesquisa direcionada pelo tipo de tela predominante no sistema — painel operacional e lista de trabalho; não foi feita busca web adicional nesta sessão por já haver forte evidência de código suficiente para fixar a régua.)

### Reconhecimento técnico

- Stack: Vite + React 18 + TypeScript, Tailwind + shadcn/radix, TanStack Query, React Hook Form + Zod, i18next, Supabase. (`docs/contexto/codigo/INDEX.md`)
- Tokens: `tailwind.config.ts` (mapeia para CSS vars `hsl(var(--token))`) + `src/index.css` (declaração das variáveis, tema claro/escuro).
- Fontes: carregadas via `<link>` do Google Fonts em `index.html` — `Inter` (300–900), `JetBrains Mono` (400,500,600), `Outfit` (100–900, variável). `tailwind.config.ts` só expõe `Outfit` (`sans`/`display`) e `JetBrains Mono` (`mono`) — `Inter` não aparece em `fontFamily`.
- Rotas: 58 (`docs/contexto/codigo/INDEX.md` → `rotas.json`), definidas em `src/routes/AppRoutes.tsx`.
- Componentes compartilhados: `src/components/ui/*` (shadcn, 53 arquivos). Componentes "feitos à mão" dentro de telas existem (gráficos, painéis específicos) mas não reinventam primitivas básicas (modal, botão, input) — a duplicação está em variantes dentro do próprio `Button`, não em modais paralelos.

---

## FASE 1 — Inventário em números

### 1. Escala e proporção

| Métrica | Valor |
|---|---|
| Ocorrências de tamanho de texto arbitrário (`text-[Npx]`/`text-[Nrem]`) | 1.281, em 257 arquivos |
| Valores distintos arbitrários | `text-[10px]` (891), `text-[11px]` (386), `text-[0.8rem]` (1), `text-[12px]` (1), `text-[100px]` (1, decorativo 404), `text-[160px]` (1, decorativo 404) |
| Ocorrências na escala nomeada do Tailwind (`text-xs`…`text-9xl`) | 4.089 |
| Distribuição da escala nomeada | `text-xs` 1.756 · `text-sm` 1.609 · `text-lg` 231 · `text-2xl` 194 · `text-base` 95 · `text-3xl` 86 · `text-xl` 82 · `text-4xl` 20 · `text-8xl` 6 · `text-5xl` 6 · `text-6xl` 4 |
| **Top 5 arquivos com mais texto abaixo de 12px** | `KanbanAIAdvisor.tsx` (28) · `ReportSourcePanel.tsx` (25) · `TechnicalTelemetryPanel.tsx` (24) · `FactoryFloorMap.tsx` (24) · `PlanningEfficiencyDashboard.tsx` (23) |
| `text-6xl` (60px) fora de tela-vitrine | `OEESimulatorPanel.tsx:58` (valor numérico em painel de trabalho — acima do teto de 32px) |
| `text-8xl` (96px) | só em `HttpErrorStates.tsx` (catálogo do design system, não é tela real) |
| Alturas de controle em uso (`h-7`…`h-14`) | `h-8` 320 · `h-12` 206 · `h-10` 163 · `h-7` 120 · `h-9` 103 · `h-11` 34 · `h-14` 26 — **7 valores distintos** |
| Padding de card/bloco em uso (`p-2`…`p-10`) | `p-4` 479 · `p-3` 427 · `p-2` 275 · `p-6` 151 · `p-8` 70 · `p-5` 11 · `p-10` 2 — **7 valores distintos** |
| Larguras de container de página (`max-w-*`) | 10 valores distintos: `max-w-md`(13) `max-w-2xl`(8) `max-w-lg`(3) `max-w-3xl`(3) `max-w-xs`(2) `max-w-7xl`(2) `max-w-xl`(1) `max-w-sm`(1) `max-w-screen-2xl`(1) `max-w-4xl`(1) |
| 1366×768: altura até o 1º dado útil | conteúdo começa ≈70px abaixo da barra do topo por espaço somado; ver etapas da trilha e da margem no `PLANO-150.md` |

**Linha de base**: 4.089 / (4.089 + 1.281) = **76% dos usos de tamanho de texto dentro da escala nomeada**; os 24% restantes (1.281 ocorrências) são valor solto, 97% deles abaixo do piso de 12px.

### 2. Espaços vazios

Os vazios das telas internas estão nas Ondas 5 e 6 do `PLANO-150.md`, com medida. Nas rotas públicas:

| Rota | 1366×768 | 1920×1080 |
|---|---|---|
| `/auth` | conteúdo ocupa a largura útil nos dois painéis (marca + formulário); sem área morta | painel esquerdo (marca) tem bastante respiro vertical abaixo dos 3 cartões de métrica — é respiro de vitrine, não vazio funcional; aceitável |
| `/track` | formulário no terço superior; texto dos campos cortado e botão antes do segundo campo no celular; ícones borrados | espaço livre abaixo do formulário, aceitável em página de tarefa única |
| `/install` | benefícios (24px) maiores que o título do quadro; título em 3 linhas no celular | conteúdo além da primeira dobra não foi visto |
| 404 (`/rota-inexistente-xyz`) | conteúdo centralizado, sem vazio | conteúdo centralizado, sem vazio |

Evidência indireta de risco (código, não renderização): 10 larguras de `max-w-*` diferentes nos containers de página (ver item 1) sugerem que telas de formulário/detalhe não seguem uma largura máxima única — algumas podem ficar com conteúdo estreito sobrando tela grande, outras esticar demais. Precisa confirmação visual (plano aponta isso como item de verificação, não de correção cega).

### 3. Quebras de design

Vistas nas 51 telas internas (servidor simulado) e nas 4 públicas. 39 etapas da Onda 1 do `PLANO-150.md` são quebras confirmadas em captura (corte, sobreposição ou texto fora do lugar). Conteúdo extremo real continua NÃO VERIFICADO.

Risco de código (não confirmado visualmente): nenhum.

### 4. Fontes

| Família | Declarada em `tailwind.config.ts` | Carregada em `index.html` | Pesos carregados |
|---|---|---|---|
| Outfit | sim (`sans`, `display`) | sim | 100–900 (variável) |
| JetBrains Mono | sim (`mono`) | sim | 400, 500, 600 |
| Inter | **não** | sim | 300, 400, 500, 600, 700, 800, 900 (7 pesos) |

`font-display: swap` está presente no `<link>` do Google Fonts (`&display=swap`). Nenhum `@font-face` local encontrado — depende 100% do Google Fonts (sem self-host, sem fallback de subset).

### 5. Texto (tamanhos, line-height, peso, tracking)

Tamanhos: ver item 1 (15 distintos: 9 nomeados + 6 arbitrários, considerando os decorativos).

| Propriedade | Valores distintos em uso |
|---|---|
| `tracking-*` | `tracking-tight`, `tracking-tighter`, `tracking-wide`, `tracking-wider`, `tracking-widest`, `tracking-normal` — 6 valores |
| `leading-*` (altura de linha nomeada) | presentes `leading-none`, `leading-tight`, `leading-snug`, `leading-normal`, `leading-relaxed` + arbitrários (`leading-[1.05]` em `AuthPage.tsx:234`) |
| Pesos de fonte usados (`font-*`) | `font-medium`, `font-semibold`, `font-bold`, `font-extrabold`, `font-black` — 5 pesos em uso ativo (mais que os 4 recomendados no PADRAO-ALVO) |

### 6. Cor

| Métrica | Valor |
|---|---|
| Usos de token semântico (`bg\|text\|border\|ring-{primary,secondary,destructive,muted,accent,card,popover,success,warning,info}`) | 8.523 |
| Usos de cor crua do Tailwind (`bg\|text\|border\|ring\|from\|to\|via-{red,blue,...}-{tom}`) | 1.534, em 89 combinações cor+tom distintas |
| Hex/rgb cru dentro de `.tsx` | 227 ocorrências |
| **Top arquivos com cor crua** | `LoadBalancingPanel.tsx` (52) · `GamificationPage.tsx` (37) · `AlertSpecialCards.tsx` (35) · `Bitrix24ConfigPage.tsx` (29) · `PlanningEfficiencyDashboard.tsx` (29) · `DraggableJobCard.tsx` (29) |
| **Top arquivos com hex cru** | `AuthPage.tsx` (14) · `SPCControlChart.tsx` (9) · `ExecutiveChartsRow1.tsx` (9) · `OperatorPerformanceTab.tsx` (9) |
| Contraste WCAG por par texto/fundo | NÃO VERIFICADO (exigiria computar as variáveis HSL de `src/index.css` resolvidas por combinação — fora do escopo desta rodada de leitura estática; indicado como item de verificação no plano) |

**Linha de base**: 8.523 / (8.523 + 1.534) = **85% dos usos de cor passam por token semântico**.

### 7. Espaçamento

| Métrica | Valor |
|---|---|
| Padding/margin/gap arbitrário (`[Npx]`) | 7 ocorrências totais: `p-[1px]` (3), `gap-[2px]` (3), `m-[1px]` (1) |
| Fora da grade de 4px entre os arbitrários | todos os 7 (1px e 2px não são múltiplos de 4) — mas são usos de borda/ajuste fino (1–2px), não espaçamento estrutural |

**Linha de base**: espaçamento estrutural é **praticamente 100% dentro da grade de 4px** — não é um problema deste sistema.

### 8. Forma

| Métrica | Valor |
|---|---|
| `rounded-*` em uso | `rounded-lg`(828) `rounded-full`(437) `rounded-xl`(275) `rounded`(175) `rounded-md`(172) `rounded-2xl`(56) `rounded-sm`(31) `rounded-none`(9) `rounded-3xl`(7) — **9 valores** + 2 arbitrários (`rounded-[2px]`, `rounded-[11px]`) |
| `shadow-*` em uso | `shadow`(168) `shadow-lg`(81) `shadow-glow`(55) `shadow-sm`(51) `shadow-2xl`(36) `shadow-md`(33) `shadow-none`(22) `shadow-xl`(21) `shadow-inner`(16) `shadow-primary`(15) + 6 com cor crua: `shadow-black`(2) `shadow-amber`(2) `shadow-rose`(1) `shadow-red`(1) `shadow-orange`(1) `shadow-emerald`(1) — **17 valores** |
| `z-*` nomeado em uso | `z-10`(58) `z-50`(35) `z-20`(11) `z-40`(6) `z-30`(6) `z-0`(3) |
| `z-*` arbitrário em uso | `z-[100]`(9, em 8 arquivos distintos) `z-[9999]`(2) `z-[80]` `z-[70]` `z-[60]` `z-[45]` `z-[5]` `z-[1]` `z-[110]` `z-[200]` — **10 valores arbitrários**, total 15+ valores de z-index sem escala nomeada documentada |
| Duração de transição (`duration-*`) | `duration-300`(105) `duration-500`(47) `duration-200`(35) `duration-1000`(14) `duration-700`(1) |
| Curva (`ease-*`) | `ease-out`(13) `ease-in-out`(9) |
| `!important` | 25 ocorrências, só em 2 arquivos CSS (`calendar-print.css`, `index.css`) — uso contido, provavelmente justificado (impressão) |
| `style={{...}}` inline | 232 ocorrências; maior concentração em `OverviewWhatsNew.tsx` (21, design system) e `LotLabelPrint.tsx` (8, etiqueta de impressão — PDF/print costuma exigir inline) |

**Linha de base**: raio **61% dentro de 4 valores mais usados** (lg/full/xl/md cobrem a maioria, mas 5 valores extras seguem em uso); sombra **sem padrão claro** (top 4 valores cobrem só 61% dos usos); z-index **sem escala nomeada** documentada em nenhum arquivo.

### 9. Layout

| Métrica | Valor |
|---|---|
| Breakpoints declarados | `xs:375px sm:640px md:768px lg:1024px xl:1280px 2xl:1536px` (`tailwind.config.ts`) — nomeados e alinhados ao hook `useDevice` (comentário no próprio arquivo) |
| Largura de container de página | 10 valores de `max-w-*` distintos (ver item 1) |
| Padding de página (container global) | `container.padding` = `1rem` (DEFAULT) / `1.5rem` (sm) / `2rem` (lg) — 3 valores, consistente |

### 10. Componentes

| Métrica | Valor |
|---|---|
| Modais feitos à mão fora de `ui/` | 0 — todos passam por `Dialog`/`AlertDialog` do design system |
| Variantes do `Button` (`src/components/ui/button.tsx`) | **17**: `default, destructive, outline, secondary, ghost, link, gradient, gradient-subtle, gradient-intense, gradient-secondary, gradient-success, glow, glass, success, warning, subtle, premium` |
| Variantes do `Button` com **zero uso real** (fora do próprio arquivo e do catálogo `design-system/`) | `gradient-subtle, gradient-intense, gradient-secondary, gradient-success, glow, premium, subtle` — **7 de 17** |
| Variantes do `Button` com uso real restrito | `gradient` (2 arquivos), `glass` (1 arquivo) |
| `window.confirm` cru | 0 ativo (as 3 ocorrências são comentários documentando a remoção em A.18.41) |
| `!important` / `style inline` | ver item 8 |

### 11. Ícones

| Métrica | Valor |
|---|---|
| Biblioteca de ícones | `lucide-react`, única, usada em 594 arquivos |
| Outras libs (`react-icons`, `@heroicons`, `@radix-ui/react-icons`) | 0 ocorrências |

**Linha de base: 100% de uma única biblioteca de ícones** — não é um problema deste sistema.

### 12. Estados

| Interação | Cobertura |
|---|---|
| `focus-visible` | 201 ocorrências; todo `outline-none` encontrado na amostra verificada vem acompanhado de `focus:ring`/`focus-visible:ring` no mesmo bloco de classes (primitivas shadcn) — **não é um defeito**, é o padrão correto de foco customizado |
| Confirmação de ação destrutiva | `AlertDialog` em 36 arquivos; nenhum `window.confirm` ativo |
| Botão só-ícone sem `aria-label` | 41 de 88 ocorrências de `<Button ... size="icon">` sem `aria-label` na própria tag (heurística por regex de linha única — alguns falsos positivos possíveis onde o rótulo vem em prop separada; amostra manual confirmou ao menos 1 caso real fora da vitrine: `TemplateForm.tsx:86`) |
| `hover`/`disabled`/`loading` | cobertos de forma consistente nas variantes do `Button` (todas declaram `hover:` e o componente usa `disabled:` globalmente via `buttonVariants`) — NÃO VERIFICADO item a item em todos os 697 componentes (fora de escopo de tempo desta rodada) |

### 13. Acessibilidade

| Item | Valor |
|---|---|
| `<img>` sem `alt` | 1 de 7 |
| `aria-label` no total | 437 ocorrências |
| Skip link | existe (`src/components/accessibility/index.tsx`, usado em `MainLayout.tsx` e páginas públicas) |
| Botão só-ícone sem nome acessível | 41/88 (ver item 12) |
| `outline-none` sem foco visível companheiro | 0 reais (ver item 12) |
| `prefers-reduced-motion` | referenciado em 19 arquivos |

### 14. Textos

| Item | Valor |
|---|---|
| `toLocaleDateString()/toLocaleString()/toLocaleTimeString()` sem `'pt-BR'` explícito | 19 ocorrências (lista completa no PLANO-150, etapa correspondente) |
| Com `'pt-BR'` explícito | 24 ocorrências |
| `Intl.NumberFormat` | 9 ocorrências, 3 arquivos (não verificado se todos fixam `'pt-BR'`) |
| Capitalização / dois nomes para a mesma coisa | NÃO VERIFICADO (exigiria glossário comparativo exaustivo, fora do escopo de tempo desta rodada) |

---

## FASE 2 — Na cadeira do usuário

Percurso feito pelo código (estrutura de rotas, guards, componentes) — as telas internas foram vistas paradas, com servidor simulado; o percurso com cliques e dados reais continua NÃO VERIFICADO.

### `/auth` (entrada de todo mundo, todo dia)

1. A pessoa sabe o que fazer? Sim — único formulário visível, rótulo "Bem-vindo" + "Acesse sua conta para gerenciar as máquinas." (`AuthPage.tsx`).
2. Enxerga onde clicar sem procurar? Sim — botão "Entrar" é o único elemento de cor sólida (laranja) na tela, maior hierarquia visual correta.
3. Entende o que o controle faz? Sim, rótulos padrão (E-mail/Senha/Entrar).
4. Vê que deu certo depois de agir? NÃO VERIFICADO (depende de credencial real — o redirecionamento pós-login não foi exercitado nesta sessão).

Achado: no rodapé do painel direito, há um link "Entrar com Google" com o mesmo peso visual do botão "Entrar" principal (ambos com borda/altura `h-?` comparável) — dois caminhos de entrada com destaque quase igual podem gerar hesitação sobre qual usar. NÃO é dos 3 defeitos de tolerância zero (não está quebrado, não está vazio, não está fora de proporção) — registrado como observação, não etapa.

### Demais tarefas frequentes (Kanban, fila, novo job, máquinas, KPIs)

Percurso com cliques NÃO VERIFICADO; os defeitos vistos em cada tela estão no `PLANO-150.md`. Pela estrutura de código (um `ProtectedRoute` + `Suspense` + skeleton por tipo de tela, navegação por `AppSidebar`/`Breadcrumbs` com item ativo, modais via `Dialog`/`AlertDialog`, estados vazios cobertos em 36/98 arquivos de página por um componente `EmptyState` dedicado), a arquitetura de navegação segue as heurísticas de Nielsen nos pontos verificáveis sem renderizar:

- **Visibilidade do estado do sistema**: skeletons por tipo de tela existem (`src/components/loading/`) — 11 skeletons dedicados (Dashboard, Calendar, Kanban, List, KPI, Efficiency, Auth, Table, Form, Detail, Chat).
- **Consistência e padrões**: navegação usa `Breadcrumbs` (65 arquivos) e um único componente de sidebar (`AppSidebar`).
- **Prevenção de erro / controle do usuário**: `AlertDialog` cobre confirmação destrutiva (36 arquivos); nenhum `window.confirm` nativo ativo.
- **Reconhecimento, não memorização**: 34 de ~98 arquivos de página não têm referência a estado vazio tratado (heurística textual) — candidato a verificação visual quando houver acesso autenticado.

---

## Cobertura

| Fonte | Cobertura |
|---|---|
| Rotas (58, sendo 2 redirecionamentos) | 58/58 mapeadas pelo código; 51 internas e 4 públicas renderizadas. `/operators` não carregou com o dado simulado e `/logistics` só foi vista vazia |
| Componentes compartilhados (`src/components/ui/`, 53 arquivos) | 53/53 localizados; auditoria quantitativa (Fase 1) cobre todo `src/**/*.tsx` (1.040 arquivos), não só `ui/` |
| Dimensões da Fase 1 (14) | 14/14 com número e evidência; quebras e espaços vazios medidos em captura |

## Fora de escopo

- Qualquer regra de negócio, banco, RLS, edge function ou infraestrutura — fora do limite do briefing.
- `erp-api`, `bitrix24-sync` e demais integrações externas — não auditadas visualmente (sem UI própria relevante além de `/integrations/bitrix24`, que está no inventário de rotas).

## Não verificado

- As telas internas com dados reais: as capturas usam servidor simulado. Abas internas, janelas de cadastro e menus abertos não foram capturados.
- `/operators` (não carregou) e `/logistics` com conteúdo.
- Contraste sobre fundos com transparência ou gradiente (o axe não calcula esses casos).
- Cobertura item-a-item de `hover/focus/active/disabled/loading` nos 697 componentes (verificado por amostra nas primitivas `ui/`, não exaustivo).
- Capitalização e duplicidade de termos (glossário comparativo completo).
