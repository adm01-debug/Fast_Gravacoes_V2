import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const papel = vi.fn(() => 'coordinator' as string | null);

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: papel() }) }));
vi.mock('@/hooks/useTechnicalSheets', () => ({
  useTechnicalSheets: () => ({ sheets: fichasAtivas, isLoadingSheets: false }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), auth: { getUser: vi.fn() } },
}));

import { JobTechnicalSheetLink } from './JobTechnicalSheetLink';
import { useLinkJobTechnicalSheet, SEM_PERMISSAO_OS } from '@/hooks/technical-sheets/useJobTechnicalSheet';
import { supabase } from '@/integrations/supabase/client';
import { renderHook } from '@testing-library/react';

const from = supabase.from as unknown as ReturnType<typeof vi.fn>;

const JOB_ID = '0b1c2d3e-4f50-4a6b-8c7d-8e9f0a1b2c3d';
const SHEET_ID = '5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f';
const INK_ID = '3f1c9a0e-8b2d-4c7e-9a1f-2b3c4d5e6f70';

let fichasAtivas: Array<Record<string, unknown>> = [];

const fichaLigada = {
  id: SHEET_ID,
  technique_id: 'silk-vinyl-flat',
  title: 'Caneta plástica — silk plano',
  version: 4,
  status: 'published',
  is_active: true,
  gifts_product_id: 'GI-123',
  ink_id: INK_ID,
  screen_size: '20x30',
  screen_mesh_count: 55,
  squeegee_type: 'aluminio',
  squeegee_shore: 70,
  squeegee_edge: 'reto',
  coats: 2,
  flash_cure_temperature_c: 50,
};

/** Banco falso por tabela: jobs -> id da ficha; technical_sheets -> ficha; production_inks -> lista. */
function mockBanco(opts: { technicalSheetId: string | null; update?: { data: unknown; error: unknown } }) {
  from.mockImplementation((table: string) => {
    if (table === 'jobs') {
      return {
        select: () => ({
          eq: () => ({ maybeSingle: () => Promise.resolve({ data: { technical_sheet_id: opts.technicalSheetId }, error: null }) }),
        }),
        update: vi.fn(() => ({
          eq: () => ({ select: () => ({ maybeSingle: () => Promise.resolve(opts.update ?? { data: null, error: null }) }) }),
        })),
      };
    }
    if (table === 'technical_sheets') {
      return {
        select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: fichaLigada, error: null }) }) }),
      };
    }
    if (table === 'production_inks') {
      return {
        select: () => ({
          order: () =>
            Promise.resolve({
              data: [{ id: INK_ID, ink_type: 'plastisol', brand: 'Gênesis', name: 'Branco', notes: null, is_active: true }],
              error: null,
            }),
        }),
      };
    }
    throw new Error(`tabela inesperada ${table}`);
  });
}

function cliente() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
}

function renderLink() {
  const client = cliente();
  return render(
    <QueryClientProvider client={client}>
      <JobTechnicalSheetLink jobId={JOB_ID} techniqueId="silk-vinyl-flat" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  from.mockReset();
  papel.mockReturnValue('coordinator');
  fichasAtivas = [fichaLigada];
});

describe('JobTechnicalSheetLink — a OS abre a ficha com os parametros (RB-081)', () => {
  it('mostra a ficha ligada com tinta da biblioteca, tela, rodo, demaos e flash cure', async () => {
    mockBanco({ technicalSheetId: SHEET_ID });
    renderLink();

    expect(await screen.findByText('Caneta plástica — silk plano')).toBeInTheDocument();
    expect(screen.getByText('v4')).toBeInTheDocument();
    expect(await screen.findByText('Plastisol · Gênesis · Branco')).toBeInTheDocument();
    expect(screen.getByText('20x30 cm')).toBeInTheDocument();
    expect(screen.getByText('55 fios')).toBeInTheDocument();
    expect(screen.getByText('Alumínio')).toBeInTheDocument();
    expect(screen.getByText('70 Shore A')).toBeInTheDocument();
    expect(screen.getByText('Demãos')).toBeInTheDocument();
    expect(screen.getByText('50 °C')).toBeInTheDocument();
    expect(screen.getByText('GI-123')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Trocar ficha/ })).toBeInTheDocument();
  });

  it('sem ficha ligada diz isso; operador nao ve o controle de ligar', async () => {
    papel.mockReturnValue('operator');
    mockBanco({ technicalSheetId: null });
    renderLink();

    expect(await screen.findByText('Nenhuma ficha técnica ligada a esta OS.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ligar ficha/ })).not.toBeInTheDocument();
  });
});

describe('useLinkJobTechnicalSheet', () => {
  function hook() {
    const client = cliente();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook(() => useLinkJobTechnicalSheet(), { wrapper });
  }

  it('UPDATE barrado pela RLS (204 sem linha) nao finge sucesso', async () => {
    mockBanco({ technicalSheetId: null, update: { data: null, error: null } });
    const { result } = hook();
    await expect(result.current.mutateAsync({ jobId: JOB_ID, sheetId: SHEET_ID })).rejects.toThrow(SEM_PERMISSAO_OS);
  });

  it('recusa do gatilho (ficha de outra tecnica) chega com a mensagem do banco', async () => {
    const erroBanco = { code: '23514', message: 'A ficha técnica é de outra técnica (fiber-laser), não da técnica da OS (silk-vinyl-flat).' };
    mockBanco({ technicalSheetId: null, update: { data: null, error: erroBanco } });
    const { result } = hook();
    await expect(result.current.mutateAsync({ jobId: JOB_ID, sheetId: SHEET_ID })).rejects.toEqual(erroBanco);
  });

  it('gravou: devolve o id da OS', async () => {
    mockBanco({ technicalSheetId: null, update: { data: { id: JOB_ID }, error: null } });
    const { result } = hook();
    await waitFor(async () => {
      await expect(result.current.mutateAsync({ jobId: JOB_ID, sheetId: SHEET_ID })).resolves.toBe(JOB_ID);
    });
  });
});
