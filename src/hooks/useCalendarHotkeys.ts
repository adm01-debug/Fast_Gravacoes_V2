import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { addDays, subDays, addWeeks, subWeeks } from 'date-fns';
import { useRegisterShortcutList } from '@/components/shortcuts/KeyboardShortcuts';
import { ROUTE_PATHS } from '@/routes/routePaths';

interface CalendarHotkeysOptions {
  selectedDate: Date;
  onDateChange: (d: Date) => void;
  onFocusSearch?: () => void;
  onOpenFilters?: () => void;
  onNewJob?: () => void;
  onEscape?: () => void;
  scope?: 'daily' | 'weekly' | 'monthly';
  enabled?: boolean;
}

/**
 * Global calendar keyboard shortcuts (E5).
 * ←/→ day, Shift+←/→ week, T today, N new, F filters, / search, 1/2/3 views.
 */
export function useCalendarHotkeys({
  selectedDate,
  onDateChange,
  onFocusSearch,
  onOpenFilters,
  onNewJob,
  onEscape,
  scope = 'daily',
  enabled = true,
}: CalendarHotkeysOptions) {
  const navigate = useNavigate();

  // Ate esta versao o hook instalava um `keydown` proprio. Alem de duplicar o
  // sistema central de atalhos (`KeyboardShortcuts`), ele nao aparecia lista de
  // ajuda nem passava pelo `confirmIfDirty`. Agora cada tecla vira um atalho
  // registrado — o listener e o help ficam com o provider.
  const selectedDateRef = useRef(selectedDate);
  const callbacksRef = useRef({ onDateChange, onFocusSearch, onOpenFilters, onNewJob, onEscape });

  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  useEffect(() => {
    callbacksRef.current = { onDateChange, onFocusSearch, onOpenFilters, onNewJob, onEscape };
  }, [onDateChange, onFocusSearch, onOpenFilters, onNewJob, onEscape]);

  const current = () => selectedDateRef.current;
  const cbs = () => callbacksRef.current;

  // Um atalho por tecla; o array e recriado a cada render, mas o hook so
  // re-registra quando keys/description/category mudam (strings estaveis).
  const shortcuts = enabled
    ? [
        {
          keys: ['ArrowLeft'],
          description: 'Dia anterior (Shift = semana anterior)',
          category: 'navigation' as const,
          action: () => cbs().onDateChange(subDays(current(), 1)),
        },
        {
          keys: ['Shift+ArrowLeft'],
          description: 'Semana anterior',
          category: 'navigation' as const,
          action: () => cbs().onDateChange(subWeeks(current(), 1)),
        },
        {
          keys: ['ArrowRight'],
          description: 'Dia seguinte (Shift = semana seguinte)',
          category: 'navigation' as const,
          action: () => cbs().onDateChange(addDays(current(), 1)),
        },
        {
          keys: ['Shift+ArrowRight'],
          description: 'Semana seguinte',
          category: 'navigation' as const,
          action: () => cbs().onDateChange(addWeeks(current(), 1)),
        },
        {
          keys: ['t'],
          description: 'Ir para hoje',
          category: 'navigation' as const,
          action: () => cbs().onDateChange(new Date()),
        },
        {
          keys: ['f'],
          description: 'Abrir filtros do calendario',
          category: 'view' as const,
          action: () => cbs().onOpenFilters?.(),
        },
        {
          keys: ['n'],
          description: 'Nova ordem de servico',
          category: 'actions' as const,
          action: () => cbs().onNewJob?.() ?? navigate(ROUTE_PATHS.newJob),
        },
        {
          keys: ['1'],
          description: 'Visao diaria',
          category: 'view' as const,
          action: () => scope !== 'daily' && navigate('/calendar/daily'),
        },
        {
          keys: ['2'],
          description: 'Visao semanal',
          category: 'view' as const,
          action: () => scope !== 'weekly' && navigate('/calendar/weekly'),
        },
        {
          keys: ['3'],
          description: 'Visao mensal',
          category: 'view' as const,
          action: () => scope !== 'monthly' && navigate('/calendar/monthly'),
        },
      ]
    : [];

  useRegisterShortcutList(shortcuts);
}
