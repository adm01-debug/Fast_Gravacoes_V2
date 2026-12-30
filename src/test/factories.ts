/**
 * A.22b.94 — factories tipadas para testes, a partir dos tipos dos services.
 * O padrão é neutro; o teste passa por override só o que importa para o caso.
 */
import type { DbJob, DbMachine, DbTechnique } from '@/features/jobs';

export function makeJob(overrides: Partial<DbJob> = {}): DbJob {
  return {
    id: 'j1',
    order_number: 'OS-001',
    client: 'Test',
    product: 'Widget',
    product_category_id: null,
    technique_id: 't1',
    machine_id: null,
    operator_id: null,
    status: 'queue',
    priority: 'medium',
    quantity: 100,
    produced_quantity: null,
    lost_pieces: 0,
    loss_category: null,
    estimated_duration: 60,
    scheduled_date: null,
    start_time: null,
    end_time: null,
    actual_start_time: null,
    actual_end_time: null,
    dispatch_deadline: null,
    shipment_id: null,
    shipping_status: null,
    parent_job_id: null,
    sort_order: null,
    external_ref: null,
    gravure_color: null,
    notes: null,
    cancel_reason: null,
    delay_reason: null,
    rework_reason: null,
    production_photos: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeMachine(overrides: Partial<DbMachine> = {}): DbMachine {
  return {
    id: 'm1',
    code: 'M-01',
    name: 'Máquina 1',
    technique_id: 't1',
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeTechnique(overrides: Partial<DbTechnique> = {}): DbTechnique {
  return {
    id: 't1',
    name: 'Laser',
    short_name: 'Laser',
    color: '#000000',
    setup_time: 0,
    low_threshold: null,
    medium_threshold: null,
    high_threshold: null,
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}
