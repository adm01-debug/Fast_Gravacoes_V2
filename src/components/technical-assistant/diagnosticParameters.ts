// Parametros de maquina citados numa resposta do assistente tecnico.
// Ficam num modulo proprio para poderem ser testados sem montar o chat.
export interface ParametroMaquina {
  nome: string;
  valor: string;
  unidade?: string;
}

// Ordem: da unidade mais longa para a mais curta, senao "mm" casaria antes de
// "mm/s" e o paragrafo perderia a unidade composta.
const UNIDADES = [
  'mm/s', 'm/s', 'kHz', 'MPa', 'rpm', 'min', 'mm', 'cm', 'ms', 'kg', 'ml',
  '°C', '°F', 'psi', 'Hz', 'bar', 'kW', 'W', 'N', 'g', 'L', 's', 'h', '%',
];

const ALTERNACAO_UNIDADES = UNIDADES.map((u) => u.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|');

/**
 * Extrai pares "parametro: valor unidade" da resposta. So considera linhas
 * curtas com unidade conhecida, para nao tratar texto corrido como parametro
 * de maquina. Quando o mesmo parametro aparece mais de uma vez, vale a ultima
 * ocorrencia: numa resposta tecnica ela e a recomendacao final.
 */
export function extrairParametros(texto: string): ParametroMaquina[] {
  const encontrados = new Map<string, ParametroMaquina>();
  const padrao = new RegExp(
    `(?:^|\\n)[\\s>*\\u2022-]*?([A-Za-z\\u00c0-\\u017f][A-Za-z\\u00c0-\\u017f0-9 _-]{2,30}?)\\s*\\**\\s*[:=]\\s*\\**\\s*(\\d+(?:[.,]\\d+)?)\\s*(${ALTERNACAO_UNIDADES})(?![\\w/])`,
    'g',
  );
  let match: RegExpExecArray | null;
  while ((match = padrao.exec(texto)) !== null) {
    const nome = match[1].trim();
    encontrados.set(nome.toLowerCase(), { nome, valor: match[2], unidade: match[3] });
  }
  return Array.from(encontrados.values());
}
