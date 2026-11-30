"use client";

import { useSyncExternalStore } from "react";

/** True while the browser window matches a CSS media query, e.g. useMedia("(min-width: 768px)"). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", notify);
      return () => m.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}
