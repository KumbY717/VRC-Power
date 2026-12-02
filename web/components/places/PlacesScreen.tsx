"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Heart, MapPinned, Search } from "lucide-react";
import PlaceCard from "./PlaceCard";
import PlacePage from "./PlacePage";
import StoryRail from "@/components/social/StoryRail";
import { useEvents } from "@/lib/events";
import { distanceM } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { PLACE_CATEGORIES } from "@/lib/placeInfo";
import { usePlaces } from "@/lib/places";
import { useApp } from "@/lib/store";
import type { PlaceCategory } from "@/lib/appTypes";
import { cn } from "@/lib/cn";

/** The Places tab: browse resorts, parks, food and family spots; save favourites; open a page for each. */
export default function PlacesScreen({
  request,
  onDirections,
  onShowMap,
  onPickStation,
  onToast,
}: {
  request: { id: string | null; n: number } | null;
  onDirections: (id: string) => void;
  onShowMap: (id: string) => void;
  onPickStation: (id: string) => void;
  onToast: (m: string) => void;
}) {
  const { places, byId, setSaved, loaded } = usePlaces();
  const { now } = useEvents();
  const { stations } = useApp();
  const { pos } = useLocation();
  const [cat, setCat] = useState<PlaceCategory | "all" | "saved">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"top" | "near">("top");
  const [selected, setSelected] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (request) setSelected(request.id);
  }, [request?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    box.current?.scrollTo({ top: 0 });
  }, [selected]);

  const present = useMemo(() => PLACE_CATEGORIES.filter((c) => places.some((p) => p.category === c.id)), [places]);
  const dist = (p: { lat: number; lng: number }) => (pos ? distanceM(pos, p) : null);
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = places.filter((p) => (cat === "all" ? true : cat === "saved" ? p.saved : p.category === cat) && (!term || `${p.name} ${p.summary} ${p.address}`.toLowerCase().includes(term)));
    return sort === "near" && pos ? [...list].sort((a, b) => distanceM(pos, a) - distanceM(pos, b)) : list;
  }, [places, cat, q, sort, pos]);
  const hasStation = (ids: string[]) => stations.some((s) => ids.includes(s.id));
  const place = selected ? byId(selected) : undefined;

  const chip = (on: boolean) => cn("shrink-0 rounded-full border-2 px-4 py-2 text-sm font-bold", on ? "border-lime bg-lime text-ink" : "border-line hover:border-lime");

  return (
    <div ref={box} className="absolute inset-0 overflow-y-auto px-4 pb-36 pt-[max(1.5rem,env(safe-area-inset-top))]">
      {place ? (
        <PlacePage
          key={place.id}
          place={place}
          stations={stations}
          onBack={() => setSelected(null)}
          onDirections={() => onDirections(place.id)}
          onShowMap={() => onShowMap(place.id)}
          onPickStation={onPickStation}
          onToast={onToast}
        />
      ) : (
        <div className="mx-auto max-w-5xl space-y-5">
          <div>
            <h1 className="font-heading text-3xl font-bold">Places</h1>
            <p className="text-sm text-muted">Fun spots to visit. Rate them, share your memories, and see where power banks are waiting.</p>
          </div>

          <StoryRail kind="place" now={now} onOpen={(g) => setSelected(g.id)} />

          <label className="relative block">
            <span className="sr-only">Search places</span>
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search places" className="h-12 w-full rounded-full border-2 border-line bg-surface pl-11 pr-4 text-base outline-none focus:border-lime" />
          </label>

          <div className="-mx-4 overflow-x-auto px-4" role="group" aria-label="Filter places">
            <div className="flex gap-2">
              <button onClick={() => setCat("all")} aria-pressed={cat === "all"} className={chip(cat === "all")}>All</button>
              <button onClick={() => setCat("saved")} aria-pressed={cat === "saved"} className={cn(chip(cat === "saved"), "inline-flex items-center gap-1.5")}><Heart size={14} fill={cat === "saved" ? "currentColor" : "none"} /> Saved</button>
              {present.map((c) => (
                <button key={c.id} onClick={() => setCat(c.id)} aria-pressed={cat === c.id} className={chip(cat === c.id)}>{c.plural}</button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm" role="group" aria-label="Sort places">
            <span className="font-semibold text-muted">Sort by</span>
            <button onClick={() => setSort("top")} aria-pressed={sort === "top"} className={cn("rounded-full px-3 py-1 font-bold", sort === "top" ? "bg-raised text-fg" : "text-muted")}>Top picks</button>
            <button onClick={() => setSort("near")} disabled={!pos} aria-pressed={sort === "near"} title={pos ? undefined : "Turn on your location on the map to sort by distance"} className={cn("rounded-full px-3 py-1 font-bold disabled:opacity-40", sort === "near" ? "bg-raised text-fg" : "text-muted")}>Nearest</button>
          </div>

          {shown.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-line p-10 text-center text-sm text-muted">
              <MapPinned size={32} className="mx-auto mb-3 text-lime" />
              {!loaded ? "Loading places…" : places.length === 0 ? "No places yet. Check back soon." : cat === "saved" ? "Tap the heart on a place to keep it here." : "Nothing matches. Try another search or filter."}
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((p) => (
                <li key={p.id}>
                  <PlaceCard
                    place={p}
                    distanceM={dist(p)}
                    hasStation={hasStation(p.stationIds)}
                    onClick={() => setSelected(p.id)}
                    onSave={async (on) => {
                      const r = await setSaved(p.id, on);
                      onToast(r.ok ? (on ? "Saved to your places" : "Removed from saved") : r.reason);
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
