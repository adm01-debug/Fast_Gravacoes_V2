import { useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useVersionHistory, type VersionEntry } from '@/features/admin/hooks/useVersionHistory';
import { toast } from 'sonner';

export type MachineSnapshot = Record<string, unknown> & { name?: string };

interface MachineVersionsPanelProps {
  machineId: string;
  machineName: string;
  /** Snapshot atual da máquina — é registrado como nova versão ao salvar. */
  atual: MachineSnapshot | null;
  /** Abre o formulário da máquina já preenchido com o snapshot escolhido. */
  onRestaurar: (snapshot: MachineSnapshot) => void;
}

const acaoLabel: Record<VersionEntry['action'], string> = {
  create: 'Criada',
  update: 'Alterada',
  delete: 'Excluída',
};

/**
 * A.9.20: `useVersionHistory` era um hook exportado sem consumidor. O histórico
 * de máquinas (`audit_log`) registra o que o banco recebeu; este painel guarda
 * o retrato completo anterior a cada gravação, permitindo voltar a uma versão
 * que deixou de existir na auditoria (ex.: configuração alterada por engano).
 */
export function MachineVersionsPanel({ machineId, machineName, atual, onRestaurar }: MachineVersionsPanelProps) {
  const { versions, loadVersions, recordVersion, restoreVersion } = useVersionHistory<MachineSnapshot>('machines');
  useEffect(() => {
    loadVersions(machineId);
  }, [machineId, loadVersions]);

  const registrar = () => {
    if (!atual) return;
    const anterior = versions[0]?.snapshot;
    recordVersion(machineId, anterior ? 'update' : 'create', atual, 'local', machineName, anterior);
    toast.success('Versão atual registrada no histórico');
  };

  const restaurarEnviado = (versao: VersionEntry<MachineSnapshot>) => {
    onRestaurar(restoreVersion(versao));
    toast.success(`Configuração de ${format(new Date(versao.timestamp), "dd/MM 'às' HH:mm", { locale: ptBR })} restaurada`);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Retrato da máquina a cada gravação — use para desfazer uma alteração.
        </p>
        <Button size="sm" variant="outline" onClick={registrar} disabled={!atual}>
          Registrar versão atual
        </Button>
      </div>

      {versions.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">
          Nenhuma versão registrada ainda nesta máquina.
        </p>
      ) : (
        <ul className="divide-y divide-border/60 rounded-lg border">
          {versions.map((versao) => (
            <li key={versao.id} className="px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px] h-4">{acaoLabel[versao.action]}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(versao.timestamp), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground truncate">
                  {versao.changes.length > 0
                    ? versao.changes.map((c) => c.field).slice(0, 4).join(', ')
                    : versao.snapshot.name
                      ? `Retrato de ${String(versao.snapshot.name)}`
                      : 'Retrato completo'}
                </p>
              </div>
              <Button size="sm" variant="ghost" className="h-7" onClick={() => restaurarEnviado(versao)}>
                <RotateCcw className="h-3 w-3 mr-1" />
                Restaurar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
