import { useCallback, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useDirtyForm } from '@/contexts/DirtyFormContext';
import { machineFormSchema } from '@/features/production/types/machine.schema';
import type { Machine, MachineInput } from '@/features/production/services/machinesService';

type Technique = { id: string; name: string };

interface MachineFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nulo = cadastro novo; preenchido = edição da máquina escolhida. */
  machine: Machine | null;
  techniques: Technique[];
  isSubmitting: boolean;
  onSubmit: (input: MachineInput) => void;
  onDelete?: () => void;
  isDeleting?: boolean;
}

/**
 * A.4.6: formulário de máquina com validação nos mesmos limites que o banco
 * usa (código único e curto, técnica existente). Sem isto o parque só crescia
 * por SQL.
 */
export function MachineFormDialog({
  open,
  onOpenChange,
  machine,
  techniques,
  isSubmitting,
  onSubmit,
  onDelete,
  isDeleting = false,
}: MachineFormDialogProps) {
  const edicao = machine !== null;
  const [name, setName] = useState(machine?.name ?? '');
  const [code, setCode] = useState(machine?.code ?? '');
  const [techniqueId, setTechniqueId] = useState(machine?.technique_id ?? '');
  const [isActive, setIsActive] = useState(machine?.is_active ?? true);
  const [erros, setErros] = useState<{ name?: string; code?: string; technique?: string }>({});

  // A.18.43: sair da tela com a ficha da maquina meio preenchida descartava o
  // que ja tinha sido digitado, sem aviso. O guard de formulario do sistema
  // passa a valer tambem neste dialogo.
  const inicial = {
    name: machine?.name ?? '',
    code: machine?.code ?? '',
    techniqueId: machine?.technique_id ?? '',
    isActive: machine?.is_active ?? true,
  };
  const sujo =
    name !== inicial.name ||
    code !== inicial.code ||
    techniqueId !== inicial.techniqueId ||
    isActive !== inicial.isActive;
  const descartar = useCallback(() => {
    setName(inicial.name);
    setCode(inicial.code);
    setTechniqueId(inicial.techniqueId);
    setIsActive(inicial.isActive);
    setErros({});
  }, [inicial.name, inicial.code, inicial.techniqueId, inicial.isActive]);
  useDirtyForm(open && sujo, descartar);

  // As regras ficam em machineFormSchema: antes estavam duplicadas aqui e lá, e
  // o schema (que ninguém chamava) exigia uuid na técnica, que é TEXT no banco.
  const validar = (input: MachineInput) => {
    const resultado = machineFormSchema.safeParse(input);
    if (resultado.success) {
      setErros({});
      return true;
    }
    const novos: typeof erros = {};
    for (const problema of resultado.error.issues) {
      const campo = problema.path[0];
      if (campo === 'name') novos.name ??= problema.message;
      if (campo === 'code') novos.code ??= problema.message;
      if (campo === 'technique_id') novos.technique ??= problema.message;
    }
    setErros(novos);
    return false;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const input: MachineInput = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      technique_id: techniqueId,
      is_active: isActive,
    };
    if (!validar(input)) return;
    onSubmit(input);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{edicao ? 'Editar máquina' : 'Nova máquina'}</DialogTitle>
          <DialogDescription>
            O código identifica a máquina nas OS e no QR Code. A técnica define qual fila de produção ela atende.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="machine-name">Nome</Label>
            <Input
              id="machine-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Laser Fibra 3"
              maxLength={80}
              aria-invalid={Boolean(erros.name)}
            />
            {erros.name && <p className="text-xs text-destructive">{erros.name}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="machine-code">Código</Label>
            <Input
              id="machine-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Ex.: LSR-03"
              maxLength={20}
              aria-invalid={Boolean(erros.code)}
            />
            {erros.code && <p className="text-xs text-destructive">{erros.code}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="machine-technique">Técnica</Label>
            <Select value={techniqueId} onValueChange={setTechniqueId}>
              <SelectTrigger id="machine-technique" aria-invalid={Boolean(erros.technique)}>
                <SelectValue placeholder="Selecione a técnica" />
              </SelectTrigger>
              <SelectContent>
                {techniques.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {erros.technique && <p className="text-xs text-destructive">{erros.technique}</p>}
          </div>

          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <Label htmlFor="machine-active" className="cursor-pointer">Ativa</Label>
              <p className="text-xs text-muted-foreground">Inativa sai da fila de produção e do cálculo de capacidade.</p>
            </div>
            <Switch id="machine-active" checked={isActive} onCheckedChange={setIsActive} />
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {edicao && onDelete ? (
              <Button
                type="button"
                variant="destructive"
                onClick={onDelete}
                disabled={isSubmitting || isDeleting}
              >
                {isDeleting ? 'Removendo...' : 'Remover'}
              </Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting || undefined}>
                {isSubmitting ? 'Salvando...' : edicao ? 'Salvar' : 'Cadastrar'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
