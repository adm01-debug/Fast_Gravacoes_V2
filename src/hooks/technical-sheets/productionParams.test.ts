import { describe, it, expect } from 'vitest';
import {
  describeSheetParams,
  EMPTY_SHEET_PARAMS,
  inkSchema,
  machineProfileSchema,
  pickSheetParams,
  sheetParamsSchema,
  type MachineSettingProfile,
  type ProductionInk,
} from './productionParams';

const INK_ID = '3f1c9a0e-8b2d-4c7e-9a1f-2b3c4d5e6f70';
const PERFIL_ID = '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d';

const tinta: ProductionInk = {
  id: INK_ID,
  ink_type: 'plastisol',
  brand: 'Gênesis',
  name: 'Branco',
  notes: null,
  is_active: true,
};

const perfil: MachineSettingProfile = {
  id: PERFIL_ID,
  name: 'Inox preto',
  technique_id: 'fiber-laser',
  machine_id: null,
  laser_power_percent: 80,
  laser_speed_mm_s: 1200,
  laser_frequency_khz: 30,
  laser_passes: 2,
  laser_focus_offset_mm: 0.5,
  config_file_ref: 'inox.ezd',
  notes: null,
  is_active: true,
};

const formVazio = Object.fromEntries(Object.keys(EMPTY_SHEET_PARAMS).map((k) => [k, '']));

describe('sheetParamsSchema', () => {
  it('campo vazio vira nulo (limpar parametro grava NULL, nao string vazia)', () => {
    const r = sheetParamsSchema.parse(formVazio);
    expect(Object.values(r).every((v) => v === null)).toBe(true);
  });

  it('aceita virgula decimal, normaliza a tela e converte numeros', () => {
    const r = sheetParamsSchema.parse({
      ...formVazio,
      ink_id: INK_ID,
      screen_size: ' 20 X 30 ',
      screen_mesh_count: '55',
      squeegee_type: 'aluminio',
      squeegee_length_cm: '15,5',
      squeegee_shore: '70',
      squeegee_edge: 'chanfrado',
      coats: '2',
      uv_conveyor_speed_level: '3',
      uv_conveyor_temperature_c: '60',
      flash_cure_temperature_c: '50',
      gifts_product_id: ' GI-123 ',
    });
    expect(r).toMatchObject({
      ink_id: INK_ID,
      screen_size: '20x30',
      screen_mesh_count: 55,
      squeegee_length_cm: 15.5,
      squeegee_shore: 70,
      coats: 2,
      gifts_product_id: 'GI-123',
    });
  });

  it('formula de tinta: texto livre so com espacos vira nulo e respeita o limite', () => {
    expect(sheetParamsSchema.parse({ ...formVazio, ink_formula: '   ' }).ink_formula).toBeNull();
    expect(sheetParamsSchema.parse({ ...formVazio, ink_formula: '  Solvente 70% + tinta 30% ' }).ink_formula).toBe('Solvente 70% + tinta 30%');
    expect(sheetParamsSchema.safeParse({ ...formVazio, ink_formula: 'x'.repeat(2001) }).success).toBe(false);
  });

  it('recusa os mesmos valores que o CHECK do banco', () => {
    expect(sheetParamsSchema.safeParse({ ...formVazio, squeegee_shore: '30' }).success).toBe(false);
    expect(sheetParamsSchema.safeParse({ ...formVazio, coats: '1.5' }).success).toBe(false);
    expect(sheetParamsSchema.safeParse({ ...formVazio, screen_size: '20 por 30' }).success).toBe(false);
    expect(sheetParamsSchema.safeParse({ ...formVazio, squeegee_type: 'borracha' }).success).toBe(false);
  });
});

describe('biblioteca', () => {
  it('tinta exige um dos 9 tipos, marca e linha', () => {
    expect(inkSchema.safeParse({ ink_type: 'plastisol', brand: 'Saturno', name: 'Preto', notes: '' }).success).toBe(true);
    expect(inkSchema.safeParse({ ink_type: 'acrilica', brand: 'Saturno', name: 'Preto', notes: '' }).success).toBe(false);
    expect(inkSchema.safeParse({ ink_type: 'uv', brand: ' ', name: 'Preto', notes: '' }).success).toBe(false);
  });

  it('configuracao de laser: potencia ate 100% e passes inteiros', () => {
    const base = { name: 'X', technique_id: 'fiber-laser', machine_id: '', laser_speed_mm_s: '', laser_frequency_khz: '', laser_focus_offset_mm: '', config_file_ref: '', notes: '' };
    expect(machineProfileSchema.safeParse({ ...base, laser_power_percent: '80', laser_passes: '2' }).success).toBe(true);
    expect(machineProfileSchema.safeParse({ ...base, laser_power_percent: '120', laser_passes: '2' }).success).toBe(false);
    expect(machineProfileSchema.safeParse({ ...base, laser_power_percent: '80', laser_passes: '1.5' }).success).toBe(false);
  });
});

describe('describeSheetParams', () => {
  it('mostra a formula de tinta quando preenchida e omite quando vazia', () => {
    const linhas = describeSheetParams(pickSheetParams({ ink_formula: 'Solvente 70% + tinta 30%' }), [], []);
    expect(linhas).toEqual([{ label: 'Fórmula de tinta', value: 'Solvente 70% + tinta 30%' }]);
    expect(describeSheetParams(pickSheetParams({ ink_formula: '   ' }), [], [])).toEqual([]);
    expect(describeSheetParams(pickSheetParams({}), [], [])).toEqual([]);
  });

  it('resolve tinta e configuracao na biblioteca e so mostra o que foi preenchido', () => {
    const params = pickSheetParams({
      ink_id: INK_ID,
      coats: 2,
      squeegee_shore: 70,
      machine_setting_profile_id: PERFIL_ID,
    });
    const linhas = describeSheetParams(params, [tinta], [perfil]);
    expect(linhas).toEqual(
      expect.arrayContaining([
        { label: 'Tinta', value: 'Plastisol · Gênesis · Branco' },
        { label: 'Demãos', value: '2' },
        { label: 'Dureza do rodo', value: '70 Shore A' },
        { label: 'Configuração da máquina', value: 'Inox preto' },
        { label: 'Potência', value: '80%' },
        { label: 'Foco (deslocamento)', value: '0,5 mm' },
        { label: 'Arquivo de configuração', value: 'inox.ezd' },
      ]),
    );
    expect(linhas.find((l) => l.label === 'Tela')).toBeUndefined();
  });

  it('id que nao esta na biblioteca aparece como nao encontrado em vez de sumir', () => {
    const linhas = describeSheetParams(pickSheetParams({ ink_id: INK_ID }), [], []);
    expect(linhas).toEqual([{ label: 'Tinta', value: 'Tinta não encontrada na biblioteca' }]);
  });
});
