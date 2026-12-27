import { format } from "date-fns";
import { Activity, CalendarIcon, RefreshCw, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import type { TimeFilter } from "./telemetryUtils";

interface TelemetryHeaderProps {
  timeFilter: TimeFilter;
  setTimeFilter: (value: TimeFilter) => void;
  customDateFrom?: Date;
  setCustomDateFrom: (value: Date | undefined) => void;
  customDateTo?: Date;
  setCustomDateTo: (value: Date | undefined) => void;
  realtimeEnabled: boolean;
  setRealtimeEnabled: (value: boolean) => void;
  onRefresh: () => void;
  onCleanup: () => void;
}

export function TelemetryHeader({
  timeFilter, setTimeFilter, customDateFrom, setCustomDateFrom, customDateTo, setCustomDateTo,
  realtimeEnabled, setRealtimeEnabled, onRefresh, onCleanup,
}: TelemetryHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-card p-6 rounded-2xl border shadow-sm">
      <div className="flex items-center gap-4">
        <div className="p-3 bg-primary/10 rounded-xl">
          <Activity className="h-8 w-8 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Infraestrutura & Qualidade</h1>
          <p className="text-sm text-muted-foreground font-medium">Observabilidade técnica em tempo real (Full Stack)</p>
        </div>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <Select value={timeFilter} onValueChange={(v) => setTimeFilter(v as TimeFilter)}>
          <SelectTrigger className="w-[140px] h-9 bg-background">
            <CalendarIcon className="h-3.5 w-3.5 mr-2 opacity-50" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1h">Última hora</SelectItem>
            <SelectItem value="6h">Últimas 6h</SelectItem>
            <SelectItem value="24h">Últimas 24h</SelectItem>
            <SelectItem value="7d">Últimos 7 dias</SelectItem>
            <SelectItem value="custom">Personalizado</SelectItem>
          </SelectContent>
        </Select>

        {timeFilter === "custom" && (
          <div className="flex items-center gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-9">
                  {customDateFrom ? format(customDateFrom, "dd/MM/yy") : "Início"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={customDateFrom} onSelect={setCustomDateFrom} />
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-9">
                  {customDateTo ? format(customDateTo, "dd/MM/yy") : "Fim"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={customDateTo} onSelect={setCustomDateTo} />
              </PopoverContent>
            </Popover>
          </div>
        )}

        <Button 
          variant={realtimeEnabled ? "default" : "outline"} 
          size="icon" 
          className={cn(realtimeEnabled && "bg-green-500 hover:bg-green-600")} 
          onClick={() => setRealtimeEnabled(!realtimeEnabled)}
          title={realtimeEnabled ? "Desativar Realtime" : "Ativar Realtime"}
        >
          <Zap className={cn("h-4 w-4", realtimeEnabled && "fill-current")} />
        </Button>

        <Button variant="outline" size="icon" onClick={onRefresh} aria-label="Atualizar">
          <RefreshCw className="h-4 w-4" />
        </Button>

        <Button variant="destructive" size="sm" onClick={onCleanup} className="h-9">
          <Trash2 className="h-3.5 w-3.5 mr-1.5" />
          Limpar +7d
        </Button>
      </div>
    </div>
  );
}
