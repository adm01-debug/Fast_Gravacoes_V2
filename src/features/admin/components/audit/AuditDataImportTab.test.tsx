import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { AuditDataImportTab } from './AuditDataImportTab';
import { useDataImport } from '@/features/admin/hooks/useDataImport';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

// Só o hook é dublado: `buildFailedRowsCsv` continua o real, para o CSV de
// reenvio ser medido de verdade.
vi.mock('@/features/admin/hooks/useDataImport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/admin/hooks/useDataImport')>()),
  useDataImport: vi.fn(),
}));

const PREVIEW = {
  headers: ['lote', 'componente', 'qtd'],
  rows: [['lot-1', 'Tinta branca', '3']],
  totalRows: 1,
  columns: [
    { header: 'lote', index: 0, mappedTo: null as string | null },
    { header: 'componente', index: 1, mappedTo: null as string | null },
    { header: 'qtd', index: 2, mappedTo: null as string | null },
  ],
};

describe('AuditDataImportTab', () => {
  const parseFile = vi.fn();
  const updateColumnMapping = vi.fn();
  const executeImport = vi.fn();
  const reset = vi.fn();

  function mockHook(overrides: Record<string, unknown> = {}) {
    vi.mocked(useDataImport).mockReturnValue({
      preview: null,
      file: null,
      parseFile,
      updateColumnMapping,
      executeImport,
      reset,
      isImporting: false,
      importResult: null,
      ...overrides,
    } as never);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    parseFile.mockResolvedValue(PREVIEW);
    mockHook();
  });

  it('usa o hook preso a uma tabela da whitelist e mostra o estado vazio', () => {
    render(<AuditDataImportTab />);

    expect(vi.mocked(useDataImport)).toHaveBeenCalledWith(
      'lot_components',
      expect.arrayContaining([
        { name: 'lot_id', type: 'uuid', notNull: true },
        { name: 'quantity_used', type: 'numeric' },
      ]),
    );
    expect(screen.getByText(/Nenhum arquivo carregado/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Importar/ })).not.toBeInTheDocument();
  });

  it('oferece apenas as tabelas auditadas como destino', () => {
    render(<AuditDataImportTab />);

    fireEvent.click(screen.getByLabelText('Tabela de destino'));

    const opcoes = screen.getAllByRole('option').map(o => o.textContent);
    expect(opcoes).toEqual([
      'Componentes de lote (lot_components)',
      'Inspeções de qualidade (lot_quality_inspections)',
    ]);
  });

  it('lê o arquivo escolhido chamando parseFile do hook', async () => {
    render(<AuditDataImportTab />);

    const arquivo = new File(['lote;componente\nlot-1;Tinta'], 'componentes.csv', { type: 'text/csv' });
    fireEvent.change(screen.getByLabelText('Arquivo CSV'), { target: { files: [arquivo] } });

    await waitFor(() => expect(parseFile).toHaveBeenCalledWith(arquivo));
  });

  it('bloqueia a importação enquanto faltam colunas obrigatórias', () => {
    mockHook({ preview: PREVIEW, file: new File([''], 'componentes.csv') });
    render(<AuditDataImportTab />);

    expect(screen.getByText(/Mapeie as colunas obrigatórias: lot_id, component_name/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importar 1 linha/ })).toBeDisabled();
  });

  it('só importa depois da confirmação explícita na tela', async () => {
    const mapeado = {
      ...PREVIEW,
      columns: [
        { header: 'lote', index: 0, mappedTo: 'lot_id' },
        { header: 'componente', index: 1, mappedTo: 'component_name' },
        { header: 'qtd', index: 2, mappedTo: 'quantity_used' },
      ],
    };
    mockHook({ preview: mapeado, file: new File([''], 'componentes.csv') });
    render(<AuditDataImportTab />);

    fireEvent.click(screen.getByRole('button', { name: /Importar 1 linha/ }));
    expect(executeImport).not.toHaveBeenCalled();

    expect(await screen.findByText('Confirmar importação em produção')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Importar agora' }));

    await waitFor(() => expect(executeImport).toHaveBeenCalledTimes(1));
  });

  it('cancelar a confirmação não grava nada', async () => {
    const mapeado = {
      ...PREVIEW,
      columns: [
        { header: 'lote', index: 0, mappedTo: 'lot_id' },
        { header: 'componente', index: 1, mappedTo: 'component_name' },
        { header: 'qtd', index: 2, mappedTo: null as string | null },
      ],
    };
    mockHook({ preview: mapeado, file: new File([''], 'componentes.csv') });
    render(<AuditDataImportTab />);

    fireEvent.click(screen.getByRole('button', { name: /Importar 1 linha/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));

    expect(executeImport).not.toHaveBeenCalled();
  });

  it('mostra carregando durante a importação e o resultado no fim', () => {
    mockHook({
      preview: PREVIEW,
      file: new File([''], 'componentes.csv'),
      isImporting: true,
      importResult: { totalRows: 2, imported: 1, failed: 1, errors: [{ row: 0, error: 'lot_id inválido' }] },
    });
    render(<AuditDataImportTab />);

    expect(screen.getByRole('button', { name: 'Importando...' })).toBeDisabled();
    expect(screen.getByText('1 importada(s)')).toBeInTheDocument();
    expect(screen.getByText('1 falha(s)')).toBeInTheDocument();
    expect(screen.getByText(/lot_id inválido/)).toBeInTheDocument();
  });

  // Furo 3: depois de gravar, o hook zera o preview. A tela não pode deixar
  // nenhum botão de importar na mão do usuário com o CSV já gravado.
  it('depois da importação não sobra botão para reimportar o mesmo CSV', () => {
    mockHook({
      preview: null,
      file: null,
      importResult: { totalRows: 2, imported: 2, failed: 0, errors: [], headers: [], delimiter: ';' },
    });
    render(<AuditDataImportTab />);

    expect(screen.getByText('2 importada(s)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Importar/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Nenhum arquivo carregado/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Baixar CSV/ })).not.toBeInTheDocument();
  });

  // Furo P4: sem isto, a única recuperação possível era subir o arquivo inteiro
  // outra vez, duplicando as linhas que já tinham entrado.
  it('oferece baixar só as linhas que falharam, com o motivo em cada uma', async () => {
    const criarUrl = vi.fn().mockReturnValue('blob:csv');
    const revogarUrl = vi.fn();
    URL.createObjectURL = criarUrl;
    URL.revokeObjectURL = revogarUrl;
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    mockHook({
      preview: null,
      file: null,
      importResult: {
        totalRows: 3,
        imported: 1,
        failed: 2,
        headers: ['lote', 'qtd'],
        delimiter: ';',
        errors: [
          { row: 1, error: 'coluna "quantity_used": "1.000" é ambíguo', cells: ['lot-1', '1.000'] },
          { row: 2, error: 'coluna "lot_id": "x" não é um UUID', cells: ['x', '2'] },
        ],
      },
    });
    render(<AuditDataImportTab />);

    expect(screen.getByText(/insere de novo as 1 linha\(s\) que já entraram/)).toBeInTheDocument();

    const botao = screen.getByRole('button', { name: /Baixar CSV das 2 linha\(s\) que falharam/ });
    fireEvent.click(botao);

    expect(criarUrl).toHaveBeenCalledTimes(1);
    expect(clique).toHaveBeenCalledTimes(1);
    expect(revogarUrl).toHaveBeenCalledWith('blob:csv');

    const blob = criarUrl.mock.calls[0][0] as Blob;
    expect(blob.type).toContain('text/csv');
    expect(await blob.text()).toBe(
      'lote;qtd;erro_importacao\n' +
      'lot-1;1.000;coluna "quantity_used": "1.000" é ambíguo\n' +
      'x;2;coluna "lot_id": "x" não é um UUID\n',
    );
    clique.mockRestore();
  });
});
