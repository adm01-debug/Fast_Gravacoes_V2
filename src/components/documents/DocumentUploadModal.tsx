import { useState, useRef, useId } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, File, X } from 'lucide-react';
import { useDocuments } from '@/hooks/useDocuments';
import { useTechnicalSheets } from '@/hooks/useTechnicalSheets';
import { SELECT_SEM_OPCAO } from "@/lib/selectSentinels";

// Espelha storage.buckets.allowed_mime_types/file_size_limit do balde
// technical-documents (migration 20261130091000, linhas 14-18).
const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
const DOCUMENT_EXTENSOES = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.heic', '.heif'];

function formatFileSize(bytes: number) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

interface DocumentUploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  technicalSheetId?: string;
}

export function DocumentUploadModal({ open, onOpenChange, technicalSheetId }: DocumentUploadModalProps) {
  const campoUid = useId();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedSheetId, setSelectedSheetId] = useState(technicalSheetId || '');
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [erroDeArquivo, setErroDeArquivo] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { uploadDocument } = useDocuments();
  const { sheets } = useTechnicalSheets();

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  // Regra unica para clique e arrasto: mesma regra do balde
  // (technical-documents) - 20 MB, imagem + PDF.
  const aceitarArquivo = (arquivo: File): boolean => {
    if (arquivo.size > DOCUMENT_MAX_BYTES) {
      setErroDeArquivo(
        `O arquivo tem ${formatFileSize(arquivo.size)}. O limite para documento tecnico e ${formatFileSize(DOCUMENT_MAX_BYTES)}.`
      );
      return false;
    }
    if (!DOCUMENT_EXTENSOES.some(ext => arquivo.name.toLowerCase().endsWith(ext))) {
      setErroDeArquivo('Formato nao aceito. Envie PDF ou imagem (PNG, JPG, WEBP, HEIC).');
      return false;
    }
    setErroDeArquivo(null);
    setFile(arquivo);
    if (!title) setTitle(arquivo.name.replace(/\.[^/.]+$/, ''));
    return true;
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      aceitarArquivo(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      // Recusar aqui evita o usuario esperar o envio para ser barrado pelo
      // storage, que responde um erro generico de upload.
      if (!aceitarArquivo(e.target.files[0])) e.target.value = '';
    }
  };

  const handleSubmit = async () => {
    if (!file || !title) return;

    await uploadDocument.mutateAsync({
      file,
      title,
      description,
      technicalSheetId: selectedSheetId || undefined,
    });

    onOpenChange(false);
    setTitle('');
    setDescription('');
    setFile(null);
    setSelectedSheetId('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Enviar Documento</DialogTitle>
          <DialogDescription>
            Faça upload de PDFs, imagens ou documentos Word
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Drag and Drop Area */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Selecionar arquivo para upload"
            className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              dragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
            }`}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current?.click(); } }}
          >
            {/* N1: o balde technical-documents aceita imagem + PDF
                (20261130091000_limites_dos_baldes_de_arquivo.sql:16-18).
                A lista antiga oferecia .doc/.docx, que o storage recusa
                depois do upload, e escondia webp/heic/heif, que ele aceita. */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.heic,.heif"
              onChange={handleFileChange}
              className="hidden"
            />
            {erroDeArquivo && (
              <p role="alert" className="mt-2 text-sm text-destructive">{erroDeArquivo}</p>
            )}
            {file ? (
              <div className="flex items-center justify-center gap-3">
                <File className="h-8 w-8 text-primary" />
                <div className="text-left">
                  <p className="font-medium text-sm">{file.name}</p>
                  <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFile(null);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <>
                <Upload className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">
                  Arraste um arquivo ou clique para selecionar
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  PDF, DOC, DOCX, PNG, JPG (máx. 50MB)
                </p>
              </>
            )}
          </div>

          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title">Título *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nome do documento"
            />
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Descrição</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descrição opcional do documento"
              rows={3}
            />
          </div>

          {/* Technical Sheet Association */}
          {!technicalSheetId && (
            <div className="space-y-2">
              <Label htmlFor={`${campoUid}-1`}>Vincular a Ficha Técnica</Label>
              <Select
                value={selectedSheetId || SELECT_SEM_OPCAO}
                onValueChange={(v) => setSelectedSheetId(v === SELECT_SEM_OPCAO ? '' : v)}
              >
                <SelectTrigger id={`${campoUid}-1`}>
                  <SelectValue placeholder="Selecione uma ficha (opcional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SELECT_SEM_OPCAO}>Nenhuma</SelectItem>
                  {sheets.map((sheet) => (
                    <SelectItem key={sheet.id} value={sheet.id}>
                      {sheet.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!file || !title || uploadDocument.isPending}
          >
            {uploadDocument.isPending ? 'Enviando...' : 'Enviar Documento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
