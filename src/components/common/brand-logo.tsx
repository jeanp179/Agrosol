import Image from "next/image";
import { BRAND, type LogoVariant } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * Logo de AgroSOL según la pantalla. La imagen se edita en `public/brand/` (ver `src/lib/brand.ts`).
 * Decorativo (alt vacío): el texto "AgroSOL" junto a él ya da el nombre accesible.
 */
export function BrandLogo({ variant, className }: { variant: LogoVariant; className?: string }) {
  return (
    <Image
      src={BRAND.logos[variant]}
      alt=""
      width={160}
      height={160}
      // unoptimized: acepta SVG, PNG o JPG tal cual, sin configurar el optimizador de imágenes.
      unoptimized
      // Siempre está arriba de la página: cargarlo sin esperar (evita el aviso de LCP).
      loading="eager"
      className={cn("size-6 shrink-0 object-contain", className)}
    />
  );
}
