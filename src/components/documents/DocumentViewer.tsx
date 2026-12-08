import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { TechnicalDocument, useDocumentVersions } from '@/hooks/useDocuments';
import { History, Loader2, ChevronDown } from 'lucide-react';
import { useStoredFileUrl } from '@/lib/useStoredFileUrl';
import { isStorageDisplayUrl } from '@/lib/storageUrl';
import { StoredEvidenceImage } from '@/components/common/StoredEvidenceImage';

interface DocumentViewerProps {
  document: TechnicalDocument | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DocumentViewer({ document, open, onOpenChange }: DocumentViewerProps) {
  // Hooks antes de qualquer return: a URL assinada do documento e pedida na
  // abertura, e nao mais lida de uma assinatura gravada no banco (etapa 021).
  const hookFileUrl = useStoredFileUrl(document?.file_url, 'technical-documents');
  const { data: versoes, isLoading: carregandoVersoes, isError: erroVersoes } = useDocumentVersions(document?.id ?? null);
  if (!document) return null;
  const resolvedFileUrl = isStorageDisplayUrl(hookFileUrl) ? hookFileUrl : '';

  const isImage = document.file_type?.startsWith('image/');
  const isPDF = document.file_type === 'application/pdf';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            {document.title}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Visualização do documento {document.title}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{document.file_type || 'Documento'}</Badge>
            {document.status && (
              <Badge variant={document.status === 'approved' ? 'default' : 'secondary'}>
                {document.status === 'approved' ? 'Aprovado' : document.status === 'pending' ? 'Pendente' : document.status}
              </Badge>
            )}
            {document.version && (
              <Badge variant="outline">v{document.version}</Badge>
            )}
          </div>

          {document.description && (
            <p className="text-sm text-muted-foreground">{document.description}</p>
          )}

          <div className="rounded-lg border bg-muted/30 p-4">
            {isImage && document.file_url ? (
              <StoredEvidenceImage
                stored={document.file_url}
                bucket="technical-documents"
                alt={document.title}
                className="max-w-full max-h-[50vh] object-contain mx-auto rounded"
              />
            ) : isPDF && document.file_url ? (
              <iframe
                src={resolvedFileUrl}
                className="w-full h-[50vh] rounded"
                title={document.title}
              />
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <FileText className="h-16 w-16 mb-4 opacity-50" />
                <p className="text-sm">Pré-visualização não disponível para este tipo de arquivo</p>
              </div>
            )}
          </div>

          <div className="text-xs text-muted-foreground space-y-1">
            {document.created_at && (
              <p>Criado em: {format(new Date(document.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}</p>
            )}
            {document.file_size && (
              <p>Tamanho: {(document.file_size / 1024).toFixed(1)} KB</p>
            )}
          </div>

          <details className="rounded-lg border">
            <summary className="flex items-center gap-2 px-4 py-3 text-sm font-medium cursor-pointer select-none">
              <History className="h-4 w-4 text-primary" aria-hidden="true" />
              Histórico de versões
              {versoes && versoes.length > 0 && (
                <Badge variant="secondary" className="text-xs px-1.5 h-5">{versoes.length}</Badge>
              )}
              <ChevronDown className="h-4 w-4 ml-auto opacity-60" aria-hidden="true" />
            </summary>
            <div className="px-4 pb-4 pt-1">
              {carregandoVersoes ? (
                <p className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Carregando versões...
                </p>
              ) : erroVersoes ? (
                <p className="text-xs text-muted-foreground py-2">
                  Não foi possível carregar o histórico de versões. Tente abrir novamente o documento.
                </p>
              ) : !versoes || versoes.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">
                  Este documento nunca foi substituído — não há versões anteriores.
                </p>
              ) : (
                <ul className="divide-y divide-border/60">
                  {versoes.map((versao) => (
                    <li key={versao.id} className="py-2 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium">v{versao.version}</span>
                        <span className="text-[11px] text-muted-foreground">
                          {format(new Date(versao.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                        </span>
                      </div>
                      {versao.change_notes && (
                        <p className="text-[11px] text-muted-foreground">{versao.change_notes}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </details>

          {document.file_url && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href={resolvedFileUrl || undefined} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Abrir em nova aba
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={resolvedFileUrl || undefined} download={document.file_name}>
                  <Download className="h-4 w-4 mr-2" />
                  Download
                </a>
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
