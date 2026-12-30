/**
 * Endpoint que de fato executa cada sync agendado.
 *
 * `erp-api?action=jobs` nao executava nada: o roteador da edge le o caminho
 * depois de `/erp-api` (supabase/functions/erp-api/index.ts:160-176) e, sem
 * caminho, devolve a documentacao da API com HTTP 200 — a tela avisava
 * "Sincronizacao disparada agora" e nenhum dado se movia. O unico sync de
 * entrada do lado do ERP e o espelho de cadastros (`/cadastros/snapshot`), o
 * mesmo que o CadastrosEspelhoPanel dispara no botao de atualizar.
 */
export const endpointDeSync = (integracao: string): string =>
  integracao === "bitrix24" ? "bitrix24-sync?action=pull" : "erp-api/cadastros/snapshot";
