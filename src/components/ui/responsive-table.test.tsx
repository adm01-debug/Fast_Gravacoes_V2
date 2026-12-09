import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ResponsiveTable } from './responsive-table';

const registros = [
  { id: 'a', nome: 'Alfa', detalhe: 'primeiro' },
  { id: 'b', nome: 'Beta', detalhe: 'segundo' },
];

const colunas = [
  { key: 'nome', header: 'Nome', render: (r: typeof registros[number]) => r.nome },
  { key: 'detalhe', header: 'Detalhe', hideMobile: true, render: (r: typeof registros[number]) => r.detalhe },
];

const { isMobileMock } = vi.hoisted(() => ({ isMobileMock: { value: false } }));
vi.mock('@/hooks/use-device', () => ({
  useDevice: () => ({ isMobile: isMobileMock.value }),
}));

describe('ResponsiveTable', () => {
  it('mostra a tabela com todas as colunas no desktop', () => {
    isMobileMock.value = false;
    render(<ResponsiveTable data={registros} columns={colunas} keyExtractor={(r) => r.id} />);
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('primeiro')).toBeInTheDocument();
  });

  it('esconde no celular a coluna marcada como hideMobile', () => {
    isMobileMock.value = true;
    render(<ResponsiveTable data={registros} columns={colunas} keyExtractor={(r) => r.id} />);
    expect(screen.queryByText('Detalhe')).not.toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });

  it('no celular com mobileCard usa o cartao em vez da tabela', () => {
    isMobileMock.value = true;
    render(
      <ResponsiveTable
        data={registros}
        columns={colunas}
        keyExtractor={(r) => r.id}
        mobileCard={(r) => <span>cartao-{r.nome}</span>}
      />,
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('cartao-Alfa')).toBeInTheDocument();
  });

  it('lista vazia mostra a mensagem padrao', () => {
    isMobileMock.value = false;
    render(<ResponsiveTable data={[]} columns={colunas} keyExtractor={(r: { id: string }) => r.id} />);
    expect(screen.getByText('Nenhum item encontrado')).toBeInTheDocument();
  });
});
