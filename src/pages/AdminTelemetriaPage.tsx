import { useState } from "react";
import { Database, Monitor, Bug } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TelemetryHeader } from "@/features/admin/components/telemetry/TelemetryHeader";
import { QueriesTab } from "@/features/admin/components/telemetry/QueriesTab";
import { PerformanceTab } from "@/features/admin/components/telemetry/PerformanceTab";
import { ErrorsTab } from "@/features/admin/components/telemetry/ErrorsTab";
import { useTelemetryData } from "@/features/admin/components/telemetry/useTelemetryData";
import type { SeverityFilter, TimeFilter } from "@/features/admin/components/telemetry/telemetryUtils";

export default function AdminTelemetriaPage() {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("24h");
  const [customDateFrom, setCustomDateFrom] = useState<Date | undefined>();
  const [customDateTo, setCustomDateTo] = useState<Date | undefined>();
  const [activeTab, setActiveTab] = useState("queries");
  const [realtimeEnabled, setRealtimeEnabled] = useState(true);

  const { queryRows, performanceRows, errorRows, refetchAll, handleCleanup } = useTelemetryData({
    severityFilter, timeFilter, customDateFrom, customDateTo, activeTab, realtimeEnabled,
  });

  return (
    <MainLayout>
      <div className="space-y-6 max-w-7xl mx-auto py-6">
        <TelemetryHeader
          timeFilter={timeFilter}
          setTimeFilter={setTimeFilter}
          customDateFrom={customDateFrom}
          setCustomDateFrom={setCustomDateFrom}
          customDateTo={customDateTo}
          setCustomDateTo={setCustomDateTo}
          realtimeEnabled={realtimeEnabled}
          setRealtimeEnabled={setRealtimeEnabled}
          onRefresh={refetchAll}
          onCleanup={handleCleanup}
        />

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-muted/50 p-1 rounded-xl h-auto gap-1">
            <TabsTrigger value="queries" className="gap-2 px-4 py-2 rounded-lg data-[state=active]:shadow-sm">
              <Database className="h-4 w-4" />
              Banco de Dados
            </TabsTrigger>
            <TabsTrigger value="performance" className="gap-2 px-4 py-2 rounded-lg data-[state=active]:shadow-sm">
              <Monitor className="h-4 w-4" />
              Frontend Perf
            </TabsTrigger>
            <TabsTrigger value="errors" className="gap-2 px-4 py-2 rounded-lg data-[state=active]:shadow-sm">
              <Bug className="h-4 w-4" />
              Logs de Erro
            </TabsTrigger>
          </TabsList>

          <TabsContent value="queries" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <QueriesTab
              queryRows={queryRows}
              timeFilter={timeFilter}
              severityFilter={severityFilter}
              setSeverityFilter={setSeverityFilter}
            />
          </TabsContent>

          <TabsContent value="performance" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <PerformanceTab performanceRows={performanceRows} errorRows={errorRows} />
          </TabsContent>

          <TabsContent value="errors" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <ErrorsTab errorRows={errorRows} />
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
