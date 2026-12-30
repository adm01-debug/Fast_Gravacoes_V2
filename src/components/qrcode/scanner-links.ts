import { jobDeepLinkUrl } from '@/hooks/useJobDeepLink';
import { SCANNER_PATH } from '@/hooks/scannerReturnPath';

/**
 * A.6.6: o leitor de QR so oferecia `/kanban?os=<numero>`, que apenas
 * preenchia a busca — o operador reencontrava a OS procurando o cartao.
 * Aqui montamos o endereco canonico do detalhe (`?modal=job&id=`) que o
 * KanbanBoard consome via `useJobDeepLink`, mantendo o numero da OS ao lado
 * para links antigos/colados continuarem filtrando o quadro.
 */
export function scannerJobLink(job: { id: string; order_number: string }) {
  // A.6.7: `origem` guarda de onde veio o clique; o "Voltar" do quadro
  // devolve o operador ao leitor (e a OS seguinte) em vez de ir para a home.
  return `${jobDeepLinkUrl('/kanban', job.id)}&os=${encodeURIComponent(job.order_number)}&origem=${encodeURIComponent(SCANNER_PATH)}`;
}
