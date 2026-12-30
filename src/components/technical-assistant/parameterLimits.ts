// A.11.44: compara os parametros citados na resposta do assistente com as
// faixas reais da ficha tecnica (`technical_sheets.settings_ranges`) em vez de
// depender do limite que a propria IA escreveu no texto.
import type { TechnicalSheet } from '@/hooks/technical-sheets/technicalSheetsTypes';
import type { ParametroMaquina } from './diagnosticParameters';

export interface FaixaParametro {
  min: number | null;
  max: number | null;
}

export interface FichaComLimites {
  id: string;
  titulo: string;
  tecnica: string | null;
  faixas: Record<string, FaixaParametro>;
}

export interface ParametroForaDaFaixa {
  nome: string;
  valor: string;
  referencia: string;
}

/** Radicais aceitos para cada chave de `settings_ranges`. */
const RADICAIS: Record<string, string[]> = {
  temperature: ['temperatur', 'temperature'],
  pressure: ['press', 'pressure'],
  speed: ['velocid', 'speed'],
  squeegee_passes: ['passad', 'pass', 'squeegee', 'rodo'],
};

// Unidades e ruido que nao identificam o parametro.
const UNIDADES = new Set([
  'bar', 'psi', 'mpa', 'rpm', 'hz', 'mm', 'ms', 'kg', 'kw', 'w', 'n', 'g',
  'l', 's', 'h', 'min', 'c', 'f', 'mm/s', 'm/s', 'khz',
]);

const UNIDADE_PADRAO: Record<string, string> = {
  temperature: '\u00b0C',
  pressure: 'bar',
  speed: 'mm/s',
  squeegee_passes: 'passadas',
};

export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chave de `settings_ranges` correspondente ao nome do parametro, ou null. */
export function chaveDeParametro(nome: string): string | null {
  const tokens = normalizarTexto(nome)
    .replace(/\d+(?:[.,]\d+)?/g, ' ')
    .split(/[^a-z/]+/)
    .filter((t) => t.length > 1 && !UNIDADES.has(t));
  // Abreviacao isolada ("Temp: 180") so vale como igualdade, senao "tempo"
  // casaria com temperatura.
  if (tokens.includes('temp')) return 'temperature';
  for (const [chave, radicais] of Object.entries(RADICAIS)) {
    if (tokens.some((token) => radicais.some((radical) => token.startsWith(radical)))) return chave;
  }
  return null;
}

function paraNumero(valor: string | number | null | undefined): number | null {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).replace(/\s/g, '').replace(',', '.');
  if (!texto) return null;
  const numero = Number(texto);
  return Number.isFinite(numero) ? numero : null;
}

/** Fichas ativas que tem pelo menos uma faixa numerica cadastrada. */
export function fichasComLimites(sheets: TechnicalSheet[]): FichaComLimites[] {
  const fichas: FichaComLimites[] = [];
  for (const sheet of sheets) {
    const faixas: Record<string, FaixaParametro> = {};
    for (const [chave, faixa] of Object.entries(sheet.settings_ranges ?? {})) {
      const min = paraNumero(faixa?.min);
      const max = paraNumero(faixa?.max);
      if (min === null && max === null) continue;
      faixas[chave] = { min, max };
    }
    if (Object.keys(faixas).length === 0) continue;
    fichas.push({
      id: sheet.id,
      titulo: sheet.title,
      tecnica: sheet.techniques?.name ?? null,
      faixas,
    });
  }
  return fichas;
}

/**
 * Ficha que a resposta esta tratando: primeiro pelo titulo (nome completo), que
 * e inequivoco; depois pela tecnica, so quando existe uma unica ficha ativa com
 * faixas daquela tecnica. Tecnica com varias fichas = ambiguo, nenhuma vale.
 */
export function fichaCitada(texto: string, fichas: FichaComLimites[]): FichaComLimites | null {
  const alvo = normalizarTexto(texto);
  if (!alvo) return null;

  const porTitulo = fichas
    .filter((f) => f.titulo.length >= 5 && alvo.includes(normalizarTexto(f.titulo)))
    .sort((a, b) => b.titulo.length - a.titulo.length);
  if (porTitulo.length > 0) return porTitulo[0];

  const porTecnica = fichas.filter(
    (f) => (f.tecnica?.length ?? 0) >= 5 && alvo.includes(normalizarTexto(f.tecnica as string)),
  );
  return porTecnica.length === 1 ? porTecnica[0] : null;
}

function formatarFaixa(faixa: FaixaParametro, unidade: string | undefined): string {
  const sufixo = unidade ? ` ${unidade}` : '';
  if (faixa.min !== null && faixa.max !== null) return `${faixa.min} a ${faixa.max}${sufixo}`;
  if (faixa.min !== null) return `minimo ${faixa.min}${sufixo}`;
  if (faixa.max !== null) return `maximo ${faixa.max}${sufixo}`;
  return '';
}

/** Parametros da resposta que ficam fora da faixa cadastrada na ficha. */
export function parametrosForaDaFaixa(
  parametros: ParametroMaquina[],
  ficha: FichaComLimites,
): ParametroForaDaFaixa[] {
  const achados: ParametroForaDaFaixa[] = [];
  for (const parametro of parametros) {
    const chave = chaveDeParametro(parametro.nome);
    if (!chave) continue;
    const faixa = ficha.faixas[chave];
    if (!faixa) continue;
    const valor = paraNumero(parametro.valor);
    if (valor === null) continue;
    const abaixo = faixa.min !== null && valor < faixa.min;
    const acima = faixa.max !== null && valor > faixa.max;
    if (!abaixo && !acima) continue;
    achados.push({
      nome: parametro.nome,
      valor: parametro.valor,
      referencia: formatarFaixa(faixa, parametro.unidade ?? UNIDADE_PADRAO[chave]),
    });
  }
  return achados;
}
