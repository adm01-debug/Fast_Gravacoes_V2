# Arquitetura e testes — referência para agentes

Ler quando for tocar provider tree, rotas, features, `src/lib`, layout de testes ou variáveis de
ambiente. Texto movido do antigo `CLAUDE.md`; única alteração de conteúdo: o parágrafo do gerenciador
de pacotes, alinhado ao que o CI usa. As regras operacionais vigentes estão em `AGENTS.md`, que vence
em caso de conflito.

## Project overview

**FAST GRAVAÇÕES ES v2** is a production-management SPA for an industrial engraving/personalization business (52 machines, 16 techniques). It is a Vite + React 18 + TypeScript front end backed by Supabase (PostgreSQL + RLS + Deno Edge Functions), originally scaffolded/hosted on the Lovable platform. The UI is in Brazilian Portuguese.

The app is large: 50+ lazy-loaded pages, a deeply nested provider tree, ~30 Supabase Edge Functions, and 100+ SQL migrations. `ANALISE_TECNICA_SISTEMA.md` is a Portuguese technical audit documenting known issues (permissive RLS `USING true`, CORS wildcards, hardcoded webhook URLs, low test coverage) — consult it before assuming current behavior is intentional.

## Commands

```bash
npm run dev            # Vite dev server on http://localhost:8090
npm run build          # Production build
npm run build:dev      # Build in development mode
npm run preview        # Serve the production build (port 8090; used by e2e)
npm run lint           # ESLint over the repo

npm run test           # Vitest unit tests (single run)
npm run test:watch     # Vitest watch mode
npm run test:coverage  # Vitest with v8 coverage
npm run test:e2e       # Playwright e2e (auto-runs `npm run preview` as webServer)
<<<<<<< HEAD
npm run ci             # quality:any + build + e2e
=======
npm run ci             # quality:any && build && test:e2e (package.json:52)
>>>>>>> origin/main
```

Run a single unit test file or test:
```bash
npx vitest run src/test/validation.test.ts
npx vitest run -t "name of the test"
```

Run a single Playwright spec / project:
```bash
npx playwright test tests/e2e/auth.spec.ts
npx playwright test --project=chromium        # or --project=mobile-chrome
```

Package manager: **npm** (`npm ci --legacy-peer-deps`, exactly what `ci.yml`, `deploy.yml` and `visual-baselines.yml` run). `bun.lock`/`bun.lockb` are still committed and `bun install` still works (Bun ≥1.3), but no workflow uses them — do not mix; the single rule is in `AGENTS.md`, section "Stack e comandos".

## Test layout

- **Unit/integration (Vitest, jsdom):** colocated `*.test.ts(x)` next to source, plus `src/test/*.test.ts`. Setup is `src/test/setup.ts`. Vitest excludes `tests/e2e/**` and `supabase/functions/**`. Coverage thresholds are a ratchet in `vitest.config.ts` (lines 34%, statements 32%, functions 27%, branches 26% — only raise, never lower).
- **E2E (Playwright):** `tests/e2e/*.spec.ts`, baseURL `http://localhost:8090`, projects `chromium` and `mobile-chrome`, includes accessibility (`@axe-core/playwright`) and visual-regression specs.

## Architecture

### Composition entry chain
`main.tsx` → `App.tsx` → `AppProviders` → `AnimatedRoutes`.

- `src/main.tsx` wires global concerns *outside* React Router: i18n init, Sentry + `web-vitals` reporting, the global error handlers, the service worker registration and `AccessibilityProvider`. There is no `OfflineProvider`: offline-first lives in `OfflineSyncProvider` (`src/contexts/OfflineSyncContext.tsx`), mounted by `AppProviders`.
- `src/App.tsx` mounts `GlobalErrorBoundary`, the toasters, offline/network status, routes, and the push-notification prompt.
- `src/providers/AppProviders.tsx` is the single source of truth for the **provider tree** (~25 nested context providers). Ordering matters — e.g. `AuthProvider` must wrap `PermissionsProvider`, which wraps offline/network/websocket/notification providers. Add new global context here, in the correct position. It also mounts an `Observers` block (`NavigationListener`, notification/alert watchers) that run side effects app-wide.
- React Query client comes from `src/lib/queryConfig.ts` (`createQueryClient`).

### Routing
`src/routes/AppRoutes.tsx` defines all routes. Every page is `React.lazy`-imported and rendered through either `ProtectedPage` (wraps `ProtectedRoute` for RBAC + `PageTransition` + `Suspense` skeleton) or `PublicPage`. When adding a page: create it in `src/pages/`, lazy-import it here, and choose an appropriate loading skeleton from `@/components/loading` and `allowedRoles` (`AppRole`).

### Feature modules vs. shared layers
There are two parallel organizational schemes — respect the existing one when extending:

<<<<<<< HEAD
- `src/features/<domain>/` — self-contained domains (`auth`, `jobs`, `inventory`, `production`, `maintenance`, `packaging`, `logistics`, `analytics`, `notifications`, `admin`) with their own `components/`, `hooks/`, `services/`, `types/`, and a barrel `index.ts`. Import features through their barrel (e.g. `@/features/auth`), not deep paths. Exception: files *inside* a feature import siblings by deep path (e.g. `@/features/jobs/services/techniquesService` from `src/features/jobs/hooks`) — importing your own feature's barrel creates a module cycle. Auth, RBAC, MFA, and session management all live in `src/features/auth`.
=======
- `src/features/<domain>/` — self-contained domains (`auth`, `jobs`, `inventory`, `production`, `maintenance`, `analytics`, `notifications`, `packaging`, `logistics`, `admin`) with their own `components/`, `hooks/`, `services/`, `types/`, and a barrel `index.ts`. Import features through their barrel (e.g. `@/features/auth`), not deep paths. Exception: files *inside* a feature import siblings by deep path (e.g. `@/features/jobs/services/techniquesService` from `src/features/jobs/hooks`) — importing your own feature's barrel creates a module cycle. Auth, RBAC, MFA, and session management all live in `src/features/auth`.
>>>>>>> origin/main
- `src/components/<area>/` — large catalog of UI grouped by domain area; `src/components/ui/` is the shadcn/ui primitive layer (configured via `components.json`, alias `@/components/ui`).
- `src/hooks/`, `src/contexts/`, `src/services/`, `src/lib/`, `src/schemas/`, `src/types/` — cross-cutting shared layers.

### Backend integration
- `src/integrations/supabase/client.ts` exports the typed `supabase` client (`import { supabase } from "@/integrations/supabase/client"`). **This file is auto-generated — do not hand-edit.** Its custom `global.fetch` instruments PostgREST/RPC calls for latency + error telemetry via `@/lib/logger`. `src/integrations/supabase/types.ts` is the generated `Database` type.
- `supabase/functions/<name>/` are Deno Edge Functions (ERP API, Bitrix24 sync, ML predictions, PDF/Excel generation, push/email, security/login checks, cron jobs, etc.); shared helpers live in `supabase/functions/_shared`.
- `supabase/migrations/` holds the SQL schema history.

### Cross-cutting infrastructure in `src/lib`
Reusable resilience/IO utilities tested in `src/test/`: `circuitBreaker.ts`, `rateLimiter.ts`, `retryWithBackoff.ts`, `sanitize.ts`, `validation.ts`, `errorHandling.ts`, `offlineStorage.ts` (offline-first sync), plus export helpers (`pdfExport`, `excelExport`, `*Export.ts`) and `logger.ts`. The app is offline-capable (PWA with its own service worker, `public/sw.js`, versioned by `__BUILD_ID__` — the project does not use `vite-plugin-pwa`; offline data lives in `OfflineSyncProvider` / `OfflineSyncContext`).

## Conventions

- **Path alias:** `@/` → `src/` (configured in `vite.config.ts`, `vitest.config.ts`, and tsconfig `paths`). Always use `@/...` imports.
- **Validation:** Zod schemas (`src/schemas`, `src/lib/schemas`, per-feature `*.schema.ts`) with `react-hook-form` + `@hookform/resolvers`.
- **Server state:** TanStack React Query. **Client/global state:** React Context (in `src/contexts`). `zustand` está nas dependências mas não tem nenhum import em `src/`: não introduza estado global novo por ele.
- **Styling:** Tailwind (`tailwind.config.ts`) + shadcn/ui; default theme is **dark** (`next-themes`, `defaultTheme="dark"`). Use `cn()` from `@/lib/utils` for class merging.
- **i18n:** `i18next` / `react-i18next`, locales in `src/i18n/locales`. User-facing strings are Portuguese.
<<<<<<< HEAD
- **TypeScript:** strict-ish (`noImplicitAny`, `strictNullChecks`). `noUnusedLocals`/`noUnusedParameters` estão **desligados** em `tsconfig.app.json` e `tsconfig.node.json` (o `tsconfig.json` raiz é solution file e não é usado no build). Note ESLint downgrades many rules to warnings for this large pre-existing codebase, but keeps `react-hooks/rules-of-hooks` and `no-debugger` as errors.
=======
- **TypeScript:** strict-ish (`noImplicitAny`, `strictNullChecks`; `noUnusedLocals`/`noUnusedParameters` estão **off** em `tsconfig.app.json:18-19` e `tsconfig.node.json:17-18` — a checagem de código morto é feita pelo gate `check-unused-baseline.mjs`). Note ESLint downgrades many rules to warnings for this large pre-existing codebase, but keeps `react-hooks/rules-of-hooks` and `no-debugger` as errors.
>>>>>>> origin/main
- **Monitoring:** Sentry is initialized in `main.tsx`; Web Vitals are forwarded to Sentry.

## Git hooks (Husky)

Husky is configured: `pre-commit` runs `lint-staged`; `commit-msg` runs `commitlint`. Follow Conventional Commits or the commit-msg hook will reject the message.

## Environment

<<<<<<< HEAD
Vite env vars (prefixed `VITE_`). Required: `VITE_SUPABASE_URL` and the Supabase publishable/anon key. `client.ts` reads `VITE_SUPABASE_PUBLISHABLE_KEY` — `.env.example` already documents that name (the old `VITE_SUPABASE_ANON_KEY` note was fixed). Demais variáveis públicas em `.env.example` (`VITE_SENTRY_DSN`, `VITE_ALERT_WEBHOOK_URL`, `VITE_VAPID_PUBLIC_KEY`, `VITE_KIOSK_EXIT_PIN`). Nenhuma variável `VITE_*` de Bitrix é lida pelo frontend — a integração é server-side (`BITRIX24_*` na Edge Function). Per-environment templates exist (`.env.production.example`, `.env.staging.example`); copy to the real name and fill locally. Never commit real secrets.
=======
Vite env vars (prefixed `VITE_`). Required: `VITE_SUPABASE_URL` and the Supabase publishable/anon key. `client.ts` reads `VITE_SUPABASE_PUBLISHABLE_KEY` — `.env.example` already documents that name (the old `VITE_SUPABASE_ANON_KEY` note was fixed). Other integrations (`.env.example`): Resend, Twilio, Sentry DSN, Google keys. (`VITE_BITRIX_WEBHOOK_URL` foi removida: 0 ocorrências em `.env.example` e em `src`.) Per-environment templates exist (`.env.production.example`, `.env.staging.example`); copy to the real name and fill locally. Never commit real secrets.
>>>>>>> origin/main
