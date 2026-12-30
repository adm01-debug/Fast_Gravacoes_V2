import { useEffect } from 'react';
import { toast } from 'sonner';
import { useDirtyStateGuard } from './use-dirty-state-guard';

const MENSAGEM_PADRAO =
  'Uma leitura está sendo gravada. Sair agora pode deixar o registro pela metade.';

/**
 * A.18.136: scanner e quiosque gravam em segundo plano (resolver QR, aplicar
 * acao, marcar tarefa). Trocar de tela ou fechar a aba no meio deixava o
 * registro incompleto e a fila desatualizada, sem nenhum aviso. Este guard
 * segura a saida enquanto a operacao esta em andamento.
 *
 * O beforeunload cobre fechar/recarregar a aba; cliques em links internos sao
 * interceptados aqui porque o app usa <Routes> simples (sem data router, sem
 * useBlocker). O botao Voltar do navegador nao pode ser cancelado.
 */
export function useOperationGuard(emAndamento: boolean, mensagem = MENSAGEM_PADRAO) {
  useDirtyStateGuard(emAndamento, mensagem);

  useEffect(() => {
    if (!emAndamento) return;

    const onClickCapture = (event: MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const anchor = (event.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const href = anchor.getAttribute('href') ?? '';
      if (!href.startsWith('/') || href.startsWith('//')) return;
      if (anchor.pathname === window.location.pathname && anchor.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      toast.info(mensagem);
    };

    document.addEventListener('click', onClickCapture, true);
    return () => document.removeEventListener('click', onClickCapture, true);
  }, [emAndamento, mensagem]);
}
