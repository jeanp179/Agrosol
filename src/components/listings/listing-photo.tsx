import Image from "next/image";
import { Sprout } from "lucide-react";
import { cn } from "@/lib/utils";

/** Foto de la cosecha o, si no hay, un placeholder con el nombre del producto. */
export function ListingPhoto({ url, alt, className }: { url: string | null; alt: string; className?: string }) {
  return (
    <div className={cn("relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-secondary to-muted sm:aspect-[4/3]", className)}>
      {url ? (
        <Image src={url} alt={alt} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-500 group-hover/card:scale-[1.02]" />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-primary/70">
          <Sprout className="size-10" aria-hidden />
          <span className="text-sm font-medium">{alt}</span>
          <span className="text-xs">Sin foto</span>
        </div>
      )}
    </div>
  );
}
