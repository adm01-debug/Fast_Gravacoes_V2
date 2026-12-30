# Acessibilidade — o que existe hoje

Ler quando: mexer em skip link, contraste, foco, movimento, rótulo de botão com ícone ou tela nova.
Não é aspiracional: tudo abaixo está no código, com o arquivo onde vive.

## Atalhos de entrada na tela (skip links)

`SkipLinks` (`src/components/accessibility/index.tsx:21`) renderiza links `sr-only` que aparecem no
primeiro Tab. Os alvos padrão são `#main-navigation`, `#search-input` e `#main-content`; cada tela que
fica FORA do `MainLayout` declara o seu:

| Tela | Skip link | Alvo |
|---|---|---|
| `MainLayout` (todas as rotas protegidas) | `MainLayout.tsx:154` | `#main-content`, `#main-navigation` |
| Login (`/auth`) | `AuthPage.tsx:215` | `#main-content` (`:260`) |
| Rastreio público (`/track`) | `PublicTrackingPage.tsx:155` | `#main-content` (`:156`) |
| Quiosque (`/kiosk`) | `KioskPage.tsx:278` | `#main-content` (`:279`) |
| Nova senha (`/reset-password`) | `ResetPasswordPage.tsx:154` | `#main-content` no card (`:165`) |
| 404 | `NotFound.tsx:79` | `#main-content` (`:91`) |

O alvo precisa de `tabIndex={-1}`; sem isso o foco não pousa e o atalho não serve para nada.
Os três alvos padrão existem: `#main-content` é o `MainContent` (`accessibility/index.tsx:63`),
`#main-navigation` é a sidebar (`AppSidebar.tsx:159`) e `#search-input` é o campo da busca global
(`GlobalSearch.tsx:160`, provado por `GlobalSearch.skipLink.test.tsx`) — esse último só aparece em `md+`,
que é onde o Tab existe.
Tela pública nova fora do `MainLayout` ⇒ skip link próprio ou o usuário de teclado tabula a página inteira.

A navegação principal tem `role="navigation"` e `aria-label="Menu principal"` (`AppSidebar.tsx:159`).

## Contraste

`scripts/check-contrast.mjs` mede os pares texto/fundo dos temas e é executado pelo teste
`src/test/contrasteTokens.test.ts` (roda no `npm test`). Token reprovado quebra a suíte — não é revisão
manual, é gate. Ao escurecer/clarear um token em `src/index.css`, rode
`npx vitest run src/test/contrasteTokens.test.ts`.

## Anúncios para leitor de tela

`AccessibilityProvider` (`src/components/accessibility/AccessibilityProvider.tsx:55-58`) mantém duas
regiões vivas: uma `role="status"` (polite) e uma `role="alert"` (assertive). Feedback de operação que
não muda o foco deve passar por elas, não só por `toast`.

Botão que só tem ícone precisa de nome acessível (`aria-label`) — existem ~347 no `src`; o padrão
reutilizável é `IconButton` (`src/components/ui/button.tsx:251-271`), que já aplica o `aria-label`.

## Foco e teclado

- `FocusTrap` (`src/components/accessibility/FocusTrap.tsx`) prende o Tab em diálogos.
- `DialogHistoryGuard` cuida do botão Voltar com diálogo aberto (`src/components/navigation/DialogHistoryGuard.tsx`).
- Atalhos de teclado do celular e da paleta estão em `MobileQuickActions` e `CommandPaletteAdvanced`,
  com testes próprios.

## Movimento

`<MotionConfig reducedMotion="user">` envolve a aplicação (`App.tsx:8,22`):
com "reduzir movimento" ligado no sistema, as animações do framer-motion são neutralizadas. Teste em
`src/test/idiomaEMovimento.test.ts`.

## Idioma

`aplicarIdiomaNoHtml` (`src/i18n/index.ts:78`) escreve o idioma ativo em `<html lang>` e é ligado ao
`i18n.on('languageChanged')` (`:84`) — sem isso o leitor de tela pronuncia português com fonética
inglesa e o navegador para de oferecer tradução.

## O que ainda não existe

- Auditoria automática (axe/Lighthouse) no CI: nenhum teste roda varredura de acessibilidade por página.
- Escala tipográfica: há `text-[8px]`/`[9px]`/`[10px]` em telas de operação (ver A.18b.47 no laudo).
