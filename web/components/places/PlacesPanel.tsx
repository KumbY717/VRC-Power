"use client";

import { FEATURES } from "@/lib/features";
import { Star, Zap } from "lucide-react";
import PlaceCover from "./PlaceCover";
import type { PlaceDto } from "@/lib/appTypes";
import { distanceM, formatDistance } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { placeCategoryLabel, ratingText } from "@/lib/placeInfo";
import { usePlaces } from "@/lib/places";
import { cn } from "@/lib/cn";

/** The "Places to visit" card on the left of the map, above the numbers: a row of small picture tiles. */
export default function PlacesPanel({ selectedId, onOpen, onSeeAll, stationPlaceIds }: { selectedId: string | null; onOpen: (id: string) => void; onSeeAll: () => void; stationPlaceIds: Set<string> }) {
  const { places } = usePlaces();
  if (places.length === 0) return null;
  return (
    <section className="rounded-3xl border border-line bg-surface map-glass p-3 shadow-card" aria-label="Places to visit">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <h2 className="font-heading text-base font-bold leading-tight">Places to visit</h2>
        <button onClick={onSeeAll} className="rounded-full px-2 py-1 text-xs font-bold text-lime hover:bg-lime/10">See all {places.length}</button>
      </div>
      <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {places.slice(0, 10).map((p) => (
          <li key={p.id} className="w-[7.5rem] shrink-0">
            <button
              onClick={() => onOpen(p.id)}
              aria-label={`${p.name}, ${placeCategoryLabel(p.category)}. Show on map`}
              className={cn("relative block w-full overflow-hidden rounded-2xl border-2 text-left transition-colors hover:border-lime", selectedId === p.id ? "border-lime" : "border-line")}
            >
              <span className="fade-card absolute inset-0 block bg-raised [--fade-from:28%]"><PlaceCover place={p} titleOnPlaceholder={false} /></span>
              <span className="relative block h-[4.25rem] w-full">
                {FEATURES.powerBanks && stationPlaceIds.has(p.id) && <span className="absolute left-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-lime text-ink" title="Power banks here"><Zap size={11} fill="currentColor" /></span>}
              </span>
              <span className="relative block px-2 pb-1.5">
                <span className="block truncate text-xs font-bold">{p.name}</span>
                <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted"><Star size={10} className="text-sun" fill="currentColor" /> {ratingText(p.rating)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The places as a column of rows (phone sheet). */
export function PlacesList({ places, selectedId, onOpen }: { places: PlaceDto[]; selectedId: string | null; onOpen: (id: string) => void }) {
  const { pos } = useLocation();
  if (places.length === 0) return <p className="rounded-2xl bg-raised/60 p-4 text-center text-sm text-muted">No places yet. New ones will show here.</p>;
  return (
    <ul className="space-y-2">
      {places.map((p) => (
        <li key={p.id}>
          <button onClick={() => onOpen(p.id)} className={cn("flex w-full items-center gap-3 rounded-2xl border-2 p-2 text-left hover:border-lime", selectedId === p.id ? "border-lime bg-lime/10" : "border-transparent bg-raised/60")}>
            <span className="block h-12 w-14 shrink-0 overflow-hidden rounded-xl border border-line"><PlaceCover place={p} titleOnPlaceholder={false} /></span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-bold">{p.name}</span>
              <span className="mt-0.5 block text-xs text-muted">{placeCategoryLabel(p.category)} · ★ {ratingText(p.rating)}{pos && ` · ${formatDistance(distanceM(pos, p))}`}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
