import * as React from "react";

import { cn } from "@/lib/utils";
import { useOverflowing } from "@/hooks/use-overflowing";

/**
 * A.18b.59: contêiner de rolagem para tabelas que ainda usam <table> cru.
 * Faz o mesmo papel do wrapper do <Table> shadcn: rola na horizontal quando
 * transborda e só vira parada de Tab quando há transbordo (axe
 * scrollable-region-focusable).
 */
export function TableScroll({ className, children }: { className?: string; children: React.ReactNode }) {
  const { ref, overflowing } = useOverflowing<HTMLDivElement>();
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- região rolável precisa ser alcançável por teclado
    <div ref={ref} tabIndex={overflowing ? 0 : undefined} className={cn("relative w-full overflow-auto", className)}>
      {children}
    </div>
  );
}
