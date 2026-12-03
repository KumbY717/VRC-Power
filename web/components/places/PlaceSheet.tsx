"use client";

import { FEATURES } from "@/lib/features";
import { Clock, MapPin, Navigation, Sparkles, Star, Zap } from "lucide-react";
import PlaceCover, { PlaceCategoryIcon } from "./PlaceCover";
import Sheet from "@/components/shared/Sheet";
import type { PlaceDto } from "@/lib/appTypes";
import { distanceM, formatDistance } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { Station, readyCount } from "@/lib/mock";
import { placeCategoryLabel, ratingText } from "@/lib/placeInfo";

/** The quick look at a place from the map: a cover, the essentials, power bank availability, and the way to its page. */
export default function PlaceSheet({
  place,
  stations,
  onClose,
  onDirections,
  onOpenPage,
  onPickStation,
}: {
  place: PlaceDto;
  stations: Station[];
  onClose: () => void;
  onDirections: (p: PlaceDto) => void;
  onOpenPage: () => void;
  onPickStation: (id: string) => void;
}) {
  const { pos } = useLocation();
  const here = stations.filter((s) => place.stationIds.includes(s.id));
  const nearest = here.length ? [] : [...stations].filter((s) => s.status === "online").sort((a, b) => distanceM(a, place) - distanceM(b, place)).slice(0, 1);
  const list = here.length ? here : nearest;
  const away = pos ? distanceM(pos, place) : null;
  return (
    <Sheet title={place.name} onClose={onClose}>
      <div className="space-y-4">
        <div className="fade-end mb-0 h-32 w-full overflow-hidden rounded-2xl bg-raised">
          <PlaceCover place={place} titleOnPlaceholder={false} />
        </div>
        <div className="relative -mt-6 flex flex-wrap items-center gap-2 px-1 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1"><PlaceCategoryIcon category={place.category} size={13} /> {placeCategoryLabel(place.category)}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-raised px-3 py-1"><Star size={13} className="text-sun" fill="currentColor" /> {ratingText(place.rating)}{place.rating.count > 0 && ` (${place.rating.count})`}</span>
          {here.length > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-lime px-3 py-1 text-ink"><Zap size={12} fill="currentColor" /> Power banks here</span>}
        </div>
        {place.summary && <p className="text-sm font-semibold">{place.summary}</p>}
        <ul className="space-y-2 text-sm">
          {(place.address || away !== null) && (
            <li className="flex items-start gap-3"><MapPin size={18} className="mt-0.5 shrink-0 text-lime" /><span>{place.address}{away !== null && <span className="block text-muted">{formatDistance(away)} from you</span>}</span></li>
          )}
          {place.hours && <li className="flex items-start gap-3"><Clock size={18} className="mt-0.5 shrink-0 text-lime" /><span className="font-semibold">{place.hours}</span></li>}
        </ul>

        <div className="grid gap-2">
          <button onClick={onOpenPage} className="flex items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-ink hover:brightness-105"><Sparkles size={16} /> Open place page</button>
          <button onClick={() => onDirections(place)} className="flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime"><Navigation size={16} /> Directions</button>
        </div>

        {!FEATURES.powerBanks ? null : list.length > 0 ? (
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-bold"><Zap size={16} className="text-lime" fill="currentColor" /> {here.length ? "Power banks here" : "Closest power bank station"}</p>
            <ul className="space-y-2">
              {list.map((s) => (
                <li key={s.id}>
                  <button onClick={() => onPickStation(s.id)} className="flex w-full items-center justify-between gap-3 rounded-2xl bg-raised/70 px-3 py-2.5 text-left text-sm hover:bg-raised">
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{s.name}</span>
                      <span className="block text-xs text-muted">{s.status === "online" ? `${readyCount(s)} of ${s.slots.length} ready` : "Out of service"}{!here.length && ` · ${formatDistance(distanceM(s, place))} away`}</span>
                    </span>
                    <span className="shrink-0 text-xs font-bold text-lime">View</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="rounded-2xl bg-raised/70 p-3 text-sm text-muted">No power bank station is working near here right now.</p>
        )}

      </div>
    </Sheet>
  );
}
