// A.10.13: cada aba tinha o proprio cache do React Query — marcar uma
// notificacao como lida na aba A deixava o badge "3" congelado na aba B ate
// alguem recarregar. BroadcastChannel resolve barato: quem muda dados avisa,
// as outras abas descartam o cache daquele escopo e buscam de novo.
export type EscopoDeDados =
  | 'notifications'
  | 'maintenance-alerts-history'
  | 'ml-predictions-history'
  | 'push-notifications-history'
  | 'packaging-overdue';

const NOME_DO_CANAL = 'fastgrava-dados';
const ID_DA_ABA =
  typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

type Mensagem = { escopos: EscopoDeDados[]; origem: string };

let canal: BroadcastChannel | null = null;

function obterCanal(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!canal) canal = new BroadcastChannel(NOME_DO_CANAL);
  return canal;
}

/** Avisa as outras abas de que os escopos informados mudaram. */
export function publicarAtualizacao(escopos: EscopoDeDados[]) {
  obterCanal()?.postMessage({ escopos, origem: ID_DA_ABA } satisfies Mensagem);
}

/** Escuta mudancas publicadas pelas outras abas. Devolve a funcao de cancelamento. */
export function assinarAtualizacoes(ouvinte: (escopos: EscopoDeDados[]) => void): () => void {
  const c = obterCanal();
  if (!c) return () => {};
  const tratar = (evento: MessageEvent<Mensagem>) => {
    const dados = evento.data;
    // A propria aba ja invalidou o cache na mutation; reagir aqui duplicaria a busca.
    if (!dados?.escopos?.length || dados.origem === ID_DA_ABA) return;
    ouvinte(dados.escopos);
  };
  c.addEventListener('message', tratar);
  return () => c.removeEventListener('message', tratar);
}

/** Fecha o canal — usado nos testes para nao deixar porta aberta. */
export function resetarCanalDeAbas() {
  canal?.close();
  canal = null;
}