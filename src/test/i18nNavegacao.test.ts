import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.18.114: os textos de navegacao (Voltar e aria-label) estavam fixos em
// portugues, mesmo com a interface em ingles ou espanhol.
const raiz = path.resolve(__dirname, '../..');
const ler = (p: string) => readFileSync(path.join(raiz, p), 'utf8');

const back = ler('src/components/navigation/BackButton.tsx');
const mobile = ler('src/components/navigation/MobileNavigation.tsx');
const locales = ['pt-BR', 'en-US', 'es-ES'].map((l) =>
  JSON.parse(ler(`src/i18n/locales/${l}.json`)),
);

describe('A.18.114 ? textos de navegacao via i18next', () => {
  it('BackButton traduz o rotulo e o aria-label', () => {
    expect(back).toMatch(/useTranslation\(\)/);
    expect(back).toMatch(/t\('common\.back', 'Voltar'\)/);
    expect(back).toMatch(/t\('common\.backToPreviousPage'/);
    expect(back).not.toMatch(/aria-label="Voltar para a/);
  });

  it('o hook do i18n vem antes do early return (sem hook condicional)', () => {
    const hook = back.indexOf('useTranslation()');
    const early = back.indexOf('if (!visivel) return null;');
    expect(hook).toBeGreaterThan(-1);
    expect(early).toBeGreaterThan(hook);
  });

  it('MobileNavigation traduz o botao Voltar da barra inferior', () => {
    expect(mobile).toMatch(/useTranslation\(\)/);
    expect(mobile).toMatch(/label: t\('common\.back', 'Voltar'\)/);
    const hook = mobile.indexOf('useTranslation()');
    const early = mobile.indexOf('if (!deveRenderizarBarraMobile');
    expect(early).toBeGreaterThan(hook);
  });

  it('as tres linguas tem as duas chaves', () => {
    for (const l of locales) {
      expect(typeof l.common.back).toBe('string');
      expect(typeof l.common.backToPreviousPage).toBe('string');
    }
  });
});
