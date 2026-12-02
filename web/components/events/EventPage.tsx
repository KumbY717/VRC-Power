"use client";

import { useState } from "react";
import { ArrowLeft, BellRing, CalendarDays, CalendarPlus, Check, ExternalLink, Lock, MapPin, Pencil, Navigation, Share2, Ticket, Users, Zap } from "lucide-react";
import EventComposer from "./EventComposer";
import EventPoster, { CategoryIcon } from "./EventPoster";
import { downloadEvent } from "./EventSheet";
import { FriendsLine, PersonLink } from "@/components/people/Person";
import Memories from "@/components/social/Memories";
import Reviews from "@/components/social/Reviews";
import type { EventDto, RemindKey } from "@/lib/appTypes";
import { REMINDERS, categoryLabel, phase, posterUrl, safeLink, whenLong } from "@/lib/eventInfo";
import { useEvents } from "@/lib/events";
import { distanceM, formatDistance } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { Station, readyCount } from "@/lib/mock";
import { shareText } from "@/lib/share";
import { useSocial } from "@/lib/social";
import { cn } from "@/lib/cn";

/** Everything about one event on its own page: join, set a reminder, find it, rate it, and see and share memories. */
export default function EventPage({
  event,
  stations,
  onBack,
  onDirections,
  onShowMap,
  onPickStation,
  onToast,
}: {
  event: EventDto;
  stations: Station[];
  onBack: () => void;
  onDirections: () => void;
  onShowMap: () => void;
  onPickStation: (id: string) => void;
  onToast: (m: string) => void;
}) {
  const { now, setGoing, reload } = useEvents();
  const { pos } = useLocation();
  const social = useSocial("event", event.id, () => void reload());
  const [zoom, setZoom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const personal = event.personal;
  const mine = !!personal?.mine;
  const privateMine = mine && personal?.visibility === "private";
  const located = event.lat !== 0 || event.lng !== 0; // personal events can be saved without a pin
  const ph = phase(event, now);
  const started = event.startsAt <= now;
  const here = stations.filter((s) => event.stationIds.includes(s.id));
  const nearest = here.length || !located ? [] : [...stations].filter((s) => s.status === "online").sort((a, b) => distanceM(a, event) - distanceM(b, event)).slice(0, 1);
  const list = here.length ? here : nearest;
  const link = safeLink(event.link);
  const hasPoster = !!posterUrl(event);
  const away = pos && located ? distanceM(pos, event) : null;

  async function going(on: boolean, remind: RemindKey | null = event.remind) {
    if (busy) return;
    setBusy(true);
    const r = await setGoing(event.id, on, remind);
    setBusy(false);
    if (!r.ok) return onToast(r.reason);
    if (on && !event.goingMe) onToast("You're going. See you there!");
    else if (!on) onToast("Removed from your plans");
    else onToast(remind ? "Reminder set" : "Reminder removed");
  }

  async function share() {
    const r = await shareText(event.title, `${event.title}: ${whenLong(event)} at ${event.venue}`);
    if (r === "copied") onToast("Copied. Paste it to a friend.");
    else if (r === "failed") onToast("Couldn't share that.");
  }

  const left = (
    <div className="space-y-5">
      <button
        onClick={() => hasPoster && setZoom(true)}
        disabled={!hasPoster}
        aria-label={hasPoster ? "View the poster full size" : undefined}
        className={cn("fade-end mb-0 block h-48 w-full overflow-hidden rounded-3xl bg-raised md:h-60", hasPoster && "cursor-zoom-in")}
      >
        <EventPoster event={event} titleOnPlaceholder={false} />
      </button>

      <div className="relative -mt-6">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1"><CategoryIcon category={event.category} size={13} /> {categoryLabel(event.category)}</span>
          {ph === "live" && <span className="rounded-full bg-lime px-3 py-1 text-ink">On now</span>}
          {ph === "soon" && <span className="rounded-full bg-sun px-3 py-1 text-ink">Starting soon</span>}
          {ph === "ended" && <span className="rounded-full bg-raised px-3 py-1 text-muted">Finished</span>}
          {event.promoted && <span className="rounded-full bg-warn px-3 py-1 text-ink">Promoted</span>}
          {personal && (
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-white" style={{ backgroundColor: mine ? "#7c3aed" : "#db2777" }}>
              {privateMine ? <><Lock size={12} /> Only you can see this</> : mine ? <><Users size={12} /> {personal?.visibility === "family" ? "Shared with family" : "Shared with friends"}</> : <>A friend&apos;s plan</>}
            </span>
          )}
        </div>
        <h1 className="font-heading text-3xl font-bold leading-tight">{event.title}</h1>
        {event.summary && <p className="mt-1 text-base font-semibold text-muted">{event.summary}</p>}
      </div>

      <ul className="space-y-2.5 text-sm">
        <li className="flex items-start gap-3"><CalendarDays size={18} className="mt-0.5 shrink-0 text-lime" /><span className="font-semibold">{whenLong(event)}</span></li>
        <li className="flex items-start gap-3">
          <MapPin size={18} className="mt-0.5 shrink-0 text-lime" />
          <span>
            <span className="font-semibold">{event.venue}</span>
            {event.address && <span className="block text-muted">{event.address}</span>}
            {away !== null && <span className="block text-muted">{formatDistance(away)} from you</span>}
          </span>
        </li>
        {event.price && <li className="flex items-start gap-3"><Ticket size={18} className="mt-0.5 shrink-0 text-lime" /><span className="font-semibold">{event.price}</span></li>}
        <li className="flex items-start gap-3"><Users size={18} className="mt-0.5 shrink-0 text-lime" /><span className="space-y-1.5"><span className="block font-semibold">{event.going} going</span><FriendsLine friends={event.friends} going={event.going} /></span></li>
        {personal && !mine && <li className="flex items-start gap-3 text-sm"><span className="mt-0.5 shrink-0 text-lime">•</span><span>Planned by <PersonLink id={personal.ownerId} name={personal.owner} className="inline text-lime" /></span></li>}
      </ul>

      {ph !== "ended" && (
        <div className="space-y-3 rounded-3xl border-2 border-line bg-surface p-4">
          {!privateMine && (
          <button
            onClick={() => void going(!event.goingMe, null)}
            disabled={busy}
            aria-pressed={event.goingMe}
            className={cn("flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-base font-bold transition-colors", event.goingMe ? "bg-lime text-ink" : "border-2 border-lime text-lime hover:bg-lime/10")}
          >
            {event.goingMe ? <><Check size={20} strokeWidth={3} /> You&apos;re going</> : "I'm going"}
          </button>
          )}
          {(event.goingMe || privateMine) && (
            <fieldset>
              <legend className="mb-2 flex items-center gap-2 text-sm font-bold"><BellRing size={16} className="text-lime" /> Remind me</legend>
              <div className="flex flex-wrap gap-2">
                {[{ key: null, label: "No reminder", ms: 0 }, ...REMINDERS].map((r) => {
                  const past = r.key !== null && event.startsAt - r.ms <= now;
                  const on = event.remind === r.key;
                  return (
                    <button
                      key={r.key ?? "none"}
                      onClick={() => void going(true, r.key)}
                      disabled={busy || past}
                      aria-pressed={on}
                      className={cn("rounded-full border-2 px-4 py-2 text-sm font-bold disabled:opacity-40", on ? "border-lime bg-lime/15 text-lime" : "border-line hover:border-lime")}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted">Your reminder appears in the bell on the map screen when you open the app. It can&apos;t buzz your phone while the app is closed.</p>
            </fieldset>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {located && <button onClick={onDirections} className="col-span-2 flex items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-ink hover:brightness-105"><Navigation size={16} /> Directions</button>}
        {located && <button onClick={onShowMap} className="flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime"><MapPin size={16} /> Show on map</button>}
        {mine && <button onClick={() => setEditing(true)} className="col-span-2 flex items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-ink hover:brightness-105"><Pencil size={16} /> Change or delete</button>}
        {!privateMine && <button onClick={() => void share()} className="flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime"><Share2 size={16} /> Share</button>}
        <button onClick={() => downloadEvent(event)} className="flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime"><CalendarPlus size={16} /> Add to calendar</button>
        {link && <a href={link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime"><ExternalLink size={16} /> More info</a>}
      </div>

      {event.description && (
        <div>
          <h2 className="mb-1.5 font-heading text-lg font-bold">About</h2>
          <p className="whitespace-pre-line text-sm text-muted">{event.description}</p>
        </div>
      )}
      {event.sponsor && <p className="text-xs text-muted">{event.promoted ? "Promoted by" : "Organised by"} <span className="font-semibold text-fg">{event.sponsor}</span></p>}

      {list.length > 0 && (
        <div>
          <h2 className="mb-2 flex items-center gap-2 font-heading text-lg font-bold"><Zap size={18} className="text-lime" fill="currentColor" /> {here.length ? "Power banks at this event" : "Closest power bank station"}</h2>
          <ul className="space-y-2">
            {list.map((s) => (
              <li key={s.id}>
                <button onClick={() => onPickStation(s.id)} className="flex w-full items-center justify-between gap-3 rounded-2xl bg-raised/70 px-4 py-3 text-left text-sm hover:bg-raised">
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{s.name}</span>
                    <span className="block text-xs text-muted">{s.status === "online" ? `${readyCount(s)} of ${s.slots.length} ready` : "Out of service"}{!here.length && ` · ${formatDistance(distanceM(s, event))} away`}</span>
                  </span>
                  <span className="shrink-0 text-xs font-bold text-lime">View on map</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl">
      <button onClick={onBack} className="mb-4 inline-flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-bold hover:border-lime"><ArrowLeft size={18} /> Events</button>
      <div className="grid gap-8 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        {left}
        {personal ? (
          <div className="self-start rounded-3xl border-2 border-dashed border-line p-6 text-sm text-muted">
            <p className="font-heading text-lg font-bold text-fg">{mine ? "Your own plan" : "A friend's plan"}</p>
            <p className="mt-1">
              {mine
                ? privateMine ? "Only you can see this. It shows on your calendar, and you can set a reminder." : personal?.visibility === "family" ? "Your family can see it on their calendars and say they're going." : "Your friends can see it on their calendars and say they're going."
                : "It's on your calendar because a friend shared it. Say you're going and set a reminder if you like."}
            </p>
          </div>
        ) : (
        <div className="space-y-8">
          <section aria-labelledby="ev-rate">
            <h2 id="ev-rate" className="mb-3 font-heading text-2xl font-bold">Ratings</h2>
            <Reviews social={social} canRate={started} notYet="Ratings open when the event starts." now={now} onToast={onToast} />
          </section>
          <section aria-labelledby="ev-mem">
            <h2 id="ev-mem" className="mb-3 font-heading text-2xl font-bold">Memories</h2>
            <Memories social={social} title={event.title} canPost={started} notYet="Memories open when the event starts. Come back to share yours." now={now} onToast={onToast} />
          </section>
        </div>
        )}
      </div>
      {editing && <EventComposer event={event} onClose={() => setEditing(false)} onDone={(_id, deleted) => { setEditing(false); if (deleted) onBack(); }} onToast={onToast} />}
      {zoom && hasPoster && (
        <div className="anim-fade fixed inset-0 z-[80] grid cursor-zoom-out place-items-center bg-black/85 p-4" onClick={() => setZoom(false)} role="dialog" aria-label="Poster">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterUrl(event)!} alt={`Poster for ${event.title}`} className="max-h-full max-w-full rounded-2xl object-contain" />
        </div>
      )}
    </div>
  );
}
