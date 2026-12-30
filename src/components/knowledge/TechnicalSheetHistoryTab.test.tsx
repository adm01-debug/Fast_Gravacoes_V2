import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TechnicalSheetHistoryTab } from './TechnicalSheetHistoryTab';

describe('TechnicalSheetHistoryTab', () => {
  it('mostra erro quando o log não carrega, em vez de parecer vazio', () => {
    render(<TechnicalSheetHistoryTab auditLogs={[]} isLoading={false} isError />);

    expect(screen.getByText(/Não foi possível carregar o log de alterações/)).toBeInTheDocument();
  });

  it('mostra o carregamento antes do erro', () => {
    render(<TechnicalSheetHistoryTab auditLogs={[]} isLoading isError />);

    expect(screen.getByText('Carregando histórico...')).toBeInTheDocument();
    expect(screen.queryByText(/Não foi possível carregar/)).not.toBeInTheDocument();
  });
});
