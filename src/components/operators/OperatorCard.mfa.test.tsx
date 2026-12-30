import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OperatorCard } from './OperatorCard';
import type { OperatorWithProfile } from '@/features/production/hooks/useOperators';

const operador: OperatorWithProfile = {
  id: 'role-1',
  user_id: 'op-1',
  role: 'operator',
  full_name: 'Ana Souza',
  avatar_url: null,
  phone: null,
  created_at: '2026-01-10T10:00:00Z',
  is_active: true,
};

function renderCard(mfa?: Parameters<typeof OperatorCard>[0]['mfa']) {
  return render(
    <OperatorCard
      operator={operador}
      index={0}
      assignedMachines={[]}
      isOnline={false}
      lastSeen={undefined}
      mfa={mfa}
      onOpenDetails={vi.fn()}
      onOpenSkills={vi.fn()}
      onOpenEdit={vi.fn()}
      onOpenAssignment={vi.fn()}
      onShowQR={vi.fn()}
      onToggle={vi.fn()}
      onRemove={vi.fn()}
    />,
  );
}

describe('OperatorCard — status de 2FA', () => {
  it('mostra 2FA ativo quando o espelho tem registro habilitado', () => {
    renderCard({ isLoading: false, unavailable: false, status: { enabled: true, verifiedAt: '2026-11-02T10:00:00Z' } });
    expect(screen.getByText('2FA ativo')).toBeInTheDocument();
  });

  it('trata ausencia de registro como nao ativado, nao como erro', () => {
    renderCard({ isLoading: false, unavailable: false, status: undefined });
    expect(screen.getByText('2FA não ativado')).toBeInTheDocument();
    expect(screen.queryByText('2FA indisponível')).not.toBeInTheDocument();
  });

  it('avisa quando a leitura do status falhou', () => {
    renderCard({ isLoading: false, unavailable: true, status: undefined });
    expect(screen.getByText('2FA indisponível')).toBeInTheDocument();
  });

  it('esconde o status de quem nao tem papel para ler', () => {
    renderCard(undefined);
    expect(screen.queryByText('2FA ativo')).not.toBeInTheDocument();
    expect(screen.queryByText('2FA não ativado')).not.toBeInTheDocument();
  });
});
