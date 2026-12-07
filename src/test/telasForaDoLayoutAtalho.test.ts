import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function fonte(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), 'utf8');
}

// A.18b.53: login, kiosk e rastreio publico nao passam pelo MainLayout, entao
// ficaram sem skip-link e sem landmark principal.
const TELAS = [
  'src/pages/AuthPage.tsx',
  'src/pages/KioskPage.tsx',
  'src/pages/PublicTrackingPage.tsx',
];

describe.each(TELAS)('%s tem atalho e landmark principal', (arquivo) => {
  it('monta SkipLinks apontando para #main-content', () => {
    const src = fonte(arquivo);
    expect(src).toContain('<SkipLinks');
    expect(src).toContain('target: "#main-content"');
  });

  it('usa <main id="main-content"> como regiao principal', () => {
    expect(fonte(arquivo)).toContain('id="main-content"');
  });
});
