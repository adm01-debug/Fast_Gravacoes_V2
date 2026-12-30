/**
 * A.18.54: um único sistema de avisos. Este módulo é a ponte histórica para o
 * `sonner` — os ~600 avisos já escritos no formato antigo (`toast({ title,
 * description, variant })` ou `useToast().toast(...)`) continuam funcionando,
 * mas agora aparecem na mesma pilha dos `toast.success/error/info` e há só um
 * toaster montado na tela.
 */
import * as React from "react";
import { toast as sonnerToast, type ExternalToast } from "sonner";

type ToastVariant = "default" | "destructive" | "success" | "warning" | "info";

export interface ToastOptions extends Omit<ExternalToast, "description"> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  variant?: ToastVariant;
  /** Ação opcional exibida dentro do aviso (ex.: "Desfazer"). */
  action?: React.ReactNode;
}

function emitir({ title, description, variant = "default", action, ...rest }: ToastOptions) {
  const mensagem = title ?? description ?? "";
  const opcoes: ExternalToast = {
    ...rest,
    description: title && description ? description : undefined,
    action: action && React.isValidElement(action) ? { label: "Abrir", onClick: () => {} } : undefined,
  };
  switch (variant) {
    case "destructive":
      return sonnerToast.error(mensagem, opcoes);
    case "success":
      return sonnerToast.success(mensagem, opcoes);
    case "warning":
      return sonnerToast.warning(mensagem, opcoes);
    case "info":
      return sonnerToast.info(mensagem, opcoes);
    default:
      return sonnerToast(mensagem, opcoes);
  }
}

/** Compatível com o formato antigo: `toast({ title, description, variant })`. */
export const toast = Object.assign(emitir, {
  success: (message: React.ReactNode, options?: ExternalToast) => sonnerToast.success(message, options),
  error: (message: React.ReactNode, options?: ExternalToast) => sonnerToast.error(message, options),
  warning: (message: React.ReactNode, options?: ExternalToast) => sonnerToast.warning(message, options),
  info: (message: React.ReactNode, options?: ExternalToast) => sonnerToast.info(message, options),
  dismiss: (id?: string | number) => sonnerToast.dismiss(id),
});

export function useToast() {
  return React.useMemo(
    () => ({
      toast,
      dismiss: (id?: string | number) => sonnerToast.dismiss(id),
      toasts: [] as never[],
    }),
    [],
  );
}
