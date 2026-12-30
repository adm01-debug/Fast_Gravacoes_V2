# PADRÃO-ALVO — Fast Gravações V2

Decidido a partir do que já predomina no código real (menor mudança para chegar à consistência — ver `AUDITORIA.md`, Fase 1). Duas camadas: **primitivo** (valor bruto) → **semântico** (papel de uso). Camada de componente já existe (`src/components/ui/button.tsx` etc.) e fica como está na estrutura — só os valores internos mudam.

## Regra comum (reaproveitável em outros sistemas) × regra própria deste sistema

- **Comum** (escala de texto, espaçamento, proporção, alturas de controle, raio, sombra, z-index, movimento): segue os números fixados abaixo, baseados no que já predomina no código.
- **Próprio deste sistema** (não muda): marca "FAST GRAVAÇÕES", laranja `#f97316`/`hsl(var(--primary))` como cor de identidade, fonte de interface `Outfit` + `JetBrains Mono` para dados técnicos, ícones `lucide-react`.

---

## Tipografia

### Família

| Papel | Família | Hoje |
|---|---|---|
| Interface (`sans`, `display`) | `Outfit` | já é o padrão em `tailwind.config.ts` — mantém |
| Dados/código (`mono`) | `JetBrains Mono` | já é o padrão — mantém |
| `Inter` | **remover do `index.html`** (ou declarar o uso real, se existir, em `tailwind.config.ts`) | carregada, não declarada em nenhuma classe Tailwind — confirmar antes de remover (etapa E003) |

Pesos carregados devem ser = pesos usados. `Outfit` é variável (não pesa por peso); `JetBrains Mono` usa 3 pesos (400/500/600) — manter. Máximo de 4 pesos de fonte em uso simultâneo no sistema (hoje são 5: `font-medium/semibold/bold/extrabold/black` — ver tabela de migração).

### Escala de texto (telas de trabalho — a maioria do sistema)

| Papel nomeado | Tamanho | Line-height | Peso | Tracking | Token Tailwind alvo |
|---|---|---|---|---|---|
| Apoio | 12px | 1,4 | normal/medium | normal | `text-xs` |
| Corpo | 14px | 1,5 | normal/medium | normal | `text-sm` |
| Título de seção | 16–18px | 1,3 | semibold | normal | `text-base`/`text-lg` |
| Título de página | 20–24px (teto 28px) | 1,2 | bold | tight | `text-xl`/`text-2xl` |
| Número de destaque | até 32px | 1,1 | bold/black | tight | `text-3xl` (30px) |
| Rótulo/etiqueta (uppercase pequeno) | 11–12px | 1,3 | semibold | wide | `text-xs` + `tracking-wide` |

### Escala de texto (telas de vitrine — `/auth`, `/install`, `/track`, catálogo público)

| Papel | Tamanho |
|---|---|
| Corpo | 16px (`text-base`) |
| Título | 36–60px conforme hierarquia (`text-4xl` a `text-6xl`) — só aqui `text-6xl`/`text-8xl` são aceitáveis |

### Valor atual → token

| Valor atual | Ocorrências | Vira |
|---|---|---|
| `text-[10px]` | 891 | `text-xs` (12px) — nunca abaixo de 12px |
| `text-[11px]` | 386 | `text-xs` (12px) |
| `text-[0.8rem]` | 1 | `text-xs` ou `text-sm` conforme contexto |
| `text-6xl` fora de vitrine (ex.: `OEESimulatorPanel.tsx:58`) | 1 | `text-3xl` (teto de 32px em tela de trabalho) |
| 5 pesos de fonte (`medium/semibold/bold/extrabold/black`) | — | reduzir a 4: manter `medium/semibold/bold/black`, substituir `extrabold` por `bold` ou `black` conforme peso visual pretendido |

---

## Cor

Só tokens semânticos em tela: `background`, `foreground`, `muted`, `border`, `primary`, `destructive`, `success`, `warning`, `info` (já existem como CSS vars em `src/index.css` e mapeamento em `tailwind.config.ts`). Uma cor de ação primária (`primary`, laranja).

Estado nunca só por cor — sempre cor + ícone/texto (já é o padrão predominante: `AlertDialog`, `Badge` com variantes semânticas).

### Valor atual → token

| Valor atual (cru) | Ocorrências | Vira |
|---|---|---|
| `bg-green-*`, `text-green-*`, `border-green-*` (sucesso) | ~250 (soma dos tons verdes) | `bg-success`, `text-success`, `border-success` |
| `bg-red-*`, `text-red-*`, `border-red-*` (erro/destrutivo) | ~230 | `bg-destructive`, `text-destructive`, `border-destructive` |
| `bg-yellow-*`/`amber-*`, `text-yellow-*`/`amber-*` (alerta) | ~90 | `bg-warning`, `text-warning`, `border-warning` |
| `bg-blue-*`, `text-blue-*` (informativo) | ~220 | `bg-info`, `text-info`, `border-info` |
| `bg-orange-*`, `text-orange-*` fora do token `primary` | ~70 | `bg-primary`/`text-primary` quando for ação; `bg-warning` quando for alerta (avaliar por arquivo) |
| `bg-cyan-*`, `bg-purple-*`, `bg-rose-*` e os ~80 outros tons usados só em gráficos (séries categóricas) | — | manter como paleta categórica de gráfico **nomeada** (ex. `chart-1`…`chart-6`), não token semântico de UI — já existe `--chart-N` em muitos design systems shadcn; confirmar/city se já existe em `src/index.css` |
| 227 hex/rgb cru em `.tsx` | 227 | variável CSS/token correspondente; etiquetas de impressão (`LotLabelPrint.tsx`, `PackagingThermalLabel.tsx`) podem manter hex se o PDF/print não resolver `hsl(var(--x))` — verificar caso a caso |

Contraste mínimo: texto ≥ 4,5:1, texto grande/ícone/borda de controle ≥ 3:1 (a calcular por par token no PLANO-150, etapa dedicada).

---

## Espaçamento

Grade de 4px, escala curta: `4, 8, 12, 16, 24, 32, 48, 64` (`p-1, p-2, p-3, p-4, p-6, p-8, p-12, p-16`). Já é o padrão em 100% do espaçamento estrutural medido — nenhuma migração de valor necessária; só os 7 usos arbitrários de 1–2px (ajuste fino de borda) ficam como estão, por não serem espaçamento estrutural.

Padding de página: manter os 3 valores do `container` do Tailwind (`1rem`/`1.5rem`/`2rem`) — já consistente.

### Padding de card/bloco — valor atual → token

| Valor atual | Ocorrências | Vira |
|---|---|---|
| `p-2` (8px) | 275 | manter só onde é "compacto" (ex. dentro de tabela densa) — padronizar nome `card-padding-sm` |
| `p-3` (12px) | 427 | idem — avaliar fusão com `p-4` quando for o mesmo tipo de cartão |
| `p-4` (16px) | 479 | **padrão** (`card-padding-default`) |
| `p-5` (20px) | 11 | migrar para `p-4` ou `p-6` (não criar meio-termo) |
| `p-6` (24px) | 151 | **padrão** (`card-padding-lg`) |
| `p-8` (32px) | 70 | manter só em seções/vitrine, não em card de trabalho |
| `p-10` (40px) | 2 | migrar para `p-8` |

Resultado: 3 papéis nomeados (`sm`=8px compacto, `default`=16px, `lg`=24px) em vez de 7 valores soltos.

---

## Forma

- **Raio**: até 4 papéis — `rounded-md` (controles pequenos), `rounded-lg` (padrão — já é o mais usado, 828 ocorrências), `rounded-xl` (cards/modais), `rounded-full` (avatar/pill/botão redondo). Migrar `rounded-sm`(31), `rounded-none`(9, exceto onde funcional), `rounded-2xl`(56), `rounded-3xl`(7) e os 2 arbitrários para o papel mais próximo.
- **Sombra**: até 3 — `shadow-sm` (elevação 1, hover de item de lista), `shadow-md` (elevação 2, card), `shadow-lg` (elevação 3, modal/popover). Remover sombras com cor crua embutida (`shadow-amber-500/5`, `shadow-blue-500/10`, `shadow-rose-500/10`, `shadow-black/5`, `shadow-orange-500/20`, `shadow-emerald-500/10`) — usar `shadow-{sm,md,lg}` + a cor do token semântico aplicada à borda/fundo, não à sombra. `shadow-glow` (55 usos) é efeito de marca intencional (botão/CTA) — manter como token próprio `shadow-glow`, mas documentá-lo (não é "mais um valor solto", é decisão de marca).
- **Borda**: 1px, uma cor (`border-border`) — já é o padrão predominante.
- **Z-index**: escala nomeada nova (hoje não existe nenhuma), para substituir os 15+ valores soltos:

| Papel | Valor | Substitui |
|---|---|---|
| `z-base` | 0 | `z-0` |
| `z-dropdown` | 10 | `z-10` |
| `z-sticky` | 20 | `z-20` |
| `z-overlay` | 30 | `z-30`, `z-[45]` |
| `z-modal` | 40 | `z-40`, `z-[60]`, `z-[70]`, `z-[80]` |
| `z-toast` | 50 | `z-50`, `z-[100]`, `z-[110]` |
| `z-skiplink` | 60 | `z-[200]` (link de pular conteúdo — só precisa ficar acima de tudo quando focado) |
| `z-progressbar` | 60 | `z-[9999]` (barra de progresso de topo e overlay de tema) |

---

## Layout

Largura máxima de container de página: 2 papéis — `max-w-2xl` (formulário/detalhe de leitura, ex. `/new-job`, modais de edição) e `max-w-7xl` (lista/painel de dados). Os demais 8 valores (`md, lg, 3xl, xs, xl, sm, screen-2xl, 4xl`) migram para o papel mais próximo por tipo de tela (confirmação visual por tela antes de aplicar — ver plano).

---

## Controles

Alturas padronizadas — 3 papéis, batendo com o que já existe em `button.tsx` `size`:

| Papel | Altura | Token |
|---|---|---|
| Pequeno (tabela densa, toolbar) | 32px | `h-8` |
| Padrão (formulário, botão padrão) | 40px | `h-10` |
| Grande (CTA de destaque, toque em kiosk/operador) | 44–48px | `h-11`/`h-12` |

Migrar `h-7`(28px, 120 usos), `h-9`(36px, 103 usos) e `h-14`(56px, 26 usos) para o papel mais próximo (ver PLANO-150).

Hierarquia de botão: **4 papéis apenas** — `default` (primário), `outline` ou `secondary` (secundário — escolher um dos dois como canônico), `ghost` (terciário), `destructive` (destrutivo). As 7 variantes sem uso real (`gradient-subtle, gradient-intense, gradient-secondary, gradient-success, glow, premium, subtle`) são removidas do componente. `gradient` (2 usos) e `glass` (1 uso) migram para o papel equivalente mais próximo ou, se forem decisão de marca deliberada para um CTA específico, documentados como exceção única no catálogo do design system — não como "mais uma variante disponível".

Alvo de toque ≥ 24×24px (desktop) e ≥ 44×44px (toque — kiosk/operador/mobile); foco sempre visível (já é o padrão — `focus-visible:ring` nas primitivas).

---

## Formulário

Label sempre visível (já é o padrão via `FormLabel`/`Label` do shadcn — confirmar 100% de cobertura é item de verificação, não de correção em massa). Erro abaixo do campo (`FormMessage` já existe). Máscaras pt-BR: confirmar cobertura de CPF/CNPJ/CEP/telefone/moeda nos formulários que capturam esses dados (item de verificação).

## Tabela

Texto à esquerda, número à direita com `tabular-nums` (confirmar cobertura — item de verificação), cabeçalho fixo e paginação únicos já existem via `ui/table.tsx`.

## Retorno ao usuário

Já há skeleton por tipo de tela (11 componentes em `src/components/loading/`) e `EmptyState` dedicado — cobertura de 36/98 arquivos de página medida por heurística textual; meta é elevar a cobertura nas telas de tarefa frequente listadas na Fase 0 da auditoria.

## Movimento

150–250ms, uma curva (`ease-out` já é a mais usada). Migrar `duration-500`(47), `duration-700`(1) e `duration-1000`(14) para `duration-200`/`duration-300` nas transições de UI comuns (hover, abrir/fechar); durações maiores só ficam onde for uma animação de destaque deliberada (ex. celebração de meta batida), documentada como exceção. Ampliar cobertura de `prefers-reduced-motion` (hoje 19 arquivos) nas animações mais longas/decorativas.

## Texto

pt-BR em 100% de datas/números exibidos ao usuário — forçar `'pt-BR'` nas 19 chamadas sem locale explícito (lista completa no PLANO-150). Moeda `R$ 1.234,56`, data `dd/mm/aaaa` — já é o padrão nas 24 chamadas que já fixam `'pt-BR'`.

---

## Tabela de migração — resumo executável

| Dimensão | De (hoje) | Para (alvo) | Nº de valores hoje → alvo |
|---|---|---|---|
| Tamanho de texto | 15 valores (9 nomeados + 6 arbitrários) | 6–8 papéis nomeados | 15 → 8 |
| Cor | 89 combinações cru + 227 hex | 9 tokens semânticos + paleta de gráfico nomeada | 89+227 → ~15 |
| Raio | 9 + 2 arbitrários | 4 | 11 → 4 |
| Sombra | 17 | 4 (incluindo `shadow-glow` documentado) | 17 → 4 |
| Z-index | 15+ | 7 papéis nomeados | 15+ → 7 |
| Altura de controle | 7 | 3 | 7 → 3 |
| Padding de card | 7 | 3 | 7 → 3 |
| Largura de container | 10 | 2 | 10 → 2 |
| Variantes de `Button` | 17 | 4 (+ no máx. 1 exceção documentada) | 17 → 4–5 |
| Pesos de fonte em uso | 5 | 4 | 5 → 4 |
| Duração de transição | 5 | 2 (+ exceções documentadas) | 5 → 2 |

## Complemento da rodada visual (2026-12-24)

| Papel | Valor único | Onde se aplica |
|---|---|---|
| Título da página (h1) | 24px, `text-2xl font-bold tracking-tight`, com o nome da tela em `src/lib/routeLabels.ts` | todas as telas internas |
| Título de card | 18px, `text-lg font-semibold leading-snug`; 14px em card de indicador | `CardTitle` |
| Respiro do card | 24px, vindo só de `CardHeader`/`CardContent`; a classe de aparência não soma espaço | `Card` |
| Margem lateral da página | só a do `MainLayout` (16px no celular, 32px a partir de 1024px) | páginas em `src/pages` |
| Ícone + texto no botão | 8px, vindo do `Button`; ícone sem margem própria | `Button` |
| Etiqueta | 1 linha; frase longa usa `whitespace-normal` explícito | `Badge` |
| Abas no celular | 1 linha com rolagem horizontal | `TabsList` |
| Trilha de navegação | 1 por tela, a do `MainLayout` | todas as telas internas |

A marca "FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO" fica no menu, no login e nos impressos; não é título de tela.
