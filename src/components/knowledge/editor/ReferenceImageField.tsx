import { useRef, useState } from 'react';
import { ImageUp, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { showErrorToast } from '@/lib/errorHandling';
import { uploadOwnedFile } from '@/lib/storage';
import { useStoredFileUrl } from '@/lib/useStoredFileUrl';

/** Balde privado onde a referencia visual fica guardada (migrations 20251220150808/20260412121642). */
const BUCKET = 'technical-documents';

interface ReferenceImageFieldProps {
  id: string;
  label: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
}

/**
 * A.12.12: a referencia visual da ficha era so uma URL digitada a mao. Agora a
 * imagem sobe para o balde privado (`uploadOwnedFile`) e o que fica gravado e o
 * caminho do objeto; a previa usa URL assinada curta (`useStoredFileUrl`),
 * entao nao expira. URLs externas antigas continuam abrindo.
 */
export function ReferenceImageField({ id, label, description, value, onChange }: ReferenceImageFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const preview = useStoredFileUrl(value, BUCKET);

  async function enviarImagem(file: File) {
    setEnviando(true);
    try {
      const extensao = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const upload = await uploadOwnedFile(BUCKET, `referencias-visuais/${Date.now()}-${crypto.randomUUID()}.${extensao}`, file);
      onChange(upload.path);
    } catch (error) {
      showErrorToast(error, 'Erro ao enviar a imagem de referencia');
    } finally {
      setEnviando(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-start gap-3">
        <div className="h-24 w-32 shrink-0 overflow-hidden rounded border border-dashed border-border/60 bg-muted/40 flex items-center justify-center">
          {preview ? (
            <img src={preview} alt={label} loading="lazy" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <ImageUp className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
          )}
        </div>
        <div className="flex-1 space-y-2">
          <Input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Envie a imagem ou cole uma URL externa"
          />
          <div className="flex flex-wrap gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label={`Selecionar arquivo de ${label}`}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void enviarImagem(file);
              }}
            />
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1" disabled={enviando}
              onClick={() => inputRef.current?.click()}>
              <ImageUp className="h-3 w-3" /> {enviando ? 'Enviando...' : 'Enviar imagem'}
            </Button>
            {value && (
              <Button type="button" variant="ghost" size="sm" className="h-8 gap-1 text-destructive hover:text-destructive"
                onClick={() => onChange('')}>
                <Trash2 className="h-3 w-3" /> Remover
              </Button>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground">{description}</p>
        </div>
      </div>
    </div>
  );
}
