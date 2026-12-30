import { createContext, useContext, useState, useCallback, useMemo, ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ConfirmationOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'destructive';
}

interface ConfirmationContextType {
  confirm: (options: ConfirmationOptions) => Promise<boolean>;
  isOpen: boolean;
  options: ConfirmationOptions | null;
  resolve: ((value: boolean) => void) | null;
}

const ConfirmationContext = createContext<ConfirmationContextType | undefined>(undefined);

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<ConfirmationOptions | null>(null);
  const [resolveRef, setResolveRef] = useState<((v: boolean) => void) | null>(null);

  const confirm = useCallback((opts: ConfirmationOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setOptions(opts);
      setResolveRef(() => resolve);
      setIsOpen(true);
    });
  }, []);

  const handleResolve = useCallback((value: boolean) => {
    resolveRef?.(value);
    setIsOpen(false);
    setOptions(null);
    setResolveRef(null);
  }, [resolveRef]);

  const value = useMemo(
    () => ({ confirm, isOpen, options, resolve: handleResolve }),
    [confirm, isOpen, options, handleResolve],
  );

<<<<<<< HEAD
  // A.18.41: o provider guardava a pergunta e nao desenhava nada. Quem chamava
  // `confirm()` (Kanban, OS, energia, tecnicas, packaging) ficava com a
  // Promise pendurada para sempre — a exclusao nunca acontecia. O dialogo
  // agora e renderizado aqui, acima das telas.
  return (
    <ConfirmationContext.Provider value={value}>
      {children}
      <AlertDialog open={isOpen} onOpenChange={(open) => { if (!open) handleResolve(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{options?.title}</AlertDialogTitle>
            {options?.description && (
              <AlertDialogDescription>{options.description}</AlertDialogDescription>
            )}
=======
  // A.18.41: o provider guardava o pedido e ninguém o desenhava — todo
  // `confirm()` ficava pendente para sempre, e as ações sensíveis (excluir OS,
  // desligar leitura de energia, remover técnica) nunca executavam. O diálogo
  // agora é montado aqui, uma vez, e resolve o pedido como o chamador espera.
  const destino = options?.variant === 'destructive';

  return (
    <ConfirmationContext.Provider value={value}>
      {children}
      <AlertDialog
        open={isOpen}
        onOpenChange={(aberto) => {
          if (!aberto) handleResolve(false);
        }}
      >
        <AlertDialogContent
          onEscapeKeyDown={() => handleResolve(false)}
          data-testid="confirmacao-app"
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{options?.title}</AlertDialogTitle>
            {options?.description ? (
              <AlertDialogDescription>{options.description}</AlertDialogDescription>
            ) : null}
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => handleResolve(false)}>
              {options?.cancelLabel ?? 'Cancelar'}
            </AlertDialogCancel>
            <AlertDialogAction
<<<<<<< HEAD
              className={cn(
                options?.variant === 'destructive' &&
                  buttonVariants({ variant: 'destructive' }),
              )}
=======
              className={cn(destino && buttonVariants({ variant: 'destructive' }))}
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
              onClick={() => handleResolve(true)}
            >
              {options?.confirmLabel ?? 'Confirmar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmationContext.Provider>
  );
}

export function useConfirmation() {
  const ctx = useContext(ConfirmationContext);
  if (!ctx) throw new Error('useConfirmation must be used within ConfirmationProvider');
  return ctx;
}
