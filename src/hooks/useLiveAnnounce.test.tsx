import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, renderHook, screen, act } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityProvider, useLiveAnnounce } from '@/components/accessibility/AccessibilityProvider';
import { rotuloDeAnuncio } from './useLiveAnnounce';

/**
 * A.18.87 ? o `useLiveAnnounce` existia, mas so a troca de rota anunciava
 * (usePageTitle). Resultado de acao assincrona (salvou, falhou) so aparecia
 * em toast, que intermitente nao garante leitura. Estes testes prendem o
 * contrato usado pelas telas e o saneamento do texto.
 */
const envolver = ({ children }: { children: React.ReactNode }) => (
  <AccessibilityProvider>{children}</AccessibilityProvider>
);

describe('rotuloDeAnuncio', () => {
  it('junta o titulo com o detalhe quando os dois existem', () => {
    expect(rotuloDeAnuncio('OS atualizada', 'Numero 123')).toBe('OS atualizada: Numero 123');
  });

  it('nao repete dois-pontos soltos quando falta o detalhe', () => {
    expect(rotuloDeAnuncio('OS atualizada', undefined)).toBe('OS atualizada');
    expect(rotuloDeAnuncio('OS atualizada', '   ')).toBe('OS atualizada');
  });

  it('colapsa espacos e quebras de linha', () => {
    expect(rotuloDeAnuncio('  OS\n  atualizada  ', 'a\n  b')).toBe('OS atualizada: a b');
  });
});

describe('anuncio de resultado assincrono', () => {
  afterEach(() => vi.useRealTimers());

  it('avisa na regiao polite o que aconteceu', () => {
    const { result } = renderHook(() => useLiveAnnounce(), { wrapper: envolver });
    act(() => result.current('OS atualizada'));
    expect(screen.getByRole('status')).toHaveTextContent('OS atualizada');
  });

  it('pede prioridade assertiva para erro', () => {
    const { result } = renderHook(() => useLiveAnnounce(), { wrapper: envolver });
    act(() => result.current('Nao foi possivel salvar a OS', 'assertive'));
    expect(screen.getByRole('alert')).toHaveTextContent('Nao foi possivel salvar a OS');
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('um aviso novo substitui o anterior em vez de empilhar', () => {
    const { result } = renderHook(() => useLiveAnnounce(), { wrapper: envolver });
    act(() => result.current('Salvando OS'));
    act(() => result.current('OS salva'));
    expect(screen.getByRole('status')).toHaveTextContent('OS salva');
  });
});
