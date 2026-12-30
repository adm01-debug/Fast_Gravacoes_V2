import { describe, it, expect, vi, beforeEach } from 'vitest';

const upload = vi.fn();
const createSignedUrl = vi.fn();

const rpc = vi.fn();
const update = vi.fn();
const eq = vi.fn();
const inFilter = vi.fn();
const selectAfterIn = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'user-1' } } })) },
    storage: {
      from: () => ({ upload, createSignedUrl }),
    },
    rpc: (...args: unknown[]) => rpc(...args),
    from: () => ({
      update: (...args: unknown[]) => {
        update(...args);
        return {
          eq: (...e: unknown[]) => eq(...e),
          in: (...i: unknown[]) => {
            inFilter(...i);
            return { select: (...s: unknown[]) => selectAfterIn(...s) };
          },
        };
      },
    }),
  },
}));

// A.1.11: a foto e recomprimida antes de subir.
vi.mock('@/lib/imageCompression', () => ({ compressImage: vi.fn(async (f: File) => f) }));

import { packagingService, MAX_DEFECT_PHOTO_BYTES } from './packagingService';
import { compressImage } from '@/lib/imageCompression';

function fileFromBytes(name: string, bytes: number[], type = 'image/jpeg') {
  return new File([new Uint8Array(bytes)], name, { type });
}

// Assinaturas reais: PNG completa (so o magic number nao basta para o file-type
// reconhecer 2.0) e MZ, que e o cabecalho de um .exe.
const PNG_HEADER = [
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
];
const EXE_HEADER = [0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00];

describe('packagingService.uploadDefectPhoto', () => {
  beforeEach(() => {
    upload.mockReset();
    createSignedUrl.mockReset();
    upload.mockResolvedValue({ error: null });
    createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://exemplo/foto.png' } });
  });

  it('recusa executavel renomeado para .jpg sem tocar no storage', async () => {
    const disguised = fileFromBytes('foto.jpg', EXE_HEADER, 'image/jpeg');

    await expect(packagingService.uploadDefectPhoto('task-1', disguised)).rejects.toThrow(
      /Tipo de arquivo inválido|não foi possível/i,
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it('nome com ../ não escapa da pasta da tarefa (AT.104)', async () => {
    const png = fileFromBytes('../../outro-cliente/foto.png', PNG_HEADER, 'image/png');

    const stored = await packagingService.uploadDefectPhoto('task-1', png);

    expect(stored).toMatch(/^user-1\/packaging\/task-1\/[0-9a-f-]{36}\.png$/);
    expect(stored).not.toContain('..');
    expect(stored).not.toContain('outro-cliente');
  });

  it('aceita imagem com assinatura PNG e devolve o caminho do objeto', async () => {
    const png = fileFromBytes('foto.png', PNG_HEADER, 'image/png');

    // Grava o caminho, nao a URL assinada: a assinatura de 30 dias expirava e
    // a evidencia deixava de abrir (etapa 021).
    const stored = await packagingService.uploadDefectPhoto('task-1', png);

    // AT.104: o nome do cliente não vai mais para o caminho — só uuid + extensão.
    expect(stored).toMatch(/^user-1\/packaging\/task-1\/[0-9a-f-]{36}\.png$/);
    expect(stored).not.toContain('foto');
    expect(stored).not.toContain('https://');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  // O balde production-photos recusa acima de 10 MB (migration
  // 20261129260000_etapa023_limites_dos_buckets.sql:18). Sem esta checagem a
  // foto subia inteira pela rede da fabrica para o storage recusar no fim.
  it('recusa foto acima de 10 MB sem tocar no storage', async () => {
    const grande = new File([new Uint8Array(PNG_HEADER)], 'foto.png', { type: 'image/png' });
    Object.defineProperty(grande, 'size', { value: MAX_DEFECT_PHOTO_BYTES + 1 });

    await expect(packagingService.uploadDefectPhoto('task-1', grande)).rejects.toThrow(
      /máximo 10 MB/i,
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it('aceita foto exatamente no limite de 10 MB', async () => {
    const noLimite = new File([new Uint8Array(PNG_HEADER)], 'foto.png', { type: 'image/png' });
    Object.defineProperty(noLimite, 'size', { value: MAX_DEFECT_PHOTO_BYTES });

    await expect(packagingService.uploadDefectPhoto('task-1', noLimite)).resolves.toMatch(
      /^user-1\/packaging\/task-1\//,
    );
    expect(upload).toHaveBeenCalledTimes(1);
  });
});

// Etapa 212: o registro de defeito e o ponto do modulo que mexe em dinheiro —
// decide retrabalho, descarte ou aceite, e incrementa rejected_quantity. A
// corrida de dado que a PR #249 corrigiu vinha de ler-e-depois-escrever; o
// conserto foi fazer tudo numa RPC atomica com chave de idempotencia. Estes
// casos travam esse contrato.
describe('packagingService.recordDefect', () => {
  beforeEach(() => {
    rpc.mockReset();
    rpc.mockResolvedValue({ error: null });
  });

  const form = {
    quantity: 3,
    defect_type: 'scratch' as const,
    severity: 'minor' as const,
    decision: 'discard' as const,
    requestId: 'req-abc',
  };

  it('grava pela RPC atomica, nao por leitura seguida de escrita', async () => {
    await packagingService.recordDefect('task-1', form);

    expect(rpc).toHaveBeenCalledTimes(1);
    const [nome, params] = rpc.mock.calls[0] as [string, Record<string, unknown>];
    expect(nome).toBe('record_packaging_defect');
    expect(params.p_task_id).toBe('task-1');
    expect(params.p_quantity).toBe(3);
    // A chave de idempotencia tem de chegar ao banco: sem ela, um retry do
    // React Query registraria o defeito e a quantidade rejeitada duas vezes.
    expect(params.p_request_id).toBe('req-abc');
    // Nenhuma escrita direta na tabela: a RPC e a unica via.
    expect(update).not.toHaveBeenCalled();
  });

  it('propaga o erro do banco em vez de engolir', async () => {
    rpc.mockResolvedValue({ error: new Error('violates row-level security') });

    await expect(packagingService.recordDefect('task-1', form)).rejects.toThrow(/row-level security/);
  });

  it('manda os campos opcionais como undefined quando vem vazios', async () => {
    await packagingService.recordDefect('task-1', { ...form, photo_url: '', notes: undefined, loss_reason: '' });

    const [, params] = rpc.mock.calls[0] as [string, Record<string, unknown>];
    expect(params.p_photo_url).toBeUndefined();
    expect(params.p_loss_reason).toBeUndefined();
  });
});

describe('packagingService.registerPackaging', () => {
  beforeEach(() => {
    update.mockReset();
    eq.mockReset();
    eq.mockResolvedValue({ error: null });
  });

  it('grava as quantidades e move a tarefa para embalagem', async () => {
    await packagingService.registerPackaging('task-9', {
      package_type: 'caixa',
      packages_count: 2,
      approved_quantity: 100,
      total_weight_kg: 12.5,
      notes: 'duas caixas',
    });

    expect(update).toHaveBeenCalledTimes(1);
    const [patch] = update.mock.calls[0] as [Record<string, unknown>];
    expect(patch.approved_quantity).toBe(100);
    expect(patch.packages_count).toBe(2);
    expect(patch.total_weight_kg).toBe(12.5);
    expect(patch.status).toBe('packaging');
    expect(eq).toHaveBeenCalledWith('id', 'task-9');
  });

  it('grava nulo, nao undefined, quando peso e observacao nao vem', async () => {
    await packagingService.registerPackaging('task-9', {
      package_type: 'caixa',
      packages_count: 1,
      approved_quantity: 50,
    });

    const [patch] = update.mock.calls[0] as [Record<string, unknown>];
    expect(patch.total_weight_kg).toBeNull();
    expect(patch.notes).toBeNull();
  });

  it('propaga o erro do banco', async () => {
    eq.mockResolvedValue({ error: new Error('permission denied') });

    await expect(
      packagingService.registerPackaging('task-9', {
        package_type: 'caixa',
        packages_count: 1,
        approved_quantity: 50,
      }),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('packagingService.bulkAssign (A.7.9/A.7.19)', () => {
  beforeEach(() => {
    update.mockReset();
    inFilter.mockReset();
    selectAfterIn.mockReset();
  });

  it('conta as linhas que o banco atualizou, nao o tamanho da lista enviada', async () => {
    selectAfterIn.mockResolvedValue({ data: [{ id: 'a' }, { id: 'b' }], error: null });

    const atualizadas = await packagingService.bulkAssign(['a', 'b', 'c'], 'user-2');

    expect(atualizadas).toBe(2);
    expect(update).toHaveBeenCalledWith({ assigned_to: 'user-2' });
    expect(inFilter).toHaveBeenCalledWith('id', ['a', 'b', 'c']);
    expect(selectAfterIn).toHaveBeenCalledWith('id');
  });

  it('devolve 0 quando a RLS deixa todas as tarefas de fora', async () => {
    selectAfterIn.mockResolvedValue({ data: [], error: null });

    await expect(packagingService.bulkAssign(['a', 'b'], 'user-2')).resolves.toBe(0);
  });

  it('propaga o erro do banco em vez de devolver a contagem pedida', async () => {
    selectAfterIn.mockResolvedValue({ data: null, error: new Error('permission denied') });

    await expect(packagingService.bulkAssign(['a'], 'user-2')).rejects.toThrow(/permission denied/);
  });

  it('nao chama o banco quando a lista vem vazia', async () => {
    await expect(packagingService.bulkAssign([], 'user-2')).resolves.toBe(0);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('A.1.11 ? foto de defeito recomprimida antes do envio', () => {
  beforeEach(() => {
    upload.mockReset().mockResolvedValue({ error: null });
    vi.mocked(compressImage).mockClear();
  });

  it('comprime o arquivo e sobe a versao comprimida', async () => {
    const original = fileFromBytes('defeito.png', PNG_HEADER);
    const comprimida = new File([new Uint8Array(PNG_HEADER)], 'defeito.jpg', { type: 'image/jpeg' });
    vi.mocked(compressImage).mockResolvedValueOnce(comprimida);

    const path = await packagingService.uploadDefectPhoto('task-1', original);

    expect(vi.mocked(compressImage)).toHaveBeenCalledWith(original);
    expect(upload.mock.calls[0][1]).toBe(comprimida);
    // Extensao derivada do tipo da versao comprimida, nao do nome original.
    expect(path).toMatch(/\.jpg$/);
  });
});
