import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.18.103: o quiosque fica no chao de fabrica, operado em pe e de luva. O
// alvo de 44px da variante icon e pequeno para toque rapido; o quiosque usa a
// variante kiosk (56px).
const raiz = path.resolve(__dirname, '../..');
const button = readFileSync(path.join(raiz, 'src/components/ui/button.tsx'), 'utf8');
const kiosk = readFileSync(path.join(raiz, 'src/components/kiosk/KioskMode.tsx'), 'utf8');
const i18n = readFileSync(path.join(raiz, 'src/i18n/index.ts'), 'utf8');

describe('A.18.103 ? alvos de toque do quiosque', () => {
  it('a variante kiosk existe com 56px', () => {
    expect(button).toMatch(/kiosk: "h-14 w-14/);
  });

  it('os controles do painel de quiosque usam a variante kiosk', () => {
    expect(kiosk).toMatch(/size="kiosk"/);
    expect(kiosk).not.toMatch(/size="icon"/);
  });
});

describe('A.18b.95 ? tipo TranslationKey sem uso', () => {
  it('o tipo orfao nao volta', () => {
    expect(i18n).not.toMatch(/TranslationKey/);
  });
});
