import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { KanbanFiltersBar } from './KanbanFiltersBar';

const sequencing = vi.hoisted(() => ({
  hasSuggestions: true,
  suggestions: [{ id: 'a' }, { id: 'b' }],
  totalSavings: 45,
}));

vi.mock('@/features/jobs', () => ({
  useSmartSequencingWithActions: () => sequencing,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));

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

describe('KanbanFiltersBar — botao IA Otimizar', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  it('leva o operador ate o painel de sequenciamento quando ha sugestoes', () => {
    const panel = document.createElement('div');
    panel.id = 'smart-sequencing-panel';
    panel.scrollIntoView = vi.fn();
    document.body.appendChild(panel);

    render(
      <MemoryRouter>
        <KanbanFiltersBar {...baseProps} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /ia otimizar/i }));

    expect(panel.scrollIntoView).toHaveBeenCalled();
  });

  it('sem sugestoes apenas informa e nao rola a tela', () => {
    sequencing.hasSuggestions = false;

    const panel = document.createElement('div');
    panel.id = 'smart-sequencing-panel';
    panel.scrollIntoView = vi.fn();
    document.body.appendChild(panel);

    render(
      <MemoryRouter>
        <KanbanFiltersBar {...baseProps} />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /ia otimizar/i }));

    expect(panel.scrollIntoView).not.toHaveBeenCalled();
    sequencing.hasSuggestions = true;
  });
});