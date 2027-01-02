import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://127.0.0.1:8090',
    trace: 'retain-on-failure',
    screenshot: 'on',
    video: 'on-first-retry',
    // A suíte roda com movimento reduzido: `animations: 'disabled'` do
    // toHaveScreenshot só neutraliza transições CSS e não impede o
    // framer-motion (AnimatePresence/StaggeredList) de animar via JS, o que
    // fazia snapshots capturarem frames intermediários de forma
    // não-determinística. App.tsx passa `reducedMotion="user"` ao MotionConfig,
    // então este emulado é respeitado também pela árvore React.
    reducedMotion: 'reduce',
  },
  projects: [
    // E129: um login por execução. Se ele falhar, os projetos dependentes nem
    // começam — a execução acaba em minutos, com a mensagem do login, em vez de
    // repetir o mesmo erro em cada teste até estourar o tempo do job.
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
      teardown: 'teardown',
      use: { ...devices['Desktop Chrome'] },
    },
    { name: 'teardown', testMatch: /auth\.teardown\.ts/ },
    {
      name: 'chromium',
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chrome',
      dependencies: ['setup'],
      use: { ...devices['Pixel 5'] },
    },
  ],
  webServer: {
    command: 'npm run preview',
    // Use an explicit IPv4 URL (not `port`, which probes localhost and may
    // resolve to ::1) so the readiness check matches the preview server's
    // 127.0.0.1 bind and the baseURL above.
    url: 'http://127.0.0.1:8090',
    reuseExistingServer: !process.env.CI,
    // Headroom for the preview server to come up on slow/loaded CI runners.
    timeout: 120_000,
  },
});
