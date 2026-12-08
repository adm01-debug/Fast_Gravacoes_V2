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

vi.mock('@/integrations/supabase/client', () => ({
  // O catalogo assina `supabase_realtime` (useRealtimeChannel): sem `channel`
  // no mock, abrir o dialogo quebra com "supabase.channel is not a function".
  supabase: {
    from: vi.fn(),
    channel: vi.fn(() => {
      const ch: Record<string, unknown> = {};
      ch.on = vi.fn(() => ch);
      ch.subscribe = vi.fn(() => ch);
      ch.unsubscribe = vi.fn(() => ch);
      return ch;
    }),
    removeChannel: vi.fn(),
  },
}));

import { EditorBasicInfo, EditorFormData } from './EditorBasicInfo';
import { supabase } from '@/integrations/supabase/client';

const from = supabase.from as unknown as ReturnType<typeof vi.fn>;

const formVazio = {
  technique_id: '',
  product_category_id: '',
  material_id: '',
  title: '',
  description: '',
  estimated_time_minutes: '',
  recommended_machine_id: '',
  ink_specifications: '',
  tooling_specifications: '',
  squeegee_passes: '',
  pressure: '',
  speed: '',
  temperature: '',
  squeegee_passes_min: '',
  squeegee_passes_max: '',
  pressure_min: '',
  pressure_max: '',
  speed_min: '',
  speed_max: '',
  temperature_min: '',
  temperature_max: '',
  gap_specifications: '',
  challenges_notes: '',
  failure_scenarios: '',
  quality_requirements: '',
  setup_instructions: '',
  quality_checklist: [],
  consumables: [],
  gold_standard_image_url: '',
  failure_standard_image_url: '',
  version: '1',
} satisfies EditorFormData;

function renderEditor() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <EditorBasicInfo
        formData={formVazio}
        setFormData={vi.fn()}
        techniques={[]}
        categories={[]}
        materials={[]}
        machines={[]}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  papel.mockReturnValue('coordinator');
  from.mockReturnValue({
    select: vi.fn(() => ({
      order: vi
        .fn()
        .mockResolvedValue({ data: [{ id: 'mat-1', name: 'Lona 440g', description: null }], error: null }),
    })),
  });
});

describe('editor da ficha técnica: cadastro do catálogo', () => {
  it('coordenador alcança o cadastro de material a partir do select', async () => {
    renderEditor();

    const botao = screen.getByRole('button', { name: 'Gerenciar materiais' });
    await userEvent.click(botao);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    expect(screen.getByText('Gerenciar materiais')).toBeInTheDocument();
    expect(await screen.findByText('Lona 440g')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /adicionar/i })).toBeInTheDocument();
  });

  it('coordenador alcança o cadastro de categoria de produto', async () => {
    renderEditor();

    await userEvent.click(screen.getByRole('button', { name: 'Gerenciar categorias de produto' }));

    expect(await screen.findByText('Gerenciar categorias de produto')).toBeInTheDocument();
  });

  it('esconde a ação de quem não tem o papel coordinator (admin não herda na policy)', () => {
    papel.mockReturnValue('admin');
    renderEditor();

    expect(screen.queryByRole('button', { name: 'Gerenciar materiais' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Gerenciar categorias de produto' })).toBeNull();
  });
});
