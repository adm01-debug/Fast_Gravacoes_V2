import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useTPMAlertMutations } from './useTPMAlertMutations';

const invoke = vi.fn();
const insert = vi.fn();
const alertsLimit = vi.fn();
const schedulesLimit = vi.fn();
const toastInfo = vi.fn();
const toastWarning = vi.fn();
const toastSuccess = vi.fn();
const warn = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table === 'maintenance_schedules') {
        return { select: () => ({ eq: () => ({ order: () => ({ limit: schedulesLimit }) }) }) };
      }
      return {
        select: () => ({ eq: () => ({ limit: alertsLimit }) }),
        insert: (payload: unknown) => insert(payload),
        update: () => ({ eq: () => ({ eq: () => ({ error: null }) }) }),
      };
    },
    functions: { invoke: (...a: unknown[]) => invoke(...a) },
  },
}));

vi.mock('sonner', () => ({
  toast: {
    info: (...a: unknown[]) => toastInfo(...a),
    warning: (...a: unknown[]) => toastWarning(...a),
    success: (...a: unknown[]) => toastSuccess(...a),
  },
}));

vi.mock('@/lib/logger', () => ({
  logger: { warn: (...a: unknown[]) => warn(...a), error: vi.fn(), info: vi.fn() },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));

vi.mock('@tanstack/react-query', () => ({
  useMutation: (options: Record<string, unknown>) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

type PrevisaoStatus = 'ok' | 'parcial' | 'indisponivel';

type AlertMutations = {
  checkAndGenerateAlerts: {
    mutationFn: () => Promise<{ gravados: number; previsaoStatus: PrevisaoStatus }>;
    onSuccess: (r: { gravados: number; previsaoStatus: PrevisaoStatus }) => void;
  };
};

function comAgendamentos(schedules: unknown[] = []) {
  schedulesLimit.mockResolvedValue({ data: schedules, error: null });
}

// `machine_id` é uuid no banco, e o corpo é conferido antes de ir para a edge.
const MAQUINA = '11111111-1111-4111-8111-111111111111';

// Em dia: nao gera alerta por prazo, mas a maquina entra na analise por IA.
const emDia = [
  {
    id: 'sched-2',
    machine_id: MAQUINA,
    name: 'Inspeção mensal',
    is_active: true,
    next_due_at: '2099-01-01T00:00:00Z',
  },
];

const atrasado = [
  {
    id: 'sched-1',
    machine_id: MAQUINA,
    name: 'Lubrificação semanal',
    is_active: true,
    next_due_at: '2020-01-01T00:00:00Z',
  },
];

describe('useTPMAlertMutations — diagnóstico preditivo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    alertsLimit.mockResolvedValue({ data: [], error: null });
    schedulesLimit.mockResolvedValue({ data: [], error: null });
    insert.mockResolvedValue({ error: null });
  });

  it('marca a análise por IA como não avaliada quando a edge function devolve erro', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'LOVABLE_API_KEY not configured' } });
    comAgendamentos(emDia);
    const hook = useTPMAlertMutations({ schedules: [], alerts: [] } as unknown as Parameters<typeof useTPMAlertMutations>[0]) as unknown as AlertMutations;

    const result = await hook.checkAndGenerateAlerts.mutationFn();

    expect(result).toEqual({ gravados: 0, previsaoStatus: 'indisponivel' });
    expect(warn).toHaveBeenCalledWith(
      'ml-predictions nao respondeu (TPM)',
      { message: 'LOVABLE_API_KEY not configured' },
      'useTPMAlertMutations',
    );
  });

  it('não diz "nenhum novo risco detectado" quando a IA não respondeu', async () => {
    comAgendamentos();
    const hook = useTPMAlertMutations({ schedules: [], alerts: [] } as unknown as Parameters<typeof useTPMAlertMutations>[0]) as unknown as AlertMutations;

    hook.checkAndGenerateAlerts.onSuccess({ gravados: 0, previsaoStatus: 'indisponivel' });

    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastWarning).toHaveBeenCalledTimes(1);
    expect(toastWarning.mock.calls[0][0]).toContain('as máquinas não foram avaliadas');
  });

  it('avisa que a IA ficou de fora mesmo quando alertas por prazo foram gerados', async () => {
    comAgendamentos();
    const hook = useTPMAlertMutations({ schedules: [], alerts: [] } as unknown as Parameters<typeof useTPMAlertMutations>[0]) as unknown as AlertMutations;

    hook.checkAndGenerateAlerts.onSuccess({ gravados: 3, previsaoStatus: 'indisponivel' });

    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastWarning).toHaveBeenCalledTimes(1);
    expect(toastWarning.mock.calls[0][0]).toContain('análise preditiva por IA não respondeu');
  });

  it('mantém a mensagem de sucesso quando a IA respondeu', async () => {
    invoke.mockResolvedValue({ data: { predictions: [] }, error: null });
    comAgendamentos(emDia);
    const hook = useTPMAlertMutations({ schedules: [], alerts: [] } as unknown as Parameters<typeof useTPMAlertMutations>[0]) as unknown as AlertMutations;

    const result = await hook.checkAndGenerateAlerts.mutationFn();
    hook.checkAndGenerateAlerts.onSuccess(result);

    expect(result.previsaoStatus).toBe('ok');
    expect(toastSuccess).toHaveBeenCalledWith('Diagnóstico concluído: Nenhum novo risco detectado.');
    expect(warn).not.toHaveBeenCalled();
  });

  it('trata resposta sem predições como análise não avaliada', async () => {
    invoke.mockResolvedValue({ data: {}, error: null });
    comAgendamentos(emDia);
    const hook = useTPMAlertMutations({ schedules: [], alerts: [] } as unknown as Parameters<typeof useTPMAlertMutations>[0]) as unknown as AlertMutations;

    const result = await hook.checkAndGenerateAlerts.mutationFn();

    expect(result.previsaoStatus).toBe('indisponivel');
    expect(warn).toHaveBeenCalledWith('ml-predictions respondeu sem predicoes (TPM)', {}, 'useTPMAlertMutations');
  });

  it('não chama a edge function com id de máquina fora do contrato', async () => {
    comAgendamentos([{ ...emDia[0], machine_id: 'maq-1' }]);
    const hook = useTPMAlertMutations({ schedules: [], alerts: [] } as unknown as Parameters<typeof useTPMAlertMutations>[0]) as unknown as AlertMutations;

    const result = await hook.checkAndGenerateAlerts.mutationFn();

    expect(invoke).not.toHaveBeenCalled();
    expect(result.previsaoStatus).toBe('indisponivel');
    expect(warn.mock.calls[0][0]).toContain('ml-predictions nao chamada (TPM)');
  });

  it('conta os alertas por prazo criados mesmo com a IA fora', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'boom' } });
    comAgendamentos(atrasado);
    const hook = useTPMAlertMutations({ schedules: [], alerts: [] } as unknown as Parameters<typeof useTPMAlertMutations>[0]) as unknown as AlertMutations;

    const result = await hook.checkAndGenerateAlerts.mutationFn();

    expect(insert).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ gravados: 1, previsaoStatus: 'indisponivel' });
  });
});
