import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { useDirtyGuard } from '@/contexts/DirtyFormContext';
import { toast } from 'sonner';
import { KeyRound } from 'lucide-react';
import { useRealtimeChannel } from '@/lib/realtimeChannel';

export function useRealtimeResetRequests() {
  const { isCoordinator, isManager, user } = useAuth();
  const navigate = useNavigate();
  const { confirmIfDirty } = useDirtyGuard();

  // A.10.63: so a criacao de um pedido e "nova solicitacao"; UPDATE/DELETE
  // (gestor aprovando, expirando) nao podem disparar o aviso de novo pedido.
  useRealtimeChannel('password-reset-notifications', [{ table: 'password_reset_requests', event: 'INSERT' }], (payload) => {
    if (!isCoordinator && !isManager) return;
    if (!user) return;
    const newRequest = payload.new as {
      user_email: string;
      requested_by_name: string | null;
      status: string;
    };

    toast.info(
      `Nova solicitação de reset de senha`,
      {
        description: `${newRequest.user_email} solicitou reset de senha`,
        duration: 10000,
        icon: <KeyRound className="h-4 w-4" />,
        action: {
          label: 'Ver',
          onClick: () => {
            // Botão do toast navega por callback — o fallback global só
            // intercepta <a>, então passa pelo dirty-guard explicitamente.
            confirmIfDirty(() => navigate('/settings?tab=users'));
          },
        },
      }
    );
  });
}
