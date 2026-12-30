import { useId, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AlertCircle, FileUp, Loader2 } from 'lucide-react';
import { TechnicalDocument, useCreateDocumentVersion } from '@/hooks/useDocuments';
import { DOCUMENT_EXTENSOES, formatFileSize, recusaDeArquivoTecnico } from '@/lib/documentFileLimits';

interface DocumentVersionModalProps {
  document: TechnicalDocument | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * A.12.5 — substitui o arquivo de um documento tecnico por uma nova versao.
 * A versao atual vai para o historico (aba "Historico de versoes" do viewer) e
 * o documento volta a "pendente" ate ser aprovado de novo.
 */
export function DocumentVersionModal({ document, open, onOpenChange }: DocumentVersionModalProps) {
  const campoUid = useId();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [notas, setNotas] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const criarVersao = useCreateDocumentVersion();

  // Fecha por qualquer caminho (botão, Esc, clique fora) e limpa o formulário
  // sem setState dentro de efeito.
  const aoMudarAbertura = (aberto: boolean) => {
    if (!aberto) {
      setArquivo(null);
      setNotas('');
      setErro(null);
    }
    onOpenChange(aberto);
  };

  if (!document) return null;

  const escolher = (e: React.ChangeEvent<HTMLInputElement>) => {
    const escolhido = e.target.files?.[0];
    if (!escolhido) return;
    const recusa = recusaDeArquivoTecnico(escolhido);
    if (recusa) {
      setErro(recusa);
      setArquivo(null);
      e.target.value = '';
      return;
    }
    setErro(null);
    setArquivo(escolhido);
  };

  const enviar = () => {
    if (!arquivo) return;
    criarVersao.mutate(
      { documentId: document.id, file: arquivo, changeNotes: notas.trim() || undefined },
      { onSuccess: () => aoMudarAbertura(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={aoMudarAbertura}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Nova versão de documento</DialogTitle>
          <DialogDescription>
            {`"${document.title}" está na versão ${document.version}. O arquivo atual vai para o histórico e a nova versão entra como pendente de aprovação.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-3">
          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-arquivo`}>Novo arquivo</Label>
            <input
              ref={inputRef}
              id={`${campoUid}-arquivo`}
              type="file"
              accept={DOCUMENT_EXTENSOES.join(',')}
              className="sr-only"
              onChange={escolher}
            />
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
                <FileUp className="h-4 w-4 mr-2" />
                Escolher arquivo
              </Button>
              <span className="text-xs text-muted-foreground truncate">
                {arquivo ? `${arquivo.name} · ${formatFileSize(arquivo.size)}` : 'PDF ou imagem, até 20 MB'}
              </span>
            </div>
            {erro && (
              <p className="flex items-center gap-1 text-xs text-destructive">
                <AlertCircle className="h-3 w-3" aria-hidden="true" />
                {erro}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${campoUid}-notas`}>O que mudou nesta versão</Label>
            <Textarea
              id={`${campoUid}-notas`}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ex.: medidas corrigidas conforme revisão do cliente"
              rows={3}
            />
            <p className="text-[11px] text-muted-foreground">
              Opcional. Aparece no histórico de versões do documento.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => aoMudarAbertura(false)} disabled={criarVersao.isPending}>
            Cancelar
          </Button>
          <Button onClick={enviar} disabled={!arquivo || criarVersao.isPending}>
            {criarVersao.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden="true" />
                Enviando...
              </>
            ) : (
              'Enviar nova versão'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
