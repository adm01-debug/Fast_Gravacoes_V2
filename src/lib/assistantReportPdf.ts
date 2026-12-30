import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { TechnicalMessage } from '@/hooks/useTechnicalConversations';

/**
 * O botao "Exportar SPC" da pagina do assistente tecnico mostrava um toast de
 * sucesso e o arquivo nunca existia. Aqui o relatorio e gerado de verdade a
 * partir das mensagens ja carregadas na tela (nenhuma chamada extra ao banco).
 */

export function nomeDoArquivoRelatorioSPC(titulo?: string | null): string {
  const data = new Date().toISOString().slice(0, 10);
  const limpo = (titulo ?? 'conversa')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'conversa';
  return `REL_SPC_${data}_${limpo}.pdf`;
}

export interface ConversationPdfInput {
  title: string;
  messages: TechnicalMessage[];
  companyName?: string;
}

export async function exportConversationPdf({
  title,
  messages,
  companyName = 'Fast Gravações',
}: ConversationPdfInput): Promise<void> {
  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const larguraUtil = pageWidth - margin * 2;
  let y = 0;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Relatório do Assistente Técnico (SPC)', margin, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  y = 34;
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(safe(title), margin, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(`${companyName} - emitido em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`, margin, y);
  doc.text(`${messages.length} mensagen${messages.length === 1 ? 'm' : 's'}`, margin, y + 5);
  y += 12;
  doc.setDrawColor(220, 220, 220);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  for (const mensagem of messages) {
    const autor = mensagem.role === 'assistant' ? 'Assistente' : 'Operador';
    const quando = format(new Date(mensagem.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR });

    if (y > pageHeight - 30) {
      doc.addPage();
      y = margin;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(mensagem.role === 'assistant' ? 30 : 15, mensagem.role === 'assistant' ? 90 : 100, mensagem.role === 'assistant' ? 200 : 160);
    doc.text(`${autor} - ${quando}`, margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(20, 20, 20);
    const linhas = doc.splitTextToSize(safe(mensagem.content), larguraUtil);
    for (const linha of linhas as string[]) {
      if (y > pageHeight - 20) {
        doc.addPage();
        y = margin;
      }
      doc.text(linha, margin, y);
      y += 4.6;
    }
    y += 5;
  }

  const totalPaginas = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= totalPaginas; pagina++) {
    doc.setPage(pagina);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(`Página ${pagina} de ${totalPaginas}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }

  doc.save(nomeDoArquivoRelatorioSPC(title));
}

function safe(value: string | null | undefined): string {
  return (value ?? '').replace(/\r\n?/g, '\n');
}
