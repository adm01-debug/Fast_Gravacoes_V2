import { describe, it, expect } from 'vitest';
import { deveMostrarBarraMobile, deveRenderizarBarraMobile, precisaRespiroInferiorDaBarra } from './mobileNavVisibility';

// A.18.107: a barra inferior é onde vive o "Voltar" no celular.
describe('barra inferior mobile — Voltar sempre disponível', () => {
  it('fica visível em tela interna mesmo com a página rolada', () => {
    expect(deveMostrarBarraMobile({ isVisible: false, sheetOpen: false, pathname: '/jobs' })).toBe(true);
    expect(deveMostrarBarraMobile({ isVisible: false, sheetOpen: false, pathname: '/settings' })).toBe(true);
  });

  it('mantém o auto-esconder onde não existe Voltar (home)', () => {
    expect(deveMostrarBarraMobile({ isVisible: false, sheetOpen: false, pathname: '/' })).toBe(false);
    expect(deveMostrarBarraMobile({ isVisible: true, sheetOpen: false, pathname: '/' })).toBe(true);
  });

  it('voltando a rolar para cima a barra reaparece na home', () => {
    expect(deveMostrarBarraMobile({ isVisible: true, sheetOpen: false, pathname: '/operator' })).toBe(true);
  });

  it('menu "Mais" aberto mantém a barra mesmo na home', () => {
    expect(deveMostrarBarraMobile({ isVisible: false, sheetOpen: true, pathname: '/' })).toBe(true);
  });
});
// A.18.116: no tablet a barra inferior também existe (alcance de uma mão).
describe('barra inferior no tablet', () => {
  it('rende no celular e no tablet, não no desktop', () => {
    expect(deveRenderizarBarraMobile({ isMobile: true, isTablet: false })).toBe(true);
    expect(deveRenderizarBarraMobile({ isMobile: false, isTablet: true })).toBe(true);
    expect(deveRenderizarBarraMobile({ isMobile: false, isTablet: false })).toBe(false);
  });
});

// A.18.116: onde existe barra inferior, o fim da pagina precisa de respiro.
describe('respiro inferior acompanha a barra', () => {
  it('no tablet a barra existe, entao o respiro tambem', () => {
    expect(deveRenderizarBarraMobile({ isMobile: false, isTablet: true })).toBe(true);
    expect(precisaRespiroInferiorDaBarra({ isMobile: false, isTablet: true })).toBe(true);
  });

  it('no desktop sem barra nao sobra espaco morto', () => {
    expect(precisaRespiroInferiorDaBarra({ isMobile: false, isTablet: false })).toBe(false);
  });
});
