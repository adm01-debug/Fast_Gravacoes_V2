import { Hand } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FocusTrap } from '@/components/accessibility/FocusTrap';

/**
 * A.18.134: tela de inatividade do quiosque. Bloqueia o toque acidental e
 * retoma o fluxo exatamente onde estava (nada é recarregado ou perdido).
 */
export function KioskIdleOverlay({ onResume }: { onResume: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[80] bg-background/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Tela de produção bloqueada por inatividade"
    >
      {/* A.18b.52: o overlay se declara modal, então o foco precisa ficar preso
          no botão Retomar — em quiosque o leitor de código de barras tabula. */}
      <FocusTrap className="flex h-full w-full flex-col items-center justify-center gap-6 p-6 text-center">
        <Hand className="h-14 w-14 text-primary" aria-hidden="true" />
        <div>
          <h2 className="text-2xl font-black">Tela bloqueada por inatividade</h2>
          <p className="text-muted-foreground mt-1">
            Toque para continuar de onde parou. Nenhuma produção foi perdida.
          </p>
        </div>
        <Button size="xl" className="min-w-[220px]" onClick={onResume}>
          Retomar
        </Button>
      </FocusTrap>
    </div>
  );
}
