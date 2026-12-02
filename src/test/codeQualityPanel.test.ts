import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import path from 'path';

// O painel /code-quality publicava numeros inventados no codigo (contagem de
// testes, cobertura, tempo de build, Lighthouse, LCP, "99.8% type-safe",
// "0 usos de any"). Nenhum desses dados existe no navegador: sao informacao do
// repositorio e do CI. Numero fixo em tela de gestao vira decisao errada, logo
// o painel saiu. Este teste impede que ele volte sem fonte de dado real.
const root = path.resolve(__dirname, '../..');

const ARQUIVOS_REMOVIDOS = [
  'src/pages/CodeQualityDashboard.tsx',
  'src/features/admin/hooks/useCodeQualityMetrics.ts',
  'src/components/design-system/sections/code-quality/CodeQualityTestsTab.tsx',
  'src/components/design-system/sections/code-quality/CodeQualityPerformanceTab.tsx',
];

const ARQUIVOS_SEM_REFERENCIA = [
  'src/routes/AppRoutes.tsx',
  'src/components/layout/sidebar/sidebarNavConfig.ts',
  'src/components/navigation/Breadcrumbs.tsx',
  'src/hooks/usePageTitle.ts',
  'src/features/admin/index.ts',
  'tests/e2e/admin.spec.ts',
];

describe('painel de Qualidade de Codigo', () => {
  it.each(ARQUIVOS_REMOVIDOS)('nao reintroduz %s', (arquivo) => {
    expect(existsSync(path.join(root, arquivo))).toBe(false);
  });

  it.each(ARQUIVOS_SEM_REFERENCIA)('nao deixa referencia a /code-quality em %s', (arquivo) => {
    const conteudo = readFileSync(path.join(root, arquivo), 'utf8');
    expect(conteudo).not.toMatch(/code-quality|CodeQuality/);
  });
});
