import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, screen, act } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityProvider, useLiveAnnounce } from '@/components/accessibility/AccessibilityProvider';
import { rotuloDeAnuncio, useAnuncioDeCarga } from './useLiveAnnounce';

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

describe('anuncio de carga de lista', () => {
  afterEach(() => vi.useRealTimers());

  it('fala a contagem quando a carga termina', () => {
    renderHook(
      () => useAnuncioDeCarga({ carregando: false, rotulo: 'OS arquivadas', quantidade: 7 }),
      { wrapper: envolver },
    );
    expect(screen.getByRole('status')).toHaveTextContent('OS arquivadas: 7 itens');
  });

  it('nao anuncia nada enquanto ainda esta carregando', () => {
    renderHook(
      () => useAnuncioDeCarga({ carregando: true, rotulo: 'Estoque', quantidade: 0 }),
      { wrapper: envolver },
    );
    expect(screen.getByRole('status')).toHaveTextContent(/^$/);
  });

  it('usa singular e avisa lista vazia', () => {
    const { rerender } = renderHook(
      (props: { quantidade: number }) =>
        useAnuncioDeCarga({ carregando: false, rotulo: 'Estoque', quantidade: props.quantidade }),
      { wrapper: envolver, initialProps: { quantidade: 1 } },
    );
    expect(screen.getByRole('status')).toHaveTextContent('Estoque: 1 item');
    rerender({ quantidade: 0 });
    expect(screen.getByRole('status')).toHaveTextContent('Estoque vazia: 0 itens');
  });

  it('leva a falha para a regiao assertive', () => {
    renderHook(
      () => useAnuncioDeCarga({ carregando: false, erro: true, rotulo: 'Estoque' }),
      { wrapper: envolver },
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Estoque nao carregou');
  });
});
