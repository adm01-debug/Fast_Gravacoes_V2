import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';
import path from 'path';

// Dummy Supabase env vars for the test environment. The real `.env` is
// gitignored, so CI (and any contributor without a local .env) needs
// these placeholders so `createClient` doesn't throw at module load.
const TEST_ENV_DEFAULTS = {
  VITE_SUPABASE_URL: 'http://localhost:54321',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'test-anon-key',
  VITE_SUPABASE_PROJECT_ID: 'test-project',
};
for (const [k, v] of Object.entries(TEST_ENV_DEFAULTS)) {
  if (!process.env[k]) process.env[k] = v;
}

// Pin the timezone so date assertions are identical on every machine and in
// CI. We pin the USERS' timezone (Brazil): in UTC, date-only bugs that show
// the previous day to Brazilian users stay invisible.
// Workers inherit this env, so every test file sees America/Sao_Paulo.
process.env.TZ = 'America/Sao_Paulo';

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(process.env.VITE_SUPABASE_URL),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(process.env.VITE_SUPABASE_PUBLISHABLE_KEY),
    'import.meta.env.VITE_SUPABASE_PROJECT_ID': JSON.stringify(process.env.VITE_SUPABASE_PROJECT_ID),
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/tests/e2e/**', '**/supabase/functions/**', '**/scripts/**'],
    alias: {
      '@': path.resolve(__dirname, './src'),
      // As suites de contrato importam os schemas REAIS de
            // supabase/functions/_shared/contracts.ts, que puxa o zod via npm (Deno).
      // Redireciona para o zod do package.json (mesma API, v3.x).
            'npm:zod': 'zod',
            // Etapa 144 passou a fixar a versao no specifier (npm:zod@4.6.7);
            // o alias acima so casa com o nome sem versao.
            'npm:zod@4.6.7': 'zod',
    },
    // Use the forks pool to isolate large simulation suites (500+ cases).
    // (Vitest 4 removed `poolOptions`; `singleFork` defaults to false.)
    pool: 'forks',
    // Sem limite de workers o Vitest 4 abre um fork por CPU; com 683
    // arquivos de teste e coverage v8 ligada, o runner local (43GB, swap
    // em uso) mata o processo com SIGTERM (exit 143) antes de terminar a
    // suite (run 52978635136, medido 31/12: 2min43s e morto; o passo
    // anterior ja vinha de 5min14s). 4 forks contem o pico de memoria sem
    // serializar a suite: a medicao desta maquina fica para a CI/nova
    // execucao; se ainda faltar folego, reduzir para 2.
    // CI=true: 2 forks. O executor local tem 43GB e swap em uso; medido
    // 31/12 (run 52978635136): 683 arquivos com coverage v8 morrem por
    // memoria (exit 143) em 2min43s. Com 2 workers e sem coverage no passo
    // comum, o pico cai e a fila de ~51 PRs destrava.
    maxWorkers: process.env.CI ? 2 : 4,
    minWorkers: 1,
    // O deploy.yml roda `npm run test` (sem coverage) e o worker era encerrado
    // enquanto o ultimo `onUserConsoleLog` ainda estava a caminho do processo
    // pai: Vitest registrava "EnvironmentTeardownError: Closing rpc while
    // onUserConsoleLog was pending" e saia com codigo 1 mesmo com 3089/3089
    // testes verdes (run 48654139019). Devolver `false` descarta o log dentro
    // do worker e o RPC nao fica pendente. `error` e `warn` continuam sendo
    // impressos, porque e ali que aparece o diagnostico de teste vermelho.
    onConsoleLog(_log, type) {
      return type === 'error' || type === 'warn';
    },
    // A #671 manteve o forward de error/warn para o diagnostico de teste
    // vermelho, mas isso reabre o mesmo race: o RPC de "onUserConsoleLog"
    // pode ficar pendente no fechamento do worker quando o log e um
    // error/warn (ex.: SectionErrorBoundary chamando console.error),
    // disparando "EnvironmentTeardownError: Closing rpc while
    // onUserConsoleLog was pending" (run 48713686346, 1 erro com
    // 3184/3184 testes verdes). So ignora essa classe especifica de erro
    // de teardown; qualquer outro erro/rejeicao nao tratada continua
    // reprovando a run normalmente.
    onUnhandledError(error) {
      if (error.name === 'EnvironmentTeardownError') {
        return false;
      }
    },
    testTimeout: 30_000,
    hookTimeout: 10_000,
    // No CI o passo comum roda sem coverage (ordem de 31/12, linha 10347):
    // coverage v8 sobre 683 arquivos e o que estoura a memoria do executor.
    // Localmente (`npm run test:coverage`) a cobertura e os thresholds
    // continuam valendo integralmente.
    coverage: process.env.CI
      ? { enabled: false }
      : {
        provider: 'v8',
        reporter: ['text', 'lcov', 'json-summary'],
        // A.22.103/106: sem `include` o relatorio so conta os arquivos que algum
        // teste importa; codigo sem teste ficava fora do denominador.
        include: ['src/**/*.{ts,tsx}'],
        thresholds: {
          // Baseline com `include`, medido em 26/12/2026 (Node 24): 49,53 linhas /
          // 46,76 statements / 39,68 funcoes / 39,67 branches. Ratchet ~1pt abaixo.
          // Só subir, nunca descer.
          lines: 48,
          functions: 38,
          branches: 38,
          statements: 45,
          // Pisos por pasta/arquivo (A.22.91-93), da mesma medicao.
          'src/features/jobs/**': { lines: 66, statements: 62, functions: 57, branches: 54 },
          'src/lib/offlineStorage.ts': { lines: 98, statements: 95, functions: 88, branches: 79 },
          'src/lib/excelExport.ts': { lines: 99, statements: 99, functions: 99 },
          'src/lib/pdfExport.ts': { lines: 96, statements: 96, functions: 99, branches: 85 },
          'src/lib/oeeExport.ts': { lines: 99, statements: 99, functions: 99, branches: 99 },
          'src/lib/spcExport.ts': { lines: 92, statements: 92, functions: 65, branches: 67 },
          'src/lib/calendarExports.ts': { lines: 96, statements: 96, functions: 99, branches: 93 },
        },
        exclude: [
          '**/node_modules/**',
          '**/dist/**',
          'src/test/**',
          'src/**/*.d.ts',
          'src/integrations/**',
        ],
      },
  },
});
