import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ShippingProviderModal } from './ShippingProviderModal';
import { editShipmentSchema, shippingProviderSchema, VALOR_MAXIMO } from './logistics.schema';

const mutate = vi.hoisted(() => vi.fn());

vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: 'manager' }) }));
vi.mock('@/features/inventory', () => ({ useLogistics: () => ({ saveProvider: { mutate, isPending: false } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: vi.fn().mockResolvedValue({ data: [], error: null }) },
}));

const montar = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ShippingProviderModal open onOpenChange={vi.fn()} />
    </QueryClientProvider>,
  );

const envio = {
  provider_id: '',
  tracking_code: '',
  destination: '',
  status: 'pending',
  estimated_delivery: '',
  freight_cost: '0',
  insurance_cost: '',
  tax_cost: '0',
};

describe('formulários de logística', () => {
  // O jsdom não tem ResizeObserver, que o Switch do Radix usa.
  beforeAll(() => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });
  beforeEach(() => mutate.mockClear());

  it('grava a transportadora com o mesmo corpo de antes', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Rodonaves' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(mutate.mock.calls[0]?.[0]).toEqual({
        id: undefined,
        name: 'Rodonaves',
        contact_info: '',
        is_active: true,
        id_origem: null,
      }),
    );
  });

  it('não grava nome acima do limite e mostra o motivo', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'x'.repeat(121) } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('no máximo 120');
    expect(mutate).not.toHaveBeenCalled();
  });

  it('recusa custo negativo ou acima do que a coluna aceita', () => {
    expect(editShipmentSchema.safeParse(envio).success).toBe(true);
    expect(editShipmentSchema.safeParse({ ...envio, freight_cost: '-1' }).success).toBe(false);
    expect(editShipmentSchema.safeParse({ ...envio, tax_cost: String(VALOR_MAXIMO + 1) }).success).toBe(false);
    expect(editShipmentSchema.safeParse({ ...envio, tracking_code: 'x'.repeat(101) }).success).toBe(false);
    expect(shippingProviderSchema.safeParse({ name: '  ', contact_info: '', is_active: true, id_origem: '' }).success).toBe(false);
  });
});
