import { describe, it, expect, vi, beforeEach } from 'vitest';
import { jobsService } from '@/features/jobs/services/jobsService';

// ── Mock Supabase client ───────────────────────────────────

const mockSelect = vi.fn();
const mockEq = vi.fn();
const mockOrder = vi.fn();
const mockSingle = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockOr = vi.fn();
const mockGte = vi.fn();
const mockLte = vi.fn();
const mockMaybeSingle = vi.fn();

// Build a chainable mock that mirrors the real Supabase PostgREST builder:
// every method returns the builder itself, and the builder is thenable so that
// `await builder` (or `await builder.select().eq().single()`) calls terminal() once.
function makeChain(terminal: () => Promise<unknown>) {
  const chain: Record<string, unknown> = {};
  const builderMethods = [
    'select', 'insert', 'update', 'delete',
    'or', 'gte', 'lte', 'limit', 'range', 'eq', 'in', 'order', 'single', 'maybeSingle',
  ];
  builderMethods.forEach(m => { chain[m] = vi.fn(() => chain); });
  // Thenable: awaiting any part of the chain executes terminal()
  chain.then = (
    onFulfilled?: (v: unknown) => unknown,
    onRejected?: (r: unknown) => unknown,
  ) => terminal().then(onFulfilled, onRejected);
  return chain;
}

const mockGetUser = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
    auth: {
      getUser: () => mockGetUser(),
    },
  },
}));

vi.mock('@/lib/logger', () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    critical: vi.fn(),
  },
}));

// ── helpers ────────────────────────────────────────────────

import { supabase } from '@/integrations/supabase/client';

const mockFrom = supabase.from as ReturnType<typeof vi.fn>;

function setupSuccess(data: unknown) {
  const chain = makeChain(async () => ({ data, error: null }));
  mockFrom.mockReturnValue(chain);
  return chain;
}

function setupError(message: string) {
  const chain = makeChain(async () => ({ data: null, error: new Error(message) }));
  mockFrom.mockReturnValue(chain);
  return chain;
}

// ── getAll ─────────────────────────────────────────────────

describe('jobsService.getAll', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns an array of jobs on success', async () => {
    const jobs = [
      { id: 'job-1', status: 'pending', priority: 'high', client: 'ACME' },
      { id: 'job-2', status: 'production', priority: 'low', client: 'XYZ' },
    ];
    setupSuccess(jobs);
    const result = await jobsService.getAll();
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(2);
  });

  it('preserves cancel_reason of a cancelled job for the details panel', async () => {
    setupSuccess([
      {
        id: '3f1c1a52-6f36-4b4a-9c3f-6d0f0f6a1b11',
        order_number: 'OS-900',
        client: 'ACME',
        product: 'Adesivo vinil',
        quantity: 10,
        technique_id: '9b3c6f4e-1c2a-4d3f-8f5e-0a1b2c3d4e5f',
        status: 'cancelled',
        cancel_reason: 'Cliente desistiu',
      },
    ]);
    const [job] = await jobsService.getAll();
    expect(job.cancel_reason).toBe('Cliente desistiu');
  });

  it('throws when Supabase returns an error', async () => {
    setupError('database connection failed');
    await expect(jobsService.getAll()).rejects.toThrow();
  });

  it('returns empty array when data is null', async () => {
    const chain = makeChain(async () => ({ data: null, error: null }));
    mockFrom.mockReturnValue(chain);
    const result = await jobsService.getAll();
    expect(result).toEqual([]);
  });
});

// ── getById ────────────────────────────────────────────────

describe('jobsService.getById', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns a single job on success', async () => {
    const job = { id: 'job-1', status: 'pending', priority: 'high', client: 'ACME' };
    const chain = makeChain(async () => ({ data: job, error: null }));
    mockFrom.mockReturnValue(chain);
    const result = await jobsService.getById('job-1');
    expect(result).toMatchObject({ id: 'job-1' });
  });

  it('throws when job not found', async () => {
    const chain = makeChain(async () => ({ data: null, error: new Error('not found') }));
    mockFrom.mockReturnValue(chain);
    await expect(jobsService.getById('missing-id')).rejects.toThrow();
  });
});

// ── create ─────────────────────────────────────────────────

describe('jobsService.create', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns the created job', async () => {
    const newJob = { id: 'new-job', status: 'pending', priority: 'normal', client: 'Test' };
    const chain = makeChain(async () => ({ data: newJob, error: null }));
    mockFrom.mockReturnValue(chain);

    const result = await jobsService.create({
      order_number: 'ORD-001',
      client: 'Test',
      product: 'Widget',
      quantity: 10,
    } as Parameters<typeof jobsService.create>[0]);

    expect(result).toMatchObject({ id: 'new-job' });
  });

  it('throws on creation error', async () => {
    const chain = makeChain(async () => ({ data: null, error: new Error('insert failed') }));
    mockFrom.mockReturnValue(chain);
    await expect(jobsService.create({} as Parameters<typeof jobsService.create>[0])).rejects.toThrow();
  });
});

// ── update ─────────────────────────────────────────────────

describe('jobsService.update', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns the updated job', async () => {
    const updated = { id: 'job-1', status: 'production' };
    const chain = makeChain(async () => ({ data: updated, error: null }));
    mockFrom.mockReturnValue(chain);
    const result = await jobsService.update('job-1', { status: 'production' });
    expect(result).toMatchObject({ id: 'job-1' });
  });

  it('throws on update error', async () => {
    const chain = makeChain(async () => ({ data: null, error: new Error('update failed') }));
    mockFrom.mockReturnValue(chain);
    await expect(jobsService.update('job-1', {})).rejects.toThrow();
  });
});

// ── updateStatus ───────────────────────────────────────────

describe('jobsService.updateStatus', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('sets actual_start_time when transitioning to production', async () => {
    // updateStatus fetches the job's current status before validating the
    // transition (jobStateMachine), then issues a separate update call — mock
    // the two `.from('jobs')` calls distinctly so the transition is legal
    // ('ready' -> 'production'), rather than a same-status self-transition.
    const currentChain = makeChain(async () => ({ data: { status: 'ready' }, error: null }));
    const updated = { id: 'job-1', status: 'production', actual_start_time: new Date().toISOString() };
    const updateChain = makeChain(async () => ({ data: updated, error: null }));
    // updateStatus le a situacao pelo from() e depois escreve por ele mesmo
    // (jobsService.update); depois disso o from() volta ao mock do beforeEach.
    mockFrom.mockReturnValueOnce(currentChain).mockReturnValueOnce(updateChain).mockReturnValue(updateChain);
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const result = await jobsService.updateStatus('job-1', 'production');
    expect(result).toMatchObject({ status: 'production' });
  });

  it('sets actual_end_time when transitioning to finished', async () => {
    const currentChain = makeChain(async () => ({ data: { status: 'production' }, error: null }));
    const updated = { id: 'job-1', status: 'finished', actual_end_time: new Date().toISOString() };
    const updateChain = makeChain(async () => ({ data: updated, error: null }));
    // updateStatus le a situacao pelo from() e depois escreve por ele mesmo
    // (jobsService.update); depois disso o from() volta ao mock do beforeEach.
    mockFrom.mockReturnValueOnce(currentChain).mockReturnValueOnce(updateChain).mockReturnValue(updateChain);
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const result = await jobsService.updateStatus('job-1', 'finished');
    expect(result).toMatchObject({ status: 'finished' });
  });

  it('sends cancel_reason when cancelling with a reason', async () => {
    const currentChain = makeChain(async () => ({ data: { status: 'queue' }, error: null }));
    const updated = { id: 'job-1', status: 'cancelled', cancel_reason: 'Cliente desistiu' };
    const updateChain = makeChain(async () => ({ data: updated, error: null }));
    // updateStatus le a situacao pelo from() e depois escreve por ele mesmo
    // (jobsService.update); depois disso o from() volta ao mock do beforeEach.
    mockFrom.mockReturnValueOnce(currentChain).mockReturnValueOnce(updateChain).mockReturnValue(updateChain);
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const result = await jobsService.updateStatus('job-1', 'cancelled', '  Cliente desistiu  ');

    expect(updateChain.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'cancelled', cancel_reason: 'Cliente desistiu' }),
    );
    expect(result).toMatchObject({ status: 'cancelled' });
  });

  it('refuses to cancel without a reason', async () => {
    const currentChain = makeChain(async () => ({ data: { status: 'queue' }, error: null }));
      mockFrom.mockReturnValueOnce(currentChain);
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    await expect(jobsService.updateStatus('job-1', 'cancelled', '   ')).rejects.toThrow(
      'Informe o motivo do cancelamento.',
    );
  });

  it('refuses a cancel_reason longer than the 2000-character limit', async () => {
    const currentChain = makeChain(async () => ({ data: { status: 'queue' }, error: null }));
    mockFrom.mockReturnValueOnce(currentChain);
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    await expect(jobsService.updateStatus('job-1', 'cancelled', 'x'.repeat(2001))).rejects.toThrow(
      'O motivo do cancelamento deve ter no máximo 2000 caracteres.',
    );
  });
});

// ── delete ─────────────────────────────────────────────────

describe('jobsService.delete', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  // A exclusao virou uma operacao unica: le os alvos e apaga em um DELETE so,
  // que devolve as linhas efetivamente removidas.
  it('resolves without error on success', async () => {
    const responses = [
      { data: [{ id: 'job-1', status: 'queue', produced_quantity: 0, lost_pieces: 0 }], error: null },
      // leituras de vinculo (production_losses, shipments): etapa 037
      { data: [], error: null },
      { data: [], error: null },
      { data: [{ id: 'job-1' }], error: null },
    ];
    let call = 0;
    const chain = makeChain(async () => responses[call++] ?? { data: null, error: null });
    mockFrom.mockReturnValue(chain);
    await expect(jobsService.delete('job-1')).resolves.toBeUndefined();
  });

  it('throws when the row was not deleted', async () => {
    const responses = [
      { data: [{ id: 'job-1', status: 'queue', produced_quantity: 0, lost_pieces: 0 }], error: null },
      { data: [], error: null },
      { data: [], error: null },
      { data: [], error: null },
    ];
    let call = 0;
    const chain = makeChain(async () => responses[call++] ?? { data: null, error: null });
    mockFrom.mockReturnValue(chain);
    await expect(jobsService.delete('job-1')).rejects.toThrow(/nao pode ser excluida/);
  });

  it('refuses a job with production loss before hitting the RESTRICT foreign key', async () => {
    const responses = [
      { data: [{ id: 'job-1', status: 'queue', produced_quantity: 0, lost_pieces: 0 }], error: null },
      { data: [{ job_id: 'job-1' }], error: null },
      { data: [], error: null },
    ];
    let call = 0;
    const chain = makeChain(async () => responses[call++] ?? { data: null, error: null });
    mockFrom.mockReturnValue(chain);
    await expect(jobsService.delete('job-1')).rejects.toThrow(/perda de producao/);
  });
  it('throws on delete error', async () => {
    const responses = [
      { data: [{ id: 'job-1', status: 'queue', produced_quantity: 0, lost_pieces: 0 }], error: null },
      { data: [], error: null },
      { data: [], error: null },
      { data: null, error: new Error('delete failed') },
    ];
    let call = 0;
    const chain = makeChain(async () => responses[call++] ?? { data: null, error: null });
    mockFrom.mockReturnValue(chain);
    await expect(jobsService.delete('job-1')).rejects.toThrow();
  });
});

// ── getByDateRange ─────────────────────────────────────────

describe('jobsService.getByDateRange', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns array of jobs in range', async () => {
    const jobs = [{ id: 'j1', scheduled_date: '2026-05-01' }];
    const chain = makeChain(async () => ({ data: jobs, error: null }));
    mockFrom.mockReturnValue(chain);

    const result = await jobsService.getByDateRange('2026-05-01', '2026-05-31');
    expect(Array.isArray(result)).toBe(true);
  });

  it('throws on query error', async () => {
    const chain = makeChain(async () => ({ data: null, error: new Error('query failed') }));
    mockFrom.mockReturnValue(chain);
    await expect(jobsService.getByDateRange('2026-01-01', '2026-12-31')).rejects.toThrow();
  });
});
