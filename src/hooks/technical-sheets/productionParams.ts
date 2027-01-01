import { z } from 'zod';
import type { TechnicalSheet } from './technicalSheetsTypes';

/**
 * Parametros estruturados da ficha tecnica e biblioteca de producao do Fast
 * (RB-081 / DD-37). Espelha a migration
 * supabase/migrations/20261206210000_rb081_ficha_parametros_e_biblioteca.sql:
 * os CHECKs de la e as faixas daqui sao as mesmas.
 */

/** Os 9 tipos de tinta da OS (A.18.122). */
export const INK_TYPES = [
  'vinilica_brilhante',
  'vinilica_fosca',
  'vinilica_metalica',
  'epoxi',
  'uv',
  'hidrocolor',
  'plastisol',
  'plasicolor',
  'colorpaper',
] as const;
export type InkType = (typeof INK_TYPES)[number];

export const INK_TYPE_LABELS: Record<InkType, string> = {
  vinilica_brilhante: 'Vinílica brilhante',
  vinilica_fosca: 'Vinílica fosca',
  vinilica_metalica: 'Vinílica metálica',
  epoxi: 'Epóxi',
  uv: 'UV',
  hidrocolor: 'Hidrocolor',
  plastisol: 'Plastisol',
  plasicolor: 'Plasicolor',
  colorpaper: 'Colorpaper',
};

export const SQUEEGEE_TYPES = ['madeira', 'aluminio'] as const;
export const SQUEEGEE_TYPE_LABELS: Record<(typeof SQUEEGEE_TYPES)[number], string> = {
  madeira: 'Madeira',
  aluminio: 'Alumínio',
};

export const SQUEEGEE_EDGES = ['reto', 'chanfrado'] as const;
export const SQUEEGEE_EDGE_LABELS: Record<(typeof SQUEEGEE_EDGES)[number], string> = {
  reto: 'Reto',
  chanfrado: 'Chanfrado',
};

export interface ProductionInk {
  id: string;
  ink_type: InkType;
  brand: string;
  name: string;
  notes: string | null;
  is_active: boolean;
}

export interface MachineSettingProfile {
  id: string;
  name: string;
  technique_id: string;
  machine_id: string | null;
  laser_power_percent: number | null;
  laser_speed_mm_s: number | null;
  laser_frequency_khz: number | null;
  laser_passes: number | null;
  laser_focus_offset_mm: number | null;
  config_file_ref: string | null;
  notes: string | null;
  is_active: boolean;
}

/** Colunas novas de `technical_sheets` (todas opcionais). */
export interface SheetProductionParams {
  gifts_product_id: string | null;
  ink_id: string | null;
  ink_formula: string | null;
  machine_setting_profile_id: string | null;
  screen_size: string | null;
  screen_mesh_count: number | null;
  squeegee_type: (typeof SQUEEGEE_TYPES)[number] | null;
  squeegee_length_cm: number | null;
  squeegee_shore: number | null;
  squeegee_edge: (typeof SQUEEGEE_EDGES)[number] | null;
  coats: number | null;
  uv_conveyor_speed_level: number | null;
  uv_conveyor_temperature_c: number | null;
  flash_cure_temperature_c: number | null;
}

/** Ficha lida com `select('*')`: as colunas novas chegam junto. */
export type TechnicalSheetWithParams = TechnicalSheet & Partial<SheetProductionParams>;

export const EMPTY_SHEET_PARAMS: SheetProductionParams = {
  gifts_product_id: null,
  ink_id: null,
  ink_formula: null,
  machine_setting_profile_id: null,
  screen_size: null,
  screen_mesh_count: null,
  squeegee_type: null,
  squeegee_length_cm: null,
  squeegee_shore: null,
  squeegee_edge: null,
  coats: null,
  uv_conveyor_speed_level: null,
  uv_conveyor_temperature_c: null,
  flash_cure_temperature_c: null,
};

/** Le os parametros de uma linha de `technical_sheets` (colunas ausentes = nulo). */
export function pickSheetParams(row: Partial<SheetProductionParams> | null | undefined): SheetProductionParams {
  const out = { ...EMPTY_SHEET_PARAMS };
  if (!row) return out;
  for (const key of Object.keys(EMPTY_SHEET_PARAMS) as Array<keyof SheetProductionParams>) {
    const value = row[key];
    if (value !== undefined && value !== null && value !== '') {
      (out as Record<string, unknown>)[key] = value;
    }
  }
  return out;
}

// --- Formulario: tudo chega como texto; vazio = nulo --------------------------

const vazioParaNulo = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

const numero = (min: number, max: number, inteiro = false) =>
  z.preprocess(
    (v) => {
      const limpo = vazioParaNulo(v);
      if (limpo === null || limpo === undefined) return null;
      return Number(String(limpo).replace(',', '.'));
    },
    (inteiro ? z.number().int('Use número inteiro') : z.number())
      .min(min, `Mínimo ${min}`)
      .max(max, `Máximo ${max}`)
      .nullable(),
  );

const texto = (max: number) =>
  z.preprocess((v) => {
    const limpo = vazioParaNulo(v);
    return typeof limpo === 'string' ? limpo.trim() : limpo ?? null;
  }, z.string().max(max, `Máximo ${max} caracteres`).nullable());

const opcao = <T extends readonly [string, ...string[]]>(valores: T) =>
  z.preprocess((v) => vazioParaNulo(v) ?? null, z.enum(valores).nullable());

const uuidOuNulo = z.preprocess((v) => vazioParaNulo(v) ?? null, z.string().uuid().nullable());

export const sheetParamsSchema = z.object({
  gifts_product_id: texto(64),
  ink_id: uuidOuNulo,
  ink_formula: texto(2000),
  machine_setting_profile_id: uuidOuNulo,
  screen_size: z.preprocess(
    (v) => {
      const limpo = vazioParaNulo(v);
      return typeof limpo === 'string' ? limpo.trim().toLowerCase().replace(/\s+/g, '') : limpo ?? null;
    },
    z.string().regex(/^[0-9]{1,3}x[0-9]{1,3}$/, 'Use largura x altura em cm, ex.: 20x30').nullable(),
  ),
  screen_mesh_count: numero(10, 200, true),
  squeegee_type: opcao(SQUEEGEE_TYPES),
  squeegee_length_cm: numero(0.1, 200),
  squeegee_shore: numero(40, 100, true),
  squeegee_edge: opcao(SQUEEGEE_EDGES),
  coats: numero(1, 10, true),
  uv_conveyor_speed_level: numero(1, 10, true),
  uv_conveyor_temperature_c: numero(0, 300),
  flash_cure_temperature_c: numero(0, 300),
});

export const inkSchema = z.object({
  ink_type: z.enum(INK_TYPES, { error: 'Escolha o tipo de tinta' }),
  brand: z.string().trim().min(1, 'Informe a marca').max(80),
  name: z.string().trim().min(1, 'Informe a linha/cor').max(120),
  notes: texto(2000),
});

export const machineProfileSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(120),
  technique_id: z.string().min(1, 'Escolha a técnica'),
  machine_id: uuidOuNulo,
  laser_power_percent: numero(0.01, 100),
  laser_speed_mm_s: numero(0.01, 999999),
  laser_frequency_khz: numero(0.01, 99999),
  laser_passes: numero(1, 50, true),
  laser_focus_offset_mm: numero(-50, 50),
  config_file_ref: texto(300),
  notes: texto(2000),
});

/** Primeira mensagem de erro do zod, para o toast/linha de erro. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? `${issue.path.join('.') || 'campo'}: ${issue.message}` : 'Dados inválidos';
}

// --- Leitura: linhas prontas para mostrar -------------------------------------

export interface ParamLine {
  label: string;
  value: string;
}

const fmt = (n: number | null, unidade = '') =>
  n === null || n === undefined ? null : `${String(n).replace('.', ',')}${unidade}`;

export const inkLabel = (ink: ProductionInk) =>
  `${INK_TYPE_LABELS[ink.ink_type] ?? ink.ink_type} · ${ink.brand} · ${ink.name}`;

export function profileLines(profile: MachineSettingProfile): ParamLine[] {
  const linhas: Array<[string, string | null]> = [
    ['Potência', fmt(profile.laser_power_percent, '%')],
    ['Velocidade', fmt(profile.laser_speed_mm_s, ' mm/s')],
    ['Frequência', fmt(profile.laser_frequency_khz, ' kHz')],
    ['Passes', fmt(profile.laser_passes)],
    ['Foco (deslocamento)', fmt(profile.laser_focus_offset_mm, ' mm')],
    ['Arquivo de configuração', profile.config_file_ref],
  ];
  return linhas.filter((l): l is [string, string] => !!l[1]).map(([label, value]) => ({ label, value }));
}

/**
 * Linhas preenchidas da ficha. Tinta e configuracao de maquina sao resolvidas
 * na biblioteca; id que nao esta na lista (desativado e fora do cache) aparece
 * como "nao encontrada" em vez de sumir.
 */
export function describeSheetParams(
  params: SheetProductionParams,
  inks: ProductionInk[],
  profiles: MachineSettingProfile[],
): ParamLine[] {
  const linhas: Array<[string, string | null]> = [];
  if (params.gifts_product_id) linhas.push(['Produto (Promo Gifts)', params.gifts_product_id]);
  if (params.ink_id) {
    const ink = inks.find((i) => i.id === params.ink_id);
    linhas.push(['Tinta', ink ? `${inkLabel(ink)}${ink.is_active ? '' : ' (desativada)'}` : 'Tinta não encontrada na biblioteca']);
  }
  linhas.push(
    ['Fórmula de tinta', params.ink_formula],
    ['Tela', params.screen_size ? `${params.screen_size} cm` : null],
    ['Fios da tela', fmt(params.screen_mesh_count, ' fios')],
    ['Rodo', params.squeegee_type ? SQUEEGEE_TYPE_LABELS[params.squeegee_type] : null],
    ['Tamanho do rodo', fmt(params.squeegee_length_cm, ' cm')],
    ['Dureza do rodo', fmt(params.squeegee_shore, ' Shore A')],
    ['Acabamento do rodo', params.squeegee_edge ? SQUEEGEE_EDGE_LABELS[params.squeegee_edge] : null],
    ['Demãos', fmt(params.coats)],
    ['Esteira UV — velocidade', fmt(params.uv_conveyor_speed_level)],
    ['Esteira UV — temperatura', fmt(params.uv_conveyor_temperature_c, ' °C')],
    ['Flash cure — temperatura', fmt(params.flash_cure_temperature_c, ' °C')],
  );
  if (params.machine_setting_profile_id) {
    const profile = profiles.find((p) => p.id === params.machine_setting_profile_id);
    if (!profile) {
      linhas.push(['Configuração da máquina', 'Configuração não encontrada na biblioteca']);
    } else {
      linhas.push(['Configuração da máquina', `${profile.name}${profile.is_active ? '' : ' (desativada)'}`]);
      for (const l of profileLines(profile)) linhas.push([l.label, l.value]);
    }
  }
  const naoVazios = linhas.filter((l): l is [string, string] => !!l[1] && l[1].trim() !== '');
  return naoVazios.map(([label, value]) => ({ label, value }));
}
