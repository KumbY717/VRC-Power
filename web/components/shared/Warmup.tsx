"use client";

import { useEffect } from "react";
import { useAccount } from "@/lib/account";
import { useEvents } from "@/lib/events";
import { usePlaces } from "@/lib/places";
import { posterUrl } from "@/lib/eventInfo";
import { coverUrl } from "@/lib/placeInfo";

/** Pictures kept alive on purpose, so the browser doesn't drop them and they are already decoded when a screen shows them. */
const kept = new Map<string, HTMLImageElement>();
const MAX = 20; // a handful of pictures, a few megabytes of memory at most

function canSpare() {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  // never spend someone's data or battery on pictures they may not open: skip on Data Saver and on very slow links
  return !(c?.saveData === true || c?.effectiveType === "slow-2g" || c?.effectiveType === "2g");
}

const idle = (fn: () => void) => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(fn, { timeout: 3000 }) : window.setTimeout(fn, 250));
const cancelIdle = (h: number) => (typeof window.cancelIdleCallback === "function" ? window.cancelIdleCallback(h) : window.clearTimeout(h));

/**
 * Renders nothing. A little after the app has started, and only while the phone is idle, it loads and decodes the first few
 * event posters and place covers, so the Explore tab and the cards on the map open without pictures popping in or the
 * screen stuttering while they decode. It adds no loading delay: it waits for everything else to finish first.
 */
export default function Warmup() {
  const { events } = useEvents();
  const { places } = usePlaces();
  const { saveData } = useAccount();

  useEffect(() => {
    if (saveData || !canSpare()) return;
    const urls = [...events.map(posterUrl), ...places.map(coverUrl)].filter((u): u is string => !!u && !kept.has(u));
    if (urls.length === 0) return;
    let handle = 0;
    let cancelled = false;
    let i = 0;
    const step = () => {
      if (cancelled) return;
      // two pictures per idle slice, so one slice is never long
      for (let n = 0; n < 2 && i < urls.length && kept.size < MAX; n++, i++) {
        const img = new Image();
        img.decoding = "async";
        img.src = urls[i];
        kept.set(urls[i], img);
        void img.decode().catch(() => {});
      }
      if (i < urls.length && kept.size < MAX) handle = idle(step);
    };
    const start = window.setTimeout(() => (handle = idle(step)), 2500); // after startup has settled
    return () => {
      cancelled = true;
      window.clearTimeout(start);
      cancelIdle(handle);
    };
  }, [events, places, saveData]);

  return null;
}
