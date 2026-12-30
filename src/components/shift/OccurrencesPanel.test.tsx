import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import OccurrencesPanel from './OccurrencesPanel';

const { passthrough, addOccurrence, cenario, filtroOr } = vi.hoisted(() => ({
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
  addOccurrence: vi.fn(),
  cenario: { current: 'sem-passagem' as 'sem-passagem' | 'passagem-de-terceiro' | 'passagem-propria' },
  // Guarda o filtro `.or(...)` que o painel manda ao banco, para provar que a
  // consulta amarra a passagem ao operador logado.
  filtroOr: { current: null as string | null },
}));

// Dialog sem controle de `open`: o formulario de "Registrar Ocorrencia" fica
// visivel para o teste checar o botao e o aviso sem abrir o modal.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: passthrough,
  DialogTrigger: passthrough,
  DialogContent: passthrough,
  DialogHeader: passthrough,
  DialogTitle: passthrough,
  DialogDescription: passthrough,
}));
vi.mock('@/components/ui/select', () => ({
  Select: passthrough,
  SelectTrigger: passthrough,
  SelectContent: () => null,
  SelectItem: () => null,
  SelectValue: () => null,
}));
vi.mock('@/components/ui/card', () => ({
  Card: passthrough,
  CardContent: passthrough,
  CardHeader: passthrough,
  CardTitle: passthrough,
  CardDescription: passthrough,
}));
vi.mock('./occurrences/OccurrenceStatsCards', () => ({ OccurrenceStatsCards: () => null }));
vi.mock('./occurrences/OccurrenceItem', () => ({ OccurrenceItem: () => null }));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'op-logado' } }) }));

vi.mock('@/hooks/useShiftHandover', () => ({
  useShiftOccurrences: () => ({ data: [], isLoading: false }),
  useShiftHandoverMutations: () => ({
    addOccurrence: { mutateAsync: (payload: unknown) => addOccurrence(payload), isPending: false },
    resolveOccurrence: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

vi.mock('@/integrations/supabase/client', () => {
  type Resultado = { data: unknown; error: unknown };
  interface QueryFalsa {
    select: () => QueryFalsa;
    eq: () => QueryFalsa;
    or: (filtro: string) => QueryFalsa;
    order: () => QueryFalsa;
    limit: () => QueryFalsa;
    maybeSingle: () => Promise<Resultado>;
    then: (onfulfilled: (r: Resultado) => unknown) => Promise<unknown>;
  }

  const PASSAGENS = {
    'passagem-de-terceiro': { id: 'handover-de-terceiro', dono: 'op-terceiro' },
    'passagem-propria': { id: 'handover-proprio', dono: 'op-logado' },
  };

  // Emula o servidor: a passagem aberta so volta se a query filtrou pelo dono.
  // Sem o filtro (o bug), a passagem de terceiro vazava para o painel.
  const resolverPassagem = (): Resultado => {
    const passagem = cenario.current === 'sem-passagem' ? null : PASSAGENS[cenario.current];
    if (!passagem) return { data: null, error: null };
    if (!filtroOr.current?.includes(`eq.${passagem.dono}`)) return { data: null, error: null };
    return { data: { id: passagem.id }, error: null };
  };

  const criarQuery = (resultado: () => Resultado): QueryFalsa => {
    const query: QueryFalsa = {
      select: () => query,
      eq: () => query,
      or: (filtro: string) => { filtroOr.current = filtro; return query; },
      order: () => query,
      limit: () => query,
      maybeSingle: () => Promise.resolve(resultado()),
      then: (onfulfilled) => Promise.resolve(resultado()).then(onfulfilled),
    };
    return query;
  };

  return {
    supabase: {
      from: (tabela: string) => tabela === 'shift_handovers'
        ? criarQuery(resolverPassagem)
        : criarQuery(() => ({ data: [], error: null })),
    },
  };
});

const AVISO_SEM_PASSAGEM = /Você não tem passagem de turno aberta/i;

function renderizar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <OccurrencesPanel />
    </QueryClientProvider>
  );
}

function preencherRelato() {
  fireEvent.change(screen.getByPlaceholderText('Breve descrição da ocorrência'), {
    target: { value: 'Vazamento de tinta na gravadora 2' },
  });
  fireEvent.change(screen.getByPlaceholderText('Descreva em detalhes o que aconteceu...'), {
    target: { value: 'Operador parou a maquina e isolou a area.' },
  });
}

describe('OccurrencesPanel — ocorrência exige passagem de turno válida', () => {
  beforeEach(() => {
    addOccurrence.mockReset();
    filtroOr.current = null;
    cenario.current = 'sem-passagem';
  });

  it('sem passagem aberta: avisa e mantém "Registrar" desabilitado mesmo com relato preenchido', async () => {
    renderizar();

    expect(await screen.findByText(AVISO_SEM_PASSAGEM)).toBeInTheDocument();
    preencherRelato();

    const registrar = screen.getByRole('button', { name: 'Registrar' });
    expect(registrar).toBeDisabled();

    fireEvent.click(registrar);
    expect(addOccurrence).not.toHaveBeenCalled();
  });

  it('passagem aberta de terceiro: não é usada e o envio continua bloqueado', async () => {
    cenario.current = 'passagem-de-terceiro';
    renderizar();

    expect(await screen.findByText(AVISO_SEM_PASSAGEM)).toBeInTheDocument();
    // A consulta amarrou a passagem ao operador logado, não à de outra pessoa.
    expect(filtroOr.current).toContain('eq.op-logado');
    expect(filtroOr.current).not.toContain('op-terceiro');
    expect(screen.getByRole('button', { name: 'Registrar' })).toBeDisabled();
  });

  it('passagem própria aberta: envia o relato com o handover_id da passagem, nunca vazio', async () => {
    cenario.current = 'passagem-propria';
    renderizar();

    await waitFor(() => expect(screen.queryByText(AVISO_SEM_PASSAGEM)).not.toBeInTheDocument());
    preencherRelato();

    const registrar = screen.getByRole('button', { name: 'Registrar' });
    expect(registrar).toBeEnabled();
    fireEvent.click(registrar);

    await waitFor(() => expect(addOccurrence).toHaveBeenCalledTimes(1));
    expect(addOccurrence.mock.calls[0][0]).toMatchObject({
      handover_id: 'handover-proprio',
      occurrence_type: 'incident',
      title: 'Vazamento de tinta na gravadora 2',
    });
  });
});
