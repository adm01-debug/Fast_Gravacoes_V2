import { useEffect } from "react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/**
 * A.18.108: o Toaster usava 4 s para tudo — erro de gravação sumia antes de ser
 * lido e confirmação de sucesso ficava atrapalhando. Cada tipo agora tem seu
 * tempo, e quem chama `toast.error(msg, { duration })` continua mandando.
 */
export const DURACAO_POR_TIPO = {
  success: 3000,
  info: 5000,
  warning: 6000,
  error: 8000,
  message: 4000,
} as const;

export type TipoDeAviso = keyof typeof DURACAO_POR_TIPO;

export function opcoesComDuracao(tipo: TipoDeAviso, opcoes?: { duration?: number }) {
  return { duration: DURACAO_POR_TIPO[tipo], ...(opcoes ?? {}) };
}

let patchAplicado = false;

/**
 * Todas as telas importam `toast` direto de "sonner" — trocar 168 imports por
 * um wrapper seria churn sem ganho. O módulo é único na aplicação, então
 * ajustamos as funções por tipo uma vez, aqui, onde o Toaster é montado.
 */
function aplicarDuracaoPorTipo() {
  if (patchAplicado) return;
  patchAplicado = true;
  (Object.keys(DURACAO_POR_TIPO) as TipoDeAviso[]).forEach((tipo) => {
    const original = toast[tipo] as unknown as (mensagem: unknown, opcoes?: { duration?: number }) => unknown;
    if (typeof original !== "function") return;
    (toast as unknown as Record<string, unknown>)[tipo] = (mensagem: unknown, opcoes?: { duration?: number }) =>
      original(mensagem, opcoesComDuracao(tipo, opcoes));
  });
}

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  useEffect(() => {
    aplicarDuracaoPorTipo();
  }, []);

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position="top-right"
      closeButton
      richColors
      duration={4000}
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };