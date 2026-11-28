import { Skeleton } from "@/components/ui/skeleton";

/** Esqueleto genérico para loading.tsx: cabecera + rejilla de tarjetas. */
export function LoadingState({ cards = 3 }: { cards?: number }) {
  return (
    <div aria-busy="true" aria-label="Cargando" className="enter space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="space-y-3 rounded-xl border p-4">
            <Skeleton className="aspect-video w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}
