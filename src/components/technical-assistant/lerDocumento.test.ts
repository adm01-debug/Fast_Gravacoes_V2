import { describe, it, expect } from 'vitest';
import { lerDocumento, extrairTextDePdf, LIMITE_DOCUMENTO } from './lerDocumento';

function arquivo(conteudo: string | Uint8Array, nome: string, tipo: string): File {
  const f = new File([conteudo as BlobPart], nome, { type: tipo });
  return f;
}

describe('A.11.29 — leitura do documento anexado', () => {
  it('lê o conteúdo de um arquivo de texto, não só o nome', async () => {
    const doc = await lerDocumento(arquivo('Temperatura 165 °C, pressão 0,4 MPa', 'manual.txt', 'text/plain'));
    expect(doc.tipo).toBe('texto');
    expect(doc.conteudo).toContain('Temperatura 165');
    expect(doc.caracteres).toBeGreaterThan(0);
  });

  it('trunca no limite aceito pela edge function', async () => {
    const doc = await lerDocumento(arquivo('x'.repeat(LIMITE_DOCUMENTO + 500), 'log.txt', 'text/plain'));
    expect(doc.conteudo).toHaveLength(LIMITE_DOCUMENTO);
    expect(doc.caracteres).toBe(LIMITE_DOCUMENTO + 500);
  });

  it('extrai o texto de um PDF com texto selecionável', () => {
    const pdf = new TextEncoder().encode(
      'BT /F1 12 Tf 72 720 Td (Verificar alinhamento da matriz) Tj ET',
    );
    expect(extrairTextDePdf(pdf)).toBe('Verificar alinhamento da matriz');
  });

  it('avisa quando o PDF não tem texto e quando é imagem', async () => {
    const pdfVazio = await lerDocumento(
      arquivo(new TextEncoder().encode('%PDF-1.4 sem fluxo de texto'), 'scan.pdf', 'application/pdf'),
    );
    expect(pdfVazio.conteudo).toContain('sem texto extraivel');

    const img = await lerDocumento(arquivo('binario', 'peca.png', 'image/png'));
    expect(img.tipo).toBe('imagem');
    expect(img.conteudo).toContain('peca.png');
  });

  it('recusa formato sem leitura possível', async () => {
    await expect(lerDocumento(arquivo('bin', 'planilha.xlsx', 'application/vnd.ms-excel')))
      .rejects.toThrow(/nao suportado/);
  });
});
