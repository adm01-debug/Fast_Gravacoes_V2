import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ParameterTable } from './TechnicalArtifacts';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('ParameterTable — separador e estado vazio (etapa 110)', () => {
  it('nao trata a linha separadora do markdown como dado', () => {
    render(<ParameterTable data={'| Parametro | Valor |\n|---|---|\n| Potencia | 80% |'} />);

    expect(screen.getByText('Potencia')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    // A linha `---` nao aparece mais como celula de dado.
    expect(screen.queryByText('---')).toBeNull();
  });

  it('tabela com cabecalho e so separador avisa que nao veio linha de dado', () => {
    render(<ParameterTable data={'| Parametro | Valor |\n|---|---|'} />);

    expect(screen.getByText('A tabela deste artefato veio sem nenhuma linha de dado.')).toBeInTheDocument();
  });
});
