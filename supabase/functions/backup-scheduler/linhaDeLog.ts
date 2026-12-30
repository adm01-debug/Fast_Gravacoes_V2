// Etapa 116 (revisão): a linha de `backup_logs` é a única memória do que a
// execução realmente copiou — o painel de monitoramento lê dali para dizer se
// a cópia saiu completa. `truncated_tables` nasceu para o teto de páginas, mas
// uma tabela que falhou (exceção na leitura ou erro de upload) também ficou sem
// cópia completa — e pior, sem byte nenhum no balde. Gravar só o truncamento
// fazia o painel afirmar "Cópia completa: nenhuma tabela ficou de fora" depois
// de uma execução em que nenhuma tabela subiu.
// Módulo separado do `index.ts` (que chama `serve()` ao carregar) para ser
// testável sem subir servidor.

export interface DadosDaExecucao {
  backupId: string;
  /** Tabelas que subiram, com a contagem de linhas de cada uma. */
  results: Record<string, number>;
  /** Tabelas que bateram o teto de páginas — subiram incompletas. */
  truncatedTables: string[];
  /** Tabelas que não subiram: exceção na leitura ou erro de upload. */
  failedTables: string[];
  criadoEm: string;
}

export interface LinhaDeLog {
  backup_id: string;
  tables_backed_up: Record<string, number>;
  created_at: string;
  storage_path: string;
  row_counts: Record<string, number>;
  truncated_tables: string[] | null;
}

/**
 * Monta a linha de `backup_logs`. `truncated_tables` carrega toda tabela sem
 * cópia completa (truncada ou falha); quais delas não subiram nada se recupera
 * por ausência em `row_counts`.
 */
export function montarLinhaDeLog(dados: DadosDaExecucao): LinhaDeLog {
  const semCopiaCompleta = [...new Set([...dados.truncatedTables, ...dados.failedTables])];

  return {
    backup_id: dados.backupId,
    tables_backed_up: dados.results,
    created_at: dados.criadoEm,
    storage_path: `backups/${dados.backupId}/`,
    row_counts: dados.results,
    truncated_tables: semCopiaCompleta.length > 0 ? semCopiaCompleta : null,
  };
}
