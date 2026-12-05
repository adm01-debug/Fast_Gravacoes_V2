import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { computeSla, type PackagingSettings } from './usePackagingSettings';
import type { PackagingSlaOverride } from './usePackagingSlaOverrides';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));

const settings: PackagingSettings = {
  id: '',
  package_types: [],
  defect_reasons: [],
  weight_unit: 'kg',
  sla_triage_hours: 4,
  sla_packaging_hours: 8,
  sla_total_hours: 24,
  warning_threshold_pct: 75,
};

const AGORA = new Date('2026-12-01T12:00:00.000Z');
const horasAtras = (h: number) => new Date(AGORA.getTime() - h * 3_600_000).toISOString();

function tarefa(over: Partial<Parameters<typeof computeSla>[0]> = {}) {
  return { status: 'pending', created_at: horasAtras(1), started_at: null, completed_at: null, ...over };
}

describe('computeSla (embalagem)', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(AGORA); });
  afterEach(() => { vi.useRealTimers(); });

  it('tarefa aguardando conta o SLA de triagem a partir da criação', () => {
    const info = computeSla(tarefa({ created_at: horasAtras(2) }), settings);
    expect(info.slaHours).toBe(4);
    expect(info.level).toBe('ok');
    expect(info.progressPct).toBe(50);
  });

  it('entra em aviso ao passar do limite configurado e atrasa em 100%', () => {
    expect(computeSla(tarefa({ created_at: horasAtras(3.5) }), settings).level).toBe('warning');
    const atrasada = computeSla(tarefa({ created_at: horasAtras(6) }), settings);
    expect(atrasada.level).toBe('overdue');
    expect(atrasada.label).toBe('Atrasado 2.0h');
  });

  it('em embalagem usa o SLA de embalagem e a data de início, não a de criação', () => {
    const info = computeSla(
      tarefa({ status: 'packaging', created_at: horasAtras(20), started_at: horasAtras(1) }),
      settings,
    );
    expect(info.slaHours).toBe(8);
    expect(info.level).toBe('ok');
  });

  it('concluído ou em espera não tem SLA pendente', () => {
    for (const status of ['ready_to_ship', 'on_hold']) {
      const info = computeSla(tarefa({ status, created_at: horasAtras(99) }), settings);
      expect(info.level).toBe('ok');
      expect(info.progressPct).toBe(0);
      expect(info.label).toBe('—');
    }
  });

  it('override de cliente e técnica vence o padrão global', () => {
    const overrides: PackagingSlaOverride[] = [{
      id: 'o1', client: 'Cliente VIP', technique_id: 'tec-1', is_active: true,
      sla_triage_hours: 1, sla_packaging_hours: 2, sla_total_hours: 3, warning_threshold_pct: 50,
    }] as PackagingSlaOverride[];
    const info = computeSla(
      tarefa({ created_at: horasAtras(2), jobs: { client: 'cliente vip ', technique_id: 'tec-1' } }),
      settings,
      overrides,
    );
    expect(info.slaHours).toBe(1);
    expect(info.level).toBe('overdue');
  });

  it('override inativo é ignorado', () => {
    const overrides: PackagingSlaOverride[] = [{
      id: 'o1', client: 'Cliente VIP', technique_id: 'tec-1', is_active: false,
      sla_triage_hours: 1, sla_packaging_hours: 2, sla_total_hours: 3, warning_threshold_pct: 50,
    }] as PackagingSlaOverride[];
    const info = computeSla(
      tarefa({ created_at: horasAtras(2), jobs: { client: 'Cliente VIP', technique_id: 'tec-1' } }),
      settings,
      overrides,
    );
    expect(info.slaHours).toBe(4);
  });

  it('SLA zero não divide por zero nem marca atraso falso', () => {
    const info = computeSla(tarefa({ created_at: horasAtras(5) }), { ...settings, sla_triage_hours: 0 });
    expect(Number.isFinite(info.progressPct)).toBe(true);
    expect(info.progressPct).toBe(0);
    expect(info.level).toBe('ok');
  });
});
