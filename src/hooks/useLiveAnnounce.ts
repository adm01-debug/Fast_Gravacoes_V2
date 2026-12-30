import { useCallback, useEffect, useMemo, useRef } from 'react';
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

/**
 * A.18.87: avisa o leitor de tela quando a carga de uma lista termina, muda de
 * novo ou falha. Sem isso, quem nao ve a tela descobre o resultado so se sair
 * navegando pelas linhas; a contagem e o erro passam a ser falados.
 *
 * `carregando` evita anuncio intermediario: so o desfecho interessa.
 * `primeiraCarga` silencia a mensagem inicial quando ela e identica a anterior
 * (filtro trocado sem mudar o total nao deve repetir a mesma frase).
 */
export function useAnuncioDeCarga(opcoes: {
  carregando: boolean;
  erro?: boolean;
  rotulo: string;
  quantidade?: number;
  /** Detalhe livre combinado com a quantidade (ex.: "3 vencidas"). */
  detalhe?: string | null;
}) {
  const { carregando, erro = false, rotulo, quantidade, detalhe } = opcoes;
  const announce = useLiveAnnounce();
  const anterior = useRef<string | null>(null);

  useEffect(() => {
    if (carregando) return;
    const texto = erro
      ? rotuloDeAnuncio(`${rotulo} nao carregou`, detalhe ?? 'tente novamente')
      : typeof quantidade === 'number'
        ? rotuloDeAnuncio(quantidade === 0 ? `${rotulo} vazia` : rotulo, `${quantidade} ${quantidade === 1 ? 'item' : 'itens'}`)
        : rotuloDeAnuncio(rotulo, detalhe);
    if (anterior.current === texto) return;
    anterior.current = texto;
    announce(texto, erro ? 'assertive' : 'polite');
  }, [carregando, erro, rotulo, quantidade, detalhe, announce]);
}
