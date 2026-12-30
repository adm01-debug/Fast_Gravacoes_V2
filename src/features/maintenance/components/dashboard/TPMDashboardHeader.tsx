import { useNavigate } from 'react-router-dom';
import { RefreshCw, Settings, Command } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/layout/PageHeader';
import { FavoriteButton, FavoritesDropdown } from '@/components/navigation/FavoritesManager';
import { VoiceButton } from '@/components/voice/VoiceCommands';
import { TPMNotificationSettings } from '../TPMNotificationSettings';
import { CreateScheduleModal } from '../CreateScheduleModal';
import type { useTPM } from '../../hooks/useTPM';

type TPMDashboardHeaderProps = Pick<
  ReturnType<typeof useTPM>,
  'machines' | 'maintenanceTypes' | 'checkAndGenerateAlerts' | 'createSchedule'
>;

export function TPMDashboardHeader({
  machines, maintenanceTypes, checkAndGenerateAlerts, createSchedule,
}: TPMDashboardHeaderProps) {
  const navigate = useNavigate();

  return (
    <PageHeader
      showBreadcrumbs={false}
      title="FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO"
      description="QUALIDADE + VELOCIDADE"
      actions={
        <>
            <FavoriteButton path="/tpm" name="TPM" />
            <VoiceButton />
            <FavoritesDropdown onNavigate={(url) => navigate(url)} />
            <Badge variant="outline" className="gap-1 text-xs hidden sm:flex">
              <Command className="h-3 w-3" />K para buscar
            </Badge>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="hover:shadow-glow-primary hover:border-primary/50 transition-all duration-300" aria-label="Configurações">
                <Settings className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
              <TPMNotificationSettings />
            </SheetContent>
          </Sheet>
          <Button
            variant="outline"
            onClick={() => checkAndGenerateAlerts.mutate()}
            disabled={checkAndGenerateAlerts.isPending}
            className="hover:shadow-glow-primary hover:border-primary/50 transition-all duration-300"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${checkAndGenerateAlerts.isPending ? 'animate-spin' : ''}`} />
            Verificar Alertas
          </Button>
          <CreateScheduleModal
            machines={machines}
            maintenanceTypes={maintenanceTypes}
            onSubmit={(data) => createSchedule.mutate(data)}
            isSubmitting={createSchedule.isPending}
          />
        </>
      }
    />
  );
}
