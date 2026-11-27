"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * `false` en el servidor y durante la hidratación; `true` después, ya en el navegador.
 * Con useSyncExternalStore React usa getServerSnapshot (false) para hidratar, así que el
 * primer render del cliente coincide con el HTML del servidor y luego pasa a `true`.
 * (No usa setState en un efecto ⇒ sin renders en cascada ni avisos de lint.)
 */
export function useIsClient() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
