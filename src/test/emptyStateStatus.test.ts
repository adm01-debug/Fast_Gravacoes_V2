import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.18.152: o estado de erro precisa oferecer o caminho para a pagina de status,
// que diz se o problema e do sistema ou da tela.
const raiz = path.resolve(__dirname, '../..');
const ler = (p: string) => readFileSync(path.join(raiz, p), 'utf8');

describe('A.18.152 ? link de status no estado de erro', () => {
  const fonte = ler('src/components/ui/empty-state.tsx');

  it('detecta a variante de erro', () => {
    expect(fonte).toMatch(/const isErrorVariant = variant === "error";/);
  });

  it('so mostra o link quando o estado e de erro', () => {
    expect(fonte).toMatch(/\{isErrorVariant && \(/);
  });

  it('o link leva para /status e tem rotulo acessivel', () => {
    expect(fonte).toMatch(/to="\/status"/);
    expect(fonte).toMatch(/aria-label="Ver status do sistema"/);
    expect(fonte).toMatch(/Ver status do sistema\s*<\/Link>/);
  });

  it('/status existe como rota protegida', () => {
    expect(ler('src/routes/AppRoutes.tsx')).toMatch(/path="\/status"/);
  });
});
