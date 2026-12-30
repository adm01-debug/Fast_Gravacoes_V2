import { useState, useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X, QrCode, Calendar, AlertTriangle, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IconButton } from '@/components/ui/button';
import { useDevice } from '@/hooks/use-device';
import { useAuth } from '@/features/auth';
import { useHapticFeedback } from '@/hooks/use-haptic-feedback';
import { useDirtyGuard } from '@/contexts/DirtyFormContext';
import { ROUTE_PATHS } from '@/routes/routePaths';

interface QuickAction {
  id: string;
  icon: React.ElementType;
  label: string;
  href: string;
  color: string;
}

const coordinatorActions: QuickAction[] = [
  { id: 'new-job', icon: Plus, label: 'Novo Job', href: ROUTE_PATHS.newJob, color: 'bg-primary' },
  { id: 'scanner', icon: QrCode, label: 'Scanner', href: '/scanner', color: 'bg-chart-2' },
  { id: 'calendar', icon: Calendar, label: 'Agenda', href: '/calendar/daily', color: 'bg-chart-3' },
];

const operatorActions: QuickAction[] = [
  { id: 'scanner', icon: QrCode, label: 'Scanner', href: '/scanner', color: 'bg-primary' },
  { id: 'alert', icon: AlertTriangle, label: 'Reportar', href: '/alerts', color: 'bg-warning' },
  { id: 'shift', icon: FileText, label: 'Turno', href: '/shift-handover', color: 'bg-chart-3' },
];

const managerActions: QuickAction[] = [
  { id: 'new-job', icon: Plus, label: 'Novo Job', href: ROUTE_PATHS.newJob, color: 'bg-primary' },
  { id: 'calendar', icon: Calendar, label: 'Agenda', href: '/calendar/daily', color: 'bg-chart-2' },
];

/**
 * MobileQuickActions - Floating Action Button with quick actions
 *
 * Provides quick access to common actions based on user role.
 * Expands to show action menu when tapped.
 */
export function MobileQuickActions() {
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const { isMobile } = useDevice();
  const { role } = useAuth();
  const { trigger } = useHapticFeedback();
  const { confirmIfDirty } = useDirtyGuard();

  const actions = role === 'operator'
    ? operatorActions
    : role === 'manager'
      ? managerActions
      : coordinatorActions;

  const toggleOpen = useCallback(() => {
    trigger(isOpen ? 'light' : 'medium');
    setIsOpen(!isOpen);
  }, [isOpen, trigger]);

  const handleAction = useCallback((action: QuickAction) => {
    trigger('light');
    // Sair da página respeita o dirty-guard — mantém o menu aberto se o
    // usuário cancelar a saída no AlertDialog.
    confirmIfDirty(() => {
      setIsOpen(false);
      navigate(action.href);
    });
  }, [navigate, trigger, confirmIfDirty]);

  // A.18.110: menu rápido com teclado — Escape fecha, Tab circula só entre as
  // ações e o foco volta para o botão que abriu o menu.
  const fabRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const focoInicial = menuRef.current?.querySelector<HTMLButtonElement>('button');
    focoInicial?.focus();

    const aoTeclar = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsOpen(false);
        fabRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab' || !menuRef.current) return;
      const focaveis = [
        ...menuRef.current.querySelectorAll<HTMLButtonElement>('button'),
        fabRef.current,
      ].filter((el): el is HTMLButtonElement => !!el);
      if (focaveis.length === 0) return;
      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];
      if (event.shiftKey && document.activeElement === primeiro) {
        event.preventDefault();
        ultimo.focus();
      } else if (!event.shiftKey && document.activeElement === ultimo) {
        event.preventDefault();
        primeiro.focus();
      }
    };

    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [isOpen]);

  if (!isMobile) return null;

  return (
    <>
      {/* Backdrop */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-background/60 backdrop-blur-sm z-40"
            onClick={() => setIsOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* FAB Container - positioned above bottom nav */}
      {/* A.14.8: o botao flutuante de acoes nao pode sair na impressao. */}
      <div className="print-hidden fixed bottom-20 right-4 z-50 pb-safe">
        {/* Action buttons */}
        <AnimatePresence>
          {isOpen && (
            <div ref={menuRef} id="mobile-quick-actions-menu" className="absolute bottom-16 right-0 flex flex-col-reverse items-end gap-3 mb-2">
              {actions.map((action, _index) => {
                const Icon = action.icon;
                return (
                  <div key={action.id} className="flex items-center gap-3">
                    <span className="px-3 py-1.5 bg-card rounded-lg shadow-lg text-sm font-medium text-foreground" aria-hidden="true">
                      {action.label}
                    </span>
                    {/* A.18b.52: o botão leva o nome no aria-label (IconButton);
                        o texto visível fica aria-hidden para o leitor não ler duas vezes. */}
                    <IconButton
                      icon={<Icon className="h-5 w-5" aria-hidden="true" />}
                      label={action.label}
                      onClick={() => handleAction(action)}
                      className={cn(
                        'w-12 h-12 rounded-full flex items-center justify-center shadow-lg',
                        action.color,
                        'text-primary-foreground'
                      )}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </AnimatePresence>

        {/* Main FAB */}
        <motion.button
          ref={fabRef}
          whileTap={{ scale: 0.9 }}
          animate={{ rotate: isOpen ? 45 : 0 }}
          transition={{ duration: 0.2 }}
          onClick={toggleOpen}
          className={cn(
            'w-14 h-14 rounded-full flex items-center justify-center',
            'gradient-primary text-primary-foreground',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
            isOpen && 'bg-muted text-muted-foreground'
          )}
          style={{
            boxShadow: isOpen ? undefined : 'var(--shadow-glow-primary), var(--shadow-xl)'
          }}
          aria-label={isOpen ? 'Fechar menu' : 'Ações rápidas'}
          aria-expanded={isOpen}
          aria-controls={isOpen ? 'mobile-quick-actions-menu' : undefined}
        >
          {isOpen ? (
            <X className="h-6 w-6" />
          ) : (
            <Plus className="h-6 w-6" />
          )}
        </motion.button>
      </div>
    </>
  );
}

export default MobileQuickActions;
