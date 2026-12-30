import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { FavoriteButton } from './FavoritesManager';

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <FavoriteButton path="/kanban" name="Kanban" />
    </MemoryRouter>,
  );
}

describe('FavoriteButton', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('favorita a visao atual com o filtro aplicado', async () => {
    const user = userEvent.setup();
    renderAt('/kanban?status=pending&q=abc');

    await user.click(screen.getByLabelText('Adicionar Kanban aos favoritos'));

    await waitFor(() => {
      const raw = localStorage.getItem('user_favorites:u1');
      expect(raw).toBeTruthy();
      expect(JSON.parse(raw ?? '[]')).toEqual([
        expect.objectContaining({ path: '/kanban?status=pending&q=abc', name: 'Kanban' }),
      ]);
    });
  });

  it('grava na chave do usuario e nao na chave compartilhada', async () => {
    const user = userEvent.setup();
    renderAt('/kanban');

    await user.click(screen.getByLabelText('Adicionar Kanban aos favoritos'));

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('user_favorites:u1') ?? '[]')).toHaveLength(1);
    });
    expect(localStorage.getItem('user_favorites')).toBeNull();
  });

  it('mostra a estrela cheia quando a visao filtrada ja esta salva', async () => {
    localStorage.setItem(
      'user_favorites:u1',
      JSON.stringify([{ id: 'f1', path: '/kanban?status=pending', name: 'Kanban' }]),
    );

    renderAt('/kanban?status=pending');

    expect(await screen.findByLabelText('Remover Kanban dos favoritos')).toBeTruthy();
  });
});
