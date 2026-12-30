# Plano de migração: React 19 e Tailwind CSS 4

Plano, sem execução. Levantado em 2026-12-25 sobre `package.json`, `package-lock.json` e o código da
`main`. Duas migrações independentes: **uma PR para cada**, React primeiro.

## Ponto de partida

| Item | Hoje |
|---|---|
| React / ReactDOM / `@types/react` | 18.3 |
| Tailwind | 3.4, via `postcss.config.js` (`tailwindcss` + `autoprefixer`) |
| Build | Vite 7, `target: 'es2020'`, TypeScript 5.8 |
| Configuração Tailwind | `tailwind.config.ts` (~300 linhas, `darkMode: class`, breakpoints próprios), plugin `tailwindcss-animate` |
| CSS | `src/index.css` (~1.700 linhas, 84 `@apply`) |
| `tailwind-merge` | 3.x, cujo README declara suporte só ao Tailwind **4** (para o 3 indica a 2.6) |
| `@tailwindcss/typography` | instalado e **não registrado** em `plugins`: o `prose` de `ChatMessage.tsx` não tem efeito |

## Etapa 1 — React 19

1. Peers: no lockfile, só o próprio `react-dom` 18 prende o React 18 entre as dependências diretas; ele
   sobe junto.
2. Subir `react`, `react-dom`, `@types/react`, `@types/react-dom` na mesma PR.
3. Rodar `npx types-react-codemod@latest preset-19 ./src` e revisar o diff; atenção a `JSX.Element`
   global (8 linhas) e a ref callback que retorna valor.
4. `forwardRef` (~120 linhas, sobretudo `components/ui`) continua funcionando; não converter nesta PR.
5. Verificar: typecheck, `npm test`, `npm run build`, e2e; olhar diálogos, selects, toasts e tour
   (`react-joyride`).

Risco: tipos (erros de compilação) e diferenças de comportamento em Radix/foco, que o typecheck não pega.
Reversão: reverter a PR; não toca banco.

## Etapa 2 — Tailwind CSS 4

Decisão do dono antes de começar: o Tailwind 4 exige Safari 16.4+, Chrome 111+ e Firefox 128+. Tablet ou
celular de chão de fábrica abaixo disso ficaria com a tela quebrada; conferir os aparelhos usados.

1. Rodar `npx @tailwindcss/upgrade` (Node 20+) em branch própria.
2. Revisar classes renomeadas (`shadow-sm`, `rounded-sm`, `blur-sm`, `outline-none` aparecem em ~220
   linhas de `.tsx`) e a ordem das camadas em `src/index.css`, que tem regras propositalmente fora de
   `@layer` (alto contraste).
3. Trocar o plugin PostCSS pelo do Tailwind 4 e conferir se `tailwindcss-animate` carrega; o substituto
   usual é `tw-animate-css` (dependência nova: avisar na PR).
4. `lovable-tagger` depende de `tailwindcss ^3.4`: removê-lo (e o uso em `vite.config.ts`) ou aceitar as
   duas versões instaladas.
5. `typography`: registrar (muda a aparência do chat) ou remover a dependência; não mudar sem querer.
6. Verificar: `npm test` (inclui contraste), `scripts/check-contrast.mjs` lê os tokens de
   `src/index.css`, regressão visual (`tests/e2e/visual-regression.spec.ts`) e conferência das telas nos
   temas claro, escuro e alto contraste.

Risco: visual, em todas as telas. Só a regressão visual e olho humano pegam. Reversão: reverter a PR.

## Fora de escopo

`react-day-picker` 8 não aceita oficialmente o `date-fns` 4 (motivo do `--legacy-peer-deps`); subir para
a 9 muda o calendário e merece PR própria.

## Referências

- https://react.dev/blog/2024/04/25/react-19-upgrade-guide
- https://tailwindcss.com/docs/upgrade-guide
- https://tailwindcss.com/docs/compatibility
