import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const refetch = vi.fn();
const estado = { comErro: true, documentos: [] as Array<Record<string, unknown>> };

vi.mock('@/hooks/useTechnicalSheets', () => ({
  useTechnicalSheets: () => ({
    sheets: [
      {
        id: 'sheet-1',
        title: 'Ficha de serigrafia',
        description: null,
        is_active: true,
        technique_id: 'tec-1',
        product_category_id: null,
        setup_instructions: null,
        machine_settings: null,
        quality_requirements: null,
        tooling_specifications: null,
        ink_specifications: null,
        failure_scenarios: null,
        challenges_notes: null,
      },
    ],
    isLoadingSheets: false,
  }),
}));

vi.mock('@/hooks/useDocuments', () => ({
  useDocuments: () => ({
    documents: estado.documentos,
    isLoading: false,
    error: estado.comErro ? new Error('Failed to fetch') : null,
    refetch: (...args: unknown[]) => refetch(...args),
  }),
}));

vi.mock('@/lib/storage', () => ({
  resolveStoredFileUrl: () =>
    Promise.resolve('https://exemplo.supabase.co/storage/v1/object/sign/technical-documents/desenho.pdf?token=abc'),
}));

import { JobInstructionsTab } from './JobInstructionsTab';

describe('JobInstructionsTab — arquivos técnicos', () => {
  beforeEach(() => {
    refetch.mockReset();
    estado.comErro = true;
    estado.documentos = [];
  });

  // Sem o ramo de erro, a seção inteira ficava oculta e o operador concluía
  // que a ficha não tem desenho técnico anexado.
  it('avisa da falha em vez de esconder a seção de arquivos', () => {
    render(<JobInstructionsTab techniqueId="tec-1" />);

    expect(screen.getByText('Arquivos e Desenhos Técnicos')).toBeInTheDocument();
    expect(screen.getByText('Não foi possível carregar os arquivos técnicos')).toBeInTheDocument();
  });

  it('o botão de tentar de novo relê a lista', () => {
    render(<JobInstructionsTab techniqueId="tec-1" />);

    fireEvent.click(screen.getByRole('button', { name: /tentar novamente/i }));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('sem documento e sem erro, não mostra a seção nem o aviso', () => {
    estado.comErro = false;
    render(<JobInstructionsTab techniqueId="tec-1" />);

    expect(screen.queryByText('Arquivos e Desenhos Técnicos')).toBeNull();
    expect(screen.queryByText('Não foi possível carregar os arquivos técnicos')).toBeNull();
  });

  it('o download usa a URL assinada do balde privado', async () => {
    estado.comErro = false;
    estado.documentos = [
      {
        id: 'doc-1',
        title: 'Desenho técnico',
        file_url: 'technical-documents/desenho.pdf',
        file_name: 'desenho.pdf',
        file_size: 1024 * 1024,
        file_type: 'application/pdf',
      },
    ];

    render(<JobInstructionsTab techniqueId="tec-1" />);

    await waitFor(() => {
      expect(screen.getByRole('link')).toHaveAttribute(
        'href',
        'https://exemplo.supabase.co/storage/v1/object/sign/technical-documents/desenho.pdf?token=abc',
      );
    });
    expect(screen.getByRole('link')).toHaveAttribute('download', 'desenho.pdf');
  });

  // Refetch que falha (foco da janela, reconexao) mantem as linhas da ultima
  // leitura boa: avisar sem esconder o que ja estava na tela.
  it('no erro, mantém na tela os arquivos da última leitura boa', () => {
    estado.comErro = true;
    estado.documentos = [
      {
        id: 'doc-1',
        title: 'Desenho técnico',
        file_url: 'technical-documents/desenho.pdf',
        file_name: 'desenho.pdf',
        file_size: 1024 * 1024,
        file_type: 'application/pdf',
      },
    ];

    render(<JobInstructionsTab techniqueId="tec-1" />);

    expect(screen.getByText('Não foi possível carregar os arquivos técnicos')).toBeInTheDocument();
    expect(screen.getByText('Desenho técnico')).toBeInTheDocument();
  });
});
