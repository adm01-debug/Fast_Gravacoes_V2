import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Hash, Package, Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { GlobalSearch, SearchResult } from "./GlobalSearch";
import { useOperatorDashboardData } from "@/features/production";
import { useInventory } from "@/features/inventory";

const RECENT_KEY = "global-search-recent-v1";
const MAX_RECENT = 5;
const MAX_JOBS = 5;
const MAX_MACHINES = 3;
const MAX_ITEMS = 3;

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === "string").slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

/**
 * Busca global do cabeçalho: liga o <GlobalSearch> aos dados já em cache
 * (OS, máquinas e estoque) e navega para a tela do item com `?focus=<id>`,
 * que o useDeepLinkFocus do MainLayout usa para rolar até o item e destacá-lo.
 */
export function GlobalSearchBar({ className }: { className?: string }) {
  const navigate = useNavigate();
  const { jobs, machines, isLoading: isLoadingProduction, error: productionError, refetchAll } = useOperatorDashboardData();
  const { items, isLoading: isLoadingInventory, error: inventoryError, refetch: refetchInventory } = useInventory();
  // Qualquer uma das duas leituras falhando torna a busca parcial: sem isso a
  // falha de estoque devolvia "nenhum resultado", afirmando que o item nao existe.
  const readError = productionError ?? inventoryError ?? null;
  const [recentSearches, setRecentSearches] = React.useState<string[]>(readRecent);

  const rememberSearch = React.useCallback((term: string) => {
    setRecentSearches((prev) => {
      const next = [term, ...prev.filter((t) => t !== term)].slice(0, MAX_RECENT);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        /* localStorage indisponível (janela privada): a lista vale só para a sessão */
      }
      return next;
    });
  }, []);

  const handleSearch = React.useCallback(
    async (query: string): Promise<SearchResult[]> => {
      const q = query.trim().toLowerCase();
      if (q.length < 2) return [];
      const results: SearchResult[] = [];

      for (const job of jobs) {
        if (results.length >= MAX_JOBS) break;
        const haystack = `${job.order_number ?? ""} ${job.client ?? ""} ${job.product ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) continue;
        results.push({
          id: `job-${job.id}`,
          title: `OP ${job.order_number || job.id.slice(0, 8)}`,
          description: [job.client, job.product].filter(Boolean).join(" · "),
          type: "OS",
          url: `/kanban?focus=${job.id}`,
          icon: <Hash className="h-4 w-4 text-success" />,
        });
      }

      let machineCount = 0;
      for (const machine of machines) {
        if (machineCount >= MAX_MACHINES) break;
        const haystack = `${machine.name ?? ""} ${machine.code ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) continue;
        machineCount += 1;
        results.push({
          id: `machine-${machine.id}`,
          title: machine.name,
          description: `${machine.code} · ${machine.is_active ? "Ativa" : "Inativa"}`,
          type: "Máquina",
          url: `/machines?focus=${machine.id}`,
          icon: <Printer className="h-4 w-4 text-info" />,
        });
      }

      let itemCount = 0;
      for (const item of items) {
        if (itemCount >= MAX_ITEMS) break;
        const haystack = `${item.name ?? ""} ${item.category ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) continue;
        itemCount += 1;
        results.push({
          id: `item-${item.id}`,
          title: item.name,
          description: `${item.current_stock} ${item.unit} em estoque · ${item.category}`,
          type: "Estoque",
          url: `/inventory?focus=${item.id}`,
          icon: <Package className="h-4 w-4 text-warning" />,
        });
      }

      return results;
    },
    [jobs, machines, items]
  );

  const handleSelect = React.useCallback(
    (result: SearchResult) => {
      rememberSearch(result.title);
      if (result.url) navigate(result.url);
    },
    [navigate, rememberSearch]
  );

  if (isLoadingProduction || isLoadingInventory) {
    return <Skeleton className={cn("h-10 w-full max-w-md", className)} aria-label="Carregando busca global" />;
  }

  if (readError) {
    return (
      <div className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
        <span>Busca indisponível</span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2"
          onClick={() => {
            refetchAll();
            refetchInventory?.();
          }}
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Tentar novamente
        </Button>
      </div>
    );
  }

  return (
    <div className={className}>
      <GlobalSearch
        onSearch={handleSearch}
        onSelect={handleSelect}
        recentSearches={recentSearches}
        onRecentSearchSelect={rememberSearch}
      />
    </div>
  );
}
