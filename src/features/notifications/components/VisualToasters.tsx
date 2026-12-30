import { useEffect, useState } from 'react';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { useAuth } from '@/features/auth';
import { APP_SETTINGS_CHANGED_EVENT, areVisualNotificationsEnabled } from '@/lib/visualNotifications';

/**
 * Invólucro dos avisos visuais do app: esconde os toasters quando o usuário
 * desliga 'Notificações Visuais' em Configurações (`app-settings-<uid>`).
 */
export function VisualToasters() {
  const { user } = useAuth();
  // Só força o re-render que relê a preferência. `storage` dispara apenas
  // entre abas; o evento próprio cobre a escrita na MESMA aba (quem desliga
  // em Configurações continua na tela).
  const [, setPrefsVersion] = useState(0);

  useEffect(() => {
    const bump = () => setPrefsVersion(v => v + 1);
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith('app-settings-')) bump();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(APP_SETTINGS_CHANGED_EVENT, bump);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(APP_SETTINGS_CHANGED_EVENT, bump);
    };
  }, []);

  const enabled = areVisualNotificationsEnabled(user?.id);

  // Esconder em vez de desmontar: o Toaster do sonner só recebe os avisos
  // emitidos depois de montar, então desmontar perderia o aviso já na fila
  // (ex.: o 'Configuração salva automaticamente' do próprio switch ao religar).
  // Os dois toasters são `position: fixed`, o invólucro não afeta o layout.
  // A.18.54: só o sonner é montado; o toaster antigo virou ponte para ele
  // (src/hooks/use-toast.ts), então dois avisos nunca aparecem empilhados.
  return (
    <div hidden={!enabled}>
      <Sonner />
    </div>
  );
}
