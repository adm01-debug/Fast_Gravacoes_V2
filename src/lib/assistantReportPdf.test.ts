import { describe, it, expect, vi, beforeEach } from 'vitest';

const save = vi.fn();
const text = vi.fn();
const splitTextToSize = vi.fn((valor: string) => [valor]);

vi.mock('jspdf', () => ({
  default: vi.fn().mockImplementation(function () {
    return {
      internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
      setFillColor: vi.fn(),
      setDrawColor: vi.fn(),
      setTextColor: vi.fn(),
      setFont: vi.fn(),
      setFontSize: vi.fn(),
      rect: vi.fn(),
      line: vi.fn(),
      text,
      splitTextToSize,
      addPage: vi.fn(),
      setPage: vi.fn(),
      getNumberOfPages: () => 1,
      save,
    };
  }),
}));

const { exportConversationPdf, nomeDoArquivoRelatorioSPC } = await import('./assistantReportPdf');

function mensagem(role: 'user' | 'assistant', content: string, created_at = '2026-12-05T10:00:00.000Z') {
  return { id: crypto.randomUUID(), conversation_id: 'c1', role, content, created_at };
}

describe('relatorio do assistente tecnico em PDF', () => {
  beforeEach(() => {
    save.mockClear();
    text.mockClear();
  });

  it('grava o arquivo com as mensagens da conversa', async () => {
    await exportConversationPdf({
      title: 'Serigrafia',
      messages: [mensagem('user', 'Qual a cura da tinta?'), mensagem('assistant', '160 graus por 30 segundos.')],
    });

    const conteudo = text.mock.calls.map((chamada) => chamada[0]).join('\n');
    expect(conteudo).toContain('Qual a cura da tinta?');
    expect(conteudo).toContain('160 graus por 30 segundos.');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0]).toMatch(/^REL_SPC_/);
  });

  it('nunca gera arquivo vazio quando a conversa nao tem mensagens', async () => {
    await exportConversationPdf({ title: 'Vazia', messages: [] });
    expect(save).toHaveBeenCalledTimes(1);
    const conteudo = text.mock.calls.map((chamada) => chamada[0]).join('\n');
    expect(conteudo).toContain('0 mensagens');
  });

  it('monta nome de arquivo sem acento nem barra', () => {
    const nome = nomeDoArquivoRelatorioSPC('Gravação/Laser - 2ª etapa');
    expect(nome).toMatch(/^REL_SPC_\d{4}-\d{2}-\d{2}_/);
    expect(nome).not.toMatch(/[\u0300-\u036f/]/);
    expect(nome.endsWith('.pdf')).toBe(true);
  });
});
