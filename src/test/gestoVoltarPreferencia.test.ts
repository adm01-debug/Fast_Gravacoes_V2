import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import {
  GESTO_VOLTAR_PADRAO,
  assinarPreferenciaGestoVoltar,
  lerPreferenciaGestoVoltar,
  salvarPreferenciaGestoVoltar,
} from '@/lib/preferencia-gesto-voltar';

// A.18b.7: o gesto de voltar existia sempre ligado, sem como desligar.
const raiz = path.resolve(__dirname, '../..');
const ler = (p: string) => readFileSync(path.join(raiz, p), 'utf8');

describe('A.18b.7 ? preferencia do gesto de voltar', () => {
  beforeEach(() => localStorage.clear());

  it('sem valor salvo, o gesto fica ligado (ninguem perde a funcao)', () => {
    expect(GESTO_VOLTAR_PADRAO).toBe(true);
    expect(lerPreferenciaGestoVoltar()).toBe(true);
  });

  it('salvar desligado persiste e ler devolve false', () => {
    salvarPreferenciaGestoVoltar(false);
    expect(lerPreferenciaGestoVoltar()).toBe(false);
    salvarPreferenciaGestoVoltar(true);
    expect(lerPreferenciaGestoVoltar()).toBe(true);
  });

  it('quem esta com a tela aberta recebe o aviso na hora', () => {
    const ouvinte = vi.fn();
    const cancelar = assinarPreferenciaGestoVoltar(ouvinte);
    salvarPreferenciaGestoVoltar(false);
    expect(ouvinte).toHaveBeenCalledWith(false);
    cancelar();
    salvarPreferenciaGestoVoltar(true);
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });

  it('o layout desliga o gesto pela preferencia', () => {
    const layout = ler('src/components/layout/MainLayout.tsx');
    expect(layout).toMatch(/useGestoVoltarPreferencia\(\)/);
    expect(layout).toMatch(/disabled: !gestoVoltarAtivo/);
  });

  it('o gesto tambem respeita prefers-reduced-motion pelo useMediaQuery', () => {
    const hook = ler('src/hooks/use-swipe-gesture.tsx');
    expect(hook).toMatch(/useMediaQuery\("\(prefers-reduced-motion: reduce\)"\)/);
    expect(hook).toMatch(/const gestoDesligado = disabled \|\| reduzirMovimento;/);
  });

  it('o card aparece na aba aparencia das configuracoes', () => {
    const page = ler('src/pages/SettingsPage.tsx');
    expect(page).toMatch(/<TransitionsSettings \/><GestoVoltarSettings \/>/);
  });
});
