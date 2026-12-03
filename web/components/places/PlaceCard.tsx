"use client";

import { FEATURES } from "@/lib/features";
import { Heart, MapPin, Star, Zap } from "lucide-react";
import PlaceCover, { PlaceCategoryIcon } from "./PlaceCover";
import { FriendsLine } from "@/components/people/Person";
import type { PlaceDto } from "@/lib/appTypes";
import { formatDistance } from "@/lib/geo";
import { placeCategoryLabel, ratingText } from "@/lib/placeInfo";
import { cn } from "@/lib/cn";

/** One place as a big card in the Places tab, with the heart to save it. */
export default function PlaceCard({
  place,
  distanceM,
  hasStation,
  onClick,
  onSave,
}: {
  place: PlaceDto;
  distanceM: number | null;
  hasStation: boolean;
  onClick: () => void;
  onSave: (on: boolean) => void;
}) {
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-card transition-colors hover:border-lime">
      <button onClick={onClick} aria-label={`${place.name}, ${placeCategoryLabel(place.category)}. Open`} className="relative flex w-full flex-col text-left">
        <span className="fade-card absolute inset-0 block bg-raised [--fade-from:42%]"><PlaceCover place={place} /></span>
        <span className="relative block aspect-[16/10] w-full">
          <span className="absolute left-3 top-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-white"><PlaceCategoryIcon category={place.category} size={12} /> {placeCategoryLabel(place.category)}</span>
            {place.featured && <span className="rounded-full bg-sun px-2.5 py-1 text-ink">Top pick</span>}
            {FEATURES.powerBanks && hasStation && <span className="inline-flex items-center gap-1 rounded-full bg-lime px-2.5 py-1 text-ink"><Zap size={12} fill="currentColor" /> Power banks here</span>}
          </span>
        </span>
        <span className="relative -mt-6 block space-y-1 px-4 pb-4">
          <span className="block font-heading text-lg font-bold leading-tight">{place.name}</span>
          {place.summary && <span className="line-clamp-2 block text-sm text-muted">{place.summary}</span>}
          <span className="flex items-center gap-3 pt-1 text-xs font-semibold text-muted">
            <span className="inline-flex items-center gap-1"><Star size={13} className="text-sun" fill="currentColor" /> {ratingText(place.rating)}{place.rating.count > 0 && ` (${place.rating.count})`}</span>
            {distanceM !== null && <span className="inline-flex items-center gap-1"><MapPin size={13} /> {formatDistance(distanceM)}</span>}
            {place.memories > 0 && <span>{place.memories} memor{place.memories === 1 ? "y" : "ies"}</span>}
          </span>
          <FriendsLine friends={place.friends} verb="saved this" compact />
        </span>
      </button>
      <button
        onClick={() => onSave(!place.saved)}
        aria-pressed={place.saved}
        aria-label={place.saved ? `Remove ${place.name} from saved places` : `Save ${place.name}`}
        className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-black/65 text-white transition-transform hover:scale-105"
      >
        <Heart size={20} className={cn(place.saved && "text-[#ff5c8a]")} fill={place.saved ? "currentColor" : "none"} />
      </button>
    </div>
  );
}
