"use client";

import { FEATURES } from "@/lib/features";
import { ArrowLeft, Clock, ExternalLink, Heart, MapPin, Navigation, Phone, Share2, Star, Ticket, Zap } from "lucide-react";
import PlaceCover, { PlaceCategoryIcon } from "./PlaceCover";
import { FriendsLine } from "@/components/people/Person";
import Memories from "@/components/social/Memories";
import Reviews from "@/components/social/Reviews";
import type { PlaceDto } from "@/lib/appTypes";
import { useEvents } from "@/lib/events";
import { safeLink } from "@/lib/eventInfo";
import { distanceM, formatDistance } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { Station, readyCount } from "@/lib/mock";
import { placeCategoryLabel, ratingText } from "@/lib/placeInfo";
import { usePlaces } from "@/lib/places";
import { shareText } from "@/lib/share";
import { useSocial } from "@/lib/social";
import { cn } from "@/lib/cn";

/** Everything about one place on its own page: info, power banks nearby, rating, and other people's memories. */
export default function PlacePage({
  place,
  stations,
  onBack,
  onDirections,
  onShowMap,
  onPickStation,
  onToast,
}: {
  place: PlaceDto;
  stations: Station[];
  onBack: () => void;
  onDirections: () => void;
  onShowMap: () => void;
  onPickStation: (id: string) => void;
  onToast: (m: string) => void;
}) {
  const { now } = useEvents();
  const { setSaved, patchPlace } = usePlaces();
  const { pos } = useLocation();
  const social = useSocial("place", place.id, (s) => patchPlace(place.id, { rating: { avg: s.summary.avg, count: s.summary.count }, memories: s.posts.length }));
  const here = stations.filter((s) => place.stationIds.includes(s.id));
  const nearest = here.length ? [] : [...stations].filter((s) => s.status === "online").sort((a, b) => distanceM(a, place) - distanceM(b, place)).slice(0, 1);
  const list = here.length ? here : nearest;
  const link = safeLink(place.link);
  const tel = place.phone.replace(/[^\d+]/g, "");
  const away = pos ? distanceM(pos, place) : null;

  async function save() {
    const r = await setSaved(place.id, !place.saved);
    onToast(r.ok ? (place.saved ? "Removed from saved" : "Saved to your places") : r.reason);
  }
  async function share() {
    const r = await shareText(place.name, `${place.name}${place.summary ? `: ${place.summary}` : ""}${place.address ? `. ${place.address}` : ""}`);
    if (r === "copied") onToast("Copied. Paste it to a friend.");
    else if (r === "failed") onToast("Couldn't share that.");
  }

  const left = (
    <div className="space-y-5">
      <div className="fade-end relative mb-0 h-48 w-full overflow-hidden rounded-3xl bg-raised md:h-64">
        <PlaceCover place={place} titleOnPlaceholder={false} />
        <button
          onClick={() => void save()}
          aria-pressed={place.saved}
          aria-label={place.saved ? "Remove from saved places" : "Save this place"}
          className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-black/65 text-white hover:scale-105"
        >
          <Heart size={22} className={cn(place.saved && "text-[#ff5c8a]")} fill={place.saved ? "currentColor" : "none"} />
        </button>
      </div>

      <div className="relative -mt-6">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1"><PlaceCategoryIcon category={place.category} size={13} /> {placeCategoryLabel(place.category)}</span>
          {place.featured && <span className="rounded-full bg-sun px-3 py-1 text-ink">Top pick</span>}
          {here.length > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-lime px-3 py-1 text-ink"><Zap size={12} fill="currentColor" /> Power banks here</span>}
        </div>
        <h1 className="font-heading text-3xl font-bold leading-tight">{place.name}</h1>
        {place.summary && <p className="mt-1 text-base font-semibold text-muted">{place.summary}</p>}
        <p className="mt-2 flex items-center gap-1.5 text-sm font-bold"><Star size={16} className="text-sun" fill="currentColor" /> {ratingText(place.rating)}<span className="font-semibold text-muted">{place.rating.count > 0 ? `(${place.rating.count} rating${place.rating.count === 1 ? "" : "s"})` : "(no ratings yet)"}</span></p>
        {place.friends.length > 0 && <div className="mt-2"><FriendsLine friends={place.friends} verb="saved this" /></div>}
      </div>

      <ul className="space-y-2.5 text-sm">
        {(place.address || away !== null) && (
          <li className="flex items-start gap-3">
            <MapPin size={18} className="mt-0.5 shrink-0 text-lime" />
            <span>{place.address && <span className="block font-semibold">{place.address}</span>}{away !== null && <span className="block text-muted">{formatDistance(away)} from you</span>}</span>
          </li>
        )}
        {place.hours && <li className="flex items-start gap-3"><Clock size={18} className="mt-0.5 shrink-0 text-lime" /><span className="font-semibold">{place.hours}</span></li>}
        {place.price && <li className="flex items-start gap-3"><Ticket size={18} className="mt-0.5 shrink-0 text-lime" /><span className="font-semibold">{place.price}</span></li>}
        {tel && <li className="flex items-start gap-3"><Phone size={18} className="mt-0.5 shrink-0 text-lime" /><a href={`tel:${tel}`} className="font-semibold underline">{place.phone}</a></li>}
      </ul>

      <div className="grid grid-cols-2 gap-2">
        <button onClick={onDirections} className="col-span-2 flex items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-ink hover:brightness-105"><Navigation size={16} /> Directions</button>
        <button onClick={onShowMap} className="flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime"><MapPin size={16} /> Show on map</button>
        <button onClick={() => void share()} className="flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime"><Share2 size={16} /> Share</button>
        {link && <a href={link} target="_blank" rel="noopener noreferrer" className="col-span-2 flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime"><ExternalLink size={16} /> Website</a>}
      </div>

      {place.description && (
        <div>
          <h2 className="mb-1.5 font-heading text-lg font-bold">About</h2>
          <p className="whitespace-pre-line text-sm text-muted">{place.description}</p>
        </div>
      )}

      {FEATURES.powerBanks && <div>
        <h2 className="mb-2 flex items-center gap-2 font-heading text-lg font-bold"><Zap size={18} className="text-lime" fill="currentColor" /> {here.length ? "Power banks here" : "Closest power bank station"}</h2>
        {list.length === 0 ? (
          <p className="rounded-2xl bg-raised/70 p-4 text-sm text-muted">No power bank station is working near here right now.</p>
        ) : (
          <ul className="space-y-2">
            {list.map((s) => (
              <li key={s.id}>
                <button onClick={() => onPickStation(s.id)} className="flex w-full items-center justify-between gap-3 rounded-2xl bg-raised/70 px-4 py-3 text-left text-sm hover:bg-raised">
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{s.name}</span>
                    <span className="block text-xs text-muted">{s.status === "online" ? `${readyCount(s)} of ${s.slots.length} ready` : "Out of service"}{!here.length && ` · ${formatDistance(distanceM(s, place))} away`}</span>
                  </span>
                  <span className="shrink-0 text-xs font-bold text-lime">View on map</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl">
      <button onClick={onBack} className="mb-4 inline-flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold hover:border-lime"><ArrowLeft size={18} /> Places</button>
      <div className="grid gap-8 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        {left}
        <div className="space-y-8">
          <section aria-labelledby="pl-rate">
            <h2 id="pl-rate" className="mb-3 font-heading text-2xl font-bold">Ratings</h2>
            <Reviews social={social} canRate now={now} onToast={onToast} />
          </section>
          <section aria-labelledby="pl-mem">
            <h2 id="pl-mem" className="mb-3 font-heading text-2xl font-bold">Memories</h2>
            <Memories social={social} title={place.name} canPost now={now} onToast={onToast} />
          </section>
        </div>
      </div>
    </div>
  );
}
