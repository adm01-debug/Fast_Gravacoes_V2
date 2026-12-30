import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const authState = vi.hoisted(() => ({ role: 'coordinator' as string | null }));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: authState.role }) }));
vi.mock('@/features/jobs', () => ({
  useSmartSequencingWithActions: () => ({
    hasSuggestions: false,
    suggestions: [],
    totalSavings: 0,
  }),
}));
vi.mock('@/components/planning/SmartSequencingPanel', () => ({ SMART_SEQUENCING_PANEL_ID: 'smart-panel' }));

import { KanbanFiltersBar } from './KanbanFiltersBar';

const baseProps = {
  searchTerm: '',
  onSearchChange: vi.fn(),
  selectedTechnique: 'all',
  onTechniqueChange: vi.fn(),
  selectedPriority: 'all',
  onPriorityChange: vi.fn(),
  selectedMachine: 'all',
  onMachineChange: vi.fn(),
  viewMode: 'expanded' as const,
  onViewModeChange: vi.fn(),
  swimlanesMode: 'none' as const,
  onSwimlanesChange: vi.fn(),
  techniques: [],
  machines: [],
  activeFiltersCount: 0,
  onClearFilters: vi.fn(),
};

// A.3.17: `/new-job` e restrita a coordenador/gestor, mas o Kanban tambem
// aceita operador. O botao de criacao nao pode aparecer para quem nao pode
// abrir a rota (antes levava a uma tela proibida).
describe('KanbanFiltersBar — botao Novo Job por papel', () => {
  beforeEach(() => {
    authState.role = 'coordinator';
  });

  it('coordenador e gestor veem o atalho de criacao', () => {
    render(<KanbanFiltersBar {...baseProps} />);
    expect(screen.getByRole('button', { name: /Novo Job/i })).toBeTruthy();
  });

  it('operador nao ve o atalho de criacao', () => {
    authState.role = 'operator';
    render(<KanbanFiltersBar {...baseProps} />);
    expect(screen.queryByRole('button', { name: /Novo Job/i })).toBeNull();
  });
});
