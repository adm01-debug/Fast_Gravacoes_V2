import { describe, it, expect } from 'vitest';
import { deveMostrarBarraMobile } from './mobileNavVisibility';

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