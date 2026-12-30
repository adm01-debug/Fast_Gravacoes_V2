import { useEffect, useState } from 'react';
import { Save, Trash2, Star, BookmarkPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSavedFilters } from '@/features/admin/hooks/useSavedFilters';
import { toast } from 'sonner';

export interface MachineFilters {
  searchTerm: string;
  statusFilter: 'all' | 'active' | 'inactive';
}

interface MachineFiltersBarProps {
  filters: MachineFilters;
  onApply: (filters: MachineFilters) => void;
}

const normalizar = (filters: Record<string, string | string[]>): MachineFilters => ({
  searchTerm: typeof filters.searchTerm === 'string' ? filters.searchTerm : '',
  statusFilter:
    filters.statusFilter === 'active' || filters.statusFilter === 'inactive'
      ? filters.statusFilter
      : 'all',
});

/**
 * A.9.20: `useSavedFilters` era um hook exportado sem nenhum consumidor — a
 * tela de máquinas perdia a busca e o filtro de status a cada visita. Aqui os
 * filtros podem ser salvos com nome, marcados como padrão (aplicados ao abrir
 * a tela) e removidos.
 */
export function MachineFiltersBar({ filters, onApply }: MachineFiltersBarProps) {
  const {
    savedFilters,
    saveFilter,
    deleteFilter,
    setAsDefault,
    applyFilter,
    getDefaultFilter,
    activeFilter,
  } = useSavedFilters('maquinas');
  const [nome, setNome] = useState('');
  const [novoAberto, setNovoAberto] = useState(false);

  useEffect(() => {
    const padrao = getDefaultFilter();
    if (!padrao) return;
    const aplicado = applyFilter(padrao.id);
    if (aplicado) onApply(normalizar(aplicado.filters));
    // Só na montagem: reaplicar a cada mudança do filtro apagaria a edição do operador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const salvar = () => {
    const limpo = nome.trim();
    if (!limpo) return;
    saveFilter(limpo, { searchTerm: filters.searchTerm, statusFilter: filters.statusFilter });
    setNome('');
    setNovoAberto(false);
    toast.success(`Filtro "${limpo}" salvo`);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={activeFilter ? 'secondary' : 'outline'} size="sm">
          <Save className="h-3.5 w-3.5 mr-1.5" />
          {activeFilter ? activeFilter.name : 'Filtros salvos'}
          {savedFilters.length > 0 && (
            <span className="ml-1.5 text-xs opacity-70">({savedFilters.length})</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Filtros salvos</DropdownMenuLabel>
        {savedFilters.length === 0 ? (
          <p className="px-2 pb-2 text-xs text-muted-foreground">
            Nenhum filtro salvo. Salve a busca e o status atuais para reutilizar depois.
          </p>
        ) : (
          savedFilters.map((filtro) => (
            <DropdownMenuItem
              key={filtro.id}
              className="flex items-center justify-between gap-2"
              onSelect={() => {
                const aplicado = applyFilter(filtro.id);
                if (aplicado) {
                  onApply(normalizar(aplicado.filters));
                  toast.success(`Filtro "${aplicado.name}" aplicado`);
                }
              }}
            >
              <span className="flex items-center gap-1.5 truncate">
                {filtro.isDefault && <Star className="h-3 w-3 text-primary" aria-label="Padrão" />}
                <span className="truncate">{filtro.name}</span>
              </span>
              <span className="flex items-center gap-1">
                {!filtro.isDefault && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    aria-label={`Marcar ${filtro.name} como padrão`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAsDefault(filtro.id);
                      toast.success(`"${filtro.name}" será aplicado ao abrir a tela`);
                    }}
                  >
                    <Star className="h-3 w-3" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-destructive"
                  aria-label={`Excluir filtro ${filtro.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteFilter(filtro.id);
                    toast.success(`Filtro "${filtro.name}" removido`);
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </span>
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuSeparator />
        {novoAberto ? (
          <div
            className="p-2 space-y-2"
            role="presentation"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') salvar();
              }}
              placeholder="Nome do filtro"
              className="h-8 text-sm"
            />
            <Button size="sm" className="w-full h-8" onClick={salvar} disabled={!nome.trim()}>
              Salvar filtro atual
            </Button>
          </div>
        ) : (
          <DropdownMenuItem onSelect={(e) => {
            e.preventDefault();
            setNovoAberto(true);
          }}>
            <BookmarkPlus className="h-3.5 w-3.5 mr-2" />
            Salvar filtro atual
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
