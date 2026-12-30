import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Button, LoadingButton } from './button';

describe('Button ? estado ocupado (A.18.72/A.18.74)', () => {
  it('desabilitado durante acao assincrona expoe aria-busy', () => {
    render(<Button disabled>Salvar</Button>);
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveAttribute('aria-busy', 'true');
  });

  it('habilitado nao anuncia ocupado', () => {
    render(<Button>Salvar</Button>);
    expect(screen.getByRole('button', { name: 'Salvar' })).not.toHaveAttribute('aria-busy');
  });

  it('aria-busy explicito vence o padrao', () => {
    render(<Button aria-busy={false} disabled>Salvar</Button>);
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveAttribute('aria-busy', 'false');
  });

  it('LoadingButton segue anunciando ocupado e continua clicavel quando nao carrega', () => {
    render(<LoadingButton>Enviar</LoadingButton>);
    const btn = screen.getByRole('button', { name: 'Enviar' });
    expect(btn).toBeEnabled();
    expect(btn).not.toHaveAttribute('aria-busy');
  });
});
