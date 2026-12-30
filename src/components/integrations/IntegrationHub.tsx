import { useErpApiKeys } from "@/features/admin/hooks/useErpApiKeys";
import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Plug,
  Settings,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeft
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Bitrix24SyncPanel } from "./Bitrix24SyncPanel";
import { WebhooksPanel } from "./WebhooksPanel";
import { SyncSchedulePanel } from "./SyncSchedulePanel";
import { CadastrosEspelhoPanel } from "./CadastrosEspelhoPanel";

interface Integration {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  status: "connected" | "disconnected" | "error";
  enabled: boolean;
  lastSync?: Date;
}

const integracoesBase: Integration[] = [
  {
    id: "bitrix24",
    name: "Bitrix24",
    description: "Sincronização com CRM e gestão de negócios",
    icon: <Plug className="h-5 w-5" />,
    status: "disconnected",
    enabled: false,
  },
];

export default function IntegrationHub() {
  const [showBitrix24, setShowBitrix24] = React.useState(false);
  // Antes o card "ERP API" era constante: dizia "Conectado" mesmo sem nenhuma
  // chave emitida. Agora reflete a tabela public.erp_api_keys.
  const { keys, ativas, isLoading: carregandoChaves } = useErpApiKeys();
  const ultimaChaveUsada = React.useMemo(
    () => keys
      .map((chave) => chave.last_used_at)
      .filter((valor): valor is string => Boolean(valor))
      .sort()
      .at(-1),
    [keys],
  );

  const integrations: Integration[] = React.useMemo(() => [
    ...integracoesBase,
    {
      id: "erp",
      name: "ERP API",
      description: ativas > 0
        ? `${ativas} chave${ativas === 1 ? "" : "s"} ativa${ativas === 1 ? "" : "s"}`
        : "Nenhuma chave ativa emitida",
      icon: <Settings className="h-5 w-5" />,
      status: ativas > 0 ? "connected" : "disconnected",
      enabled: ativas > 0,
      lastSync: ultimaChaveUsada ? new Date(ultimaChaveUsada) : undefined,
    },
  ], [ativas, ultimaChaveUsada]);

  const statusConfig = {
    connected: { label: "Conectado", color: "text-green-500", icon: CheckCircle2 },
    disconnected: { label: "Desconectado", color: "text-muted-foreground", icon: XCircle },
    error: { label: "Erro", color: "text-destructive", icon: AlertTriangle },
  };

  if (showBitrix24) {
    return (
      <div className="space-y-4">
        {/* A.18.77: a seta era um caractere de texto (←), que o leitor de tela
            lia como "seta esquerda" e o zoom desalinhava. Ícone com rótulo. */}
        <Button variant="ghost" className="gap-2" onClick={() => setShowBitrix24(false)}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para Integrações
        </Button>
        <Bitrix24SyncPanel />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Central de Integrações</h2>
          <p className="text-sm text-muted-foreground">
            Gerencie conexões com sistemas externos
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {integrations.map((integration) => {
          const status = statusConfig[integration.status];
          const carregando = integration.id === "erp" && carregandoChaves;

          return (
            <Card key={integration.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "p-2 rounded-lg",
                      integration.enabled ? "bg-primary/10" : "bg-muted"
                    )}>
                      {integration.icon}
                    </div>
                    <div>
                      <CardTitle className="text-base">{integration.name}</CardTitle>
                      <CardDescription className="text-xs">
                        {integration.description}
                      </CardDescription>
                    </div>
                  </div>
                  <Switch
                    checked={integration.enabled}
                    disabled
                    aria-label={`${integration.name}: ${integration.enabled ? "ativo" : "inativo"}`}
                    title={integration.id === "erp"
                      ? "A conexão é definida pelas chaves em Administração › API ERP"
                      : "A conexão é configurada na tela do próprio canal"}
                  />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div className={cn("flex items-center gap-2 text-sm", carregando ? "text-muted-foreground" : status.color)}>
                    <status.icon className="h-4 w-4" />
                    <span>{carregando ? "Verificando..." : status.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {integration.id === "bitrix24" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowBitrix24(true)}
                      >
                        <Settings className="h-3 w-3 mr-1" />
                        Configurar
                      </Button>
                    )}
                    {integration.lastSync && (
                      <span className="text-xs text-muted-foreground">
                        Sync: {integration.lastSync.toLocaleTimeString("pt-BR")}
                      </span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <WebhooksPanel />
      {/* Webhooks de ENTRADA: a edge function `webhook-handler` recebe do
          ERP/CRM, valida a assinatura HMAC e grava em webhook_logs; chaves e
          registros ficam em /master-api (MasterAPIPage). O WebhooksPanel acima
          cobre so o envio (saida), entao o caminho da entrada precisa de link. */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
        <p className="text-xs text-muted-foreground">
          Recebendo eventos do ERP/CRM? A função <code>webhook-handler</code> valida a
          assinatura e registra cada entrega.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link to="/master-api">Chaves e registros</Link>
        </Button>
      </div>
      <SyncSchedulePanel />
      <CadastrosEspelhoPanel />
    </div>
  );
}
