import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Publicar template TPM apagava o snapshot e inseria outro. Entre as duas
 * chamadas, a `tpm-notifications` (index.ts:148) e a `send-tpm-email`
 * (index.ts:120) liam `tpm_notification_templates_published` e nao achavam o
 * template. A G12 ja tinha criado o indice unico para o ON CONFLICT
 * (20261209030000:32-58); a tela e que nao voltou a usar o upsert.
 */

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));

import { TPMNotificationTemplates } from './TPMNotificationTemplates';
import { supabase } from '@/integrations/supabase/client';

const from = supabase.from as unknown as ReturnType<typeof vi.fn>;

const TEMPLATE = {
  id: '11111111-2222-4333-8444-555555555555',
  channel: 'email' as const,
  severity: 'upcoming' as const,
  subject: 'Manutencao proxima',
  template_body: 'Ola {{operador}}',
  status: 'draft' as const,
  last_published_at: null,
};

/** Registra, em ordem, cada operacao feita em cada tabela. */
const chamadas: { tabela: string; op: string; args: unknown[] }[] = [];

const builderDe = (tabela: string) => {
  const registrar = (op: string) =>
    (...args: unknown[]) => {
      chamadas.push({ tabela, op, args });
      return builder;
    };
  const builder: Record<string, unknown> = {
    select: () => Promise.resolve({ data: [TEMPLATE], error: null }),
    update: registrar('update'),
    upsert: (...args: unknown[]) => {
      chamadas.push({ tabela, op: 'upsert', args });
      return Promise.resolve({ error: null });
    },
    insert: (...args: unknown[]) => {
      chamadas.push({ tabela, op: 'insert', args });
      return Promise.resolve({ error: null });
    },
    delete: registrar('delete'),
    eq: () => Promise.resolve({ error: null }),
  };
  return builder;
};

const montar = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TPMNotificationTemplates />
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  chamadas.length = 0;
  from.mockImplementation((tabela: string) => builderDe(tabela));
});

describe('publicacao de template TPM', () => {
  it('grava o snapshot num upsert so, sem apagar antes', async () => {
    const user = userEvent.setup();
    montar();

    const publicar = await screen.findAllByRole('button', { name: /Publicar/ });
    await user.click(publicar[0]);

    await waitFor(() => {
      const noSnapshot = chamadas.filter(
        (c) => c.tabela === 'tpm_notification_templates_published',
      );
      expect(noSnapshot.map((c) => c.op)).toEqual(['upsert']);
    });

    const upsert = chamadas.find((c) => c.op === 'upsert');
    expect(upsert?.args[1]).toEqual({ onConflict: 'template_id' });
    expect(upsert?.args[0]).toMatchObject({
      template_id: TEMPLATE.id,
      channel: 'email',
      severity: 'upcoming',
      subject: TEMPLATE.subject,
      template_body: TEMPLATE.template_body,
    });
  });

  it('marca o template como publicado antes de gravar o snapshot', async () => {
    const user = userEvent.setup();
    montar();

    const publicar = await screen.findAllByRole('button', { name: /Publicar/ });
    await user.click(publicar[0]);

    await waitFor(() => expect(chamadas.some((c) => c.op === 'upsert')).toBe(true));

    const ordem = chamadas.map((c) => `${c.tabela}.${c.op}`);
    expect(ordem.indexOf('tpm_notification_templates.update')).toBeLessThan(
      ordem.indexOf('tpm_notification_templates_published.upsert'),
    );
  });
});
