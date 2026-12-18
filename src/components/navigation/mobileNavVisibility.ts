const ROTAS_SEM_VOLTAR_MOBILE = ['/', '/operator', '/auth'];

/**
 * A.18.107: em tela interna a barra inferior não pode sumir ao rolar, porque é
 * onde vive o "Voltar" — sem ela, a volta dependeria de gesto de sistema.
 * O auto-esconder continua valendo nas rotas sem Voltar (home e painel do
 * operador), onde a barra só atrapalha a leitura.
 */
export function deveMostrarBarraMobile(opcoes: {
  isVisible: boolean;
  sheetOpen: boolean;
  pathname: string;
}): boolean {
  if (!ROTAS_SEM_VOLTAR_MOBILE.includes(opcoes.pathname)) return true;
  return opcoes.isVisible || opcoes.sheetOpen;
}

/** Rotas em que a barra inferior oferece o item "Voltar". */
export function rotaTemVoltarMobile(pathname: string): boolean {
  return !ROTAS_SEM_VOLTAR_MOBILE.includes(pathname);
}
/**
 * A.18.116: a barra inferior aparece no celular e no tablet (modo de uma mão).
 * No desktop ela nao rende.
 */
export function deveRenderizarBarraMobile(dispositivo: { isMobile: boolean; isTablet: boolean }): boolean {
  return dispositivo.isMobile || dispositivo.isTablet;
}

/**
 * A.18.116: o fim da pagina precisa de respiro do tamanho da barra inferior
 * sempre que ela existe: celular E tablet. Antes o respiro era `md:pb-4`, que
 * zera o espaco no tablet e deixa a barra por cima do ultimo botao.
 */
export function precisaRespiroInferiorDaBarra(dispositivo: { isMobile: boolean; isTablet: boolean }): boolean {
  return deveRenderizarBarraMobile(dispositivo);
}
