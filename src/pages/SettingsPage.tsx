import { MainLayout } from '@/components/layout/MainLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { UserManagement } from '@/components/settings/UserManagement';
import { PasswordResetRequests } from '@/components/settings/PasswordResetRequests';
import { TwoFactorSetup } from '@/components/settings/TwoFactorSetup';
import { IPAllowlist } from '@/components/settings/IPAllowlist';
import { LoginAuditLog } from '@/components/settings/LoginAuditLog';
import { TechniqueManagement } from '@/components/settings/TechniqueManagement';
import { PageHeader } from '@/components/layout/PageHeader';
import IntegrationHub from '@/components/integrations/IntegrationHub';
import { SettingsGeneralTab } from '@/components/settings/SettingsGeneralTab';
import { SettingsNotificationsTab } from '@/components/settings/SettingsNotificationsTab';
import { SettingsAlertsTab, type AlertThresholds } from '@/components/settings/SettingsAlertsTab';
import { SettingsBackupTab } from '@/components/settings/SettingsBackupTab';
import { SettingsImportTab } from '@/components/settings/SettingsImportTab';
import { useTabParam } from '@/hooks/use-tab-param';
import { TransitionsSettings } from '@/components/settings/TransitionsSettings';
import { GestoVoltarSettings } from '@/components/settings/GestoVoltarSettings';
import { DensitySettings } from '@/components/settings/DensitySettings';
import { FontSizeSettings } from '@/components/settings/FontSizeSettings';
import { SessionSecurityCard } from '@/components/settings/SessionSecurityCard';
import { APP_SETTINGS_CHANGED_EVENT } from '@/lib/visualNotifications';
import { useAlertLimits, LIMITES_PADRAO } from '@/hooks/useAlertLimits';

function usePersistedSettings() {
  const { user } = useAuth();
  const storageKey = `app-settings-${user?.id || 'guest'}`;
  const [settings, setSettings] = useState(() => {
    if (typeof window === 'undefined') return { notifications: true, sounds: true, autoRefresh: true };
    try {
      const stored = localStorage.getItem(storageKey);
      return stored ? JSON.parse(stored) : { notifications: true, sounds: true, autoRefresh: true };
    } catch {
      return { notifications: true, sounds: true, autoRefresh: true };
    }
  });
  // O evento avisa os leitores da preferência na MESMA aba (`storage` só
  // dispara entre abas) — hoje o invólucro de avisos visuais (VisualToasters).
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* quota exceeded */ }
    window.dispatchEvent(new Event(APP_SETTINGS_CHANGED_EVENT));
  }, [settings, storageKey]);
  return [settings, setSettings] as const;
}

function useAlertThresholds() {
  // A.10.30 / A.17.43: os limites vivem em business_config (chave alert_thresholds),
  // compartilhados entre usuarios e dispositivos. O localStorage antigo segue
  // como semente dos valores ja configurados e leitura legada.
  const { limites, entidades, salvarLimites, salvarLimiteDeEntidade, restaurarPadroes } = useAlertLimits();
  const [thresholds, setThresholds] = useState<AlertThresholds>(limites as unknown as AlertThresholds);
  const [entityThresholds, setEntityThresholds] = useState<Record<string, number>>(entidades);

  // O valor do banco chega de forma assincrona: refletir no formulario durante o
  // render evita o setState dentro de efeito (e o render em cascata).
  const [limitesAplicados, setLimitesAplicados] = useState(limites);
  if (limitesAplicados !== limites) {
    setLimitesAplicados(limites);
    setThresholds(limites as unknown as AlertThresholds);
  }
  const [entidadesAplicadas, setEntidadesAplicadas] = useState(entidades);
  if (entidadesAplicadas !== entidades) {
    setEntidadesAplicadas(entidades);
    setEntityThresholds(entidades);
  }

  const gravarLimites = useCallback((patch: Record<string, number>) => {
    setThresholds(prev => ({ ...prev, ...patch }) as unknown as AlertThresholds);
    void salvarLimites(patch);
    try { localStorage.setItem('alert-thresholds', JSON.stringify({ ...limites, ...patch })); } catch { /* quota exceeded */ }
  }, [limites, salvarLimites]);

  const gravarLimiteDeEntidade = useCallback((entityId: string, value: number) => {
    setEntityThresholds(prev => ({ ...prev, [entityId]: value }));
    void salvarLimiteDeEntidade(entityId, value);
  }, [salvarLimiteDeEntidade]);

  const resetarLimites = useCallback(() => {
    setThresholds({ ...LIMITES_PADRAO } as unknown as AlertThresholds);
    setEntityThresholds({});
    void restaurarPadroes();
    try {
      localStorage.removeItem('alert-thresholds');
      localStorage.removeItem('entity-thresholds');
    } catch { /* quota exceeded */ }
  }, [restaurarPadroes]);

  return { thresholds, entityThresholds, gravarLimites, gravarLimiteDeEntidade, resetarLimites } as const;
}

// A.18.45: as 10 abas viravam "geral" toda vez que a pagina recarregava, e um
// link para "configuracoes > backup" nunca abria no backup.
const SETTINGS_TABS = [
  'general', 'appearance', 'techniques', 'security', 'notifications',
  'alerts', 'users', 'backup', 'import', 'integrations',
] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number];

export default function SettingsPage() {
  const [settings, setSettings] = usePersistedSettings();
  const { thresholds, entityThresholds, gravarLimites, gravarLimiteDeEntidade, resetarLimites } = useAlertThresholds();
  const [settingsTab, setSettingsTab] = useTabParam<SettingsTab>('general', SETTINGS_TABS);
  const navigate = useNavigate();

  const handleSettingChange = (key: string, value: boolean) => {
    setSettings((prev: typeof settings) => ({ ...prev, [key]: value }));
    toast.success('Configuração salva automaticamente');
  };

  const handleThresholdChange = (key: string, value: number) => {
    gravarLimites({ [key]: value });
  };
  const handleEntityThresholdChange = (entityId: string, value: number) => {
    gravarLimiteDeEntidade(entityId, value);
    toast.success('Limite específico aplicado!');
  };
  // E153: a base nao sai do sistema pelo navegador. O backup diario ja roda no
  // servidor (db-backup.yml: dump de public + app_private com teste de restauracao
  // em todo run) e fica registrado em backup_logs. O botao antigo baixava jobs,
  // operadores e maquinas da base inteira para o computador de quem clicasse -
  // cada copia dessas virava um dado fora de controle, sem trilha e sem prazo.
  const handleAbrirBackupServidor = () => {
    navigate('/admin/monitoring');
  };

  const handleExportData = async () => {
    toast.loading('Exportando dados...', { id: 'export' });
    try {
      // Export/backup precisa de TODAS as linhas: .select() puro trunca em
      // 1000 (cap do PostgREST) e o backup sairia incompleto sem aviso.
      const jobsQuery = supabase.from('jobs').select('*').order('id');
      // E152: `phone` nao tem GRANT para authenticated; o backup nao a le.
      const profilesQuery = supabase.from('profiles')
        .select('id, full_name, avatar_url, created_at, updated_at')
        .order('id');
      const [jobs, operators] = await Promise.all([
        fetchAllRows((o, l) => jobsQuery.range(o, o + l - 1)),
        fetchAllRows((o, l) => profilesQuery.range(o, o + l - 1)),
      ]);
      const { data: machines } = await supabase.from('machines').select('*');
      const exportData = { exportedAt: new Date().toISOString(), jobs, operators, machines };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `backup-${new Date().toISOString().split('T')[0]}.json`; a.click(); URL.revokeObjectURL(url);
      toast.success('Dados exportados com sucesso!', { id: 'export' });
    } catch { toast.error('Erro ao exportar dados', { id: 'export' }); }
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        {/* A.18.37: titulo no PageHeader (o breadcrumb vem do MainLayout). */}
        <PageHeader
          showBreadcrumbs={false}
          title="Configurações Avançadas"
          description="Gerencie todas as configurações do sistema"
        />
        <Tabs value={settingsTab} onValueChange={(value) => setSettingsTab(value as SettingsTab)} className="space-y-4">
          <TabsList className="flex flex-wrap h-auto w-full gap-1">
            <TabsTrigger value="general">Geral</TabsTrigger>
            <TabsTrigger value="appearance">Aparência</TabsTrigger>
            <TabsTrigger value="techniques">Técnicas</TabsTrigger>
            <TabsTrigger value="security">Segurança</TabsTrigger>
            <TabsTrigger value="notifications">Notificações</TabsTrigger>
            <TabsTrigger value="alerts">Alertas</TabsTrigger>
            <TabsTrigger value="users">Usuários</TabsTrigger>
            <TabsTrigger value="backup">Backup</TabsTrigger>
            <TabsTrigger value="import">Importar</TabsTrigger>
            <TabsTrigger value="integrations">Integrações</TabsTrigger>
          </TabsList>
          <TabsContent value="general"><SettingsGeneralTab settings={settings} onSettingChange={handleSettingChange} /></TabsContent>
          <TabsContent value="appearance" className="space-y-6"><FontSizeSettings /><DensitySettings /><TransitionsSettings /><GestoVoltarSettings /></TabsContent>
          <TabsContent value="techniques"><TechniqueManagement /></TabsContent>
          <TabsContent value="security" className="space-y-4"><SessionSecurityCard /><TwoFactorSetup /><IPAllowlist /><LoginAuditLog /></TabsContent>
          <TabsContent value="notifications"><SettingsNotificationsTab settings={settings} onSettingChange={handleSettingChange} /></TabsContent>
          <TabsContent value="alerts"><SettingsAlertsTab thresholds={thresholds} entityThresholds={entityThresholds} onThresholdChange={handleThresholdChange} onEntityThresholdChange={handleEntityThresholdChange} onSave={() => toast.success('Limites de alerta salvos!')} onReset={() => { resetarLimites(); toast.success('Limites restaurados para padrão'); }} /></TabsContent>
          <TabsContent value="users" className="space-y-4"><UserManagement /><PasswordResetRequests /></TabsContent>
          <TabsContent value="backup"><SettingsBackupTab onAbrirBackupServidor={handleAbrirBackupServidor} /></TabsContent>
          <TabsContent value="import"><SettingsImportTab /></TabsContent>
          <TabsContent value="integrations"><IntegrationHub /></TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
