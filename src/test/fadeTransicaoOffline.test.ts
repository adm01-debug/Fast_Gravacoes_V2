import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.18b.75: FadeTransition existia e nao era usado em lugar nenhum; o aviso de
// offline aparecia/sumia empurrando o conteudo de uma vez.
const raiz = path.resolve(__dirname, '../..');
const ler = (p: string) => readFileSync(path.join(raiz, p), 'utf8');

describe('A.18b.75 ? FadeTransition aplicado ao aviso de offline', () => {
  const layout = ler('src/components/layout/MainLayout.tsx');

  it('importa o FadeTransition do barrel de loading', () => {
    expect(layout).toMatch(/import \{ FadeTransition \} from '@\/components\/loading';/);
  });

  it('envolve o OfflineStatusBanner no FadeTransition', () => {
    expect(layout).toMatch(/<FadeTransition show>\s*\n\s*<OfflineStatusBanner \/>\s*\n\s*<\/FadeTransition>/);
  });

  it('o FadeTransition suporta show e anima a opacidade', () => {
    const fonte = ler('src/components/loading/ContentTransition.tsx');
    expect(fonte).toMatch(/export function FadeTransition/);
    expect(fonte).toMatch(/initial=\{\{ opacity: 0 \}\}/);
    expect(fonte).toMatch(/animate=\{\{ opacity: 1 \}\}/);
  });

  it('o bloco que some nao deixa espaco reservado', () => {
    expect(layout).toMatch(/exit=\{\{ height: 0 \}\}/);
    expect(layout).toMatch(/className="overflow-hidden"/);
  });
});
