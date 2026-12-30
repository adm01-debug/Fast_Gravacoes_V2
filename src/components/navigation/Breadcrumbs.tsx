import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Home, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Link } from 'react-router-dom';
import { useNavFeedback } from '@/hooks/useNavFeedback';
import { useCallback } from 'react';
import { useBackNavigation } from '@/hooks/use-back-navigation';
import { segmentLabel } from '@/lib/routeLabels';
import { useBreadcrumbContext } from '@/contexts/BreadcrumbContext';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// Máximo de itens visíveis antes de colapsar em "..."
// Estrutura visível: Home > primeiro > ... > penúltimo > último
const MAX_VISIBLE_ITEMS = 4;
const LABEL_MAX_CHARS = 22;

interface BreadcrumbItem {
  label: string;
  href?: string;
  /** Segmento-pai sem rota própria — renderiza como texto apagado, não como página atual. */
  nonNavigable?: boolean;
}

// A.18.33: nomes de tela vem da fonte unica (src/lib/routeLabels.ts).


export function Breadcrumbs({ className }: { className?: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { avancar, voltar: feedbackVoltar } = useNavFeedback();
  const { voltar } = useBackNavigation({ origin: 'breadcrumb' });
  const { items: contextItems } = useBreadcrumbContext();
  const pathnames = location.pathname.split('/').filter(Boolean);

  const handleBack = useCallback(() => {
    feedbackVoltar();
    voltar();
  }, [feedbackVoltar, voltar]);

  // Don't show breadcrumbs on home page or specific utility pages
  if (pathnames.length === 0 || ['/auth', '/reset-password', '/install', '/track'].includes(location.pathname)) {
    return null;
  }

  const breadcrumbs: BreadcrumbItem[] = [
    { label: 'Início', href: '/' },
  ];

  // Prefixos de rota que EXISTEM em AppRoutes e podem ser pai de outra
  // rota — atualizar quando uma rota-pai ganhar página própria.
  const NAVIGABLE_PARENT_PATHS = new Set(['/machines', '/operators', '/packaging']);

  let currentPath = '';
  pathnames.forEach((segment, index) => {
    currentPath += `/${segment}`;
    const isLast = index === pathnames.length - 1;

    breadcrumbs.push({
      label: segmentLabel(decodeURIComponent(segment)),
      // Segmento-pai só vira link quando é uma rota REAL — '/calendar',
      // '/integrations' e '/admin' não existem em AppRoutes e caíam no 404.
      href: isLast || !NAVIGABLE_PARENT_PATHS.has(currentPath) ? undefined : currentPath,
      nonNavigable: !isLast && !NAVIGABLE_PARENT_PATHS.has(currentPath),
    });
  });

  // Páginas podem substituir o último item pelo nome do recurso
  // (useBreadcrumbLabel) — ex.: "Job OS-2024-001" em vez do id.
  if (contextItems.length > 0) {
    const start = Math.max(0, breadcrumbs.length - contextItems.length);
    breadcrumbs.splice(start, breadcrumbs.length - start, ...contextItems);
  }

  // Truncamento inteligente: se a trilha for muito longa, colapsamos os itens
  // intermediários em um botão "..." que abre um menu com o caminho completo.
  const shouldCollapse = breadcrumbs.length > MAX_VISIBLE_ITEMS;

  const collapsedItems: BreadcrumbItem[] = shouldCollapse
    ? breadcrumbs.slice(1, breadcrumbs.length - 2)
    : [];

  const lastTwoItems = breadcrumbs.slice(-2);

  const truncateLabel = (label: string) =>
    label.length > LABEL_MAX_CHARS ? `${label.slice(0, LABEL_MAX_CHARS - 1)}…` : label;

  const fullPathLabel = breadcrumbs.map((b) => b.label).join(' › ');

  return (
      <nav
        aria-label="Trilha de navegação"
        className={cn(
          "flex items-center gap-2 text-sm text-muted-foreground no-export animate-in fade-in slide-in-from-left-2 duration-500 ease-out",
          className
        )}
      >
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none whitespace-nowrap px-1 scroll-smooth mask-fade-right max-w-full">
          {/* Voltar: mesma sequencia do BackButton (dialogo > form sujo > historico) */}
          <div className="flex items-center gap-1">
            <Tooltip delayDuration={300}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleBack}
                  onPointerDown={feedbackVoltar}
                  className="flex items-center justify-center h-8 w-8 rounded-md hover:bg-primary/15 hover:text-foreground transition-all hover:scale-110 active:scale-95 shadow-sm border border-transparent hover:border-primary/30 group/back"
                  aria-label="Voltar para a tela anterior"
                >
                  <ArrowLeft className="h-4 w-4 transition-transform group-hover/back:-translate-x-0.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Voltar</TooltipContent>
            </Tooltip>
          </div>

          {/* Home Item */}
          <div className="flex items-center gap-1">
            <Tooltip delayDuration={300}>
              <TooltipTrigger asChild>
                <Link
                  to="/"
                  onClick={avancar}
                  onPointerDown={avancar}
                  className="flex items-center justify-center h-8 w-8 rounded-md hover:bg-primary/15 hover:text-foreground transition-all hover:scale-110 active:scale-95 shadow-sm border border-transparent hover:border-primary/30 group/home"
                  aria-label="Ir para o início"
                >
                  <Home className="h-4 w-4 transition-transform group-hover/home:rotate-[-5deg]" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="bottom">Início</TooltipContent>
            </Tooltip>
          </div>

          {/* Ellipsis / Collapsed Menu */}
          {shouldCollapse && (
            <>
              <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 opacity-40 text-muted-foreground/60" />
              <div className="flex items-center gap-1">
                <DropdownMenu>
                  <Tooltip delayDuration={300}>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          onClick={avancar}
                          onPointerDown={avancar}
                          aria-label={`Mostrar ${collapsedItems.length} níveis ocultos`}
                          className="flex items-center justify-center h-7 px-2 rounded-md hover:bg-primary/15 hover:text-foreground transition-all hover:scale-105 active:scale-95 border border-transparent hover:border-primary/30 text-muted-foreground/80"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="max-w-xs">
                      <div className="text-xs opacity-70">Caminho completo</div>
                      <div className="font-medium">{fullPathLabel}</div>
                    </TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="start" className="min-w-[200px] z-[70]">
                    {collapsedItems.map((collapsed, i) => (
                      <DropdownMenuItem
                        key={`${collapsed.href}-${i}`}
                        onClick={() => {
                          avancar();
                          if (collapsed.href) navigate(collapsed.href);
                        }}
                        className="cursor-pointer"
                      >
                        <ChevronRight className="h-3.5 w-3.5 mr-2 opacity-50" />
                        <span className="truncate">{collapsed.label}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </>
          )}

          {/* Visible Items (Last 2 or All minus Home) */}
          {(shouldCollapse ? lastTwoItems : breadcrumbs.slice(1)).map((item, index) => (
            <div key={`${item.href ?? 'last'}-${index}`} className="flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 opacity-40 text-muted-foreground/60" />

              {item.href ? (
                <Tooltip delayDuration={300}>
                  <TooltipTrigger asChild>
                    <Link
                      to={item.href}
                      onClick={avancar}
                      onPointerDown={avancar}
                      className="px-2.5 py-1 rounded-md hover:bg-primary/15 hover:text-foreground transition-all hover:scale-105 active:scale-95 hover:underline underline-offset-4 border border-transparent hover:border-primary/30 font-medium text-muted-foreground/80 max-w-[180px] truncate inline-block"
                    >
                      {truncateLabel(item.label)}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{item.label}</TooltipContent>
                </Tooltip>
              ) : item.nonNavigable ? (
                // Pai sem rota própria: texto apagado — não pode parecer
                // clicável nem o crumb da página atual.
                <span
                  className="px-2.5 py-1 text-muted-foreground/60 max-w-[180px] truncate inline-block"
                  title={item.label}
                >
                  {truncateLabel(item.label)}
                </span>
              ) : (
                <Tooltip delayDuration={300}>
                  <TooltipTrigger asChild>
                    <span
                      aria-current="page"
                      className="px-3 py-1 text-foreground font-bold tracking-tight bg-primary/10 rounded-md border border-primary/20 shadow-sm animate-in zoom-in-95 duration-300 max-w-[220px] truncate inline-block"
                    >
                      {truncateLabel(item.label)}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-xs">
                    <div className="font-semibold">{item.label}</div>
                    <div className="text-xs opacity-70 mt-1">{fullPathLabel}</div>
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          ))}
        </div>
      </nav>
  );
}
