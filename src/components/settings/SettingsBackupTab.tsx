import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, Plug, Database, Mail } from 'lucide-react';
import { useLastBackup, useSystemHealth } from './useSystemStatus';

interface SettingsBackupTabProps {
  /** E153: abre o backup do servidor; a base nao e mais baixada pelo navegador. */
  onAbrirBackupServidor: () => void;
}

const STATE_BADGE: Record<'connected' | 'disconnected' | 'unknown', { label: string; className: string }> = {
  connected: { label: 'Conectado', className: 'bg-success text-success-foreground' },
  disconnected: { label: 'Desconectado', className: '' },
  unknown: { label: 'Não verificável', className: '' },
};

export function SettingsBackupTab({ onAbrirBackupServidor }: SettingsBackupTabProps) {
  // #189/#214/#215: os três cartões de integração tinham status fixo
  // ("Conectado" / "Configurar") sem consultar nada.
  const health = useSystemHealth();
  const lastBackup = useLastBackup();

  const dbCheck = health.data?.checks?.['database:read'];
  const bancoState: keyof typeof STATE_BADGE = health.isLoading
    ? 'unknown'
    : health.isError
      ? 'disconnected'
      : dbCheck?.status === 'pass'
        ? 'connected'
        : 'disconnected';
  const bancoDesc = health.isLoading
    ? 'Verificando conexão…'
    : health.isError
      ? 'Health-check indisponível'
      : `Banco de dados${typeof dbCheck?.observedValue === 'number' ? ` · ${dbCheck.observedValue} ms` : ''}`;

  const backupDesc = lastBackup.isLoading
    ? 'Verificando backups…'
    : lastBackup.data
      ? `Último backup em ${new Date(lastBackup.data.created_at).toLocaleDateString('pt-BR')}`
      : 'Nenhum backup registrado';

  const items = [
    { icon: Database, color: 'blue-500', name: 'Banco de dados', desc: bancoDesc, state: bancoState },
    { icon: Mail, color: 'purple-500', name: 'Email (Resend)', desc: 'Notificações por email — configuração fica no secret do servidor', state: 'unknown' as const },
    { icon: Download, color: 'green-500', name: 'Backup', desc: backupDesc, state: lastBackup.data ? 'connected' as const : 'disconnected' as const },
  ];

  return (
    <div className="space-y-4">
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Download className="h-5 w-5 text-primary" />Backup de Dados</CardTitle>
          <CardDescription>Backup diário feito e testado no servidor</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            O backup roda sozinho todo dia: copia o banco inteiro (Jobs, Operadores, Máquinas e configurações) e
            restaura a cópia num banco descartável para provar que ela abre. Os arquivos ficam guardados no servidor.
          </p>
          <p className="text-sm text-muted-foreground">
            A base não é baixada pelo navegador: uma cópia no seu computador fica sem controle de quem viu e por quanto tempo.
            Precisa de uma cópia para auditoria? Peça ao responsável técnico.
          </p>
          <Button onClick={onAbrirBackupServidor} variant="outline" className="w-full"><Download className="h-4 w-4 mr-2" />Ver o histórico de backups em Monitoramento</Button>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Plug className="h-5 w-5 text-primary" />Status das Integrações</CardTitle>
          <CardDescription>Veja o status das integrações configuradas</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {items.map(item => (
            <div key={item.name} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg bg-${item.color}/20 flex items-center justify-center`}><item.icon className={`h-5 w-5 text-${item.color}`} /></div>
                <div><p className="font-medium">{item.name}</p><p className="text-sm text-muted-foreground">{item.desc}</p></div>
              </div>
              <Badge className={STATE_BADGE[item.state].className} variant={item.state === 'connected' ? 'default' : 'secondary'}>{STATE_BADGE[item.state].label}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
