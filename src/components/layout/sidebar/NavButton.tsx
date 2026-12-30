import React, { useCallback, memo, forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { usePrefetchRoute } from '@/hooks/useRoutePrefetch';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { SoundFeedback } from '@/lib/soundFeedback';
import { useHapticFeedback } from '@/hooks/use-haptic-feedback';
import { rotuloDoMenu } from './sidebarNavConfig';

export interface NavItem {
  icon: React.ElementType;
  label: string;
  href: string;
  badge?: number;
  allowedRoles?: string[];
  /** Feature flag (tabela feature_flags) que precisa estar ligada para o item aparecer. */
  flag?: string;
}

interface NavButtonProps {
  item: NavItem;
  collapsed: boolean;
  isMobile: boolean;
  isActive: boolean;
}

export const NavButton = memo(forwardRef<HTMLDivElement, NavButtonProps>(function NavButton({ item, collapsed, isMobile, isActive }, _ref) {
  const Icon = item.icon;
  const { trigger } = useHapticFeedback();

  // A.18.83: o número do badge era um "7" solto ao lado do nome do menu, sem
  // dizer o que conta. Vira parte do nome acessível do item.
  // A.18.93: o texto do menu vem da mesma fonte da migalha e do titulo da aba.
  const rotulo = rotuloDoMenu(item);
  const rotuloComBadge = item.badge ? `${rotulo} (${item.badge} pendentes)` : rotulo;

  // A.18.73: o retorno tem de vir no toque, nao na troca de tela. O clique
  // original saiu daqui: com ele, o som do "forward" virava "back" no botao
  // Voltar. `onPointerDown` dispara antes do navegador iniciar a navegacao.
  const handlePressStart = useCallback(() => {
    trigger('light');
    SoundFeedback.navForward();
  }, [trigger]);

  // A.18b.107: o hook existia sem consumidor; o botao da sidebar e o consumidor
  // natural do prefetch sob demanda (hover/focus).
  const prefetchRoute = usePrefetchRoute();
  const handlePrefetch = useCallback(() => {
    prefetchRoute(item.href);
  }, [item.href, prefetchRoute]);

  // Etapas 111/273 (UI-24): era <Link><Button>, que gera <a><button> no HTML —
  // estrutura invalida e rotulo anunciado duas vezes pelo leitor de tela. Com
  // asChild sai um unico <a>, e o aria-label mora so nele.
  const button = (
    <Button
      asChild
      variant="ghost"
      className={cn(
        // `group/link` fica (o hover dos filhos depende dele). `block` NAO: ele
        // sobrescreveria o `inline-flex` do proprio Button, e o item do menu
        // perderia o alinhamento de icone e rotulo — foi o que a regressao
        // visual do menu lateral pegou.
        'group/link',
        'w-full justify-start gap-3 h-11 px-3 relative transition-all duration-300 group/nav',
        'hover:bg-sidebar-accent hover:text-sidebar-foreground hover:pl-4 active:scale-[0.98] focus-visible:bg-sidebar-accent',
        isActive && [
          'bg-sidebar-accent text-primary font-bold border-l-4 border-primary shadow-sm',
          'shadow-[inset_0_0_20px_rgba(var(--primary-rgb),0.08),0_0_25px_rgba(var(--primary-rgb),0.12)] border-r border-primary/10',
          'hover:pl-4 transition-all duration-300',
        ],
        !isActive && 'border-l-4 border-transparent text-sidebar-foreground/70',
        collapsed && !isMobile && 'justify-center px-0 hover:pl-0 border-l-0'
      )}
    >
      <Link
        to={item.href}
        aria-label={rotuloComBadge}
        // A.18.39: sem aria-current o leitor de tela nao diz em qual item do
        // menu a pessoa esta; a barra lateral marcava o ativo apenas por cor.
        aria-current={isActive ? 'page' : undefined}
        onMouseEnter={handlePrefetch}
        onFocus={handlePrefetch}
        onPointerDown={handlePressStart}
      >
        <Icon className={cn('h-5 w-5 shrink-0 transition-all duration-300 group-hover/nav:scale-125 group-hover/nav:rotate-3 group-hover/nav:text-primary', isActive && 'text-primary drop-shadow-[0_0_8px_rgba(var(--primary-rgb),0.5)]')} />
        {(!collapsed || isMobile) && <span className="truncate text-[10px] font-black tracking-[0.2em] leading-none uppercase">{rotulo}</span>}
        {(!collapsed || isMobile) && item.badge && (
          <span aria-hidden="true" className="ml-auto gradient-primary text-primary-foreground text-xs font-semibold px-2 py-0.5 rounded-full animate-pulse-glow">{item.badge}</span>
        )}
        {(collapsed && !isMobile) && item.badge && (
          <span aria-hidden="true" className="absolute -top-1 -right-1 gradient-primary text-primary-foreground text-xs font-semibold w-5 h-5 rounded-full flex items-center justify-center">{item.badge}</span>
        )}
      </Link>
    </Button>
  );

  if (collapsed && !isMobile) {
    return (
      <Tooltip delayDuration={0}>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right" className="flex items-center gap-2 bg-sidebar-accent border-sidebar-border text-[10px] font-black uppercase tracking-[0.2em] px-3 py-1.5 shadow-xl">
          {rotulo}
          {item.badge && <span className="gradient-primary text-primary-foreground text-[11px] font-black px-1.5 py-0.5 rounded-full">{item.badge}</span>}
        </TooltipContent>
      </Tooltip>
    );
  }

  return button;
}));
NavButton.displayName = 'NavButton';
