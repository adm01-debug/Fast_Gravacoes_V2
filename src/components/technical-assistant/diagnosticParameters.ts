// Parametros de maquina citados numa resposta do assistente tecnico.
// Ficam num modulo proprio para poderem ser testados sem montar o chat.
export interface ParametroMaquina {
  nome: string;
  valor: string;
  unidade?: string;
}

/**
 * Extrai pares "parametro: valor" da resposta. So considera linhas curtas com
 * unidade conhecida ou valor numerico, para nao tratar texto corrido como
 * parametro de maquina.
 */
export function extrairParametros(texto: string): ParametroMaquina[] {
  const UNIDADES = ['mm/s', 'mm', 'ms', '°C', 'rpm', 'bar', 'Hz', 'W', 'kW', 'MPa', 'psi', '%'];
  const encontrados = new Map<string, ParametroMaquina>();
  const padrao = new RegExp(
    `(?:^|\\n)\\s*[-*•]?\\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9 _-]{2,30}?)\\s*[:=]\\s*(\\d+(?:[.,]\\d+)?)\\s*(${UNIDADES.map((u) => u.replace(/[/\\]/g, '\\$&')).join('|')})(?![\\w/])`,
    'g',
  );
  let match: RegExpExecArray | null;
  while ((match = padrao.exec(texto)) !== null) {
    const nome = match[1].trim();
    const valor = match[2];
    const unidade = match[3];
    encontrados.set(nome.toLowerCase(), { nome, valor, unidade });
  }
  return Array.from(encontrados.values());
}
