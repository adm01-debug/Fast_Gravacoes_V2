import { MainLayout } from "@/components/layout/MainLayout";
import { QRScanner } from "@/components/qrcode/QRScanner";
import { ScanHistory } from "@/components/qrcode/ScanHistory";
import { ScanStatsChart } from "@/components/qrcode/ScanStatsChart";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Breadcrumbs } from "@/components/navigation/Breadcrumbs";
import { QrCode, History, BarChart3, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { useBackNavigation } from "@/hooks/use-back-navigation";
import { useTabParam } from '@/hooks/use-tab-param';
import { useRegisterShortcut } from "@/components/shortcuts/KeyboardShortcuts";

const QRScannerPage = () => {
  // A.18.46 (onda 2): a aba aberta mora em ?tab=.
  const [activeTab, setActiveTab] = useTabParam<"scanner" | "history" | "stats">("scanner", ["scanner", "history", "stats"] as const);
  // A.6.7: abrir o scanner pelo atalho/QR nao deixava caminho de volta — a
  // unica saida era o menu. Volta para onde a pessoa estava; se nao existe
  // historico interno (link direto), abre o painel em vez de repetir o scanner.
  // O destino sem histórico era "/dashboard", rota que não existe (o painel é
  // "/") — a pessoa caía em 404 ao abrir o scanner por link direto.
  const { canGoBack, voltar: goBack } = useBackNavigation({ fallbackTo: "/", origin: "button" });

  // A.8.40: `useRegisterShortcut` existia e ninguem usava. O operador que
  // acabou de escanear troca de aba no teclado (1/2/3) sem soltar o leitor.
  useRegisterShortcut({
    keys: ["1"],
    description: "Scanner: aba Scanner",
    category: "view",
    action: () => setActiveTab("scanner"),
  });
  useRegisterShortcut({
    keys: ["2"],
    description: "Scanner: aba Historico",
    category: "view",
    action: () => setActiveTab("history"),
  });
  useRegisterShortcut({
    keys: ["3"],
    description: "Scanner: aba Stats",
    category: "view",
    action: () => setActiveTab("stats"),
  });

  return (
    <MainLayout>
      <div className="container mx-auto p-4 sm:p-6 max-w-2xl">
        <div className="flex items-center gap-2 mb-4">
          {canGoBack ? (
            <Button variant="ghost" size="sm" onClick={goBack} aria-label="Voltar">
              <ArrowLeft className="h-4 w-4 mr-1" />
              Voltar
            </Button>
          ) : (
            <Button variant="ghost" size="sm" asChild aria-label="Ir para o painel">
              <Link to="/">
                <ArrowLeft className="h-4 w-4 mr-1" />
                Painel
              </Link>
            </Button>
          )}
        </div>
        <Breadcrumbs className="mb-4" />

        <div className="mb-4 sm:mb-6 text-center">
          <h1 className="text-xl sm:text-2xl font-bold text-foreground mb-1 sm:mb-2">
            Scanner de Produção
          </h1>
          <p className="text-muted-foreground text-xs sm:text-sm">
            Escaneie o QR Code do job para iniciar, pausar ou finalizar a produção
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3 mb-4">
            <TabsTrigger value="scanner" aria-label="Scanner" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-2 sm:px-3">
              <QrCode className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden xs:inline sm:inline">Scanner</span>
            </TabsTrigger>
            <TabsTrigger value="history" aria-label="Histórico" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-2 sm:px-3">
              <History className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden xs:inline sm:inline">Histórico</span>
            </TabsTrigger>
            <TabsTrigger value="stats" aria-label="Stats (estatísticas)" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm px-2 sm:px-3">
              <BarChart3 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden xs:inline sm:inline">Stats</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="scanner" className="mt-0">
            <QRScanner />
          </TabsContent>

          <TabsContent value="history" className="mt-0">
            <ScanHistory limit={100} />
          </TabsContent>

          <TabsContent value="stats" className="mt-0">
            <ScanStatsChart />
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
};

export default QRScannerPage;
