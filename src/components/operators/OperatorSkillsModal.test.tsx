import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const deleteSkill = vi.fn();
const hookMock = vi.fn();

vi.mock('@/features/production', () => ({
  useOperatorSkills: () => hookMock(),
}));

vi.mock('@/features/jobs', () => ({
  useSchedulingData: () => ({ techniques: [{ id: 't1', name: 'Laser', color: '#fff' }] }),
}));

import { OperatorSkillsModal } from './OperatorSkillsModal';

const operador = { user_id: 'op-1', full_name: 'Ana' } as never;

function hook(canManageSkills: boolean) {
  return {
    skills: [{ id: 's1', operator_id: 'op-1', technique_id: 't1', skill_level: 'basic', certified_at: null, expires_at: null }],
    upsertSkill: vi.fn(),
    isUpserting: false,
    deleteSkill,
    canManageSkills,
  };
}

describe('OperatorSkillsModal — acao de remover por papel', () => {
  beforeEach(() => {
    deleteSkill.mockClear();
  });

  it('coordenador ve o botao de remover competencia', () => {
    hookMock.mockReturnValue(hook(true));
    render(<OperatorSkillsModal operator={operador} open onOpenChange={vi.fn()} />);

    expect(screen.getByLabelText('Remover competência Laser')).toBeInTheDocument();
  });

  it('gestor nao ve o botao de remover e recebe o aviso de papel', () => {
    hookMock.mockReturnValue(hook(false));
    render(<OperatorSkillsModal operator={operador} open onOpenChange={vi.fn()} />);

    expect(screen.queryByLabelText('Remover competência Laser')).not.toBeInTheDocument();
    expect(screen.getByText(/Somente coordenadores podem adicionar ou remover competências/)).toBeInTheDocument();
  });
});
