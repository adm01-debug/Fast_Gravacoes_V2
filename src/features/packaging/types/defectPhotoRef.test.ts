import { describe, it, expect, vi } from 'vitest';
import { createElement } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { DefectTriageForm } from '../components/DefectTriageForm';
import {
  DEFECT_PHOTO_REF_MESSAGE,
  defectPhotoRefSchema,
  defectTriageResolver,
} from './defectPhotoRef';
import type { DefectTriageFormInput } from './packaging.schema';

const enviarFoto = vi.fn();
vi.mock('../services/packagingService', () => ({
  packagingService: { uploadDefectPhoto: (...a: unknown[]) => enviarFoto(...a) },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
// A.18.122 (e1aa3be3) deu rascunho por usuario ao formulario: ele passou a
// chamar useAuth, posterior a este teste.
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'usuario-de-teste' } }) }));

// O upload devolve o caminho do objeto (packagingService.uploadDefectPhoto),
// nao uma URL. O esquema compartilhado ainda exige URL no photo_url, entao o
// registro de defeito com foto travava com "Invalid URL" e o retrabalho nao
// abria.
const CAMINHO = '11111111-1111-4111-8111-111111111111/packaging/7c1d/9f2e-foto.jpg';
const URL_LEGADA = 'https://exemplo.supabase.co/storage/v1/object/sign/production-photos/a/b.jpg';

const defeitoBase = {
  quantity: 3,
  defect_type: 'print_misalignment',
  severity: 'minor',
  decision: 'discard',
  photo_url: '',
  notes: '',
  loss_reason: '',
} as const;

const opcoesResolver = { fields: {}, shouldUseNativeValidation: false };

function resolver(values: Partial<DefectTriageFormInput>) {
  return defectTriageResolver(
    { ...defeitoBase, ...values } as DefectTriageFormInput,
    undefined,
    opcoesResolver as Parameters<typeof defectTriageResolver>[2]
  );
}

describe('defectPhotoRefSchema', () => {
  it('aceita o caminho que o upload devolve', () => {
    expect(defectPhotoRefSchema.safeParse(CAMINHO).success).toBe(true);
  });

  it('aceita URL legada http(s)', () => {
    expect(defectPhotoRefSchema.safeParse(URL_LEGADA).success).toBe(true);
    expect(defectPhotoRefSchema.safeParse('http://exemplo/foto.jpg').success).toBe(true);
  });

  it('aceita vazio (foto opcional)', () => {
    expect(defectPhotoRefSchema.safeParse('').success).toBe(true);
  });

  it('recusa valor que nao e caminho nem URL http(s)', () => {
    for (const invalido of [
      'javascript:alert(1)',
      'foto.jpg',
      'nao-uuid/packaging/7c1d/foto.jpg',
      '11111111-1111-4111-8111-111111111111/maintenance/7c1d/foto.jpg',
      '11111111-1111-4111-8111-111111111111/packaging/../foto.jpg',
    ]) {
      const r = defectPhotoRefSchema.safeParse(invalido);
      expect(r.success, `deveria recusar ${invalido}`).toBe(false);
      if (!r.success) expect(r.error.issues[0].message).toBe(DEFECT_PHOTO_REF_MESSAGE);
    }
  });
});

describe('defectTriageResolver', () => {
  // Caso que falhava: critico com foto anexada era reprovado com "Invalid URL".
  it('aprova defeito critico com o caminho do storage e preserva o valor', async () => {
    const r = await resolver({ severity: 'critical', photo_url: CAMINHO });
    expect(r.errors).toEqual({});
    expect((r.values as { photo_url: string }).photo_url).toBe(CAMINHO);
  });

  it('aprova retrabalho com o caminho do storage', async () => {
    const r = await resolver({ decision: 'rework', photo_url: CAMINHO });
    expect(r.errors).toEqual({});
    expect((r.values as { photo_url: string }).photo_url).toBe(CAMINHO);
  });

  it('aprova URL legada', async () => {
    const r = await resolver({ severity: 'critical', photo_url: URL_LEGADA });
    expect(r.errors).toEqual({});
  });

  // As regras cruzadas do esquema compartilhado continuam valendo.
  it('mantem foto obrigatoria para critico sem foto', async () => {
    const r = await resolver({ severity: 'critical' });
    expect(r.errors.photo_url?.message).toMatch(/crítico/i);
  });

  it('mantem observacao obrigatoria ao aceitar com nota, mesmo com caminho', async () => {
    const r = await resolver({ decision: 'accept_with_note', photo_url: CAMINHO });
    expect(r.errors.notes?.message).toMatch(/obrigatória/i);
  });

  it('recusa referencia invalida com mensagem propria', async () => {
    const r = await resolver({ photo_url: 'javascript:alert(1)' });
    expect(r.errors.photo_url?.message).toBe(DEFECT_PHOTO_REF_MESSAGE);
    expect(r.values).toEqual({});
  });
});

// Prova de que o formulario que o usuario abre (/packaging -> PackagingDashboard
// -> PackagingTaskDetail) usa o resolver local: com o resolver compartilhado o
// caminho do upload reprovava com "Invalid URL" embaixo do campo de foto.
describe('DefectTriageForm', () => {
  it('nao reprova a foto quando o upload devolve o caminho do storage', async () => {
    enviarFoto.mockResolvedValue(CAMINHO);
    const onSubmit = vi.fn();
    render(createElement(DefectTriageForm, { taskId: 'tarefa-1', onSubmit }));

    const campo = screen.getByLabelText(/^Foto/) as HTMLInputElement;
    await act(async () => {
      fireEvent.change(campo, {
        target: { files: [new File(['x'], 'foto.jpg', { type: 'image/jpeg' })] },
      });
    });
    expect(screen.getByText('Foto anexada.')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Registrar defeito/i }));
    });

    // A validacao rodou (a decisao segue pendente, bloqueio legitimo) e o campo
    // de foto nao tem erro nenhum.
    expect(document.querySelectorAll('p.text-destructive').length).toBeGreaterThan(0);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(campo.closest('div')?.querySelector('p.text-destructive')).toBeNull();
  });
});
