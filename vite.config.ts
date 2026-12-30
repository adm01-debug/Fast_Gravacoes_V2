import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';
import { componentTagger } from "lovable-tagger";
import { visualizer } from 'rollup-plugin-visualizer';

// AT.55: versao que o Sentry usa para agrupar/identificar o build. No Vercel o
// SHA do commit vem pronto; fora dele, `VITE_APP_RELEASE` ou "dev".
const APP_RELEASE =
  process.env.VITE_APP_RELEASE ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.GITHUB_SHA ||
  'dev';

export default defineConfig(({ mode }) => ({
  define: {
    __APP_RELEASE__: JSON.stringify(APP_RELEASE),
  },
  server: {
    host: "::",
    port: 8090,
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'X-XSS-Protection': '1; mode=block',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  },
  preview: {
    host: "127.0.0.1",
    port: 8090,
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'X-XSS-Protection': '1; mode=block',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  },
  plugins: [
    react(),
    mode === 'development' && componentTagger(),
    mode === 'production' && visualizer({
      filename: 'dist/bundle-report.html',
      template: 'treemap',
      gzipSize: true,
      brotliSize: true,
      sourcemap: false,
      title: 'Fast Gravações — Bundle Report',
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  esbuild: {
    drop: mode === 'production' ? ['debugger'] : [],
    pure: mode === 'production' ? ['console.log', 'console.debug', 'console.info'] : [],
    legalComments: 'none',
  },
  build: {
    target: 'es2020',
    minify: 'esbuild',
    sourcemap: false,
    cssCodeSplit: true,
    chunkSizeWarningLimit: 1000,
    reportCompressedSize: false,
    // O orçamento por rota (scripts/bundle-report.mjs) soma o fechamento
    // transitivo das importações estáticas; sem o manifesto ele não tem de
    // onde ler o grafo e o portão mediria só o chunk de entrada da rota.
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // O helper `__vitePreload` nao mora em node_modules, entao caia no
          // `return undefined` abaixo e o rollup o absorvia no primeiro manual
          // chunk que o alcançasse (`addStaticDependenciesToManualChunk`) — o
          // lib-pdf. Resultado: todo chunk preguiçoso (a rota `/` inclusive)
          // importava lib-pdf **estaticamente** só pelo helper. Chunk proprio
          // mantem o helper fora das bibliotecas pesadas.
          if (id.includes('vite/preload-helper')) return 'vendor-preload';

          if (!id.includes('node_modules')) return undefined;

          // React Core
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/react-router-dom/') ||
            id.includes('/react-router/') ||
            id.includes('/scheduler/')
          ) {
            return 'vendor-react';
          }

          // Core Utilities
          if (id.includes('@tanstack/react-query')) return 'vendor-query';
          if (id.includes('@supabase/')) return 'vendor-supabase';
          if (id.includes('/lucide-react/')) return 'vendor-icons';
          if (id.includes('/framer-motion/') || id.includes('/motion-')) return 'vendor-motion';
          if (id.includes('@radix-ui/')) return 'vendor-radix';

          // ── Visualization Stack (Critical: Keep together to avoid TDZ) ──
          // Recharts and its dependencies are prone to circular references
          // when split. We group them with their specific utilities.
          if (
            id.includes('/recharts/') ||
            id.includes('/d3') || 
            id.includes('/victory-vendor/') ||
            id.includes('/react-smooth/') ||
            id.includes('/internmap/') ||
            id.includes('/fast-equals/') ||
            id.includes('/eventemitter3/') ||
            id.includes('/decimal.js-light/') ||
            id.includes('/react-transition-group/') ||
            id.includes('/prop-types/') ||
            id.includes('/react-is/') ||
            id.includes('/lodash') // Both lodash and lodash-es
          ) {
            return 'lib-charts';
          }

          // Other Heavy Libs
          // mermaid NAO entra em manualChunks: chunk manual e sempre baixado
          // pelo pai que o referencia, mesmo via import() dinamico. Sem chunk
          // manual o rollup gera um chunk dinamico natural e o mermaid (1.3MB
          // gzip) so desce quando o diagrama aparece.
          // exceljs/jszip ficam no chunk dinamico do export; file-saver NAO pode
          // entrar nele: e' importado estaticamente por src/lib/excel.ts e pelos
          // relatorios de TPM, e arrastava o exceljs (294KB gzip) para o
          // carregamento inicial de TODA rota (budget de / /auth /kiosk /track /operator).
          if (id.includes('/exceljs/') || id.includes('/jszip/')) return 'lib-excel';
          if (id.includes('/file-saver/')) return 'lib-file-saver';
          if (id.includes('/jspdf')) return 'lib-pdf';
          if (id.includes('/html2canvas/')) return 'lib-html2canvas';
          // Gerar QR (qrcode.react) e ler QR (html5-qrcode, pesado) ficam separados:
          // as telas de etiqueta nao precisam baixar o leitor.
          if (id.includes('/html5-qrcode/')) return 'lib-qrcode';
          if (id.includes('/qrcode.react/')) return 'lib-qrcode-svg';
          if (id.includes('/react-joyride/') || id.includes('/react-floater/')) return 'lib-joyride';
          if (id.includes('/react-markdown/') || id.includes('/remark-') || id.includes('/micromark') || id.includes('/mdast') || id.includes('/unified/')) return 'lib-markdown';

          // General Utilities
          if (
            id.includes('/date-fns/') || 
            id.includes('/clsx/') || 
            id.includes('/tailwind-merge/') || 
            id.includes('/class-variance-authority/') ||
            id.includes('/zod/') ||
            id.includes('/react-hook-form/')
          ) {
            return 'vendor-utils';
          }

          if (id.includes('/@dnd-kit/')) return 'vendor-dnd';
          if (id.includes('@sentry/')) return 'vendor-sentry';

          return undefined;
        },
      },
    },
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react-router-dom',
      '@tanstack/react-query',
      'lucide-react',
      'recharts',
      'clsx',
      'tailwind-merge',
      'dayjs',
      '@braintree/sanitize-url',
    ],
    exclude: ['mermaid', 'exceljs', 'jspdf', 'html2canvas'],
  },
}));
