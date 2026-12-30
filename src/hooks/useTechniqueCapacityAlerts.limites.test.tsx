import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTechniqueCapacityAlerts } from './useTechniqueCapacityAlerts';

const hoje = new Date();
const hojeStr = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;

const tecnica = (id: string, name: string, high_threshold: number | null) => ({
  id,
  name,
  high_threshold,
  low_threshold: 30,
  medium_threshold: 70,
});

const job = (id: string, technique_id: string, estimated_duration: number) => ({
  id,
  technique_id,
  machine_id: null,
  scheduled_date: hojeStr,
  status: 'scheduled',
  estimated_duration,
});

// A.4.20: 8h de jornada por maquina -> 480 minutos de capacidade.
const maquina = (id: string, technique_id: string) => ({ id, technique_id, is_active: true });

const cenario = {
  jobs: [
    job('j1', 't-A', 240), // 50% de 480
    job('j2', 't-B', 400), // 83%
    job('j3', 't-C', 300), // 62,5%
  ],
  techniques: [tecnica('t-A', 'Alta', 40), tecnica('t-B', 'Padrao', null), tecnica('t-C', 'Baixa', 60)],
  machines: [maquina('m1', 't-A'), maquina('m2', 't-B'), maquina('m3', 't-C')],
  isLoading: false,
  error: null,
  refetch: vi.fn(),
};

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'coordenador-teste' } }) }));
vi.mock('@/features/jobs', () => ({ useSchedulingData: () => cenario }));
vi.mock('@/contexts/NotificationsContext', () => ({ useNotificationsContext: () => ({ add: vi.fn() }) }));
vi.mock('@/features/admin', () => ({
  useBusinessConfig: () => ({
    getConfig: () => ({ start: '07:00', end: '15:00' }),
    isLoading: false,
  }),
}));

describe('useTechniqueCapacityAlerts - limites cadastrados na tecnica (A.4.20)', () => {
  it('usa high_threshold da tecnica como limite de alerta', () => {
    const { result } = renderHook(() => useTechniqueCapacityAlerts());
    const capacidadeAlta = result.current.capacities.find((c) => c.techniqueId === 't-A');
    // 50% de ocupacao com limite de 40% cadastrado: a tecnica de alta exigencia
    // entra em alerta mesmo estando abaixo do 90% que era cravado.
    expect(capacidadeAlta?.warningLimit).toBe(40);
    expect(capacidadeAlta?.status).toBe('warning');
  });

  it('mantem 90% quando a tecnica nao tem limite cadastrado', () => {
    const { result } = renderHook(() => useTechniqueCapacityAlerts());
    const padrao = result.current.capacities.find((c) => c.techniqueId === 't-B');
    expect(padrao?.warningLimit).toBe(90);
    // 83% de ocupacao fica abaixo do limite padrao de 90%.
    expect(padrao?.status).toBe('normal');
  });

  it('sobrecarga usa o limite da tecnica mais a folga de 15 pontos', () => {
    const { result } = renderHook(() => useTechniqueCapacityAlerts());
    const baixa = result.current.capacities.find((c) => c.techniqueId === 't-C');
    expect(baixa?.warningLimit).toBe(60);
    expect(baixa?.criticalLimit).toBe(75);
    // 62,5% passa dos 60% cadastrados e ainda nao chega aos 75% de sobrecarga.
    expect(baixa?.status).toBe('warning');
  });
});
