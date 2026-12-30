import { useMemo, useCallback } from 'react';
import { useInventory } from '@/features/inventory';
import { useOperatorDashboardData, useOperators } from '@/features/production';
import { useAuth } from '@/features/auth';
import { Package, Printer, Hash, UserCircle } from 'lucide-react';
import { CommandItemType } from './CommandPaletteCommands';
import { useNavigate } from 'react-router-dom';
import { useDirtyGuard } from '@/contexts/DirtyFormContext';
import { jobDeepLinkUrl } from '@/hooks/useJobDeepLink';

export function useCommandEntities(query: string, setOpen: (open: boolean) => void) {
  const { items: inventoryItems } = useInventory();
  const { machines, jobs } = useOperatorDashboardData();
  const { role } = useAuth();
  // A.18.144: operadores entram na busca. Só para quem enxerga a tela deles
  // e só com 2+ letras — evita carregar a lista em toda página.
  const buscaOperadores = Boolean(role && ['coordinator', 'manager', 'admin'].includes(role)) && query.trim().length >= 2;
  const { data: operators = [] } = useOperators({ enabled: buscaOperadores });
  const navigate = useNavigate();
  const { confirmIfDirty } = useDirtyGuard();
  const navigateTo = useCallback(
    (path: string) => confirmIfDirty(() => { navigate(path); setOpen(false); }),
    [confirmIfDirty, navigate, setOpen]
  );

  const entityResults = useMemo(() => {
    if (query.length < 2 && query.length !== 0) return [];

    const results: CommandItemType[] = [];
    const lowerQuery = query.toLowerCase();

    // If query is empty, suggest active things
    if (query.length === 0) {
      machines.filter(m => m.is_active).slice(0, 2).forEach(machine => {
        results.push({
          id: `suggested-mach-${machine.id}`,
          name: machine.name,
          description: "Máquina Ativa",
          icon: <Printer className="h-4 w-4 text-blue-500" />,
          // A.18.144: a maquina sugerida abre a ficha dela, nao a lista.
          action: () => navigateTo(`/machines?focus=${encodeURIComponent(machine.id)}`),
          category: 'search',
          priority: 50
        });
      });
      return results;
    }

    // Search Inventory
    inventoryItems.filter(item =>
      item.name.toLowerCase().includes(lowerQuery) ||
      item.category.toLowerCase().includes(lowerQuery)
    ).slice(0, 2).forEach(item => {
      results.push({
        id: `entity-inv-${item.id}`,
        name: item.name,
        description: `Material: ${item.current_stock} ${item.unit} | ${item.category}`,
        icon: <Package className="h-4 w-4 text-warning" />,
        // A.18.144: o material abre o registro dele (destaque + edicao), nao a lista.
        action: () => navigateTo(`/inventory?focus=${encodeURIComponent(item.id)}`),
        category: 'search',
        priority: 50
      });
    });

    // Search Machines
    machines.filter(m =>
      m.name.toLowerCase().includes(lowerQuery) ||
      m.code.toLowerCase().includes(lowerQuery)
    ).slice(0, 2).forEach(machine => {
      results.push({
        id: `entity-mach-${machine.id}`,
        name: machine.name,
        description: `Máquina: ${machine.code} | ${machine.is_active ? 'Ativa' : 'Inativa'}`,
        icon: <Printer className="h-4 w-4 text-blue-500" />,
        action: () => navigateTo(`/machines?focus=${encodeURIComponent(machine.id)}`),
        category: 'search',
        priority: 50
      });
    });

    // A.18.144: Search Operators — abre a ficha do operador pelo deep-link.
    if (buscaOperadores) {
      operators.filter(op =>
        (op.full_name ?? '').toLowerCase().includes(lowerQuery) ||
        (op.phone ?? '').toLowerCase().includes(lowerQuery)
      ).slice(0, 2).forEach(op => {
        results.push({
          id: `entity-op-${op.user_id}`,
          name: op.full_name || 'Operador sem nome',
          description: `Operador: ${op.is_active ? 'Ativo' : 'Inativo'} | ${op.role}`,
          icon: <UserCircle className="h-4 w-4 text-primary" />,
          action: () => navigateTo(`/operators?focus=${encodeURIComponent(op.user_id)}`),
          category: 'search',
          priority: 55
        });
      });
    }

    // Search Jobs (OPs)
    jobs.filter(j =>
      j.order_number?.toLowerCase().includes(lowerQuery) ||
      j.client?.toLowerCase().includes(lowerQuery)
    ).slice(0, 3).forEach(job => {
      results.push({
        id: `entity-job-${job.id}`,
        name: `OP ${job.order_number || job.id.slice(0, 8)}`,
        description: `Cliente: ${job.client || 'N/A'} | Status: ${job.status}`,
        icon: <Hash className="h-4 w-4 text-success" />,
        // A.18.144: a OS abre o detalhe (?modal=job&id=), nao o quadro vazio de contexto.
        action: () => navigateTo(jobDeepLinkUrl('/kanban', job.id)),
        category: 'search',
        priority: 60
      });
    });

    return results;
  }, [query, inventoryItems, machines, jobs, operators, buscaOperadores, navigateTo]);

  return entityResults;
}
