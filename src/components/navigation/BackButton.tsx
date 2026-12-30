import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCallback } from "react";
import { useBackNavigation } from "@/hooks/use-back-navigation";
import { useNavFeedback } from "@/hooks/useNavFeedback";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** Rotas de utilidade onde nao existe "voltar" (login, kiosk, portal publico). */
const ROTAS_SEM_VOLTAR = ["/", "/auth", "/reset-password", "/install", "/track"];

interface BackButtonProps {
  className?: string;
  /**
   * Destino quando não há entrada interna para voltar (deep-link).
   * Sem isso, o pai lógico da rota atual é usado (src/lib/navHierarchy.ts).
   */
  fallbackTo?: string;
  /**
   * A.18.29: no kiosk o Voltar nunca pode ficar escondido por viewport
   * estreito nem abaixo de 44px de alvo de toque.
   */
  variant?: "default" | "kiosk";
  /** A.18.30: força a exibição mesmo numa rota da lista sem voltar. */
  sempreVisivel?: boolean;
  label?: string;
}

export function BackButton({
  className,
  fallbackTo,
  variant = "default",
  sempreVisivel = false,
  label,
}: BackButtonProps) {
  // A.18.114: o rotulo e o aria-label saiam em portugues fixo, mesmo com a
  // interface em ingles ou espanhol.
  const { t } = useTranslation();
  const rotulo = label ?? t('common.back', 'Voltar');
  const ariaRotulo = t('common.backToPreviousPage', 'Voltar para a pagina anterior');
  const location = useLocation();
  const { voltar: retornoImediato } = useNavFeedback();
  // A.18.23/A.18.26/A.18.27/A.18.28: seta `ArrowLeft` (padrao de "voltar"),
  // destino pelo pai logico da rota e uma unica sequencia de volta
  // (sentinela -> formulario sujo -> historico/pai -> telemetria).
  const { voltar } = useBackNavigation({ fallbackTo, origin: 'button' });
  const visivel = sempreVisivel || !ROTAS_SEM_VOLTAR.includes(location.pathname);
  const ehKiosk = variant === "kiosk";

  // A.18.73: o retorno (habito + som) sai no toque, nao no clique.
  const handleBack = useCallback(() => {
    retornoImediato();
    voltar();
  }, [retornoImediato, voltar]);

  if (!visivel) return null;

  return (
    <TooltipProvider delayDuration={400}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            onPointerDown={retornoImediato}
            onClick={handleBack}
            className={cn(
              "gap-2 px-3 h-11 text-muted-foreground hover:text-primary transition-all duration-300",
              "border-2 border-transparent hover:border-primary/20 rounded-xl group/back",
              "hover:bg-primary/5 hover:shadow-[0_0_15px_rgba(var(--primary-rgb),0.1)] active:scale-95",
              ehKiosk && "h-12 min-w-12 text-base bg-background/80 backdrop-blur",
              className
            )}
            aria-label={ariaRotulo}
            aria-keyshortcuts="Alt+ArrowLeft"
          >
            <div className="flex items-center justify-center w-6 h-6 rounded-full bg-muted/30 group-hover/back:bg-primary/20 transition-colors">
              <ArrowLeft className="h-4 w-4 transition-transform group-hover/back:-translate-x-0.5" />
            </div>
            <span className="text-sm font-bold tracking-tight">{rotulo}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right" className="flex items-center gap-2">
          <span>{rotulo}</span>
          <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground opacity-100">
            <span className="text-xs">⌥</span>←
          </kbd>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
