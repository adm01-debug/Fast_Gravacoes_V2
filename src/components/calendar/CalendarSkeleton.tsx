import { Skeleton } from '@/components/ui/skeleton';

/**
 * Etapa 17: durante o carregamento a pagina nao tinha h1 nenhum, e o foco
 * pos-navegacao do MainLayout procura `#main-content-scroll h1` — sem ele
 * retenta 10 vezes e desiste (MainLayout.tsx:98-105); o leitor de tela
 * tambem nao anunciava a tela nova. O `title` e o texto real da tela
 * (ex.: "Calendario Mensal") e vai em `sr-only` para nao duplicar o titulo
 * que o cabecalho de verdade desenha quando os dados chegam.
 */
export function CalendarSkeleton({ title, description }: { title?: string; description?: string }) {
  return (
    <div className="space-y-4 animate-pulse" role="status" aria-busy="true" aria-label={title}>
      {title ? (
        <h1 className="sr-only">{title}</h1>
      ) : null}
      {description ? <p className="sr-only">{description}</p> : null}
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-24" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="rounded-xl border border-border/40 overflow-hidden">
        <Skeleton className="h-12 w-full" />
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex border-t border-border/20">
            <Skeleton className="h-16 w-28 rounded-none" />
            <div className="flex-1 p-2 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
