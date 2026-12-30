import { useCallback, useMemo } from 'react';
import { useLiveAnnounce } from '@/components/accessibility/AccessibilityProvider';

/**
 * A.18.87: monta o texto anunciado pelo leitor de tela. Mensagem vazia nao
 * pode virar "Titulo: " (leitor le os dois-pontos soltos).
 */
export function rotuloDeAnuncio(titulo: string, detalhe?: string | null): string {
  const limpar = (texto: string) => texto.replace(/\s+/g, ' ').trim();
  const base = limpar(titulo);
  const extra = detalhe ? limpar(detalhe) : '';
  if (!extra) return base;
  return `${base}: ${extra}`;
}

/**
 * A.18.87: o `useLiveAnnounce` das telas. Toast some sozinho e nao e lido por
 * leitor de tela de forma confiavel; este hook leva o resultado da acao
 * (salvou, criou, falhou) para as regioes `aria-live` do AccessibilityProvider.
 */
export function useAnuncioAcessivel() {
  const announce = useLiveAnnounce();

  const sucesso = useCallback(
    (titulo: string, detalhe?: string | null) => announce(rotuloDeAnuncio(titulo, detalhe)),
    [announce],
  );

  const erro = useCallback(
    (titulo: string, detalhe?: string | null) => announce(rotuloDeAnuncio(titulo, detalhe), 'assertive'),
    [announce],
  );

  return useMemo(() => ({ sucesso, erro }), [sucesso, erro]);
}
