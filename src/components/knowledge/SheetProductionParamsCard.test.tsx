import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const papel = vi.fn(() => 'coordinator' as string | null);

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: papel() }) }));
vi.mock('@/features/jobs', () => ({
  useTechniques: () => ({ data: [{ id: 'fiber-laser', name: 'Laser fibra' }] }),
}));
vi.mock('@/features/production', () => ({ useMachines: () => ({ data: [] }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), auth: { getUser: vi.fn() } },
}));
// Select do Radix nao abre no jsdom: vira <select> nativo com o aria-label do gatilho.
vi.mock('@/components/ui/select', async () => {
  const R = await import('react');
  type Kids = { children?: React.ReactNode };
  const Select = ({ value, onValueChange, children }: Kids & { value?: string; onValueChange?: (v: string) => void }) => {
    let label: string | undefined;
    R.Children.forEach(children, (c) => {
      if (R.isValidElement(c)) {
        const l = (c.props as { 'aria-label'?: string })['aria-label'];
        if (l) label = l;
      }
    });
    return (
      <select aria-label={label} value={value} onChange={(e) => onValueChange?.(e.target.value)}>
        {children}
      </select>
    );
  };
  return {
    Select,
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: Kids) => <>{children}</>,
    SelectItem: ({ value, children }: Kids & { value: string }) => <option value={value}>{children}</option>,
  };
});

import { SheetProductionParamsCard } from './SheetProductionParamsCard';
import type { TechnicalSheetWithParams } from '@/hooks/technical-sheets/productionParams';
import { supabase } from '@/integrations/supabase/client';

const from = supabase.from as unknown as ReturnType<typeof vi.fn>;
const getUser = supabase.auth.getUser as unknown as ReturnType<typeof vi.fn>;

const SHEET_ID = '5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f';
const INK_ID = '3f1c9a0e-8b2d-4c7e-9a1f-2b3c4d5e6f70';

const ficha = {
  id: SHEET_ID,
  technique_id: 'silk-vinyl-flat',
  title: 'Caneta — silk',
  status: 'published',
  version: 1,
  is_active: true,
} as unknown as TechnicalSheetWithParams;

let tintas: Array<Record<string, unknown>> = [];

function mockBanco() {
  const update = vi.fn(() => ({
    eq: () => ({ select: () => ({ maybeSingle: () => Promise.resolve({ data: { id: SHEET_ID }, error: null }) }) }),
  }));
  const insert = vi.fn(() => ({
    select: () => ({ maybeSingle: () => Promise.resolve({ data: { id: INK_ID }, error: null }) }),
  }));
  from.mockImplementation((table: string) => ({
    select: () => ({ order: () => Promise.resolve({ data: table === 'production_inks' ? tintas : [], error: null }) }),
    update,
    insert,
  }));
  return { update, insert };
}

function renderCard(sheet = ficha) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SheetProductionParamsCard sheet={sheet} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  from.mockReset();
  papel.mockReturnValue('coordinator');
  getUser.mockResolvedValue({ data: { user: { id: 'u-1' } } });
  tintas = [{ id: INK_ID, ink_type: 'plastisol', brand: 'Gênesis', name: 'Branco', notes: null, is_active: true }];
});

describe('SheetProductionParamsCard (RB-081)', () => {
  it('coordenador edita e grava os parametros na propria ficha', async () => {
    const { update } = mockBanco();
    const user = userEvent.setup();
    renderCard();

    expect(screen.getByText('Nenhum parâmetro estruturado preenchido nesta ficha.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Editar parâmetros' }));

    await screen.findByRole('option', { name: 'Plastisol · Gênesis · Branco' });
    await user.selectOptions(screen.getByLabelText('Tinta (biblioteca)'), INK_ID);
    await user.type(screen.getByLabelText('Tela — tamanho (cm)'), '20x30');
    await user.type(screen.getByLabelText('Tela — fios'), '55');
    await user.selectOptions(screen.getByLabelText('Rodo — tipo'), 'aluminio');
    await user.type(screen.getByLabelText('Rodo — dureza (Shore A)'), '70');
    await user.type(screen.getByLabelText('Demãos'), '2');
    await user.type(screen.getByLabelText('Flash cure — temperatura (°C)'), '50');
    await user.click(screen.getByRole('button', { name: 'Salvar parâmetros' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        ink_id: INK_ID,
        screen_size: '20x30',
        screen_mesh_count: 55,
        squeegee_type: 'aluminio',
        squeegee_shore: 70,
        coats: 2,
        flash_cure_temperature_c: 50,
        uv_conveyor_temperature_c: null,
        updated_by: 'u-1',
      }),
    );
  });

  it('valor fora da faixa nao vai para o banco e aparece o motivo', async () => {
    const { update } = mockBanco();
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('button', { name: 'Editar parâmetros' }));
    await user.type(screen.getByLabelText('Rodo — dureza (Shore A)'), '30');
    await user.click(screen.getByRole('button', { name: 'Salvar parâmetros' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('squeegee_shore: Mínimo 40');
    expect(update).not.toHaveBeenCalled();
  });

  it('quem nao e coordenador so le', () => {
    mockBanco();
    papel.mockReturnValue('operator');
    renderCard();
    expect(screen.queryByRole('button', { name: 'Editar parâmetros' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Biblioteca/ })).not.toBeInTheDocument();
  });

  it('biblioteca: cadastra tinta com um dos 9 tipos e desativa sem apagar', async () => {
    const { insert, update } = mockBanco();
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole('button', { name: /Biblioteca/ }));
    expect(await screen.findByText('Plastisol · Gênesis · Branco')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Desativar Branco' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith({ is_active: false }));

    await user.click(screen.getByRole('button', { name: /Nova tinta/ }));
    await user.selectOptions(screen.getByLabelText('Tipo de tinta'), 'uv');
    await user.type(screen.getByLabelText('Marca'), 'Saturno');
    await user.type(screen.getByLabelText('Linha / cor'), 'Preto');
    await user.click(screen.getByRole('button', { name: 'Salvar tinta' }));

    await waitFor(() =>
      expect(insert).toHaveBeenCalledWith({ ink_type: 'uv', brand: 'Saturno', name: 'Preto', notes: null }),
    );
  });
});
