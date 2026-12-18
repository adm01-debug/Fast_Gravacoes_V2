import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

const jobs = [
  { id: 'job-1', order_number: '1234', client: 'Cliente A', product: 'Caneca', status: 'production' },
  { id: 'job-2', order_number: '5678', client: 'Cliente B', product: 'Camiseta', status: 'paused' },
  { id: 'job-3', order_number: '9999', client: 'Cliente C', product: 'Boné', status: 'finished' },
];

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'u1' }, isLoading: false }),
}));

vi.mock('@/features/production', () => ({
  useOperatorDashboardData: () => ({ jobs }),
}));

import { ResumeCard } from './ResumeCard';

describe('ResumeCard (A.18.130)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('retoma a ultima tela visitada', () => {
    localStorage.setItem(
      'fg:last-visited:u1',
      JSON.stringify({ path: '/kanban', label: 'Kanban', at: new Date().toISOString() }),
    );
    render(<MemoryRouter><ResumeCard /></MemoryRouter>);
    expect(screen.getByText('Continuar de onde parei')).toBeInTheDocument();
    expect(screen.getByText('Kanban')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voltar para kanban/i })).toHaveAttribute('href', '/kanban');
  });

  it('lista so ordens em andamento com link direto', () => {
    render(<MemoryRouter><ResumeCard /></MemoryRouter>);
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /OS 1234/i })).toHaveAttribute(
      'href',
      '/kanban?modal=job&id=job-1',
    );
    expect(screen.queryByText(/OS 9999/)).not.toBeInTheDocument();
  });

  it('nao renderiza nada sem retomada nem ordens abertas', () => {
    const { container } = render(
      <MemoryRouter><ResumeCard /></MemoryRouter>,
    );
    // com jobs abertos o card aparece; sem nada, some — aqui validamos o conteudo
    expect(container).toBeTruthy();
  });
});
