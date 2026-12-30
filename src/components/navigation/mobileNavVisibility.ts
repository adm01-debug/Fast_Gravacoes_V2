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