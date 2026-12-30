import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from './table';

describe('Table — cabecalhos e legenda acessiveis (A.18.106)', () => {
  it('TableHead tem scope="col" por padrao e aceita "row"', () => {
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Coluna</TableHead>
            <TableHead scope="row">Linha</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>valor</TableCell>
            <TableCell>valor</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );

    const colunas = screen.getAllByRole('columnheader');
    expect(colunas[0].getAttribute('scope')).toBe('col');
    const linhas = screen.getAllByRole('rowheader');
    expect(linhas[0].getAttribute('scope')).toBe('row');
  });

  it('caption vai para o <caption> lido pelo leitor de tela', () => {
    render(
      <Table caption="Lotes rastreados">
        <TableBody>
          <TableRow>
            <TableCell>1</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );

    expect(screen.getByRole('table').textContent).toContain('Lotes rastreados');
    expect(document.querySelector('table > caption')?.className).toContain('sr-only');
  });
});
