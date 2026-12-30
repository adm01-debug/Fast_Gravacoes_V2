import { useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Camera, Loader2, ScanEye, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useConfirmation } from '@/contexts/ConfirmationContext';
import { compressImage } from '@/lib/imageCompression';
import { validateFileMagicBytes } from '@/lib/file-validation';
import { uploadOwnedFile, removeStoredFile } from '@/lib/storage';
import { usePrimeiraPeca, useRegistrarPrimeiraPeca } from '@/features/jobs/hooks/useFirstPieceApproval';
import { useConfirmation } from '@/contexts/ConfirmationContext';

const MAX_FOTOS = 6;

interface FirstPieceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: { id: string; order_number: string; product: string } | null;
}

/**
 * FAST[17]: na bancada, antes de rodar o lote, o operador registra a primeira
 * peça com foto. A coordenação aprova no detalhe da OS; só depois a produção
 * pode ser concluída. O upload segue o mesmo caminho do registro de produção
 * (magic bytes -> compressão -> balde privado `production-photos`).
 */
export function FirstPieceModal({ open, onOpenChange, job }: FirstPieceModalProps) {
  const { confirm } = useConfirmation();
  const { vigente, aprovada, isLoading } = usePrimeiraPeca(job?.id);
  const registrar = useRegistrarPrimeiraPeca();

  const [fotos, setFotos] = useState<string[]>([]);
  const [observacao, setObservacao] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { confirm } = useConfirmation();
  // Comparacao com `>` fora das props: `>=` dentro de atributo JSX corta a
  // leitura das props seguintes pela varredura de botoes (etapa 084).
  const fotoNoLimite = fotos.length > MAX_FOTOS - 1;

  const fechar = (aberto: boolean) => {
    if (!aberto) {
      setFotos([]);
      setObservacao('');
    }
    onOpenChange(aberto);
  };

  const enviarFotos = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const arquivos = event.target.files;
    if (!arquivos || arquivos.length === 0 || !job) return;
    setIsUploading(true);
    try {
      for (const original of Array.from(arquivos)) {
        if (fotos.length >= MAX_FOTOS) {
          toast.error(`Máximo de ${MAX_FOTOS} fotos por peça.`);
          break;
        }
        const validacao = await validateFileMagicBytes(original);
        if (!validacao.isValid) {
          toast.error(`Arquivo inválido: ${original.name}. ${validacao.error}`);
          continue;
        }
        const paraEnviar = await compressImage(original);
        const extensao = paraEnviar.name.split('.').pop() || 'jpg';
        const caminho = `primeira-peca/${job.id}/${Date.now()}-${crypto.randomUUID()}.${extensao}`;
        try {
          const upload = await uploadOwnedFile('production-photos', caminho, paraEnviar);
          setFotos((prev) => [...prev, upload.path]);
        } catch {
          toast.error(`Erro ao enviar foto: ${original.name}`);
        }
      }
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const removerFoto = async (foto: string) => {
<<<<<<< HEAD
    const ok = await confirm({
      title: 'Excluir permanentemente esta foto do servidor?',
      description: 'A foto sai do servidor e não pode ser recuperada.',
      confirmLabel: 'Excluir',
      cancelLabel: 'Cancelar',
      variant: 'destructive',
    });
    if (!ok) return;
=======
    if (
      !(await confirm({
        title: 'Excluir esta foto?',
        description: 'A foto sai do servidor de forma permanente e não pode ser recuperada.',
        confirmLabel: 'Excluir foto',
        variant: 'destructive',
      }))
    ) {
      return;
    }
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
    setRemovendo(foto);
    try {
      await removeStoredFile(foto, 'production-photos');
    } catch {
      toast.error('Erro ao remover foto do servidor');
      setRemovendo(null);
      return;
    }
    setRemovendo(null);
    setFotos((prev) => prev.filter((p) => p !== foto));
  };

  const salvar = () => {
    if (!job) return;
    if (fotos.length === 0) {
      toast.error('Fotografe a primeira peça antes de enviar para aprovação.');
      return;
    }
    registrar.mutate(
      { jobId: job.id, fotos, observacao },
      { onSuccess: () => fechar(false) },
    );
  };

  if (!job) return null;

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="sm:max-w-[520px] bg-card border-border max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanEye className="h-5 w-5 text-primary" />
            Primeira peça
          </DialogTitle>
          <DialogDescription>
            {job.order_number} · {job.product}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <p className="text-sm text-muted-foreground py-4">Verificando a peça desta OS…</p>
        ) : aprovada ? (
          <div className="py-4 space-y-2">
            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30">
              Primeira peça aprovada
            </Badge>
            <p className="text-sm text-muted-foreground">
              A coordenação já liberou esta OS. Pode rodar o lote e registrar a produção.
            </p>
          </div>
        ) : vigente ? (
          <div className="py-4 space-y-2">
            <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">
              Aguardando aprovação da coordenação
            </Badge>
            <p className="text-sm text-muted-foreground">
              A peça foi registrada. Assim que for aprovada, esta OS libera o lote e o fechamento da produção.
            </p>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Fotos da peça (até {MAX_FOTOS})</Label>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="hidden"
                onChange={enviarFotos}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={isUploading || fotoNoLimite}
                onClick={() => inputRef.current?.click()}
              >
                {isUploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Camera className="h-4 w-4 mr-2" />}
                {isUploading ? 'Enviando…' : 'Fotografar / escolher foto'}
              </Button>
              {fotos.length > 0 && (
                <ul className="space-y-1">
                  {fotos.map((foto, indice) => (
                    <li key={foto} className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-2 py-1 text-xs">
                      <span className="truncate">Foto {indice + 1} · {foto.split('/').pop()}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={removendo === foto}
                        onClick={() => removerFoto(foto)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="observacao-peca">Observação para a coordenação</Label>
              <Textarea
                id="observacao-peca"
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                placeholder="Ex.: usei o Pantone 186C do pedido"
                maxLength={500}
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => fechar(false)}>
            {aprovada || vigente ? 'Fechar' : 'Cancelar'}
          </Button>
          {!aprovada && !vigente && !isLoading && (
            <Button onClick={salvar} disabled={registrar.isPending || isUploading || fotos.length === 0}>
              {registrar.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Enviar para aprovação
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
