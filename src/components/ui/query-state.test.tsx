import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryState } from './query-state';

const montar = (props: Partial<React.ComponentProps<typeof QueryState>>) =>
  render(
    <MemoryRouter>
      <QueryState onRetry={() => {}} errorTitle="Falhou" {...props}>
        <p>conteúdo</p>
      </QueryState>
    </MemoryRouter>,
  );

describe('QueryState', () => {
  it('erro vence o carregamento e permite tentar de novo', () => {
    const onRetry = vi.fn();
    montar({ error: new Error('x'), isLoading: true, onRetry, skeleton: <p>esqueleto</p> });
    expect(screen.getByText('Falhou')).toBeInTheDocument();
    expect(screen.queryByText('esqueleto')).not.toBeInTheDocument();
    expect(screen.queryByText('conteúdo')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('carregando mostra o esqueleto no lugar do conteúdo', () => {
    montar({ isLoading: true, skeleton: <p>esqueleto</p> });
    expect(screen.getByText('esqueleto')).toBeInTheDocument();
    expect(screen.queryByText('conteúdo')).not.toBeInTheDocument();
  });

  it('vazio mostra o bloco de vazio', () => {
    montar({ isEmpty: true, empty: <p>nada aqui</p> });
    expect(screen.getByText('nada aqui')).toBeInTheDocument();
    expect(screen.queryByText('conteúdo')).not.toBeInTheDocument();
  });

  it('sem erro, carregamento ou vazio mostra o conteúdo', () => {
    montar({});
    expect(screen.getByText('conteúdo')).toBeInTheDocument();
  });
});
