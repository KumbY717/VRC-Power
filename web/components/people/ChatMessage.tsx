"use client";

import { Gift, MapPin, Zap } from "lucide-react";
import { CategoryIcon } from "@/components/events/EventPoster";
import { PlaceCategoryIcon } from "@/components/places/PlaceCover";
import type { EventCategory, MessageDto, PlaceCategory } from "@/lib/appTypes";
import { eventDay, eventTime } from "@/lib/eventInfo";
import { photoUrl } from "@/lib/social";
import { cn } from "@/lib/cn";

const money = (n: number) => `$${n.toFixed(2)}`;

/** One message: words, a picture, credits, or a card for a shared event, place, power bank station or memory. */
export default function ChatMessage({
  m,
  showName,
  onEvent,
  onPlace,
  onStation,
  onZoom,
  onProfile,
  fresh = false,
}: {
  m: MessageDto;
  /** arrived while the chat was open: grows in */
  fresh?: boolean;
  /** family chat: say who wrote it */
  showName: boolean;
  onEvent: (id: string) => void;
  onPlace: (id: string) => void;
  onStation: (id: string) => void;
  onZoom: (url: string) => void;
  onProfile: (id: string) => void;
}) {
  const card = "flex w-full items-center gap-3 rounded-2xl p-2.5 text-left";
  const cardTone = m.mine ? "bg-ink/10 hover:bg-ink/15" : "bg-surface hover:bg-bg";
  const gone = <span className="block text-xs font-semibold opacity-70">No longer available</span>;
  return (
    <li className={cn("flex flex-col", m.mine ? "items-end" : "items-start", fresh && (m.mine ? "msg-pop-r" : "msg-pop-l"))}>
      {showName && !m.mine && (
        <button onClick={() => onProfile(m.from.id)} className="mb-0.5 px-2 text-[11px] font-bold text-muted hover:underline">{m.from.name}</button>
      )}
      <div className={cn("max-w-[85%] space-y-1.5 rounded-3xl px-3.5 py-2.5 text-sm sm:max-w-[26rem]", m.mine ? "rounded-br-lg bg-lime text-ink" : "rounded-bl-lg bg-raised")}>
        {m.kind === "text" && <p className="whitespace-pre-line break-words">{m.text}</p>}

        {m.kind === "photo" && (
          <>
            <button onClick={() => onZoom(`/api/chat/photo?id=${m.id}`)} aria-label="View the picture full size" className="-mx-1.5 -mt-0.5 block overflow-hidden rounded-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/chat/photo?id=${m.id}`} alt="A picture sent in the chat" loading="lazy" className="max-h-72 w-full object-cover" />
            </button>
            {m.text && <p className="whitespace-pre-line break-words">{m.text}</p>}
          </>
        )}

        {m.kind === "credits" && m.amount !== null && (
          <div className="flex items-center gap-3 py-0.5">
            <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", m.mine ? "bg-ink text-lime" : "bg-lime text-ink")}><Gift size={20} /></span>
            <span className="leading-tight">
              <span className="block font-heading text-xl font-bold">{money(m.amount)}</span>
              <span className="block text-xs font-semibold opacity-80">{m.mine ? "You sent credits" : "Sent you credits"}</span>
            </span>
          </div>
        )}
        {m.kind === "credits" && m.text && <p className="break-words">{m.text}</p>}

        {m.kind === "event" && (
          <button onClick={() => m.card && m.refId && onEvent(m.refId)} disabled={!m.card} className={cn(card, cardTone)} aria-label={m.card ? `Open ${m.card.title}` : "Event"}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lime text-ink"><CategoryIcon category={(m.card?.category ?? "other") as EventCategory} size={20} /></span>
            <span className="min-w-0 leading-tight">
              {m.card ? (
                <>
                  <span className="block truncate font-bold">{m.card.title}</span>
                  {m.card.startsAt && <span className="block truncate text-xs opacity-80">{eventDay(m.card.startsAt)}, {eventTime(m.card.startsAt)}</span>}
                  {m.card.sub && <span className="block truncate text-xs opacity-80">{m.card.sub}</span>}
                </>
              ) : (
                <>
                  <span className="block font-bold">An event</span>
                  {gone}
                </>
              )}
            </span>
          </button>
        )}

        {m.kind === "place" && (
          <button onClick={() => m.card && m.refId && onPlace(m.refId)} disabled={!m.card} className={cn(card, cardTone)} aria-label={m.card ? `Open ${m.card.title}` : "Place"}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky text-ink"><PlaceCategoryIcon category={(m.card?.category ?? "other") as PlaceCategory} size={20} /></span>
            <span className="min-w-0 leading-tight">
              {m.card ? (
                <>
                  <span className="block truncate font-bold">{m.card.title}</span>
                  {m.card.sub && <span className="block truncate text-xs opacity-80">{m.card.sub}</span>}
                </>
              ) : (
                <>
                  <span className="block font-bold">A place</span>
                  {gone}
                </>
              )}
            </span>
          </button>
        )}

        {m.kind === "station" && (
          <button onClick={() => m.card && m.refId && onStation(m.refId)} disabled={!m.card} className={cn(card, cardTone)} aria-label={m.card ? `Show ${m.card.title} on the map` : "Power bank station"}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-ink text-lime"><Zap size={20} fill="currentColor" /></span>
            <span className="min-w-0 leading-tight">
              {m.card ? (
                <>
                  <span className="block truncate font-bold">{m.card.title}</span>
                  <span className="flex items-center gap-1 truncate text-xs opacity-80"><MapPin size={11} /> {m.card.sub || "Power bank station"} · Show on map</span>
                </>
              ) : (
                <>
                  <span className="block font-bold">A power bank station</span>
                  {gone}
                </>
              )}
            </span>
          </button>
        )}

        {m.kind === "moment" && (
          <button onClick={() => m.card?.target && (m.card.target.kind === "event" ? onEvent(m.card.target.id) : onPlace(m.card.target.id))} disabled={!m.card?.target} className={cn("relative block w-full overflow-hidden rounded-2xl text-left", cardTone)} aria-label="Open this memory">
            {m.card && m.card.photos && m.refId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <><img src={photoUrl(m.refId, 0)} alt="" loading="lazy" className="fade-card absolute inset-0 h-full w-full object-cover [--fade-from:30%]" /><span className="block h-24" /></>
            ) : null}
            <span className={cn("relative block space-y-0.5 p-2.5 leading-tight")}>
              {m.card ? (
                <>
                  {m.card.sub && <span className="block break-words font-semibold">{m.card.sub}</span>}
                  <span className="flex items-center gap-1 text-xs opacity-80"><MapPin size={11} /> A moment at {m.card.title}</span>
                </>
              ) : (
                <>
                  <span className="block font-bold">A moment</span>
                  {gone}
                </>
              )}
            </span>
          </button>
        )}

        <p className={cn("text-right text-[10px] font-semibold", m.mine ? "text-ink/60" : "text-muted")}>{eventTime(m.at)}</p>
      </div>
    </li>
  );
}
