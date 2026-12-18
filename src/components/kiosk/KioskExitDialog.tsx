import { useState } from 'react';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getKioskExitPin, isKioskExitPinValid } from '@/lib/kioskPin';

interface KioskExitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmed: () => void;
}

/**
 * A.18.135: sair do quiosque pede PIN quando `VITE_KIOSK_EXIT_PIN` está
 * configurado. Sem PIN definido a saída segue livre para não travar a máquina.
 */
export function KioskExitDialog({ open, onOpenChange, onConfirmed }: KioskExitDialogProps) {
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const pinConfigurado = getKioskExitPin() !== null;

  // Fechar o dialogo zera o campo; sem efeito de reset, sem render extra.
  const fechar = (abrir: boolean) => {
    if (!abrir) {
      setPin('');
      setErro(null);
    }
    onOpenChange(abrir);
  };

  const confirmar = () => {
    if (!isKioskExitPinValid(pin)) {
      setErro('PIN incorreto. Tente novamente.');
      return;
    }
    fechar(false);
    onConfirmed();
  };

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="h-4 w-4" aria-hidden="true" />
            Sair do quiosque
          </DialogTitle>
          <DialogDescription>
            {pinConfigurado
              ? 'Informe o PIN de liberação para deixar a tela de produção.'
              : 'A tela de produção será liberada para o sistema.'}
          </DialogDescription>
        </DialogHeader>

        {pinConfigurado && (
          <div className="space-y-2">
            <Label htmlFor="kiosk-exit-pin">PIN</Label>
            <Input
              id="kiosk-exit-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setErro(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmar();
              }}
              aria-invalid={erro ? true : undefined}
              aria-describedby={erro ? 'kiosk-exit-pin-error' : undefined}
            />
            {erro && (
              <p id="kiosk-exit-pin-error" className="text-xs text-destructive" role="alert">
                {erro}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => fechar(false)}>
            Ficar no quiosque
          </Button>
          <Button onClick={confirmar}>Sair</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
