/**
 * Contrato do webhook-handler: centenas de payloads contra os schemas REAIS.
 *
 * A.22b.106: aqui existia um "handler" local que repetia as regras de
 * webhook-handler/index.ts — a suite passava mesmo se o handler real mudasse.
 * O comportamento do handler (HMAC, status, dados por fonte) e testado no
 * proprio handler, em supabase/functions/webhook-handler/index.test.ts (Deno).
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';

// Schemas REAIS de _shared/contracts.ts — se o contrato mudar, a suite quebra.
import { WebhookPayloadSchema, WebhookResponseSchema } from '../../supabase/functions/_shared/contracts';

type WebhookPayload = z.infer<typeof WebhookPayloadSchema>;

const aceita = (corpo: unknown) => WebhookPayloadSchema.safeParse(corpo).success;

// ── Generators ────────────────────────────────────────────────────────────
function validPayload(overrides: Partial<WebhookPayload> = {}): WebhookPayload {
  return {
    source: 'external_system',
    event: 'JOB_CREATED',
    data: { id: '123', title: 'Test deal' },
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

const SOURCES = ['stripe', 'external_system'] as const;
const EVENTS = [
  'DEAL_ADD', 'DEAL_UPDATE', 'DEAL_DELETE',
  'CONTACT_ADD', 'CONTACT_UPDATE',
  'payment.succeeded', 'payment.failed', 'subscription.created',
  'order.created', 'order.updated', 'inventory.low',
  'machine.alarm', 'machine.stop', 'machine.start',
  'job.created', 'job.completed', 'job.delayed',
];

// ── Happy path: all valid source×event combinations ──────────────────────
describe('Webhook — valid combinations (happy path)', () => {
  const cases: [string, string][] = [];
  for (const source of SOURCES) {
    for (const event of EVENTS) {
      cases.push([source, event]);
    }
  }

  it.each(cases)('source=%s event=%s é aceito', (source, event) => {
    const payload = validPayload({ source: source as WebhookPayload['source'], event });
    expect(WebhookPayloadSchema.parse(payload)).toEqual(payload);
  });
});

// ── Payload data variations ───────────────────────────────────────────────
describe('Webhook — data field variations', () => {
  const dataVariants = [
    ['empty object', {}],
    ['nested object', { a: { b: { c: 1 } } }],
    ['array in data', { items: [1, 2, 3] }],
    ['null values', { key: null }],
    ['unicode strings', { name: 'Ação de Gravação — Tëst' }],
    ['large number', { value: Number.MAX_SAFE_INTEGER }],
    ['boolean flags', { active: true, deleted: false }],
    ['ISO timestamp in data', { created_at: '2026-01-01T00:00:00Z' }],
    ['100 keys', Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`k${i}`, i]))],
  ] as const;

  it.each(dataVariants)('data=%s é aceito', (_, data) => {
    expect(aceita(validPayload({ data: data as Record<string, unknown> }))).toBe(true);
  });
});

// ── Timestamp variations ──────────────────────────────────────────────────
describe('Webhook — timestamp field', () => {
  it('timestamp ausente é aceito', () => {
    const { timestamp: _ts, ...payload } = validPayload();
    expect(aceita(payload)).toBe(true);
  });

  it('timestamp ISO válido é aceito', () => {
    expect(aceita(validPayload({ timestamp: '2026-05-20T00:00:00.000Z' }))).toBe(true);
  });

  it('timestamp em formato inválido é recusado', () => {
    expect(aceita({ ...validPayload(), timestamp: 'not-a-date' })).toBe(false);
  });

  it('timestamp numérico (unix) é recusado', () => {
    expect(aceita({ ...validPayload(), timestamp: 1716163200 })).toBe(false);
  });
});

// ── Missing required fields ───────────────────────────────────────────────
describe('Webhook — missing required fields', () => {
  it('missing source é recusado', () => {
    const { source: _s, ...rest } = validPayload();
    expect(aceita(rest)).toBe(false);
  });

  it('missing event é recusado', () => {
    const { event: _e, ...rest } = validPayload();
    expect(aceita(rest)).toBe(false);
  });

  it('missing data é recusado', () => {
    const { data: _d, ...rest } = validPayload();
    expect(aceita(rest)).toBe(false);
  });

  it('completely empty body é recusado', () => {
    expect(aceita({})).toBe(false);
  });

  it('only source present é recusado', () => {
    expect(aceita({ source: 'stripe' })).toBe(false);
  });
});

// ── Invalid field types ───────────────────────────────────────────────────
describe('Webhook — invalid field types', () => {
  const typeCases: [string, Record<string, unknown>][] = [
    ['source is number', { source: 42, event: 'X', data: {} }],
    ['source is null', { source: null, event: 'X', data: {} }],
    ['event is number', { source: 'stripe', event: 99, data: {} }],
    ['event is null', { source: 'stripe', event: null, data: {} }],
    ['data is string', { source: 'stripe', event: 'X', data: 'oops' }],
    ['data is number', { source: 'stripe', event: 'X', data: 42 }],
    ['data is array', { source: 'stripe', event: 'X', data: [] }],
    ['data is boolean', { source: 'stripe', event: 'X', data: true }],
  ];

  it.each(typeCases)('%s é recusado', (_, payload) => {
    expect(aceita(payload)).toBe(false);
  });
});

// ── Unknown/invalid source values ─────────────────────────────────────────
describe('Webhook — invalid source enum', () => {
  const invalidSources = [
    'slack', 'github', 'STRIPE', 'Stripe', '', ' ', 'unknown',
    'sql_injection\' OR 1=1', '<script>', '../../etc/passwd',
  ];

  it.each(invalidSources)('source="%s" é recusado', (source) => {
    expect(aceita({ source, event: 'TEST', data: {} })).toBe(false);
  });
});

// ── Non-JSON / primitive body ─────────────────────────────────────────────
describe('Webhook — non-object bodies', () => {
  it('null body é recusado', () => {
    expect(aceita(null)).toBe(false);
  });

  it('string body é recusado', () => {
    expect(aceita('{"source":"stripe"}' as unknown)).toBe(false);
  });

  it('number body é recusado', () => {
    expect(aceita(42 as unknown)).toBe(false);
  });

  it('array body é recusado', () => {
    expect(aceita([] as unknown)).toBe(false);
  });

  it('boolean body é recusado', () => {
    expect(aceita(true as unknown)).toBe(false);
  });
});

// ── Response shape contract ───────────────────────────────────────────────
describe('Webhook — response shape', () => {
  const resposta = { processed: true, source: 'external_system', event: 'JOB_CREATED', timestamp: new Date().toISOString() };

  it('resposta completa passa no schema de resposta', () => {
    expect(WebhookResponseSchema.safeParse(resposta).success).toBe(true);
  });

  it.each(['processed', 'timestamp'] as const)('resposta sem %s é recusada', (campo) => {
    expect(WebhookResponseSchema.safeParse({ ...resposta, [campo]: undefined }).success).toBe(false);
  });
});

// ── High-volume: 500 random valid payloads ────────────────────────────────
describe('Webhook — high-volume valid load (500 payloads)', () => {
  function randomFrom<T>(arr: readonly T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  const payloads: WebhookPayload[] = Array.from({ length: 500 }, (_, i) => ({
    source: randomFrom(SOURCES),
    event: randomFrom(EVENTS),
    data: { seq: i, label: `item-${i}`, flag: i % 2 === 0 },
    timestamp: new Date(Date.now() + i * 1000).toISOString(),
  }));

  it('os 500 payloads são aceitos', () => {
    expect(payloads.filter((p) => !aceita(p))).toHaveLength(0);
  });
});
