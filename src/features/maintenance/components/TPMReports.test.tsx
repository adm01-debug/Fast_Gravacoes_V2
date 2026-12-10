import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/dom';
import { TPMReports } from './TPMReports';

// Registro recente, com `photos` vazio como o banco real entrega: a RPC
// complete_maintenance_record nunca preenche maintenance_records.photos.
const record = {
  id: 'rec-11111111-2222-3333',
  machine_id: 'm1',
  maintenance_type_id: 'preventiva',
  performed_by_name: 'Téc. Ana',
  status: 'approved',
  started_at: new Date().toISOString(),
  downtime_minutes: 30,
  total_cost: 100,
  notes: 'ok',
  photos: [],
  machine: { name: 'Máquina A', code: 'M-01' },
};

type QueryResult = { data: unknown[] | null; error: { message: string } | null };

let responsesResult: QueryResult = { data: [], error: null };
let alertsResult: QueryResult = { data: [], error: null };

const zipFiles: string[] = [];
const toastSuccess = vi.fn();
const toastWarning = vi.fn();
const toastError = vi.fn();
const toastInfo = vi.fn();
const resolveStoredFileUrlMock = vi.fn();
const fetchMock = vi.fn();

vi.mock('@/features/maintenance/hooks/useTPM', () => ({
  useTPM: () => ({
    machines: [{ id: 'm1', name: 'Máquina A', code: 'M-01' }],
    records: [record],
    maintenanceTypes: [{ id: 'preventiva', name: 'Preventiva' }],
  }),
}));

vi.mock('@/features/production', () => ({
  useMTBFMTTR: () => ({
    metrics: [],
    summary: { averageMTBF: 0, averageMTTR: 0, averageAvailability: 100, totalFailures: 0 },
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    warning: (...args: unknown[]) => toastWarning(...args),
    error: (...args: unknown[]) => toastError(...args),
    info: (...args: unknown[]) => toastInfo(...args),
  },
}));

vi.mock('@/lib/storage', () => ({
  resolveStoredFileUrl: (...args: unknown[]) => resolveStoredFileUrlMock(...args),
}));

vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const builder = {
        select: () => builder,
        in: () => builder,
        not: () => builder,
        then: (resolve: (value: QueryResult) => unknown) =>
          Promise.resolve(table === 'maintenance_item_responses' ? responsesResult : alertsResult).then(resolve),
      };
      return builder;
    },
  },
}));

vi.mock('jszip', () => {
  const makeFolder = (prefix: string) => ({
    folder: (name: string) => makeFolder(`${prefix}${name}/`),
    file: (name: string) => {
      zipFiles.push(`${prefix}${name}`);
    },
  });
  return {
    default: class {
      folder(name: string) {
        return makeFolder(`${name}/`);
      }
      file(name: string) {
        zipFiles.push(name);
      }
      async generateAsync() {
        return new Blob(['zip']);
      }
    },
  };
});

function clickZIP() {
  render(<TPMReports />);
  fireEvent.click(screen.getByRole('button', { name: /ZIP/i }));
}

describe('TPMReports — ZIP de auditoria', () => {
  beforeEach(() => {
    zipFiles.length = 0;
    vi.clearAllMocks();
    responsesResult = { data: [], error: null };
    alertsResult = { data: [], error: null };
    resolveStoredFileUrlMock.mockImplementation((stored: string) => Promise.resolve(`https://signed.test/${stored}`));
    fetchMock.mockResolvedValue({ ok: true, status: 200, blob: async () => new Blob(['foto']) });
    vi.stubGlobal('fetch', fetchMock);
  });

  it('inclui as fotos de maintenance_item_responses e tpm_execution_alerts', async () => {
    responsesResult = { data: [{ record_id: record.id, photo_url: 'uid/resposta.jpg' }], error: null };
    alertsResult = { data: [{ execution_id: record.id, evidence_urls: ['uid/alerta.jpg'] }], error: null };

    clickZIP();

    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());

    expect(zipFiles).toEqual([
      'relatorio_execucoes.csv',
      'evidencias_fotograficas/manutencao_rec-1111/evidencia_1.jpg',
      'evidencias_fotograficas/manutencao_rec-1111/evidencia_2.jpg',
    ]);
    // Balde privado: cada evidência passa por URL assinada antes do download,
    // no balde da sua origem (foto de checklist x evidência de alerta).
    expect(resolveStoredFileUrlMock).toHaveBeenCalledWith('uid/resposta.jpg', 'tpm-evidences');
    expect(resolveStoredFileUrlMock).toHaveBeenCalledWith('uid/alerta.jpg', 'execution-evidence');
    expect(fetchMock).toHaveBeenCalledWith('https://signed.test/uid/resposta.jpg');
    expect(toastSuccess).toHaveBeenCalledWith('Arquivo ZIP gerado com 2 evidência(s) fotográfica(s)!');
  });

  it('conta como falha a evidência que não conseguiu URL assinada', async () => {
    // resolveStoredFileUrl devolve o caminho gravado quando a assinatura falha:
    // baixar isso traria o HTML do app disfarçado de foto.
    responsesResult = { data: [{ record_id: record.id, photo_url: 'uid/sem-assinatura.jpg' }], error: null };
    resolveStoredFileUrlMock.mockResolvedValue('uid/sem-assinatura.jpg');

    clickZIP();

    await waitFor(() => expect(toastWarning).toHaveBeenCalled());

    expect(fetchMock).not.toHaveBeenCalled();
    expect(zipFiles).toEqual(['relatorio_execucoes.csv']);
    expect(toastWarning).toHaveBeenCalledWith('ZIP gerado com 0 de 1 evidências: 1 não puderam ser baixadas.');
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('avisa em vez de dizer sucesso quando não há nenhuma evidência', async () => {
    clickZIP();

    await waitFor(() => expect(toastWarning).toHaveBeenCalled());

    expect(toastWarning).toHaveBeenCalledWith(
      'ZIP gerado sem evidências fotográficas: nenhum registro do período tem foto.',
    );
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(zipFiles).toEqual(['relatorio_execucoes.csv']);
  });

  it('avisa quando o download de uma evidência falha', async () => {
    responsesResult = {
      data: [
        { record_id: record.id, photo_url: 'uid/ok.jpg' },
        { record_id: record.id, photo_url: 'uid/sumiu.jpg' },
      ],
      error: null,
    };
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('sumiu')) return { ok: false, status: 404, blob: async () => new Blob() };
      return { ok: true, status: 200, blob: async () => new Blob(['foto']) };
    });

    clickZIP();

    await waitFor(() => expect(toastWarning).toHaveBeenCalled());

    expect(toastWarning).toHaveBeenCalledWith('ZIP gerado com 1 de 2 evidências: 1 não puderam ser baixadas.');
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('avisa quando a consulta das evidências falha', async () => {
    responsesResult = { data: null, error: { message: 'permission denied' } };

    clickZIP();

    await waitFor(() => expect(toastError).toHaveBeenCalled());

    expect(toastError).toHaveBeenCalledWith('Não foi possível ler as evidências fotográficas do banco.');
    expect(toastWarning).toHaveBeenCalledWith(
      'ZIP gerado sem evidências fotográficas: falha ao consultar as fotos.',
    );
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});
