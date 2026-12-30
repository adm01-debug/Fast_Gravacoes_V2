import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

// Prova do achado: a coluna `shift_occurrences.photos` (text[]) existia, o
// balde `production-photos` ja era usado, mas a tela gravava `photos: []` fixo
// e nunca exibia foto nenhuma. A evidencia do incidente ficava de fora.

const mutateAsync = vi.fn();
const uploadOwnedFile = vi.fn();
const validateFileMagicBytes = vi.fn();
const compressImage = vi.fn();

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
// Mock acrescentado na integracao: a #515 passou a amarrar a ocorrencia a
// passagem de turno do operador e trouxe `useAuth` para esta tela, que a #559
// (escrita em paralelo) ainda nao mockava.
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/lib/storage', () => ({ uploadOwnedFile: (...a: unknown[]) => uploadOwnedFile(...a) }));
vi.mock('@/lib/file-validation', () => ({ validateFileMagicBytes: (...a: unknown[]) => validateFileMagicBytes(...a) }));
// A.1.11: a tela recomprime antes de subir e envia em paralelo; aqui a compressao
// e identidade e o limite roda com Promise.all para o teste nao depender de canvas.
vi.mock('@/lib/imageCompression', () => ({
  compressImage: (...a: unknown[]) => compressImage(...a),
  mapComLimite: async (itens: readonly unknown[], _l: number, tarefa: (i: unknown, n: number) => Promise<unknown>) =>
    Promise.all(itens.map(tarefa)),
}));

// A imagem real pede URL assinada ao Supabase; aqui so o caminho gravado importa.
vi.mock('@/components/common/StoredEvidenceImage', () => ({
  StoredEvidenceImage: ({ stored, alt }: { stored: string; alt: string }) => <img src={stored} alt={alt} />,
}));

vi.mock('@/hooks/useShiftHandover', () => ({
  useShiftOccurrences: () => ({ data: [], isLoading: false }),
  useShiftHandoverMutations: () => ({
    addOccurrence: { mutateAsync, isPending: false },
    resolveOccurrence: { mutateAsync: vi.fn(), isPending: false },
  }),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === 'machines-active'
      ? [{ id: 'maq-1', name: 'Laser Alpha', code: 'MQ-01' }]
      : { id: 'handover-1' },
  }),
}));

// Dialog real usa portal e estado proprio; o stub deixa o formulario sempre no DOM.
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogHeader: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogTitle: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogDescription: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  DialogTrigger: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));
vi.mock('@/components/ui/select', () => ({
  Select: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectTrigger: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectValue: () => <span />,
  SelectContent: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  SelectItem: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}));

import OccurrencesPanel from './OccurrencesPanel';
import { OccurrenceItem } from './occurrences/OccurrenceItem';
import type { ShiftOccurrence } from '@/hooks/shift-handover/shiftHandoverTypes';

const OCORRENCIA: ShiftOccurrence = {
  id: 'occ-1',
  handover_id: 'handover-1',
  occurrence_type: 'safety',
  severity: 'critical',
  title: 'Guarda de proteção aberta',
  description: 'Operador encontrou a guarda destravada',
  machine_id: null,
  job_id: null,
  occurred_at: '2026-12-01T10:00:00Z',
  resolution: null,
  resolved_at: null,
  resolved_by: null,
  photos: ['uid-1/occurrences/guarda-1.jpg', 'uid-1/occurrences/guarda-2.jpg'],
  created_at: '2026-12-01T10:00:00Z',
};

describe('fotos na ocorrência de turno', () => {
  beforeEach(() => {
    mutateAsync.mockReset().mockResolvedValue(undefined);
    uploadOwnedFile.mockReset().mockResolvedValue({ path: 'uid-1/occurrences/evidencia.jpg', signedUrl: 'https://exemplo/evidencia.jpg' });
    validateFileMagicBytes.mockReset().mockResolvedValue({ isValid: true });
    compressImage.mockReset().mockImplementation(async (f: File) => f);
  });

  it('anexa a foto e grava o caminho em photos no insert', async () => {
    const { container } = render(<OccurrencesPanel />);

    fireEvent.change(screen.getByPlaceholderText('Breve descrição da ocorrência'), { target: { value: 'Guarda aberta' } });
    fireEvent.change(screen.getByPlaceholderText('Descreva em detalhes o que aconteceu...'), { target: { value: 'Guarda destravada no turno da noite' } });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();
    const foto = new File(['bytes'], 'guarda.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [foto] } });

    await waitFor(() => expect(uploadOwnedFile).toHaveBeenCalled());
    expect(uploadOwnedFile.mock.calls[0][0]).toBe('production-photos');

    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({
      photos: ['uid-1/occurrences/evidencia.jpg'],
    });
  });

  it('recusa arquivo que não passa pelos magic bytes e não grava foto', async () => {
    validateFileMagicBytes.mockResolvedValue({ isValid: false, error: 'Tipo de arquivo inválido: application/x-msdownload.' });
    const { container } = render(<OccurrencesPanel />);

    fireEvent.change(screen.getByPlaceholderText('Breve descrição da ocorrência'), { target: { value: 'Teste' } });
    fireEvent.change(screen.getByPlaceholderText('Descreva em detalhes o que aconteceu...'), { target: { value: 'Teste detalhado' } });

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [new File(['MZ'], 'virus.jpg', { type: 'image/jpeg' })] } });

    await waitFor(() => expect(validateFileMagicBytes).toHaveBeenCalled());
    expect(uploadOwnedFile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ photos: [] });
  });

  it('exibe as fotos gravadas na ocorrência da lista', () => {
    render(<OccurrenceItem occurrence={OCORRENCIA} onResolve={vi.fn()} />);

    const imagens = screen.getAllByRole('img');
    const caminhos = imagens.map((img) => img.getAttribute('src'));
    expect(caminhos).toContain('uid-1/occurrences/guarda-1.jpg');
    expect(caminhos).toContain('uid-1/occurrences/guarda-2.jpg');
  });
});

describe('A.1.11 ? fotos da ocorr?ncia comprimidas e enviadas em paralelo', () => {
  beforeEach(() => {
    mutateAsync.mockReset().mockResolvedValue(undefined);
    validateFileMagicBytes.mockReset().mockResolvedValue({ isValid: true });
    compressImage.mockReset().mockImplementation(async (f: File) => f);
    uploadOwnedFile.mockReset().mockImplementation(async (_b: string, path: string) => ({ path, signedUrl: 'https://exemplo/x.jpg' }));
  });

  it('recomprime cada foto e envia todas de uma vez', async () => {
    const { container } = render(<OccurrencesPanel />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const fotos = [
      new File(['a'], 'guarda.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'bancada.png', { type: 'image/png' }),
    ];

    fireEvent.change(fileInput, { target: { files: fotos } });

    await waitFor(() => expect(uploadOwnedFile).toHaveBeenCalledTimes(2));
    expect(compressImage).toHaveBeenCalledTimes(2);
    expect(compressImage.mock.calls.map((c) => (c[0] as File).name)).toEqual(['guarda.jpg', 'bancada.png']);
    expect(uploadOwnedFile.mock.calls.every((c) => c[0] === 'production-photos')).toBe(true);
  });
});
