import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ReportConfigPanel } from './ReportConfigPanel';

const baseProps = {
  selectedTable: 'jobs' as const,
  selectedColumns: ['order_number'],
  onToggleColumn: vi.fn(),
};

// A.18.4: consulta de previa que falha tem de dizer que falhou e oferecer
// nova tentativa; antes a tabela vazia afirmava "Nenhum dado para exibir".
describe('ReportConfigPanel — estado de erro da pré-visualização', () => {
  it('falha mostra erro com nova tentativa em vez de "Nenhum dado"', () => {
    const onRetry = vi.fn();
    render(
      <ReportConfigPanel {...baseProps} reportData={undefined} isLoading={false} isError onRetry={onRetry} />,
    );
    expect(screen.getByText(/Não foi possível carregar a pré-visualização/i)).toBeTruthy();
    expect(screen.queryByText(/Nenhum dado para exibir/i)).toBeNull();
    screen.getByRole('button', { name: /Tentar de novo/i }).click();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('leitura bem-sucedida e vazia continua dizendo "Nenhum dado para exibir"', () => {
    render(<ReportConfigPanel {...baseProps} reportData={[]} isLoading={false} />);
    expect(screen.getByText(/Nenhum dado para exibir/i)).toBeTruthy();
    expect(screen.queryByText(/Não foi possível carregar/i)).toBeNull();
  });
});
