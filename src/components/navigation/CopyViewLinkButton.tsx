import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * A.18.151: o sistema nao tinha como passar "esta visao" para um colega — o
 * filtro aplicado so existia na tela de quem estava olhando. O botao copia a
 * URL atual (rota + filtros da query string) e confirma no aviso.
 */
export function CopyViewLinkButton({ className }: { className?: string }) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Navegador antigo ou sem permissao de area de transferencia.
      const campo = document.createElement("textarea");
      campo.value = url;
      campo.setAttribute("readonly", "");
      campo.style.position = "fixed";
      campo.style.opacity = "0";
      document.body.appendChild(campo);
      campo.select();
      const ok = document.execCommand?.("copy") === true;
      campo.remove();
      if (!ok) {
        toast.error("Não foi possível copiar", { description: url });
        return;
      }
    }
    setCopiado(true);
    toast.success("Link copiado", { description: "Cole no WhatsApp ou e-mail para mostrar esta mesma visão." });
    window.setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={copiar}
      className={cn("gap-2 text-xs font-medium text-foreground/70", className)}
      aria-label="Copiar link desta visão"
      title="Copiar link desta visão"
    >
      {copiado ? <Check className="size-4 text-primary" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
      <span className="hidden lg:inline">{copiado ? "Link copiado" : "Copiar link"}</span>
    </Button>
  );
}

export default CopyViewLinkButton;