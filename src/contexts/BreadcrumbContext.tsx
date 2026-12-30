import { createContext, useContext, useState, useCallback, useMemo, useEffect, ReactNode } from 'react';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface BreadcrumbContextType {
  items: BreadcrumbItem[];
  setItems: (items: BreadcrumbItem[]) => void;
  push: (item: BreadcrumbItem) => void;
  pop: () => void;
  clear: () => void;
}

// A.18.34: valor padrão inerte. Antes o hook lançava fora do provider, então
// nenhuma tela que roda sem a árvore completa (testes, páginas públicas,
// preview isolado) podia declarar o próprio rótulo.
const BreadcrumbContext = createContext<BreadcrumbContextType>({
  items: [],
  setItems: () => {},
  push: () => {},
  pop: () => {},
  clear: () => {},
});

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<BreadcrumbItem[]>([]);

  const push = useCallback((item: BreadcrumbItem) => {
    setItems((prev) => [...prev, item]);
  }, []);

  const pop = useCallback(() => {
    setItems((prev) => prev.slice(0, -1));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(
    () => ({ items, setItems, push, pop, clear }),
    [items, push, pop, clear],
  );

  return (
    <BreadcrumbContext.Provider value={value}>
      {children}
    </BreadcrumbContext.Provider>
  );
}

export function useBreadcrumbContext() {
  return useContext(BreadcrumbContext);
}

/**
 * Substitui o último item do breadcrumb pelo nome do recurso da página
 * (ex.: "Job OS-2024-001"). Limpa ao desmontar/navegar.
 */
export function useBreadcrumbLabel(label: string | null | undefined) {
  // A.18.34: dependia de `setItems`, que é o setter cru do useState e já é
  // estável; o comentário anterior atribuía a ele um loop de renders que não
  // existe. O que faltava era alguém declarar o recurso aberto — agora
  // OperatorView faz isso.
  const { setItems } = useBreadcrumbContext();
  useEffect(() => {
    if (label) setItems([{ label }]);
    return () => setItems([]);
  }, [label, setItems]);
}
