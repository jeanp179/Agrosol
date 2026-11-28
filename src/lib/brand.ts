import type { CSSProperties } from "react";

/**
 * Imágenes de marca editables. Todas viven en `public/brand/`.
 *
 * Para cambiar una imagen basta con reemplazar el archivo en `public/brand/` manteniendo el nombre.
 * Si el nuevo archivo tiene otra extensión (por ejemplo `.png` o `.jpg`), actualiza aquí su ruta.
 */
export const BRAND = {
  /** Fondo verde del héroe (página principal) y de la cabecera de productor y comprador. */
  heroBackground: "/brand/fondo-hero.svg",
  /**
   * Oscurece el fondo con el verde de la marca para que el texto blanco se lea (0 a 100).
   * Con el SVG de ejemplo no hace falta (0). Con una fotografía, prueba entre 50 y 70.
   */
  heroScrim: 0,
  logos: {
    /** Página principal (`/`), sobre fondo verde. */
    inicio: "/brand/logo-inicio.png",
    /** Login (`/login`) y registro (`/registro`), sobre tarjeta blanca. */
    login: "/brand/logo-login.png",
    /** Cabecera de `/productor/*`, sobre fondo verde. */
    productor: "/brand/logo-productor.png",
    /** Cabecera de `/comprador/*`, sobre fondo verde. */
    comprador: "/brand/logo-comprador.png",
  },
} as const;

export type LogoVariant = keyof typeof BRAND.logos;

/** Variables CSS que consume `.field-ground` en globals.css. */
export const fieldGroundStyle = {
  "--field-image": `url("${BRAND.heroBackground}")`,
  "--field-scrim": `${BRAND.heroScrim}%`,
} as CSSProperties;
