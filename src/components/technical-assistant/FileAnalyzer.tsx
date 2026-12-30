import { useRef, useState } from 'react';
import { Upload, FileText, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  LIMITE_DOCUMENTO,
  ACCEPT_ANEXO,
  lerDocumento,
  type DocumentoAnalisado,
} from './lerDocumento';


/**
 * A.11.29: o componente entregava o `File` cru e quem chamava so guardava o
 * nome — o anexo nunca chegava ao assistente. Agora o conteudo e' lido aqui:
 *
 *  - arquivo de texto (txt, md, csv, log, json, codigo): texto puro;
 *  - PDF textual: extrai o texto das strings do PDF (fluxo TJ/Tj); PDF
 *    escaneado nao tem texto e o usuario e' avisado a colar a descricao;
 *  - imagem: nao da' para ler pixels no navegador sem OCR, entao vai a
 *    referencia do arquivo e a instrucao de descrever o que precisa.
 *
 * O texto resultante entra no `customKnowledge` do technical-assistant, canal
 * que a função já aceita (até 20 mil caracteres) e que estava sem uso.
 */

interface FileAnalyzerProps {
  onFileProcessed: (documento: DocumentoAnalisado) => void;
  onRemove?: () => void;
  /** Documento já anexado — mostra o resumo no lugar da área de upload. */
  documento?: DocumentoAnalisado | null;
}

export function FileAnalyzer({ onFileProcessed, onRemove, documento }: FileAnalyzerProps) {
  const [dragActive, setDragActive] = useState(false);
  const [lendo, setLendo] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setLendo(true);
    try {
      const analisado = await lerDocumento(file);
      if (analisado.caracteres > LIMITE_DOCUMENTO) {
        toast.warning(`"${file.name}" é grande: usei os primeiros 20 mil caracteres.`);
      }
      onFileProcessed(analisado);
      if (analisado.caracteres === 0) {
        toast.info('O arquivo não tem texto legível — complete a mensagem descrevendo o conteúdo.');
      }
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível ler o arquivo');
    } finally {
      setLendo(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  if (documento) {
    return (
      <div className="p-3 flex items-start gap-2" role="status" aria-live="polite">
        <FileText className="h-4 w-4 mt-0.5 text-primary shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium truncate">{documento.nome}</p>
          <p className="text-xs text-muted-foreground">
            {documento.tipo === 'imagem'
              ? 'Imagem anexada — descreva o conteúdo'
              : `${documento.caracteres.toLocaleString('pt-BR')} caracteres lidos`}
          </p>
        </div>
        {onRemove && (
          <Button variant="ghost" size="icon" className="max-md:h-11 max-md:w-11" onClick={onRemove} aria-label="Remover documento anexado">
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'border-2 border-dashed rounded-xl p-6 m-2 flex flex-col items-center justify-center gap-3 transition-colors',
        dragActive ? 'border-primary bg-primary/5' : 'border-border',
      )}
      onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        const arquivo = e.dataTransfer.files?.[0];
        if (arquivo) void handleFile(arquivo);
      }}
    >
      {lendo ? <Loader2 className="h-8 w-8 text-primary animate-spin" /> : <Upload className="h-8 w-8 text-muted-foreground" />}
      <div className="text-center">
        <p className="text-sm font-medium">Arraste manuais ou fotos</p>
        <p className="text-xs text-muted-foreground">PDF, texto ou imagem (JPG/PNG)</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ANEXO}
        className="hidden"
        id="file-upload"
        onChange={(e) => { const arquivo = e.target.files?.[0]; if (arquivo) void handleFile(arquivo); }}
      />
      <Button variant="secondary" size="sm" disabled={lendo} onClick={() => inputRef.current?.click()}>
        {lendo ? 'Lendo…' : 'Selecionar Arquivo'}
      </Button>
    </div>
  );
}
