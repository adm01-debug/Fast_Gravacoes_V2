/**
 * A.18b.7: o gesto de arrastar da borda esquerda e um caminho de "Voltar" sem
 * alvo visivel. Ficava sempre ligado, entao quem rolava a tela na borda voltava
 * de pagina sem querer. Agora e preferencia do dispositivo, ligada por padrao
 * (ninguem perde a funcao), com aviso imediato para quem estiver com a tela
 * aberta (nao precisa recarregar).
 */
const CHAVE = 'app:gesto-voltar:v1';
const EVENTO = 'app:gesto-voltar:alterado';

export const GESTO_VOLTAR_PADRAO = true;

export function lerPreferenciaGestoVoltar(): boolean {
  if (typeof window === 'undefined') return GESTO_VOLTAR_PADRAO;
  try {
    const salvo = window.localStorage.getItem(CHAVE);
    return salvo === null ? GESTO_VOLTAR_PADRAO : salvo !== '0';
  } catch {
    // localStorage bloqueado (modo privado): vale o padrao.
    return GESTO_VOLTAR_PADRAO;
  }
}

export function salvarPreferenciaGestoVoltar(ativo: boolean): void {
  try {
    window.localStorage.setItem(CHAVE, ativo ? '1' : '0');
  } catch {
    // sem persistencia: o evento abaixo ainda aplica na sessao atual.
  }
  window.dispatchEvent(new CustomEvent<boolean>(EVENTO, { detail: ativo }));
}

export function assinarPreferenciaGestoVoltar(assinante: (ativo: boolean) => void): () => void {
  const aoMudar = (evento: Event) => assinante((evento as CustomEvent<boolean>).detail);
  // Outra aba mexeu na preferencia.
  const aoMudarEmOutraAba = (evento: StorageEvent) => {
    if (evento.key === CHAVE) assinante(lerPreferenciaGestoVoltar());
  };
  window.addEventListener(EVENTO, aoMudar);
  window.addEventListener('storage', aoMudarEmOutraAba);
  return () => {
    window.removeEventListener(EVENTO, aoMudar);
    window.removeEventListener('storage', aoMudarEmOutraAba);
  };
}
