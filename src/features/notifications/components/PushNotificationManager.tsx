import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Bell, BellOff, BellRing, Check, X, AlertTriangle, Volume2, VolumeX } from "lucide-react";
import { usePushNotifications } from '@/features/notifications/hooks/usePushNotifications';
import { useNotificationSounds } from '@/features/notifications/hooks/useNotificationSounds';
import { useNotificationPreferences } from '@/features/notifications/hooks/useNotificationPreferences';

/**
 * Etapa 198 — estado do push do navegador (permissão, som, teste).
 *
 * Este componente mantinha a própria lista de preferências em
 * `localStorage['notification-preferences']` com um formato diferente do de
 * `useNotificationPreferences`: os dois ligados ao mesmo tempo corrompiam a
 * chave um do outro. As preferências agora vêm de `useNotificationPreferences`
 * (a fonte única, que tem o portão `shouldNotify`); aqui ficou só o que é
 * específico do push — permissão, sons e notificação de teste.
 */
const CATEGORIAS_DO_PUSH = [
  { id: 'alerts', label: 'Alertas Críticos', description: 'Jobs atrasados, gargalos e falhas de rotina', priority: 'high' as const },
  { id: 'maintenance', label: 'Manutenção', description: 'Preventivas e falhas de máquina', priority: 'medium' as const },
  { id: 'job_status', label: 'Mudanças de Status', description: 'Quando o status de uma OS mudar', priority: 'low' as const },
  { id: 'buffer', label: 'Buffer Baixo', description: 'Quando uma técnica ficar sem OS prontas', priority: 'high' as const },
];

export const PushNotificationManager = () => {
  const { permission, isSupported, requestPermission, sendNotification } = usePushNotifications();
  const { isEnabled, setEnabled, playCompleteAlert } = useNotificationSounds();
  const { preferences, updateCategoryChannel } = useNotificationPreferences();
  const [soundsEnabled, setSoundsEnabled] = useState<boolean>(() => isEnabled());

  const handleSoundsToggle = () => {
    const newValue = !soundsEnabled;
    setSoundsEnabled(newValue);
    setEnabled(newValue);
    if (newValue) {
      playCompleteAlert();
    }
  };

  const handleTestNotification = () => {
    sendNotification({
      title: '🔔 Teste de Notificação',
      body: 'As notificações estão funcionando corretamente!',
      tag: 'test'
    });
  };

  const getPermissionBadge = () => {
    switch (permission) {
      case 'granted':
        return (
          <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
            <Check className="h-3 w-3 mr-1" />
            Ativadas
          </Badge>
        );
      case 'denied':
        return (
          <Badge className="bg-destructive/20 text-destructive border-destructive/30">
            <X className="h-3 w-3 mr-1" />
            Bloqueadas
          </Badge>
        );
      default:
        return (
          <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
            <AlertTriangle className="h-3 w-3 mr-1" />
            Não configuradas
          </Badge>
        );
    }
  };

  if (!isSupported) {
    return (
      <Card className="glass-card border-border/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BellOff className="h-5 w-5 text-muted-foreground" />
            Notificações não suportadas
          </CardTitle>
          <CardDescription>
            Seu navegador não suporta notificações push.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="glass-card border-border/50">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              Notificações Push
            </CardTitle>
            <CardDescription>
              Receba alertas críticos diretamente no seu navegador
            </CardDescription>
          </div>
          {getPermissionBadge()}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {permission !== 'granted' ? (
          <div className="flex flex-col items-center gap-4 py-6">
            <BellRing className="h-12 w-12 text-primary animate-pulse" />
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              Habilite as notificações para receber alertas sobre jobs atrasados,
              gargalos de produção e atualizações importantes.
            </p>
            <Button onClick={requestPermission} className="gap-2">
              <Bell className="h-4 w-4" />
              Ativar Notificações
            </Button>
            {permission === 'denied' && (
              <p className="text-xs text-muted-foreground text-center">
                As notificações estão bloqueadas. Por favor, habilite nas configurações do navegador.
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-4">
              <h4 className="text-sm font-medium text-foreground">Configurações gerais</h4>

              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/20 border border-border/30">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {soundsEnabled ? (
                      <Volume2 className="h-4 w-4 text-primary" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="text-sm font-medium text-foreground">Sons de Notificação</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Tocar sons distintos para cada tipo de alerta
                  </p>
                </div>
                <Switch checked={soundsEnabled} onCheckedChange={handleSoundsToggle} />
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="text-sm font-medium text-foreground">Quais avisos chegam por push</h4>

              {CATEGORIAS_DO_PUSH.map((categoria) => {
                const categoriaAtual = preferences.categories.find((c) => c.id === categoria.id);
                return (
                  <NotificationToggle
                    key={categoria.id}
                    label={categoria.label}
                    description={categoria.description}
                    checked={categoriaAtual?.channels.push ?? false}
                    onChange={() =>
                      updateCategoryChannel(categoria.id, 'push', !(categoriaAtual?.channels.push ?? false))
                    }
                    priority={categoria.priority}
                  />
                );
              })}
            </div>

            <div className="pt-4 border-t border-border/30">
              <Button
                variant="outline"
                size="sm"
                onClick={handleTestNotification}
                className="gap-2"
              >
                <BellRing className="h-4 w-4" />
                Testar Notificação
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

interface NotificationToggleProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: () => void;
  priority: 'high' | 'medium' | 'low';
}

const PRIORITY_CLASSES = {
  high: 'bg-red-500/20 text-red-400',
  medium: 'bg-yellow-500/20 text-yellow-400',
  low: 'bg-blue-500/20 text-blue-400',
} as const;

const PRIORITY_LABELS = {
  high: 'Crítico',
  medium: 'Médio',
  low: 'Baixo',
} as const;

const NotificationToggle = ({ label, description, checked, onChange, priority }: NotificationToggleProps) => {
  return (
    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/20 border border-border/30">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground">{label}</span>
          <Badge
            variant="outline"
            className={`text-xs px-1.5 py-0 ${PRIORITY_CLASSES[priority]}`}
          >
            {PRIORITY_LABELS[priority]}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
};
