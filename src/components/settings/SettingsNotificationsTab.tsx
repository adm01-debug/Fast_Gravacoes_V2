import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Bell, Loader2, Send, Volume2 } from 'lucide-react';
import { toast } from 'sonner';
import { usePushSubscription } from '@/features/notifications';
import { mensagemDoResultado, useTpmNotificationTest } from '@/features/notifications/hooks/useTpmNotificationTest';
import { NotificationPreferencesPanel } from './NotificationPreferencesPanel';
import { TPMNotificationPreferencesCard } from './TPMNotificationPreferencesCard';

interface SettingsNotificationsTabProps {
  settings: { notifications: boolean; sounds: boolean };
  onSettingChange: (key: string, value: boolean) => void;
}

export function SettingsNotificationsTab({ settings, onSettingChange }: SettingsNotificationsTabProps) {
  const { isSubscribed, subscribe, unsubscribe, sendTestNotification, isLoading: pushLoading } = usePushSubscription();
  const { enviando: enviandoTpm, resultado: resultadoTpm, enviarTeste: enviarTesteTpm } = useTpmNotificationTest();

  // O teste do canal de e-mail do TPM passa pela edge function
  // `tpm-notification-test`, que valida a sessao e o papel e pede UM envio real
  // pelo mesmo caminho da fila de producao. Sem provedor configurado o servidor
  // responde `provider_not_configured` e nada e enviado — por isso a tela
  // distingue "enviado", "nao enviado" e "sem provedor" em vez de um toast unico.
  const testarCanalTpm = async () => {
    try {
      const resultado = await enviarTesteTpm('email');
      const mensagem = mensagemDoResultado(resultado);
      if (resultado.success) toast.success(mensagem);
      else toast.warning(mensagem);
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Nao foi possivel pedir o envio de teste.');
    }
  };

  return (
    <div className="space-y-4">
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5 text-primary" />Push Notifications</CardTitle>
          <CardDescription>Configure notificações push do navegador</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-sm font-medium leading-none">Notificações Push</span>
              <p className="text-sm text-muted-foreground">Receber notificações mesmo com o navegador fechado</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={isSubscribed ? 'default' : 'secondary'}>{isSubscribed ? 'Ativado' : 'Desativado'}</Badge>
              <Button variant="outline" size="sm" onClick={isSubscribed ? unsubscribe : subscribe} disabled={pushLoading}>{isSubscribed ? 'Desativar' : 'Ativar'}</Button>
            </div>
          </div>
          {isSubscribed && (<><Separator /><Button variant="outline" onClick={sendTestNotification}>Enviar Notificação de Teste</Button></>)}
        </CardContent>
      </Card>

      <NotificationPreferencesPanel />
      <TPMNotificationPreferencesCard />

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Volume2 className="h-5 w-5 text-primary" />Sons</CardTitle>
          <CardDescription>Configure sons de notificação</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5"><Label htmlFor="notification-sounds">Sons de Alerta</Label><p className="text-sm text-muted-foreground">Tocar sons ao receber notificações</p></div>
            <Switch id="notification-sounds" checked={settings.sounds} onCheckedChange={(checked) => onSettingChange('sounds', checked)} />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div className="space-y-0.5"><Label htmlFor="notification-visuals">Notificações Visuais</Label><p className="text-sm text-muted-foreground">Mostrar toasts na tela</p></div>
            <Switch id="notification-visuals" checked={settings.notifications} onCheckedChange={(checked) => onSettingChange('notifications', checked)} />
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Send className="h-5 w-5 text-primary" />Alertas de manutencao (TPM) por e-mail</CardTitle>
          <CardDescription>
            Dispara um envio real pelo mesmo caminho dos alertas de manutencao, para a sua conta, e mostra o que o servidor respondeu.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button variant="outline" onClick={testarCanalTpm} disabled={enviandoTpm}>
            {enviandoTpm ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Enviando teste...</>) : 'Enviar e-mail de teste do TPM'}
          </Button>
          {resultadoTpm && (
            <div className="flex items-start gap-2">
              <Badge variant={resultadoTpm.success ? 'default' : 'secondary'}>
                {resultadoTpm.success ? 'Entregue' : resultadoTpm.reason === 'provider_not_configured' ? 'Sem provedor' : 'Nao enviado'}
              </Badge>
              <p className="text-sm text-muted-foreground">{mensagemDoResultado(resultadoTpm)}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
