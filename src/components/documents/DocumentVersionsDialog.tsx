import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { StoredEvidenceLink } from '@/components/common/StoredEvidenceLink';
import { AlertCircle, Download, History, RefreshCw, Upload } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { TechnicalDocument, useDocumentVersions, useDocuments } from '@/hooks/useDocuments';
import { useAuth } from '@/features/auth';

interface DocumentVersionsDialogProps {
  document: TechnicalDocument | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const formatFileSize = (bytes: number) => {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

/**
 * Histórico de versões do documento, com o envio de uma nova versão. Sem esta
 * tela, useDocumentVersions e createVersion não tinham consumidor: quem aprovava
 * não via o que mudou e um documento rejeitado não tinha como ser reenviado.
 */
export function DocumentVersionsDialog({ document, open, onOpenChange }: DocumentVersionsDialogProps) {
  const { role } = useAuth();
  const { createVersion } = useDocuments();
  const versionsQuery = useDocumentVersions(open && document ? document.id : null);

  const [file, setFile] = useState<File | null>(null);
  const [changeNotes, setChangeNotes] = useState('');
  // Remonta o input de arquivo: o valor nativo não some com o estado e deixava
  // o nome do arquivo já enviado na tela, ao lado do botão desabilitado.
  const [fileInputKey, setFileInputKey] = useState(0);

  // A policy "Coordinators can manage versions" (document_versions) aceita
  // apenas coordinator, então o manager vê o histórico mas não envia versão.
  const canCreateVersion = role === 'coordinator';

  const resetForm = () => {
    setFile(null);
    setChangeNotes('');
    setFileInputKey((key) => key + 1);
  };

  const handleCreateVersion = () => {
    if (!document || !file) return;
    createVersion.mutate(
      { documentId: document.id, file, changeNotes: changeNotes.trim() || undefined },
      { onSuccess: resetForm },
    );
  };

  const versions = versionsQuery.data ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetForm();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            Versões do documento
          </DialogTitle>
          <DialogDescription>
            {document
              ? `Histórico de "${document.title}". A versão atual é a v${document.version}.`
              : 'Nenhum documento selecionado.'}
          </DialogDescription>
        </DialogHeader>

        {document && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 rounded-lg border bg-muted/30">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-medium truncate">{document.file_name}</p>
                  <Badge variant="outline">v{document.version}</Badge>
                  <Badge className="bg-primary/10 text-primary border-primary/30">Atual</Badge>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {formatFileSize(document.file_size)} •{' '}
                  {format(new Date(document.updated_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                asChild
                aria-label={`Baixar ${document.file_name}`}
              >
                <StoredEvidenceLink
                  stored={document.file_url}
                  bucket="technical-documents"
                  download={document.file_name}
                >
                  <Download className="h-4 w-4" />
                </StoredEvidenceLink>
              </Button>
            </div>

            <Separator />

            <div className="space-y-2">
              <h3 className="font-medium text-sm">Versões anteriores</h3>

              {versionsQuery.isLoading ? (
                <div className="text-center py-6 text-muted-foreground text-sm">
                  <RefreshCw className="h-5 w-5 mx-auto mb-2 animate-spin" />
                  Carregando versões...
                </div>
              ) : versionsQuery.error ? (
                <div className="text-center py-6 space-y-2">
                  <AlertCircle className="h-8 w-8 text-destructive/30 mx-auto" />
                  <p className="text-sm text-destructive">Não foi possível carregar as versões</p>
                  <p className="text-xs text-muted-foreground">
                    A leitura falhou, então este histórico não mostra o que o documento realmente já teve.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => versionsQuery.refetch()}>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Tentar novamente
                  </Button>
                </div>
              ) : versions.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">
                  Nenhuma versão anterior: este documento está na primeira versão.
                </p>
              ) : (
                <div className="space-y-2">
                  {versions.map((version) => (
                    <div
                      key={version.id}
                      className="flex items-center gap-3 p-3 rounded-lg border"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium truncate">{version.file_name}</p>
                          <Badge variant="outline">v{version.version}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {formatFileSize(version.file_size)} •{' '}
                          {format(new Date(version.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                        </p>
                        {version.change_notes && (
                          <p className="text-xs text-muted-foreground mt-1">{version.change_notes}</p>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        asChild
                        aria-label={`Baixar a versao ${version.version} de ${version.file_name}`}
                      >
                        <StoredEvidenceLink
                          stored={version.file_url}
                          bucket="technical-documents"
                          download={version.file_name}
                        >
                          <Download className="h-4 w-4" />
                        </StoredEvidenceLink>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {canCreateVersion && (
              <>
                <Separator />
                <div className="space-y-3">
                  <h3 className="font-medium text-sm">Enviar nova versão</h3>
                  <div className="space-y-2">
                    <Label htmlFor="document-version-file">Arquivo</Label>
                    <Input
                      key={fileInputKey}
                      id="document-version-file"
                      type="file"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="document-version-notes">O que mudou (opcional)</Label>
                    <Textarea
                      id="document-version-notes"
                      value={changeNotes}
                      onChange={(e) => setChangeNotes(e.target.value)}
                      placeholder="Ex.: cota de dobra corrigida conforme a rejeição."
                      rows={3}
                    />
                  </div>
                  <Button
                    disabled={!file || createVersion.isPending}
                    onClick={handleCreateVersion}
                  >
                    <Upload className="h-4 w-4 mr-2" />
                    Enviar nova versão
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    A nova versão volta o documento para "pendente" e precisa de nova aprovação.
                  </p>
                </div>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
