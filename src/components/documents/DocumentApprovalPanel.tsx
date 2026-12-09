import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { CheckCircle, XCircle, AlertCircle, History, RefreshCw, ClipboardCheck } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { TechnicalDocument, useDocuments } from '@/hooks/useDocuments';
import { DocumentVersionsDialog } from './DocumentVersionsDialog';
import { useAuth } from '@/features/auth';

interface DocumentApprovalPanelProps {
  technicalSheetId?: string;
}

/**
 * Fila de aprovação dos documentos técnicos. Sem ela, o documento enviado
 * ficava "pendente" para sempre: as mutations approveDocument/rejectDocument
 * existiam no hook e não tinham nenhuma tela, então o operador nunca recebia
 * o arquivo liberado.
 */
export function DocumentApprovalPanel({ technicalSheetId }: DocumentApprovalPanelProps) {
  const { role } = useAuth();
  const { documents, isLoading, error, refetch, approveDocument, rejectDocument } =
    useDocuments(technicalSheetId);

  const [versionsDocumentId, setVersionsDocumentId] = useState<string | null>(null);
  const [rejectingDocument, setRejectingDocument] = useState<TechnicalDocument | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // A policy "Coordinators can manage documents" aceita coordinator E manager.
  const canApprove = role === 'coordinator' || role === 'manager';
  if (!canApprove) return null;

  const pendingDocuments = documents.filter((doc) => doc.status === 'pending');

  // Sempre o registro da query, nunca uma cópia guardada: depois de enviar uma
  // nova versão o snapshot antigo mostraria a versão anterior como "Atual".
  const versionsDocument = versionsDocumentId
    ? documents.find((doc) => doc.id === versionsDocumentId) ?? null
    : null;

  const closeRejection = () => {
    setRejectingDocument(null);
    setRejectionReason('');
  };

  const handleReject = () => {
    if (!rejectingDocument || !rejectionReason.trim()) return;
    rejectDocument.mutate(
      { documentId: rejectingDocument.id, reason: rejectionReason.trim() },
      { onSuccess: closeRejection },
    );
  };

  return (
    <Card className="glass-card">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            Aprovação de Documentos
          </CardTitle>
          {!isLoading && !error && pendingDocuments.length > 0 && (
            <Badge className="bg-warning/10 text-warning border-warning/30">
              {pendingDocuments.length} aguardando
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            <RefreshCw className="h-6 w-6 mx-auto mb-2 animate-spin" />
            Carregando fila de aprovação...
          </div>
        ) : error ? (
          <div className="text-center py-8 space-y-3">
            <AlertCircle className="h-12 w-12 text-destructive/30 mx-auto" />
            <p className="text-destructive">Não foi possível carregar a fila de aprovação</p>
            <p className="text-sm text-muted-foreground">
              A leitura falhou, então esta fila não mostra o que realmente está pendente.
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Tentar novamente
            </Button>
          </div>
        ) : pendingDocuments.length === 0 ? (
          <div className="text-center py-8">
            <CheckCircle className="h-12 w-12 text-success/30 mx-auto mb-3" />
            <p className="text-muted-foreground">Nenhum documento aguardando aprovação</p>
          </div>
        ) : (
          <ScrollArea className="h-[320px]">
            <div className="space-y-2">
              {pendingDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-lg border"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{doc.title}</p>
                    <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                      <span className="truncate">{doc.file_name}</span>
                      <span>•</span>
                      <span>v{doc.version}</span>
                      <span>•</span>
                      <span>{format(new Date(doc.created_at), 'dd/MM/yyyy', { locale: ptBR })}</span>
                    </div>
                    {doc.technical_sheets && (
                      <p className="text-xs text-primary mt-1">
                        Vinculado a: {doc.technical_sheets.title}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setVersionsDocumentId(doc.id)}
                    >
                      <History className="h-4 w-4 mr-1" />
                      Versões
                    </Button>
                    <Button
                      size="sm"
                      disabled={approveDocument.isPending || rejectDocument.isPending}
                      onClick={() => approveDocument.mutate(doc.id)}
                    >
                      <CheckCircle className="h-4 w-4 mr-1" />
                      Aprovar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive"
                      disabled={approveDocument.isPending || rejectDocument.isPending}
                      onClick={() => {
                        setRejectingDocument(doc);
                        setRejectionReason('');
                      }}
                    >
                      <XCircle className="h-4 w-4 mr-1" />
                      Rejeitar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </CardContent>

      <Dialog open={!!rejectingDocument} onOpenChange={(open) => !open && closeRejection()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rejeitar documento</DialogTitle>
            <DialogDescription>
              {rejectingDocument
                ? `Informe por que "${rejectingDocument.title}" foi rejeitado. Quem enviou precisa do motivo para corrigir.`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="document-rejection-reason">Motivo da rejeição</Label>
            <Textarea
              id="document-rejection-reason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Ex.: desenho sem cota de dobra; reenviar com a revisão aprovada."
              rows={4}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeRejection}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={!rejectionReason.trim() || rejectDocument.isPending}
              onClick={handleReject}
            >
              Confirmar rejeição
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DocumentVersionsDialog
        document={versionsDocument}
        open={!!versionsDocument}
        onOpenChange={(open) => !open && setVersionsDocumentId(null)}
      />
    </Card>
  );
}
