import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/components/error/boundaryTelemetry', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/error/boundaryTelemetry')>();
  return {
    ...real,
    reportarErroDeBoundary: vi.fn(),
    registrarErroNoBanco: vi.fn().mockResolvedValue(undefined),
  };
});

import { AuthErrorBoundary } from './AuthErrorBoundary';
import { registrarErroNoBanco } from '@/components/error/boundaryTelemetry';

function Quebra(): never {
  throw new Error('quebrou no login');
}

describe('AuthErrorBoundary — mensagem orientada a acao com codigo de suporte (A.18.86)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exibe titulo via i18n e o codigo de suporte gravado no erro', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <AuthErrorBoundary>
        <Quebra />
      </AuthErrorBoundary>,
    );

    expect(screen.getByText('Não foi possível carregar a autenticação')).toBeInTheDocument();
    const codigo = screen.getByTestId('codigo-suporte').textContent ?? '';
    expect(codigo).toMatch(/Código de suporte: FG-[A-Z0-9]+-[A-Z0-9]{4}/);
    expect(registrarErroNoBanco).toHaveBeenCalledWith(
      'AuthErrorBoundary',
      expect.any(Error),
      expect.anything(),
      { codigoSuporte: codigo.replace('Código de suporte: ', '') },
    );
  });
});
