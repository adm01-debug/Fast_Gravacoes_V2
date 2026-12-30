import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// jsdom nao implementa ResizeObserver, usado pelo ScrollArea do Radix.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const from = vi.fn();
const auth = { role: 'coordinator' as string | null };

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => from(...args),
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }) },
  },
}));

// Espelha o AuthProvider: `isCoordinator` la e `role === 'coordinator' ||
// role === 'admin'`, mais largo que a policy de escrita. Derivar aqui faz o
// teste de admin falhar se a tela voltar a usar `isCoordinator`.
vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    role: auth.role,
    isCoordinator: auth.role === 'coordinator' || auth.role === 'admin',
  }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { TechnicalSheetVersionsTab } from './TechnicalSheetVersionsTab';

const CURRENT_SHEET = {
  title: 'Ficha A',
  machine_settings: { temperatura: 180 },
  setup_instructions: 'Centralizar a peça',
};

const VERSION_ROWS = [
  {
    id: 'v1',
    version_number: 1,
    created_at: '2026-12-01T10:00:00Z',
    created_by: 'user-1',
    data: { title: 'Ficha A', machine_settings: { temperatura: 150 }, setup_instructions: 'Centralizar a peça' },
  },
];

/** Ficha no selo v3 do cabecalho, com historico ja na oitava gravacao. */
const CURRENT_SHEET_V3 = { ...CURRENT_SHEET, version: 3, description: 'Descrição nova' };

/** `technical_sheets.version` e nullable: o cabecalho mostra "v1" mesmo assim. */
const CURRENT_SHEET_SEM_VERSAO = { ...CURRENT_SHEET, version: null };

const VERSION_ROWS_SEM_VERSAO = [
  {
    id: 'v9',
    version_number: 9,
    created_at: '2026-12-09T10:00:00Z',
    created_by: 'user-1',
    data: { ...CURRENT_SHEET, version: null },
  },
];

const VERSION_ROWS_DIVERGENTES = [
  {
    id: 'v8',
    version_number: 8,
    created_at: '2026-12-08T10:00:00Z',
    created_by: 'user-1',
    data: { ...CURRENT_SHEET, version: 3, description: 'Descrição nova' },
  },
  {
    id: 'v7',
    version_number: 7,
    created_at: '2026-12-07T10:00:00Z',
    created_by: 'user-1',
    data: { ...CURRENT_SHEET, version: 3, description: 'Descrição antiga' },
  },
  {
    id: 'v6',
    version_number: 6,
    created_at: '2026-12-06T10:00:00Z',
    created_by: 'user-1',
    data: { ...CURRENT_SHEET, version: 2, description: 'Descrição antiga' },
  },
];

const updateSpy = vi.fn();

function wire(
  rows: typeof VERSION_ROWS,
  opts: { readError?: { message: string }; noProfiles?: boolean } = {},
) {
  from.mockImplementation((table: string) => {
    if (table === 'technical_sheet_versions') {
      return {
        select: () => ({
          eq: () => ({
            order: () =>
              Promise.resolve({
                data: opts.readError ? null : rows,
                error: opts.readError ?? null,
              }),
          }),
        }),
      };
    }
    if (table === 'technical_sheets') {
      return {
        update: (patch: Record<string, unknown>) => {
          updateSpy(patch);
          return {
            eq: () => ({
              select: () => ({ maybeSingle: () => Promise.resolve({ data: { id: 'sheet-1' }, error: null }) }),
            }),
          };
        },
      };
    }
    if (table === 'profiles') {
      return {
        select: () => ({
          in: (_col: string, ids: string[]) =>
            Promise.resolve({
              data: opts.noProfiles ? [] : ids.map((id) => ({ id, full_name: 'Ana Coord', avatar_url: null })),
              error: null,
            }),
        }),
      };
    }
    throw new Error(`tabela inesperada: ${table}`);
  });
}

function renderTab(currentSheet: Record<string, unknown> = CURRENT_SHEET) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(TechnicalSheetVersionsTab, { sheetId: 'sheet-1', currentSheet }),
    ),
  );
}

describe('TechnicalSheetVersionsTab', () => {
  beforeEach(() => {
    from.mockReset();
    updateSpy.mockReset();
    auth.role = 'coordinator';
  });

  it('mostra a versão numerada com autor e data', async () => {
    wire(VERSION_ROWS);
    renderTab();

    expect(await screen.findByText('Versão 1')).toBeInTheDocument();
    expect(screen.getByText(/Ana Coord/)).toBeInTheDocument();
    expect(screen.getByText(/01\/12\/2026/)).toBeInTheDocument();
  });

  it('abre o conteúdo da versão e mostra só o campo que mudou', async () => {
    wire(VERSION_ROWS);
    renderTab();

    fireEvent.click(await screen.findByRole('button', { name: /Comparar/ }));

    expect(await screen.findByText('Parâmetros da máquina')).toBeInTheDocument();
    expect(screen.getByText(/"temperatura": 150/)).toBeInTheDocument();
    expect(screen.getByText(/"temperatura": 180/)).toBeInTheDocument();
    // Campo igual nas duas pontas nao entra na comparacao.
    expect(screen.queryByText('Instruções de setup')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Restaurar esta versão/ })).toBeInTheDocument();
  });

  it.each(['admin', 'manager', 'operator'])(
    'esconde o restaurar de %s, que a policy de escrita barra',
    async (role) => {
    auth.role = role;
    wire(VERSION_ROWS);
    renderTab();

    fireEvent.click(await screen.findByRole('button', { name: /Comparar/ }));

    expect(await screen.findByText('Parâmetros da máquina')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Restaurar esta versão/ })).not.toBeInTheDocument();
  },
  );

  it('pede confirmação antes de restaurar e só então grava', async () => {
    wire(VERSION_ROWS);
    const user = userEvent.setup();
    renderTab();

    await user.click(await screen.findByRole('button', { name: /Comparar/ }));
    await user.click(await screen.findByRole('button', { name: /Restaurar esta versão/ }));

    // Ainda nao gravou: a confirmacao esta aberta.
    expect(await screen.findByText(/Restaurar a versão 1\?/)).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^Restaurar$/ }));

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(updateSpy.mock.calls[0][0]).toMatchObject({
      machine_settings: { temperatura: 150 },
      updated_by: 'user-1',
    });
  });

  it('mostra o erro de leitura em vez de fingir histórico vazio', async () => {
    wire(VERSION_ROWS, { readError: { message: 'permission denied' } });
    renderTab();

    await waitFor(() =>
      expect(screen.getByText(/Não foi possível carregar as versões/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/Nenhuma versão visível para você/)).not.toBeInTheDocument();
  });

  it('não atribui ao "Sistema" a versão de autor que a RLS não deixa ler', async () => {
    // Operador le apenas o proprio perfil: o autor fica sem nome, mas a
    // mudanca foi de uma pessoa (created_by preenchido).
    wire(VERSION_ROWS, { noProfiles: true });
    renderTab();

    expect(await screen.findByText(/Autor não identificado/)).toBeInTheDocument();
    expect(screen.queryByText(/Sistema/)).not.toBeInTheDocument();
  });

  // `tr_increment_tech_sheet_version` so incrementa technical_sheets.version
  // quando muda um campo vigiado, enquanto `on_technical_sheet_save` grava uma
  // versao a cada salvamento: as duas numeracoes divergem e a lista nao pode
  // mostrar a sua sem o selo da ficha.
  it('mostra a versão da ficha guardada junto do número do salvamento', async () => {
    wire(VERSION_ROWS_DIVERGENTES);
    renderTab(CURRENT_SHEET_V3);

    expect(await screen.findByText('Versão 8 · ficha v3')).toBeInTheDocument();
    expect(screen.getByText('Versão 6 · ficha v2')).toBeInTheDocument();
    // O selo do cabecalho e "v3": "Versão 8" sozinha faria o operador procurar
    // uma v8 que nao existe.
    expect(screen.queryByText('Versão 8')).not.toBeInTheDocument();
  });

  it('marca só o salvamento que guarda a versão vigente da ficha', async () => {
    wire(VERSION_ROWS_DIVERGENTES);
    renderTab(CURRENT_SHEET_V3);

    // Os salvamentos 8 e 7 guardam a mesma v3; so o mais novo e a ficha de hoje.
    const vigentes = await screen.findAllByText('Versão vigente da ficha');
    expect(vigentes).toHaveLength(1);
    expect(vigentes[0].parentElement?.textContent).toContain('Versão 8 · ficha v3');
  });

  // `technical_sheets.version` e nullable e o cabecalho mostra `v{version ||
  // '1'}`: com version nulo ele exibe "v1", entao a lista precisa exibir
  // "ficha v1" e marcar a vigente, senao a correspondencia some justamente
  // na ficha que nunca mexeu em parametro vigiado.
  it('casa com o "v1" do cabeçalho quando a ficha está com version nulo', async () => {
    wire(VERSION_ROWS_SEM_VERSAO);
    renderTab(CURRENT_SHEET_SEM_VERSAO);

    expect(await screen.findByText('Versão 9 · ficha v1')).toBeInTheDocument();
    expect(screen.getByText('Versão vigente da ficha')).toBeInTheDocument();
  });

  it('mostra estado vazio quando a RLS não devolve versão', async () => {
    wire([]);
    renderTab();

    await waitFor(() => expect(screen.getByText(/Nenhuma versão visível para você/)).toBeInTheDocument());
  });
});
