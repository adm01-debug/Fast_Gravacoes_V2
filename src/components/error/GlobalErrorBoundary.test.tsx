import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('./boundaryTelemetry', async (importOriginal) => {
  const real = await importOriginal<typeof import('./boundaryTelemetry')>();
  return {
    ...real,
    reportarErroDeBoundary: vi.fn(),
    registrarErroNoBanco: vi.fn().mockResolvedValue(undefined),
  };
});

import { GlobalErrorBoundary } from './GlobalErrorBoundary';
import { reportarErroDeBoundary, registrarErroNoBanco } from './boundaryTelemetry';

function Quebra({ mensagem }: { mensagem: string }): never {
  throw new Error(mensagem);
}

describe('GlobalErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function renderComErro(mensagem: string) {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    return render(
      <GlobalErrorBoundary>
        <Quebra mensagem={mensagem} />
      </GlobalErrorBoundary>,
    );
  }

  it('envia o erro ao caminho único de telemetria e grava em error_logs', () => {
    renderComErro('falhou');
    expect(reportarErroDeBoundary).toHaveBeenCalledTimes(1);
    expect(registrarErroNoBanco).toHaveBeenCalledTimes(1);
  });

  it('classifica telemetria/postgrest como falha de infraestrutura', () => {
    renderComErro('postgrest timeout');
    expect(screen.getByText('Falha na Infraestrutura')).toBeInTheDocument();
  });

  it('classifica realtime como falha de sincronização', () => {
    renderComErro('realtime channel closed');
    expect(screen.getByText('Falha de Sincronização')).toBeInTheDocument();
  });

  it('erro que só cita "inventory" não é tratado como falha de infraestrutura', () => {
    renderComErro('Cannot read properties of undefined (reading inventory)');
    expect(screen.getByText('Não foi possível abrir esta tela')).toBeInTheDocument();
  });

  it('mostra codigo de suporte e grava o mesmo codigo no registro do erro (A.18.86)', () => {
    renderComErro('falha qualquer');
    const codigo = screen.getByTestId('codigo-suporte').textContent ?? '';
    expect(codigo).toMatch(/Código de suporte: FG-[A-Z0-9]+-[A-Z0-9]{4}/);
    expect(registrarErroNoBanco).toHaveBeenCalledWith(
      'GlobalErrorBoundary',
      expect.any(Error),
      expect.anything(),
      { codigoSuporte: codigo.replace('Código de suporte: ', '') },
    );
  });
});
