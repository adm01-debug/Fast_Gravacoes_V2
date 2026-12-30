import * as React from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Hash, Package, Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { GlobalSearch, CompactSearch, SearchResult } from "./GlobalSearch";
import { useOperatorDashboardData } from "@/features/production";
import { useInventory } from "@/features/inventory";
import { useAuth } from "@/features/auth";
import type { AppRole } from "@/features/auth";
// Importado do módulo, não do barril de features/jobs: a barra fica no
// cabeçalho de todas as telas e o barril arrastaria os serviços de OS.
import { hasKanbanColumn } from "@/features/jobs/types/kanbanColumns";

const RECENT_KEY = "global-search-recent-v1";
const MAX_RECENT = 5;
const MAX_JOBS = 5;
const MAX_MACHINES = 3;
const MAX_ITEMS = 3;

// Espelha o allowedRoles de cada rota em AppRoutes: /kanban aceita operador,
// /machines e /inventory exigem coordinator|manager. Sem isso o operador que
// buscava "tinta" via o material e era barrado ao clicar. `admin` passa por
// cima de tudo, como no ProtectedRoute.
const PAPEIS_KANBAN: readonly AppRole[] = ["coordinator", "manager", "operator"];
const PAPEIS_MAQUINAS: readonly AppRole[] = ["coordinator", "manager"];
const PAPEIS_ESTOQUE: readonly AppRole[] = ["coordinator", "manager"];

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
export function GlobalSearchBar({ className, compact = false }: { className?: string; compact?: boolean }) {
  const navigate = useNavigate();
  const { role, isLoading: isLoadingRole } = useAuth();
  const { jobs, machines, isLoading: isLoadingProduction, error: productionError, refetchAll } = useOperatorDashboardData();
  const { items, isLoading: isLoadingInventory, error: inventoryError, refetch: refetchInventory } = useInventory();
  const [recentSearches, setRecentSearches] = React.useState<string[]>(readRecent);

  const podeVer = React.useCallback(
    (papeis: readonly AppRole[]) => role === "admin" || (role != null && papeis.includes(role)),
    [role]
  );

  const verOS = podeVer(PAPEIS_KANBAN);
  const verMaquinas = podeVer(PAPEIS_MAQUINAS);
  const verEstoque = podeVer(PAPEIS_ESTOQUE);

  // Falha parcial tem de ser parcial: a seção que falhou avisa e sai da lista,
  // o resto continua buscável. Antes qualquer um dos dois erros substituía a
  // barra inteira por "Busca indisponível".
  const falhouProducao = (verOS || verMaquinas) && Boolean(productionError);
  const falhouEstoque = verEstoque && Boolean(inventoryError);
  const semSecao = !verOS && !verMaquinas && !verEstoque;
  const tudoFalhou =
    !semSecao &&
    (!(verOS || verMaquinas) || falhouProducao) &&
    (!verEstoque || falhouEstoque);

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

      if (falhouProducao) {
        results.push({
          id: "aviso-producao",
          title: "Ordens e máquinas indisponíveis",
          description: "A leitura da produção falhou: OS e máquinas não aparecem nesta busca. Toque para tentar de novo.",
          type: "Aviso",
          icon: <AlertTriangle className="h-4 w-4 text-destructive" />,
        });
      }
      if (falhouEstoque) {
        results.push({
          id: "aviso-estoque",
          title: "Estoque indisponível",
          description: "A leitura do estoque falhou: os materiais não aparecem nesta busca. Toque para tentar de novo.",
          type: "Aviso",
          icon: <AlertTriangle className="h-4 w-4 text-destructive" />,
        });
      }

      let jobCount = 0;
      for (const job of verOS && !falhouProducao ? jobs : []) {
        if (jobCount >= MAX_JOBS) break;
        // Status sem coluna no Kanban não tem cartão: o `?focus=` não acharia
        // nada e o destaque desistia calado.
        if (!hasKanbanColumn(job.status)) continue;
        const haystack = `${job.order_number ?? ""} ${job.client ?? ""} ${job.product ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) continue;
        jobCount += 1;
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
      for (const machine of verMaquinas && !falhouProducao ? machines : []) {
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
      for (const item of verEstoque && !falhouEstoque ? items : []) {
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
    [jobs, machines, items, verOS, verMaquinas, verEstoque, falhouProducao, falhouEstoque]
  );

  const handleSelect = React.useCallback(
    (result: SearchResult) => {
      // Os avisos de falha parcial não são destino: clicar neles recarrega a
      // leitura que falhou, mesma oferta do "Tentar novamente".
      if (result.id === "aviso-producao") {
        refetchAll();
        return;
      }
      if (result.id === "aviso-estoque") {
        refetchInventory?.();
        return;
      }
      rememberSearch(result.title);
      if (result.url) navigate(result.url);
    },
    [navigate, rememberSearch, refetchAll, refetchInventory]
  );

  if (isLoadingRole || isLoadingProduction || isLoadingInventory) {
    return <Skeleton className={cn("h-10 w-full max-w-md", className)} aria-label="Carregando busca global" />;
  }

  // Sem papel resolvido não há seção para oferecer: a barra não aparece.
  if (semSecao) return null;

  if (tudoFalhou) {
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

  if (compact) {
    return (
      <div className={className}>
        <CompactSearch onSearch={handleSearch} onSelect={handleSelect} />
      </div>
    );
  }

  return (
    <div className={className}>
      {/* A.19.13/A.18b.78: a barra do cabecalho e o unico consumidor de
          GlobalSearch (via este import), entao o atalho "Ir para busca"
          (#search-input) precisa estar ligado a esta instancia. */}
      <GlobalSearch
        searchInputId="search-input"
        onSearch={handleSearch}
        onSelect={handleSelect}
        recentSearches={recentSearches}
        onRecentSearchSelect={rememberSearch}
      />
    </div>
  );
}
