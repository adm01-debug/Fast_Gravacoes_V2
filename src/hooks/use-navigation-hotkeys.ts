import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useNavigate, useLocation } from 'react-router-dom';
import { useHapticFeedback } from './use-haptic-feedback';
import { SoundFeedback } from '@/lib/soundFeedback';
import { useDirtyGuard } from '@/contexts/DirtyFormContext';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { useBackNavigation } from './use-back-navigation';
import { matchGlobalShortcut } from '@/lib/globalShortcuts';

export function useNavigationHotkeys() {
  const navigate = useNavigate();
  const location = useLocation();
  const { trigger } = useHapticFeedback();
  const { voltar } = useBackNavigation({ origin: 'hotkey' });
  const { confirmIfDirty } = useDirtyGuard();
  const queryClient = useQueryClient();
  // A.18.109: atalhos desligados nas preferências não disparam nada.
  const { preferences } = useUserPreferences();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!preferences.shortcutsEnabled) return;
      // Don't trigger shortcuts if user is typing in an input or textarea
      const target = event.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        return;
      }

      // A.18.92: teclas globais vem do mapa unico (src/lib/globalShortcuts.ts),
      // o mesmo que alimenta a ajuda de atalhos.
      const atalho = matchGlobalShortcut(event);
      if (!atalho) return;

      switch (atalho.action) {
        // Alt + ArrowLeft or Alt + B to go back
        case 'voltar':
          event.preventDefault();
          trigger('light');
          SoundFeedback.navBack();
          voltar();
          break;

        // Alt + H to go Home
        case 'inicio':
          event.preventDefault();
          trigger('medium');
          SoundFeedback.navForward();
          confirmIfDirty(() => navigate('/'));
          break;

        // Alt + N to go Notifications
        case 'notificacoes':
          event.preventDefault();
          trigger('light');
          confirmIfDirty(() => navigate('/notifications'));
          break;

        // Alt + S to open Global Search (simulates Cmd+K) — não navega,
        // então não passa pelo confirmIfDirty (evitaria dialog de
        // descarte numa ação que só abre a paleta).
        case 'busca':
          event.preventDefault();
          trigger('light');
          SoundFeedback.click();
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }));
          break;

        // Alt + R for Refresh data
        case 'atualizar':
          event.preventDefault();
          trigger('medium');
          SoundFeedback.click();
          // d07 #92: recarregava a pagina inteira e perdia filtro, aba e scroll.
          // Refresh de dados e o que o atalho anuncia.
          void queryClient.invalidateQueries();
          toast.success('Dados atualizados');
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate, location, trigger, voltar, confirmIfDirty, queryClient, preferences.shortcutsEnabled]);
}
