import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

/**
 * A.4.62 / g18 — a porta de entrada da correção.
 *
 * O botão "Corrigir" é a única entrada do diálogo, e quem ele mostra tem de ser
 * exatamente quem a policy "Autor ou gestao atualiza registro autonomo" deixa
 * salvar: o autor do registro, o gestor e o admin — coordenador não. Sem este
 * teste, liberar a ação para todo mundo não quebrava nada na suíte.
 */

const { papeis, usuario } = vi.hoisted(() => ({
  papeis: { isCoordinator: false, isManager: false, isAdmin: false },
  usuario: { id: 'outro-operador' },
}));

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/features/maintenance/components/AutonomousChecklistForm', () => ({
  AutonomousChecklistForm: () => <div data-testid="formulario-checklist" />,
}));

vi.mock('@/features/maintenance/components/AutonomousAbnormalitiesPanel', () => ({
  AutonomousAbnormalitiesPanel: () => <div data-testid="painel-abnormalidades" />,
}));

vi.mock('@/features/maintenance/components/AutonomousChecklistTemplatesManager', () => ({
  AutonomousChecklistTemplatesManager: () => <div data-testid="gerenciador-modelos" />,
}));

vi.mock('@/features/maintenance/components/CorrigirRegistroAutonomoDialog', () => ({
  CorrigirRegistroAutonomoDialog: ({ registro }: { registro: { id: string } }) => (
    <div data-testid="dialogo-correcao">{registro.id}</div>
  ),
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: usuario }),
  useRBAC: () => papeis,
}));

const REGISTRO = {
  id: 'check-1',
  machine_id: 'maq-1',
  operator_id: 'op-1',
  template_id: 'tpl-1',
  shift: 'manha',
  status: 'abnormalidade',
  abnormality_found: true,
  notes: null,
  completed_at: '2026-12-16T13:45:00.000Z',
  responses: [
    { item_id: 'limpeza', label: 'Limpeza da mesa', status: 'nao_ok', valor: null, unidade: null },
  ],
};

vi.mock('@/hooks/useManutencaoAutonoma', () => ({
  useRegistrosAutonomos: () => ({ data: [REGISTRO], isLoading: false }),
}));

import ManutencaoAutonomaPage from './ManutencaoAutonomaPage';

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
<<<<<<< HEAD
    <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ManutencaoAutonomaPage />
        </QueryClientProvider>
      </MemoryRouter>
<<<<<<< HEAD
    </>,
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
  );
}

beforeEach(() => {
  papeis.isCoordinator = false;
  papeis.isManager = false;
  papeis.isAdmin = false;
  usuario.id = 'outro-operador';
});

describe('ManutencaoAutonomaPage — entrada da correção', () => {
  it('o autor do registro corrige, e o botão abre o diálogo daquele registro', () => {
    usuario.id = 'op-1';
    montar();

    fireEvent.click(screen.getByRole('button', { name: 'Corrigir' }));
    expect(screen.getByTestId('dialogo-correcao')).toHaveTextContent('check-1');
  });

  it('gestor e admin corrigem registro de outro operador', () => {
    papeis.isManager = true;
    montar();
    expect(screen.getByRole('button', { name: 'Corrigir' })).toBeInTheDocument();
  });

  it('coordenador e demais operadores não veem a ação, porque a policy não os deixa salvar', () => {
    papeis.isCoordinator = true;
    montar();

    expect(screen.queryByRole('button', { name: 'Corrigir' })).not.toBeInTheDocument();
    // A gestão continua vendo o painel de abnormalidades: o que o coordenador
    // não tem é a correção.
    expect(screen.getByTestId('painel-abnormalidades')).toBeInTheDocument();
  });
});
